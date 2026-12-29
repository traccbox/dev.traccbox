import { useQuery } from "@tanstack/react-query";
import { availableStaff } from "@/api/supervisor-kpi/client";
import { useWorkforce } from "./store";

export interface StaffMember {
  id: string;
  fullName?: string;
  email?: string;
  phoneNumber?: string;
  jobTitle?: string;
  department?: string;
  role?: string;
  status?: string;
}

/**
 * Staff eligible to become supervisors come from the Workforce API.
 */
export function useSupervisorStaff() {
  const { supervisors } = useWorkforce();
  const q = useQuery({ queryKey: ["workforce-supervisor", "available-staff"], queryFn: () => availableStaff() });
  const available = (q.data ?? []) as StaffMember[];
  return { available, added: supervisors, isLoading: q.isLoading, isError: q.isError, refetch: q.refetch };
}
