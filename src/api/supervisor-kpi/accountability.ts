/**
 * Who did the work, who submitted it and who approved it, and how it was checked.
 * "Claimed done" and "verified done" are different things: only an approval makes a task completed.
 */
import type { CompletionMode, OperationalTask, SiteCheck, VerificationLevel } from "./types";

export const VERIFICATION: Record<VerificationLevel, { label: string; short: string; description: string }> = {
  automatic: {
    label: "Automatic check",
    short: "Automatic",
    description: "Approved by the system when the location, time and evidence pass the checks.",
  },
  remote: {
    label: "Supervisor review",
    short: "Remote",
    description: "A supervisor looks at the submitted evidence and approves or sends it back.",
  },
  physical: {
    label: "Site inspection",
    short: "Physical",
    description: "Someone visits the location to inspect the work. For critical, sensitive or high-value jobs.",
  },
};

export const COMPLETION_MODE: Record<CompletionMode, { label: string; help: string }> = {
  self: { label: "Done and submitted by the worker", help: "" },
  on_behalf: {
    label: "Done by the worker, submitted by the supervisor",
    help: "The worker did the job but could not submit it, for example a damaged phone or no network.",
  },
  supervisor_did: {
    label: "Done by the supervisor",
    help: "The worker was unavailable, so the supervisor did the job. It counts as the supervisor's work, not the worker's.",
  },
};

export const defaultVerification = (t: { requiresReview: boolean }): VerificationLevel =>
  t.requiresReview ? "remote" : "automatic";

export const verificationOf = (t: Pick<OperationalTask, "verification" | "requiresReview">): VerificationLevel =>
  t.verification ?? defaultVerification(t);

export interface AutoCheck {
  passed: boolean;
  failures: string[];
}

/** The checks an automatic task must pass. Used to decide if it can be approved without a person. */
export function autoCheck(task: OperationalTask): AutoCheck {
  const failures: string[] = [];
  const entries = task.progress;
  if (entries.length === 0) failures.push("No progress with a time and place was recorded.");
  const bad = (s: SiteCheck | undefined) => s === "off_site";
  if (entries.some((e) => bad(e.site))) failures.push("Some updates were sent from outside the work location.");
  if (task.checklist.some((c) => !c.done)) failures.push("The checklist is not finished.");
  if (task.requiresEvidence && !entries.some((e) => e.evidence.length > 0)) failures.push("Evidence is required and none was added.");
  if (task.targetQuantity > 0 && task.submittedOutput < task.targetQuantity) failures.push("Less than the target was reported.");
  return { passed: failures.length === 0, failures };
}

const hash = (s: string): number => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
};

/**
 * Whether a person should visit and inspect this task.
 * Physical-level tasks always need it; others are picked at random so false reports are risky.
 * The pick is based on the task code, so it doesn't change when the screen reloads.
 */
export function inspectionReason(task: Pick<OperationalTask, "id" | "verification" | "requiresReview">, randomPercent: number): "physical" | "random" | null {
  if (verificationOf(task) === "physical") return "physical";
  const pct = Math.min(100, Math.max(0, randomPercent));
  return pct > 0 && hash(task.id) % 100 < pct ? "random" : null;
}

export interface Approver {
  id: string;
  name: string;
}

/**
 * Why this person may not approve the task, or null if they may.
 * Nobody approves their own work, and a task the supervisor did always needs someone else.
 */
export function approvalBlocker(task: OperationalTask, approver: Approver, canReviewOwn = false): string | null {
  const c = task.completion;
  if (!c) return null;
  if (c.mode === "supervisor_did" && (approver.id === c.executorId || approver.id === c.submittedById)) {
    return "The supervisor did this task, so a manager or admin has to approve it.";
  }
  if (!canReviewOwn && approver.id === c.submittedById) return "You submitted this, so someone else has to approve it.";
  return null;
}

export interface ExecutorSplit {
  byWorkers: number;
  bySupervisor: number;
  /** Done by a worker but submitted by the supervisor. */
  onBehalf: number;
}

/** Completed or submitted tasks, split by who actually did them. */
export function executorSplit(tasks: OperationalTask[]): ExecutorSplit {
  const s: ExecutorSplit = { byWorkers: 0, bySupervisor: 0, onBehalf: 0 };
  for (const t of tasks) {
    if (!t.completion) continue;
    if (t.completion.mode === "supervisor_did") s.bySupervisor += 1;
    else {
      s.byWorkers += 1;
      if (t.completion.mode === "on_behalf") s.onBehalf += 1;
    }
  }
  return s;
}

/** A worker is only credited for tasks they did; tasks the supervisor did are not theirs. */
export const creditedTo = (workerId: string, t: OperationalTask): boolean =>
  t.status !== "cancelled" && t.workerIds.includes(workerId) && t.completion?.mode !== "supervisor_did";
