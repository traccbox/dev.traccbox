import { useEffect } from "react";
import { fitTo, htmlMarker, hoverLabel, LatLng, toLatLng, useGoogleMap } from "@/components/maps/google";
import MapFrame from "@/components/maps/MapFrame";
import { corridorPolygon } from "@/api/commission/geo";
import type { Violation } from "@/api/commission/types";

interface Props {
  violation: Pick<Violation, "planned" | "actual" | "offRoute" | "where" | "kind">;
  corridorMeters: number;
  height?: number;
}

const dot = (label: string, bg: string) =>
  `<div style="width:22px;height:22px;border-radius:11px;background:${bg};color:#fff;font:600 11px Inter,sans-serif;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.35)">${label}</div>`;

/** A solid line, or a dashed one (Google draws dashes as a repeated symbol). */
function line(map: google.maps.Map, path: LatLng[], color: string, weight: number, dash?: number) {
  return new google.maps.Polyline({
    map,
    path: path.map(toLatLng),
    strokeColor: color,
    strokeWeight: weight,
    strokeOpacity: dash ? 0 : 1,
    icons: dash
      ? [{ icon: { path: "M 0,-1 0,1", strokeOpacity: 1, strokeWeight: weight, scale: 2.5 }, offset: "0", repeat: `${dash}px` }]
      : undefined,
  });
}

/** The approved corridor, the route that was planned, and the path actually driven. */
export default function RouteCaseMap({ violation, corridorMeters, height = 300 }: Props) {
  const { ref, map, error } = useGoogleMap({ scrollwheel: false });

  useEffect(() => {
    if (!map) return;
    const { planned, actual, offRoute, where, kind } = violation;

    const corridor = new google.maps.Polygon({
      map,
      paths: (corridorPolygon(planned, corridorMeters) as LatLng[]).map(toLatLng),
      strokeWeight: 0,
      fillColor: "#00b894",
      fillOpacity: 0.16,
      clickable: false,
    });
    const lines = [line(map, planned, "#0f766e", 2, 12)];

    const [from, to] = offRoute;
    if (to > from) {
      lines.push(line(map, actual.slice(0, from + 1), "#1e293b", 4));
      lines.push(line(map, actual.slice(from, to + 1), "#dc2626", 5));
      lines.push(
        kind === "route_deviation"
          ? line(map, actual.slice(to), "#1e293b", 4)
          : line(map, actual.slice(to), "#dc2626", 4, 10),
      );
    } else {
      lines.push(line(map, actual, "#1e293b", 4));
    }

    const start = htmlMarker(map, planned[0], dot("A", "#475569"), { title: "Start" });
    const end = htmlMarker(map, planned[planned.length - 1], dot("B", "#0f766e"), { title: "Approved destination" });
    const spot = new google.maps.Marker({
      map,
      position: toLatLng(where),
      icon: { path: google.maps.SymbolPath.CIRCLE, scale: 9, strokeColor: "#fff", strokeWeight: 3, fillColor: "#dc2626", fillOpacity: 1 },
    });
    const unhover = hoverLabel(map, spot, "Where it was detected");

    fitTo(map, [...planned, ...actual], 28);

    return () => {
      unhover();
      spot.setMap(null);
      start.remove();
      end.remove();
      corridor.setMap(null);
      lines.forEach((l) => l.setMap(null));
    };
  }, [map, violation, corridorMeters]);

  return (
    <div>
      <MapFrame ref={ref} error={error} height={height} className="border border-gray-200" label="Map of the approved route and the route driven" />
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-gray-600">
        <li className="inline-flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-sm" style={{ background: "rgba(0,184,148,.3)" }} />Approved corridor ({corridorMeters} m)</li>
        <li className="inline-flex items-center gap-1.5"><span className="h-0 w-4 border-t-2 border-dashed border-teal-700" />Planned route</li>
        <li className="inline-flex items-center gap-1.5"><span className="h-1 w-4 rounded bg-slate-800" />Driven</li>
        <li className="inline-flex items-center gap-1.5"><span className="h-1 w-4 rounded bg-red-600" />Outside the corridor</li>
      </ul>
    </div>
  );
}
