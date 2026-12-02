import { useMemo } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { useStaffData } from "@/api/settingsApi/hooks/useStaffData";
import { useWorkforce } from "./store";

export interface StaffMember {
  id: string;
  full_name?: string;
  email?: string;
  phone_number?: string;
  job_title?: string;
  department?: string;
  role?: string;
  status?: string;
}

const isSupervisorRole = (role?: string) => (role ?? "").toLowerCase().replace(/[\s_-]+/g, "") === "supervisor";

/**
 * Staff whose role is Supervisor, split into those already added to this
 * workspace and those still free to add. Staff come from the Team API.
 */
export function useSupervisorStaff() {
  const { user, staff } = useAuth();
  const companyId = (staff?.company_id ?? user?.id) as string | undefined;
  const { supervisors } = useWorkforce();
  const q = useStaffData(companyId ?? "");

  const { available, added } = useMemo(() => {
    const all = ((Array.isArray(q.data) ? q.data : []) as StaffMember[]).filter((m) => isSupervisorRole(m.role));
    const taken = new Set(supervisors.map((s) => s.staffId).filter(Boolean));
    return {
      available: all.filter((m) => !taken.has(m.id)),
      added: all.filter((m) => taken.has(m.id)),
    };
  }, [q.data, supervisors]);

  return { available, added, isLoading: q.isLoading, isError: q.isError, refetch: () => (companyId ? q.refetch() : Promise.resolve()) };
}
