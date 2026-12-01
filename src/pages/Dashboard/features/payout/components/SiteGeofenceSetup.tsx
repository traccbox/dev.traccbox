import React, { useMemo, useState } from "react";
import {
  Building2,
  MapPin,
  Compass,
  Plus,
  Users,
  ShieldCheck,
  Layers,
  Search,
} from "lucide-react";
import { useAllWorkers, useInfiniteSites } from "@/api/payout/hooks";
import { describeSite, siteLocations } from "@/api/payout/geo";
import { errorMessage, workerSiteId } from "@/api/payout/utils";
import StatusBadge from "./StatusBadge";
import CreateSiteModal from "./CreateSiteModal";
import WorkAreaMap from "../../work-areas/WorkAreaMap";

export default function SiteGeofenceSetup() {
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [selectedSiteId, setSelectedSiteId] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const sitesQuery = useInfiniteSites(search.trim());
  const { isLoading } = sitesQuery;
  const workersQuery = useAllWorkers();
  const workers = workersQuery.data || [];

  const sites = useMemo(
    () => sitesQuery.data?.pages.flatMap((page) => page.data) || [],
    [sitesQuery.data],
  );

  const selectedSite = sites.find((s) => s.id === selectedSiteId) || sites[0];
  const selectedLocations = siteLocations(selectedSite);

  const mapAreas = useMemo(
    () => sites.map((s) => ({
      id: s.id,
      name: s.name,
      type: "construction_site",
      locations: siteLocations(s),
    })),
    [sites],
  );

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-slate-200/80 p-5 rounded-2xl shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <Building2 className="w-5 h-5 text-blue-600" />
            <h2 className="text-lg font-bold text-slate-900">Construction Sites & Geofences</h2>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Register sites and review the boundaries used to verify clock events.
          </p>
        </div>

        <button
          onClick={() => setCreateModalOpen(true)}
          className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Add Construction Site</span>
        </button>
      </div>

      {/* Grid Dashboard: Left Site List, Right Map Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Sites List */}
        <div className="lg:col-span-1 space-y-4">
          <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between border-b pb-3 border-slate-100">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-blue-600" />
                Work Sites ({sites.length}{sitesQuery.hasNextPage ? "+" : ""})
              </span>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                aria-label="Search sites"
                placeholder="Search sites..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-2 bg-slate-50 border rounded-xl text-xs text-slate-900 outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {isLoading ? (
              <div className="p-8 text-center text-xs text-slate-400">Loading sites...</div>
            ) : sitesQuery.isError && !sites.length ? (
              <div className="p-8 text-center text-xs text-red-600">
                {errorMessage(sitesQuery.error, "Could not load sites.")}
              </div>
            ) : sites.length === 0 ? (
              <div className="p-8 text-center text-slate-400 space-y-2 border border-dashed rounded-xl">
                <Building2 className="w-8 h-8 mx-auto text-slate-300" />
                <p className="text-xs font-semibold">{search ? "No sites match your search" : "No sites registered yet"}</p>
                <button
                  onClick={() => setCreateModalOpen(true)}
                  className="px-3 py-1.5 bg-blue-600 text-white text-xs font-bold rounded-lg cursor-pointer"
                >
                  Create Site
                </button>
              </div>
            ) : (
              <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1 hide-scrollbar">
                {sites.map((s) => {
                  const siteWorkers = workers.filter((w) => workerSiteId(w) === s.id);
                  const isSelected = selectedSite?.id === s.id;

                  return (
                    <div
                      key={s.id}
                      onClick={() => setSelectedSiteId(s.id)}
                      className={`p-4 rounded-xl border transition-all cursor-pointer ${
                        isSelected
                          ? "bg-blue-50/80 border-blue-300 ring-2 ring-blue-500/20 shadow-sm"
                          : "bg-white border-slate-200 hover:border-slate-300"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="font-bold text-slate-900 text-sm">{s.name}</h4>
                          {s.project && (
                            <p className="text-[11px] text-slate-500 font-medium">{s.project}</p>
                          )}
                        </div>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                          {describeSite(s)}
                        </span>
                      </div>

                      {s.address && (
                        <p className="text-[10px] text-slate-500 mt-2 truncate flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-slate-400 flex-shrink-0" />
                          <span className="truncate">{s.address}</span>
                        </p>
                      )}

                      <div className="mt-3 pt-2.5 border-t border-slate-150/60 flex items-center justify-between text-[10px] text-slate-500 font-mono">
                        <StatusBadge status={s.status} />
                        <span className="flex items-center gap-1 font-sans font-bold text-slate-700">
                          <Users className="w-3 h-3 text-slate-400" />
                          {workersQuery.isSuccess ? siteWorkers.length : "—"} Workers
                        </span>
                      </div>
                    </div>
                  );
                })}
                {sitesQuery.hasNextPage && (
                  <button
                    type="button"
                    disabled={sitesQuery.isFetchingNextPage}
                    onClick={() => void sitesQuery.fetchNextPage()}
                    className="w-full py-2 text-xs font-bold text-blue-600 border border-dashed border-blue-200 rounded-xl cursor-pointer"
                  >
                    {sitesQuery.isFetchingNextPage ? "Loading..." : "Load more sites"}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Map Preview & Details */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b pb-3 border-slate-100">
              <div className="flex items-center gap-2">
                <Compass className="w-4 h-4 text-blue-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Interactive Geofence Map: {selectedSite?.name || "Site Map"}
                </h3>
              </div>
              {selectedSite && !selectedLocations.length && (
                <span className="text-xs font-bold text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
                  No boundary data
                </span>
              )}
            </div>

            <div className="rounded-xl overflow-hidden border border-slate-200 shadow-inner">
              <WorkAreaMap
                areas={mapAreas}
                selectedId={selectedSite?.id}
                onSelect={(id) => setSelectedSiteId(id)}
                height={380}
              />
            </div>

            {selectedLocations.length > 0 && (
              <ul className="space-y-2">
                {selectedLocations.map(({ name, boundary }, index) => (
                  <li key={`${name}-${index}`} className="flex flex-wrap items-center justify-between gap-2 p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs">
                    <span className="font-bold text-slate-900">{name}</span>
                    <span className="text-slate-600">
                      {boundary.kind === "circle"
                        ? `${boundary.center[0]}, ${boundary.center[1]} · ${boundary.radius} m radius`
                        : boundary.kind === "polygon"
                        ? `Polygon · ${boundary.points.length} points`
                        : `${boundary.rings.length} areas`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      <CreateSiteModal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
      />
    </div>
  );
}
