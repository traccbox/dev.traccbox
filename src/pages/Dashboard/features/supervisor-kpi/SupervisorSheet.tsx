import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { UserPlus } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { Supervisor } from "@/api/supervisor-kpi/types";
import { useWorkforce } from "./store";
import { useLocationOptions } from "./useWorkAreas";
import { useSupervisorStaff } from "./useSupervisorStaff";
import LocationPicker from "./LocationPicker";
import CreateWorkArea from "./CreateWorkArea";
import {
  BASE,
  Avatar,
  Field,
  areaCls,
  btnGhost,
  btnPrimary,
  inputCls,
  lower,
  useMoney,
  useTerms,
  cap,
} from "./ui";

const blank = {
  staffId: "",
  name: "",
  phone: "",
  email: "",
  employeeCode: "",
  title: "",
  locationIds: [] as string[],
  fixedPay: "",
  maxBonus: "",
  notes: "",
};

/** Where "Add new supervisor" goes: the staff form with the Supervisor role picked, then back here. */
const NEW_STAFF_URL = `/dashboard/settings/roles?role=supervisor&returnTo=${encodeURIComponent(`${BASE}/supervisors?new=1`)}`;

/**
 * Add a supervisor by choosing a staff member who already has the Supervisor role,
 * then set their locations and pay. Editing keeps identity read-only when it comes from staff.
 */
const SupervisorSheet: React.FC<{
  open: boolean;
  onClose: () => void;
  supervisor?: Supervisor;
  onCreated?: (s: Supervisor) => void;
}> = ({ open, onClose, supervisor, onCreated }) => {
  const {
    supervisors,
    addSupervisor,
    updateSupervisor,
    linkLocations,
    config,
  } = useWorkforce();
  const { toLink } = useLocationOptions();
  const staff = useSupervisorStaff();
  const nav = useNavigate();
  // The work-area wizard replaces the panel while open; the form keeps its values.
  const [creating, setCreating] = useState(false);
  const T = useTerms();
  const money = useMoney();
  const [f, setF] = useState(blank);
  const [touched, setTouched] = useState(false);

  const editing = !!supervisor;
  // Identity is read-only when it comes from a staff record.
  const fromStaff = editing ? !!supervisor?.staffId : !!f.staffId;

  useEffect(() => {
    if (!open) return;
    setTouched(false);
    if (!supervisor) staff.refetch();
    setF(
      supervisor
        ? {
            staffId: supervisor.staffId ?? "",
            name: supervisor.name,
            phone: supervisor.phone,
            email: supervisor.email ?? "",
            employeeCode: supervisor.employeeCode ?? "",
            title: supervisor.title ?? "",
            locationIds: supervisor.locationIds,
            fixedPay: String(supervisor.fixedPay),
            maxBonus: String(supervisor.maxBonus),
            notes: supervisor.notes ?? "",
          }
        : blank,
    );
  }, [open, supervisor]); // eslint-disable-line react-hooks/exhaustive-deps

  const set =
    (k: keyof typeof blank) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setF({ ...f, [k]: e.target.value });
  const pick = (id: string) => {
    const m = staff.available.find((x) => x.id === id);
    setF(
      m
        ? {
            ...f,
            staffId: m.id,
            name: m.fullName ?? "",
            phone: m.phoneNumber ?? "",
            email: m.email ?? "",
            title: m.jobTitle ?? "",
          }
        : { ...f, staffId: "", name: "", phone: "", email: "", title: "" },
    );
  };

  const digits = (s: string) => s.replace(/[^\d+]/g, "");
  const phoneTaken =
    !fromStaff &&
    supervisors.some(
      (s) => s.id !== supervisor?.id && digits(s.phone) === digits(f.phone),
    );
  const errors = {
    staff:
      !editing && !f.staffId
        ? `Choose who to add as ${lower(T.supervisor)}`
        : "",
    name: !f.name.trim() ? "Name is required" : "",
    phone:
      !fromStaff && !f.phone.trim()
        ? "Phone is required — it’s their mobile app login"
        : phoneTaken
          ? "Another supervisor already uses this number"
          : "",
    email:
      f.email && !/^\S+@\S+\.\S+$/.test(f.email) ? "Enter a valid email" : "",
    pay:
      Number(f.fixedPay) < 0 || Number(f.maxBonus) < 0
        ? "Pay cannot be negative"
        : "",
  };
  const valid = !Object.values(errors).some(Boolean);

  const submit = async () => {
    setTouched(true);
    if (!valid) return;
    const chosen = staff.available.find((x) => x.id === f.staffId);
    const base = {
      name: f.name.trim(),
      phone: f.phone.trim(),
      email: f.email.trim() || undefined,
      employeeCode: f.employeeCode.trim() || undefined,
      title: f.title.trim() || undefined,
      locationIds: f.locationIds,
      fixedPay: Number(f.fixedPay) || 0,
      maxBonus: Number(f.maxBonus) || 0,
      notes: f.notes.trim() || undefined,
    };
    try {
      await linkLocations(toLink(f.locationIds));
      if (supervisor) {
        updateSupervisor(supervisor.id, base);
        toast.success("Changes saved");
      } else {
        // A staff member who has not signed in yet stays "invited" until they do.
        const pending = ["pending", "invited"].includes(
          String(chosen?.status ?? "").toLowerCase(),
        );
        const created = await addSupervisor({
          ...base,
          staffId: f.staffId,
          status: pending ? "invited" : "active",
        });
        toast.success(`${f.name.trim()} added as ${lower(T.supervisor)}`);
        onCreated?.(created);
      }
      onClose();
    } catch (error: any) {
      toast.error(
        error?.response?.data?.message ??
          `Could not save ${lower(T.supervisor)}`,
      );
    }
  };

  const err = (k: keyof typeof errors) =>
    touched && errors[k] ? (
      <span className="block text-[11px] text-red-600">{errors[k]}</span>
    ) : null;

  return (
    <>
      <Sheet open={open && !creating} onOpenChange={(o) => !o && onClose()}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>
              {editing
                ? `Edit ${lower(T.supervisor)}`
                : `Add ${lower(T.supervisor)}`}
            </SheetTitle>
            <SheetDescription>
              {editing
                ? "Update assigned locations and pay."
                : `Choose someone who already has the Supervisor role, then set where they work and how they are paid.`}
            </SheetDescription>
          </SheetHeader>

          <div className="mt-5 space-y-4">
            {!editing && (
              <div className="space-y-2">
                <Field
                  label={`Choose ${lower(T.supervisor)}`}
                  required
                  hint={
                    staff.isLoading
                      ? "Loading staff…"
                      : staff.isError
                        ? "Could not load staff. Try again in a moment."
                        : `${staff.available.length} with the Supervisor role ${staff.available.length === 1 ? "is" : "are"} not added to this workspace yet.`
                  }
                >
                  <select
                    className={`${inputCls} text-gray-900 [color-scheme:light]`}
                    value={f.staffId}
                    onChange={(e) => pick(e.target.value)}
                    disabled={staff.available.length === 0}
                  >
                    <option
                      value=""
                      style={{ color: "#111827", backgroundColor: "#fff" }}
                    >
                      {staff.available.length === 0
                        ? "Nobody available"
                        : "Select…"}
                    </option>
                    {staff.available.map((m) => (
                      <option
                        key={m.id}
                        value={m.id}
                        style={{ color: "#111827", backgroundColor: "#fff" }}
                      >
                        {m.fullName}
                        {m.jobTitle ? ` — ${m.jobTitle}` : ""}
                      </option>
                    ))}
                  </select>
                  {err("staff")}
                </Field>
                <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-gray-200 px-3 py-2.5">
                  <p className="text-xs text-gray-500">
                    Not in the list? Create them as a staff member with the
                    Supervisor role.
                  </p>
                  <button
                    type="button"
                    className={`${btnGhost} shrink-0 whitespace-nowrap`}
                    onClick={() => nav(NEW_STAFF_URL)}
                  >
                    <UserPlus className="h-4 w-4" /> Add new supervisor
                  </button>
                </div>
              </div>
            )}

            {fromStaff ? (
              <div className="flex items-center gap-3 rounded-xl bg-gray-50 p-3">
                <Avatar name={f.name || "?"} />
                <div className="min-w-0 text-sm">
                  <div className="truncate font-medium text-gray-900">
                    {f.name}
                  </div>
                  <div className="truncate text-xs text-gray-500">
                    {[f.title, f.phone, f.email].filter(Boolean).join(" · ")}
                  </div>
                </div>
                <span className="ml-auto text-[11px] text-gray-400">
                  From Team
                </span>
              </div>
            ) : (
              (editing || f.staffId) && (
                <>
                  <Field label="Full name" required>
                    <input
                      className={inputCls}
                      value={f.name}
                      onChange={set("name")}
                    />
                    {err("name")}
                  </Field>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field
                      label="Phone"
                      required
                      hint="Used to log in on the mobile app"
                    >
                      <input
                        className={inputCls}
                        value={f.phone}
                        onChange={set("phone")}
                        placeholder="+234…"
                      />
                      {err("phone")}
                    </Field>
                    <Field label="Email">
                      <input
                        className={inputCls}
                        value={f.email}
                        onChange={set("email")}
                      />
                      {err("email")}
                    </Field>
                    <Field label="Job title">
                      <input
                        className={inputCls}
                        value={f.title}
                        onChange={set("title")}
                        placeholder={cap(T.supervisor)}
                      />
                    </Field>
                  </div>
                </>
              )
            )}

            {(editing || f.staffId) && (
              <>
                <Field label="Employee code">
                  <input
                    className={inputCls}
                    value={f.employeeCode}
                    onChange={set("employeeCode")}
                  />
                </Field>

                {/* Not a <label>: the picker has several controls of its own. */}
                <div className="space-y-1">
                  <span className="text-xs font-medium text-gray-700">
                    {cap(T.locations)} they oversee
                  </span>
                  <LocationPicker
                    selected={f.locationIds}
                    onChange={(locationIds) => setF({ ...f, locationIds })}
                    onCreate={() => setCreating(true)}
                  />
                  <span className="block text-[11px] text-gray-400">
                    {f.locationIds.length
                      ? `${f.locationIds.length} selected`
                      : `${cap(T.locations)} come from your Work Areas.`}
                  </span>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={`Fixed pay (${config.currency.code}/month)`}>
                    <input
                      type="number"
                      min={0}
                      className={inputCls}
                      value={f.fixedPay}
                      onChange={set("fixedPay")}
                    />
                  </Field>
                  <Field
                    label="Maximum KPI bonus"
                    hint={
                      f.maxBonus
                        ? `Up to ${money(Number(f.maxBonus))} on top`
                        : "Paid according to KPI score"
                    }
                  >
                    <input
                      type="number"
                      min={0}
                      className={inputCls}
                      value={f.maxBonus}
                      onChange={set("maxBonus")}
                    />
                    {err("pay")}
                  </Field>
                </div>
                <Field label="Internal notes">
                  <textarea
                    rows={3}
                    className={areaCls}
                    value={f.notes}
                    onChange={set("notes")}
                  />
                </Field>
              </>
            )}
          </div>

          <div className="mt-6 flex justify-end gap-2">
            <button className={btnGhost} onClick={onClose}>
              Cancel
            </button>
            <button
              className={btnPrimary}
              disabled={!editing && !f.staffId}
              onClick={submit}
            >
              {editing ? "Save changes" : `Add ${lower(T.supervisor)}`}
            </button>
          </div>
        </SheetContent>
      </Sheet>
      {creating && (
        <CreateWorkArea
          onDone={(created) => {
            setF((cur) => ({
              ...cur,
              locationIds: Array.from(
                new Set([...cur.locationIds, ...created.map((c) => c.id)]),
              ),
            }));
            setCreating(false);
          }}
        />
      )}
    </>
  );
};

export default SupervisorSheet;
