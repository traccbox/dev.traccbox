import React, { useMemo, useState } from "react";
import { Lock, Search } from "lucide-react";
import { useCommission } from "./store";
import { Empty, Panel, inputCls, selectCls, when } from "./ui";

export default function AuditLog() {
  const { audit } = useCommission();
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("");
  const kinds = useMemo(() => Array.from(new Set(audit.map((a) => a.action.split(" ")[0]))), [audit]);
  const rows = audit.filter((a) => (!kind || a.action.startsWith(kind)) && (!q || `${a.by} ${a.action} ${a.entity} ${a.reason ?? ""}`.toLowerCase().includes(q.toLowerCase())));

  return (
    <div className="space-y-4">
      <Panel bodyClassName="p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by person, item or reason" aria-label="Search the audit log" className={`${inputCls} pl-9`} />
          </div>
          <select aria-label="Type of change" value={kind} onChange={(e) => setKind(e.target.value)} className={selectCls}>
            <option value="">All changes</option>
            {kinds.map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
        </div>
        <p className="mt-2 flex items-center gap-1.5 text-xs text-gray-500"><Lock className="h-3 w-3" /> Entries can't be edited or deleted. Each one records who, when, what changed and why.</p>
      </Panel>
      <Panel bodyClassName="p-0">
        {rows.length === 0 ? <Empty title="Nothing matches" hint="Clear the search or pick all changes." /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-gray-100 text-xs text-gray-500"><tr><th className="px-4 py-2.5 font-medium">When</th><th className="px-2 py-2.5 font-medium">Who</th><th className="px-2 py-2.5 font-medium">What</th><th className="px-2 py-2.5 font-medium">Change</th><th className="px-2 py-2.5 font-medium">Reason</th></tr></thead>
              <tbody className="divide-y divide-gray-50">
                {rows.map((a) => (
                  <tr key={a.id} className="align-top">
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-gray-500">{when(a.at)}</td>
                    <td className="px-2 py-3 text-gray-800">{a.by}</td>
                    <td className="px-2 py-3"><span className="font-medium text-gray-900">{a.action}</span><span className="block text-xs text-gray-500">{a.entity}</span></td>
                    <td className="px-2 py-3 text-xs text-gray-700">{a.before || a.after ? <><span className="text-gray-400 line-through">{a.before}</span>{a.before && a.after && " → "}<span className="font-medium">{a.after}</span></> : "—"}</td>
                    <td className="max-w-[280px] px-2 py-3 text-xs text-gray-600">{a.reason ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
