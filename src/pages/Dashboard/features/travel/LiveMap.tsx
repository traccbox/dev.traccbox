import React, { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { LivePosition } from "@/api/travels/types";
import { escapeHtml } from "@/utils/safe";

const marker = (name: string) =>
  L.divIcon({
    className: "",
    html: `<div style="display:flex;align-items:center;gap:4px;background:#1658E5;color:#fff;font-size:11px;font-weight:600;padding:4px 8px;border-radius:9999px;box-shadow:0 3px 10px rgba(0,0,0,.3);white-space:nowrap;border:2px solid #fff">${escapeHtml(name)}</div>`,
    iconSize: [1, 1],
  });

/** Where everyone being tracked is right now. */
const LiveMap: React.FC<{ positions: LivePosition[]; onSelect: (p: LivePosition) => void; height?: number }> = ({ positions, onSelect, height = 320 }) => {
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  // Fit the view when the set of people changes, not on every refresh, so panning isn't undone.
  const fittedFor = useRef("");
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;

  useEffect(() => {
    if (!ref.current || mapRef.current) return;
    const map = L.map(ref.current, { scrollWheelZoom: false });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "&copy; OpenStreetMap" }).addTo(map);
    map.setView([0, 0], 2);
    mapRef.current = map;
    layerRef.current = L.layerGroup().addTo(map);
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(ref.current);
    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();
    positions.forEach((p) => {
      L.marker([p.lat, p.lng], { icon: marker(p.employee) })
        .on("click", () => selectRef.current(p))
        .addTo(layer);
    });
    const key = positions.map((p) => p.employee_id).sort().join(",");
    if (positions.length && key !== fittedFor.current) {
      fittedFor.current = key;
      map.fitBounds(L.latLngBounds(positions.map((p) => [p.lat, p.lng] as [number, number])).pad(0.3), { animate: false, maxZoom: 15 });
    }
  }, [positions]);

  return <div ref={ref} style={{ height }} className="relative z-0 w-full overflow-hidden rounded-xl" />;
};

export default LiveMap;
