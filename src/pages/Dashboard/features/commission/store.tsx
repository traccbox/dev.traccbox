import React, { createContext, useCallback, useContext, useMemo, useReducer } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import {
  AUDIT, RIDERS, SAMPLE_CONFIG, STATEMENTS, SUPERVISORS, VIOLATIONS, SAMPLE_NOW, policyFor,
} from "@/api/commission/sampleData";
import { evaluateRider } from "@/api/commission/calc";
import type {
  AuditEntry, CaseStatus, CommissionConfig, PaymentStatus, Rider, Statement, Violation,
} from "@/api/commission/types";
import { CASE_META, PAYMENT_META } from "./ui";

/**
 * In-memory working copy of the sample data, so approvals, adjustments and
 * case actions behave the way the real module will. Changes last until the
 * page is reloaded. Replace the reducer with API calls when the backend exists.
 */

interface State {
  config: CommissionConfig;
  statements: Statement[];
  violations: Violation[];
  audit: AuditEntry[];
}

type Action =
  | { type: "audit"; entry: Omit<AuditEntry, "id" | "at"> }
  | { type: "config"; config: CommissionConfig; entry: Omit<AuditEntry, "id" | "at"> }
  | { type: "statement"; id: string; patch: (s: Statement) => Statement; entry: Omit<AuditEntry, "id" | "at"> }
  | { type: "violation"; id: string; patch: (v: Violation) => Violation; entry: Omit<AuditEntry, "id" | "at"> };

let counter = 0;
const stamp = () => new Date().toISOString();
const withAudit = (state: State, entry: Omit<AuditEntry, "id" | "at">): AuditEntry[] => [
  { ...entry, id: `au-live-${(counter += 1)}`, at: stamp() },
  ...state.audit,
];

function reducer(state: State, a: Action): State {
  switch (a.type) {
    case "audit":
      return { ...state, audit: withAudit(state, a.entry) };
    case "config":
      return { ...state, config: a.config, audit: withAudit(state, a.entry) };
    case "statement":
      return { ...state, statements: state.statements.map((s) => (s.id === a.id ? a.patch(s) : s)), audit: withAudit(state, a.entry) };
    case "violation":
      return { ...state, violations: state.violations.map((v) => (v.id === a.id ? a.patch(v) : v)), audit: withAudit(state, a.entry) };
  }
}

export const statementTotal = (s: Statement) =>
  s.base + s.bonus + s.commission + s.other + s.adjustments.reduce((t, x) => t + x.amount, 0);

/** Statuses a statement may move to from its current one. */
export const NEXT_STATUS: Record<PaymentStatus, PaymentStatus[]> = {
  accumulating: [],
  awaiting_verification: ["pending_approval"],
  pending_approval: ["approved"],
  approved: ["processing"],
  processing: ["paid", "failed"],
  paid: ["reversed"],
  failed: ["processing"],
  reversed: [],
};

export type Evaluation = ReturnType<typeof evaluateRider>;

interface Api extends State {
  riders: Rider[];
  /** Provisional (current cycle) and closed (previous cycle) figures per rider, under today's policy. */
  evals: Record<string, { current: Evaluation; previous: Evaluation }>;
  me: string;
  canApprove: boolean;
  supervisors: typeof SUPERVISORS;
  now: Date;
  /** Why this person may not approve this statement, or null if they may. */
  approvalBlock: (s: Statement) => string | null;
  moveStatement: (id: string, to: PaymentStatus, note?: string) => void;
  moveMany: (ids: string[], to: PaymentStatus) => void;
  adjust: (id: string, label: string, amount: number, reason: string) => void;
  setCaseStatus: (id: string, status: CaseStatus, note: string) => void;
  assignCase: (id: string, supervisorId: string) => void;
  addCaseNote: (id: string, text: string) => void;
  saveConfig: (config: CommissionConfig, summary: { entity: string; before: string; after: string; reason: string }) => void;
  riderName: (id: string) => string;
}

const Ctx = createContext<Api | null>(null);

export const CommissionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, staff, hasPermission } = useAuth();
  const me = staff?.full_name || user?.company_name || user?.email || "You";
  const canApprove = hasPermission("commission_management", "approve_commission");
  const [state, dispatch] = useReducer(reducer, { config: SAMPLE_CONFIG, statements: STATEMENTS, violations: VIOLATIONS, audit: AUDIT });

  const find = useCallback((id: string) => state.statements.find((s) => s.id === id)!, [state.statements]);

  const approvalBlock = useCallback(
    (s: Statement) => {
      if (!canApprove) return "Your role can view commission but not approve it.";
      if (s.adjustments.some((a) => a.by === me) || s.preparedBy === me) return "You prepared or adjusted this statement. Someone else must approve it.";
      return null;
    },
    [canApprove, me],
  );

  const moveStatement = useCallback<Api["moveStatement"]>((id, to, note) => {
    const s = find(id);
    dispatch({
      type: "statement",
      id,
      patch: (x) => ({
        ...x,
        status: to,
        transactionRef: to === "paid" ? x.transactionRef ?? `NIBSS-${Math.floor(800000 + Math.random() * 99999)}` : x.transactionRef,
        history: [...x.history, { status: to, by: me, at: stamp(), note }],
      }),
      entry: { by: me, action: `Statement ${PAYMENT_META[to].label.toLowerCase()}`, entity: s.reference, before: PAYMENT_META[s.status].label, after: PAYMENT_META[to].label, reason: note },
    });
  }, [find, me]);

  const moveMany = useCallback<Api["moveMany"]>((ids, to) => ids.forEach((id) => moveStatement(id, to)), [moveStatement]);

  const adjust = useCallback<Api["adjust"]>((id, label, amount, reason) => {
    const s = find(id);
    const before = statementTotal(s);
    dispatch({
      type: "statement",
      id,
      patch: (x) => ({
        ...x,
        adjustments: [...x.adjustments, { id: `adj-${(counter += 1)}`, label, originalTotal: before, newTotal: before + amount, amount, reason, by: me, at: stamp() }],
      }),
      entry: { by: me, action: "Adjustment added", entity: s.reference, before: `₦${before.toLocaleString()}`, after: `₦${(before + amount).toLocaleString()}`, reason },
    });
  }, [find, me]);

  const setCaseStatus = useCallback<Api["setCaseStatus"]>((id, status, note) => {
    const v = state.violations.find((x) => x.id === id)!;
    dispatch({
      type: "violation",
      id,
      patch: (x) => ({ ...x, status, live: CASE_META[status].open ? x.live : false, notes: [...x.notes, { id: `cn-${(counter += 1)}`, by: me, at: stamp(), text: note }] }),
      entry: { by: me, action: `Violation ${CASE_META[status].label.toLowerCase()}`, entity: id, before: CASE_META[v.status].label, after: CASE_META[status].label, reason: note },
    });
  }, [state.violations, me]);

  const assignCase = useCallback<Api["assignCase"]>((id, supervisorId) => {
    const name = SUPERVISORS.find((x) => x.id === supervisorId)?.name ?? supervisorId;
    dispatch({
      type: "violation",
      id,
      patch: (x) => ({ ...x, supervisorId, status: x.status === "open" ? "investigating" : x.status }),
      entry: { by: me, action: "Violation assigned", entity: id, after: name },
    });
  }, [me]);

  const addCaseNote = useCallback<Api["addCaseNote"]>((id, text) => {
    dispatch({
      type: "violation",
      id,
      patch: (x) => ({ ...x, notes: [...x.notes, { id: `cn-${(counter += 1)}`, by: me, at: stamp(), text }] }),
      entry: { by: me, action: "Explanation recorded", entity: id, reason: text },
    });
  }, [me]);

  const saveConfig = useCallback<Api["saveConfig"]>((config, s) => {
    dispatch({ type: "config", config, entry: { by: me, action: "Policy changed", entity: s.entity, before: s.before, after: s.after, reason: s.reason } });
  }, [me]);

  const evals = useMemo(
    () =>
      Object.fromEntries(
        RIDERS.map((r) => {
          const pol = policyFor(r, state.config.policies);
          // Only confirmed critical cases count against the bonus, so confirming or clearing a case moves the numbers.
          const confirmedCritical = state.violations.filter((v) => v.riderId === r.id && v.status === "confirmed" && v.severity === "critical").length;
          return [
            r.id,
            {
              // Mid-cycle, the bonus targets are prorated by the days worked so far ("on pace").
              current: evaluateRider(
                { ...pol, eligibility: { ...pol.eligibility, minVerifiedTasks: Math.round((pol.eligibility.minVerifiedTasks * r.workingDays) / 6), minWorkingDays: Math.min(pol.eligibility.minWorkingDays, r.workingDays) } },
                r.current,
                { workingDays: r.workingDays, confirmedCritical },
              ),
              previous: evaluateRider(pol, r.previous, { workingDays: 6, confirmedCritical: r.confirmedCritical }),
            },
          ];
        }),
      ),
    [state.config.policies, state.violations],
  );

  const value = useMemo<Api>(() => ({
    ...state, riders: RIDERS, evals, me, canApprove, supervisors: SUPERVISORS, now: SAMPLE_NOW, approvalBlock, moveStatement, moveMany, adjust,
    setCaseStatus, assignCase, addCaseNote, saveConfig,
    riderName: (id) => RIDERS.find((r) => r.id === id)?.name ?? id,
  }), [state, evals, me, canApprove, approvalBlock, moveStatement, moveMany, adjust, setCaseStatus, assignCase, addCaseNote, saveConfig]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
};

export const useCommission = (): Api => {
  const v = useContext(Ctx);
  if (!v) throw new Error("useCommission must be used inside CommissionProvider");
  return v;
};
