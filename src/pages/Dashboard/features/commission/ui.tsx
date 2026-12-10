import React, { useEffect } from "react";
import { Link } from "react-router-dom";
import {
  AlertOctagon, AlertTriangle, BadgeCheck, Ban, CheckCircle2, CircleDashed, Clock3, Info,
  RotateCcw, SearchCheck, ShieldAlert, ShieldCheck, Wallet, X,
} from "lucide-react";
import { KPI_META, naira, percent, type KpiLine } from "@/api/commission/calc";
import type { CaseStatus, KpiKey, PaymentStatus, Severity, ViolationKind } from "@/api/commission/types";
import { KPI_KEYS } from "@/api/commission/types";

export const BASE = "/dashboard/commission";

export const inputCls =
  "h-9 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:bg-gray-50 disabled:text-gray-400";
export const selectCls =
  "h-9 rounded-lg border border-gray-200 bg-white px-3 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-100";
export const areaCls =
  "w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-100";
export const btnPrimary =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-gradient-to-b from-[#2a6cf0] to-[#1658E5] px-4 text-sm font-medium text-white shadow-md shadow-blue-600/25 transition-all hover:-translate-y-px hover:shadow-lg hover:shadow-blue-600/30 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none disabled:hover:translate-y-0";
export const btnGhost =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50 hover:shadow disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none";
export const btnDanger =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 text-sm font-medium text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50";

export const Panel: React.FC<{
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}> = ({ title, subtitle, actions, className = "", bodyClassName = "p-4", children }) => (
  <section className={`rounded-2xl border border-gray-100 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.06),0_6px_16px_-4px_rgba(16,24,40,0.10)] ${className}`}>
    {(title || actions) && (
      <header className="flex flex-wrap items-center justify-between gap-2 rounded-t-2xl border-b border-gray-100 bg-gradient-to-r from-blue-50/60 to-white px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-gray-900">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs text-gray-500">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
    )}
    <div className={bodyClassName}>{children}</div>
  </section>
);

export const Empty: React.FC<{ title: string; hint?: string; icon?: React.ReactNode }> = ({ title, hint, icon }) => (
  <div className="flex flex-col items-center gap-1 px-6 py-12 text-center">
    <div className="mb-1 text-gray-300">{icon ?? <SearchCheck className="h-8 w-8" />}</div>
    <p className="text-sm font-medium text-gray-700">{title}</p>
    {hint && <p className="max-w-sm text-xs text-gray-500">{hint}</p>}
  </div>
);

// ─── Pills ──────────────────────────────────────────────────────────────────

const TONES = {
  gray: "bg-gray-100 text-gray-700",
  blue: "bg-blue-50 text-blue-700",
  green: "bg-emerald-50 text-emerald-700",
  amber: "bg-amber-50 text-amber-800",
  red: "bg-red-50 text-red-700",
  purple: "bg-violet-50 text-violet-700",
} as const;
type Tone = keyof typeof TONES;

export const Pill: React.FC<{ tone?: Tone; icon?: React.ReactNode; children: React.ReactNode }> = ({ tone = "gray", icon, children }) => (
  <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ${TONES[tone]}`}>
    {icon}
    {children}
  </span>
);

export const PAYMENT_META: Record<PaymentStatus, { label: string; tone: Tone; icon: React.ReactNode; hint: string }> = {
  accumulating: { label: "Building up", tone: "gray", icon: <CircleDashed className="h-3 w-3" />, hint: "The week is still running, so these amounts can still change." },
  awaiting_verification: { label: "To check", tone: "amber", icon: <Clock3 className="h-3 w-3" />, hint: "The week has closed. A supervisor checks the tasks and route issues first." },
  pending_approval: { label: "To approve", tone: "blue", icon: <SearchCheck className="h-3 w-3" />, hint: "Checked. Waiting for finance to approve the amount." },
  approved: { label: "Ready to pay", tone: "purple", icon: <BadgeCheck className="h-3 w-3" />, hint: "Approved. Pay the person, then mark it as paid and note the reference." },
  paid: { label: "Paid", tone: "green", icon: <CheckCircle2 className="h-3 w-3" />, hint: "Paid. This record is now locked." },
  reversed: { label: "Reversed", tone: "red", icon: <RotateCcw className="h-3 w-3" />, hint: "Paid, then reversed. See the audit trail for why." },
};

export const PaymentPill: React.FC<{ status: PaymentStatus }> = ({ status }) => {
  const m = PAYMENT_META[status];
  return <Pill tone={m.tone} icon={m.icon}>{m.label}</Pill>;
};

export const SEVERITY_META: Record<Severity, { label: string; tone: Tone; icon: React.ReactNode }> = {
  info: { label: "Tracking alert", tone: "gray", icon: <Info className="h-3 w-3" /> },
  warning: { label: "Warning", tone: "amber", icon: <AlertTriangle className="h-3 w-3" /> },
  critical: { label: "Critical", tone: "red", icon: <AlertOctagon className="h-3 w-3" /> },
};
export const SeverityPill: React.FC<{ severity: Severity }> = ({ severity }) => {
  const m = SEVERITY_META[severity];
  return <Pill tone={m.tone} icon={m.icon}>{m.label}</Pill>;
};

export const CASE_META: Record<CaseStatus, { label: string; tone: Tone; open: boolean }> = {
  open: { label: "Open", tone: "red", open: true },
  investigating: { label: "Investigating", tone: "amber", open: true },
  escalated: { label: "Escalated", tone: "purple", open: true },
  exception_approved: { label: "Exception approved", tone: "green", open: false },
  resolved: { label: "Resolved", tone: "gray", open: false },
  confirmed: { label: "Confirmed", tone: "red", open: false },
};
export const CasePill: React.FC<{ status: CaseStatus }> = ({ status }) => <Pill tone={CASE_META[status].tone}>{CASE_META[status].label}</Pill>;

export const VIOLATION_LABEL: Record<ViolationKind, string> = {
  route_deviation: "Route deviation",
  unauthorized_destination: "Unauthorised destination",
  excessive_stop: "Excessive stop",
  task_abandonment: "Task abandoned",
  gps_interruption: "GPS interrupted",
  excessive_duration: "Journey running long",
  suspicious_gps: "Suspicious GPS movement",
};
export const VIOLATION_SYSTEM_ACTION: Record<ViolationKind, string> = {
  route_deviation: "Warning sent to the supervisor",
  unauthorized_destination: "Critical alert raised",
  excessive_stop: "Supervisor notified",
  task_abandonment: "Critical alert raised",
  gps_interruption: "Tracking alert raised",
  excessive_duration: "Delay alert raised",
  suspicious_gps: "Flagged for investigation",
};

// ─── Tiny helpers ───────────────────────────────────────────────────────────

export const initials = (name: string) => name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();

export const Avatar: React.FC<{ name: string; size?: number }> = ({ name, size = 32 }) => {
  const hue = [...name].reduce((s, c) => s + c.charCodeAt(0), 0) % 360;
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white"
      style={{ width: size, height: size, fontSize: size * 0.38, background: `hsl(${hue} 42% 40%)` }}
    >
      {initials(name)}
    </span>
  );
};

export const Money: React.FC<{ value: number; className?: string; signed?: boolean }> = ({ value, className = "", signed }) => (
  <span className={`font-outfit tabular-nums ${className}`}>
    {signed && value > 0 ? "+" : ""}
    {value < 0 ? "−" : ""}
    {naira(Math.abs(value))}
  </span>
);

export const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
export const ago = (iso: string, now: Date) => {
  const m = Math.max(0, Math.round((now.getTime() - new Date(iso).getTime()) / 60000));
  if (m < 60) return `${m} min ago`;
  if (m < 60 * 24) return `${Math.round(m / 60)} h ago`;
  return `${Math.round(m / 1440)} d ago`;
};
export const mmss = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min` : s >= 60 ? `${Math.round(s / 60)} min` : `${s} sec`);

// ─── The commission tape ────────────────────────────────────────────────────

export const KPI_ICON_PATH: Record<KpiKey, string> = {
  assigned: "M9 11l3 3L22 4M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11",
  additional: "M12 5v14M5 12h14",
  route: "M3 17l6-6 4 4 8-8M21 7v5M21 7h-5",
  time: "M12 6v6l4 2M12 22a10 10 0 110-20 10 10 0 010 20z",
};

export const KpiGlyph: React.FC<{ k: KpiKey; size?: number }> = ({ k, size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={KPI_META[k].color} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={KPI_ICON_PATH[k]} />
  </svg>
);

/**
 * Four tracks, one per KPI. A track's width is the most that measure can pay; the fill is
 * how much of it the rider achieved. So one glance shows what matters most and
 * how the rider did on it. A KPI with nothing to measure shows as a dashed track.
 */
export const CommissionTape: React.FC<{ lines: KpiLine[]; size?: "sm" | "md" | "lg"; labels?: boolean }> = ({ lines, size = "md", labels = false }) => {
  const h = { sm: 6, md: 10, lg: 16 }[size];
  return (
    <div className="flex w-full gap-1" role="img" aria-label={lines.map((l) => `${KPI_META[l.key].short} ${percent(l.rate)}`).join(", ")}>
      {lines.map((l) => {
        const na = l.rate === null;
        const grow = Math.max(l.max, na ? l.configured * 0.6 : 0, 1);
        return (
          <div key={l.key} style={{ flexGrow: grow, flexBasis: 0, minWidth: 14 }} title={`${KPI_META[l.key].label}: ${percent(l.rate)}`}>
            <div
              className={`overflow-hidden ${na ? "border border-dashed border-gray-300" : "bg-gray-100"}`}
              style={{ height: h, borderRadius: 4 }}
            >
              {!na && (
                <div
                  className="h-full transition-[width] duration-700 ease-out motion-reduce:transition-none"
                  style={{ width: `${(l.creditedRate * 100).toFixed(1)}%`, background: KPI_META[l.key].color, borderRadius: 4 }}
                />
              )}
            </div>
            {labels && (
              <div className="mt-1.5 text-[11px] leading-tight text-gray-600">
                <div className="flex items-center gap-1"><KpiGlyph k={l.key} size={11} /><span className="truncate">{KPI_META[l.key].short}</span></div>
                <div className="font-outfit text-sm font-semibold tabular-nums text-gray-900">{percent(l.rate)}</div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

export const KpiLegend: React.FC<{ className?: string }> = ({ className = "" }) => (
  <ul className={`flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-gray-600 ${className}`}>
    {KPI_KEYS.map((k) => (
      <li key={k} className="inline-flex items-center gap-1">
        <KpiGlyph k={k} size={12} />
        {KPI_META[k].short}
      </li>
    ))}
    <li className="text-gray-400">Track width = weight · fill = achievement</li>
  </ul>
);

export const scoreBand = (score: number) =>
  score >= 85 ? { label: "Strong", color: "#0f8a4f" } : score >= 65 ? { label: "Steady", color: "#1658E5" } : { label: "Needs help", color: "#b45309" };

export const ScoreRing: React.FC<{ score: number; size?: number; showBand?: boolean }> = ({ score, size = 52, showBand }) => {
  const r = (size - 8) / 2;
  const c = 2 * Math.PI * r;
  const band = scoreBand(score);
  return (
    <span className="inline-flex flex-col items-center gap-0.5" title={`Performance score ${score.toFixed(0)} out of 100`}>
      <span className="relative inline-flex" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#eef0f4" strokeWidth={5} />
          <circle
            cx={size / 2} cy={size / 2} r={r} fill="none" stroke={band.color} strokeWidth={5} strokeLinecap="round"
            strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(100, score) / 100)}
            className="transition-[stroke-dashoffset] duration-700 motion-reduce:transition-none"
          />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center font-outfit text-sm font-semibold tabular-nums text-gray-900">{score.toFixed(0)}</span>
      </span>
      {showBand && <span className="text-[10px] font-medium" style={{ color: band.color }}>{band.label}</span>}
    </span>
  );
};

/** Base, bonus, commission and other earnings as one bar, with the amounts spelled out. */
export const PayBar: React.FC<{ base: number; bonus: number; commission: number; other?: number; pendingBonus?: number; onDark?: boolean }> = ({ base, bonus, commission, other = 0, pendingBonus = 0, onDark }) => {
  const parts = [
    { label: "Base", value: base, color: onDark ? "#bfdbfe" : "#cbd5e1" },
    { label: "Standard bonus", value: bonus, color: onDark ? "#0b2a6b" : "#475569" },
    { label: "Commission", value: commission, color: onDark ? "#ffffff" : "#1658E5" },
    { label: "Other", value: other, color: onDark ? "#93c5fd" : "#94a3b8" },
  ].filter((p) => p.value > 0);
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  return (
    <div>
      <div className="flex h-3 gap-0.5 overflow-hidden rounded-md" role="img" aria-label={parts.map((p) => `${p.label} ${naira(p.value)}`).join(", ")}>
        {parts.map((p) => <div key={p.label} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} className="rounded-[3px]" />)}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600">
        {parts.map((p) => (
          <li key={p.label} className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-sm" style={{ background: p.color }} />
            {p.label} <Money value={p.value} className="font-semibold text-gray-900" />
          </li>
        ))}
        {pendingBonus > 0 && <li className="text-gray-400">Bonus of <Money value={pendingBonus} /> not yet earned</li>}
      </ul>
    </div>
  );
};

// ─── Layout helpers ─────────────────────────────────────────────────────────

/** A slider whose filled part uses the KPI colour, so it reads the same in every browser. */
export const Range: React.FC<{ value: number; onChange: (n: number) => void; color: string; label: string; disabled?: boolean; max?: number }> = ({ value, onChange, color, label, disabled, max = 100 }) => (
  <input
    type="range" min={0} max={max} value={value} disabled={disabled} aria-label={label}
    onChange={(e) => onChange(Number(e.target.value))}
    style={{ "--c": color, background: `linear-gradient(to right, ${color} ${(value / max) * 100}%, #e5e7eb ${(value / max) * 100}%)` } as React.CSSProperties}
    className="h-1.5 w-full cursor-pointer appearance-none rounded-full disabled:opacity-40 [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-[color:var(--c)] [&::-moz-range-thumb]:bg-white [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-[color:var(--c)] [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow"
  />
);

export const Stat: React.FC<{ label: string; value: React.ReactNode; hint?: React.ReactNode; to?: string; tone?: "default" | "bad" | "good" }> = ({ label, value, hint, to, tone = "default" }) => {
  const color = { default: "text-gray-900", bad: "text-red-600", good: "text-emerald-600" }[tone];
  const body = (
    <div className="h-full rounded-2xl border border-gray-100 border-t-4 border-t-[#1658E5] bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.06),0_6px_16px_-4px_rgba(16,24,40,0.10)] transition-all hover:-translate-y-0.5 hover:shadow-xl">
      <div className="text-xs font-medium text-gray-500">{label}</div>
      <div className={`mt-1 font-outfit text-2xl font-semibold tabular-nums ${color}`}>{value}</div>
      {hint && <div className="mt-0.5 text-[11px] text-gray-400">{hint}</div>}
    </div>
  );
  return to ? <Link to={to} className="block h-full">{body}</Link> : body;
};

export const Drawer: React.FC<{ open: boolean; onClose: () => void; title: React.ReactNode; subtitle?: React.ReactNode; width?: string; children: React.ReactNode; footer?: React.ReactNode }> = ({ open, onClose, title, subtitle, width = "max-w-xl", children, footer }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[90] !m-0 flex justify-end bg-gray-900/40">
      <button type="button" aria-label="Close panel" className="absolute inset-0 cursor-default" onClick={onClose} />
      <aside role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : "Details"} className={`relative flex h-full w-full ${width} flex-col bg-white shadow-2xl shadow-gray-900/20`}>
        <header className="flex items-start justify-between gap-3 border-b border-gray-100 px-5 py-4">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold text-gray-900">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-gray-500">{subtitle}</p>}
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700"><X className="h-5 w-5" /></button>
        </header>
        <div className="flex-1 overflow-y-auto">{children}</div>
        {footer && <footer className="border-t border-gray-100 bg-gray-50 px-5 py-3">{footer}</footer>}
      </aside>
    </div>
  );
};

export const WhyBox: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="flex gap-2 rounded-xl border border-blue-100 bg-blue-50/60 px-3 py-2.5 text-xs leading-relaxed text-blue-900">
    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#1658E5]" />
    <div>{children}</div>
  </div>
);

export { AlertOctagon, Ban, ShieldAlert, Wallet };
