import React, { useEffect, useRef } from "react";
import type { LivePosition } from "@/api/travels/types";
import { escapeHtml } from "@/utils/safe";
import { fitTo, htmlMarker, useGoogleMap } from "@/components/maps/google";
import MapFrame from "@/components/maps/MapFrame";

const pill = (name: string) =>
  `<div style="display:flex;align-items:center;gap:4px;background:#1658E5;color:#fff;font-size:11px;font-weight:600;padding:4px 8px;border-radius:9999px;box-shadow:0 3px 10px rgba(0,0,0,.3);white-space:nowrap;border:2px solid #fff">${escapeHtml(name)}</div>`;

/** Where everyone being tracked is right now. */
const LiveMap: React.FC<{ positions: LivePosition[]; onSelect: (p: LivePosition) => void; height?: number }> = ({ positions, onSelect, height = 320 }) => {
  const { ref, map, error } = useGoogleMap({ zoom: 11, scrollwheel: false });
  // Fit the view when the set of people changes, not on every refresh, so panning isn't undone.
  const fittedFor = useRef("");
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;

  useEffect(() => {
    if (!map) return;
    const markers = positions.map((p) =>
      htmlMarker(map, [p.lat, p.lng], pill(p.employee), { onClick: () => selectRef.current(p) }),
    );
    const key = positions.map((p) => p.employee_id).sort().join(",");
    if (positions.length && key !== fittedFor.current) {
      fittedFor.current = key;
      fitTo(map, positions.map((p) => [p.lat, p.lng]), 60, 15);
    }
    return () => markers.forEach((m) => m.remove());
  }, [map, positions]);

  return <MapFrame ref={ref} error={error} height={height} label="Live staff positions" />;
};

export default LiveMap;
