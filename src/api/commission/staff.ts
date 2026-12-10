/**
 * Riders are sales reps. This file turns the team list into "who can be a
 * rider": only staff whose role is Sales Rep, never HR, finance or others.
 */

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string; // the role name as the team list gives it
}

/** "Sales Rep", "sales rep", "Sales_Rep", "sales-rep" and "Sales" all count. */
export const isSalesRep = (role?: string | null) => /^sales([\s_-]*(rep(resentative)?|person|agent|executive))?$/i.test((role ?? "").trim());

const text = (v: unknown) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");

type Raw = Record<string, unknown>;
const asRaw = (v: unknown): Raw => (v && typeof v === "object" ? (v as Raw) : {});

/** A role can arrive as a string, an object with a name, or a list of either. */
const roleName = (v: unknown): string => {
  if (Array.isArray(v)) return roleName(v[0]);
  if (typeof v === "string") return v;
  return text(asRaw(v).name);
};

/** Reads a staff record from the team API, whichever field names it uses. */
export function toTeamMember(input: unknown): TeamMember | null {
  const raw = asRaw(input);
  const id = text(raw.id ?? raw.staff_id ?? raw._id);
  if (!id) return null;
  const name = text(raw.full_name) || [text(raw.first_name), text(raw.last_name)].filter(Boolean).join(" ") || text(raw.name) || text(raw.email);
  return { id, name, email: text(raw.email), phone: text(raw.phone ?? raw.phone_number), role: roleName(raw.role ?? raw.role_name ?? raw.roles) };
}

export const staffListFrom = (response: unknown): unknown[] => {
  if (Array.isArray(response)) return response;
  const r = asRaw(response);
  for (const k of ["data", "staffs", "all_staffs"]) if (Array.isArray(r[k])) return r[k] as unknown[];
  return [];
};
