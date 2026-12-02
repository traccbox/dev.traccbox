import React, { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { corridorPolygon } from "@/api/commission/geo";
import type { Violation } from "@/api/commission/types";

interface Props {
  violation: Pick<Violation, "planned" | "actual" | "offRoute" | "where" | "kind">;
  corridorMeters: number;
  height?: number;
}

const dot = (label: string, bg: string) =>
  L.divIcon({
    className: "",
    html: `<div style="width:22px;height:22px;border-radius:11px;background:${bg};color:#fff;font:600 11px Inter,sans-serif;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.35)">${label}</div>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  });

/** The approved corridor, the route that was planned, and the path actually driven. */
export default function RouteCaseMap({ violation, corridorMeters, height = 300 }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!ref.current || mapRef.current) return;
    const map = L.map(ref.current, { zoomControl: true, scrollWheelZoom: false });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap", maxZoom: 19 }).addTo(map);
    mapRef.current = map;
    layerRef.current = L.layerGroup().addTo(map);
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();
    const { planned, actual, offRoute, where, kind } = violation;

    L.polygon(corridorPolygon(planned, corridorMeters), { stroke: false, fillColor: "#00b894", fillOpacity: 0.16 }).addTo(layer);
    L.polyline(planned, { color: "#0f766e", weight: 2, dashArray: "6 6", opacity: 0.9 }).addTo(layer);

    const [from, to] = offRoute;
    const hasPath = to > from;
    if (hasPath) {
      L.polyline(actual.slice(0, from + 1), { color: "#1e293b", weight: 4 }).addTo(layer);
      L.polyline(actual.slice(from, to + 1), { color: "#dc2626", weight: 5 }).addTo(layer);
      L.polyline(actual.slice(to), { color: kind === "route_deviation" ? "#1e293b" : "#dc2626", weight: 4, dashArray: kind === "route_deviation" ? undefined : "2 8" }).addTo(layer);
    } else {
      L.polyline(actual, { color: "#1e293b", weight: 4 }).addTo(layer);
    }
    L.marker(planned[0], { icon: dot("A", "#475569") }).addTo(layer).bindTooltip("Start");
    L.marker(planned[planned.length - 1], { icon: dot("B", "#0f766e") }).addTo(layer).bindTooltip("Approved destination");
    L.circleMarker(where, { radius: 9, color: "#fff", weight: 3, fillColor: "#dc2626", fillOpacity: 1 }).addTo(layer).bindTooltip("Where it was detected", { permanent: false });

    const bounds = L.latLngBounds([...planned, ...actual]);
    map.invalidateSize();
    map.fitBounds(bounds, { padding: [28, 28], animate: false });
    // The container may still be settling into its final size.
    const settle = setTimeout(() => {
      if (mapRef.current === map) {
        map.invalidateSize();
        map.fitBounds(bounds, { padding: [28, 28], animate: false });
      }
    }, 200);
    return () => clearTimeout(settle);
  }, [violation, corridorMeters]);

  return (
    <div>
      <div ref={ref} style={{ height }} className="overflow-hidden rounded-xl border border-gray-200" role="img" aria-label="Map of the approved route and the route driven" />
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-gray-600">
        <li className="inline-flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-sm" style={{ background: "rgba(0,184,148,.3)" }} />Approved corridor ({corridorMeters} m)</li>
        <li className="inline-flex items-center gap-1.5"><span className="h-0 w-4 border-t-2 border-dashed border-teal-700" />Planned route</li>
        <li className="inline-flex items-center gap-1.5"><span className="h-1 w-4 rounded bg-slate-800" />Driven</li>
        <li className="inline-flex items-center gap-1.5"><span className="h-1 w-4 rounded bg-red-600" />Outside the corridor</li>
      </ul>
    </div>
  );
}
