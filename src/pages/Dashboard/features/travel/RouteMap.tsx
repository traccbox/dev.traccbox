import React, { useEffect, useRef } from "react";
import { TripRoutePoint, TripStop } from "@/api/travels/types";
import { escapeHtml } from "@/utils/safe";
import { fitTo, htmlMarker, hoverLabel, useGoogleMap } from "@/components/maps/google";
import MapFrame from "@/components/maps/MapFrame";

interface Props {
  route: TripRoutePoint[];
  /** stop markers from GET /travel/trips/{id}/stops */
  stops?: TripStop[];
  /** index of the playback marker; -1 hides it */
  playbackIndex?: number;
  height?: number;
}

const NO_STOPS: TripStop[] = []; // stable ref so the layer effect doesn't re-run

const pill = (color: string, label: string) =>
  `<div style="background:${color};color:#fff;font-size:10px;font-weight:600;padding:3px 6px;border-radius:9999px;box-shadow:0 2px 6px rgba(0,0,0,.25);white-space:nowrap">${escapeHtml(label)}</div>`;

const RouteMap: React.FC<Props> = ({
  route,
  stops = NO_STOPS,
  playbackIndex = -1,
  height = 380,
}) => {
  const { ref, map, error } = useGoogleMap({ scrollwheel: false });

  useEffect(() => {
    if (!map || !route.length) return;
    const cleanups: (() => void)[] = [];
    const add = (position: [number, number], html: string) => {
      const m = htmlMarker(map, position, html);
      cleanups.push(m.remove);
    };

    const line = new google.maps.Polyline({
      map,
      path: route.map((p) => ({ lat: p.lat, lng: p.lng })),
      strokeColor: "#1658E5",
      strokeWeight: 4,
      strokeOpacity: 0.85,
    });
    cleanups.push(() => line.setMap(null));

    route.forEach((p, i) => {
      if (i === 0) add([p.lat, p.lng], pill("#16A34A", `Start ${p.time}`));
      else if (i === route.length - 1) add([p.lat, p.lng], pill("#E11D48", `End ${p.time}`));
      else {
        const dot = new google.maps.Marker({
          map,
          position: { lat: p.lat, lng: p.lng },
          icon: { path: google.maps.SymbolPath.CIRCLE, scale: 4, strokeColor: "#1658E5", strokeWeight: 2, fillColor: "#fff", fillOpacity: 1 },
        });
        const unhover = hoverLabel(map, dot, `${p.time} • ${p.speed_kmh ?? 0} km/h • ±${Math.round(p.accuracy_m ?? 0)} m`);
        cleanups.push(() => {
          unhover();
          dot.setMap(null);
        });
      }
    });

    stops.forEach((st, i) => {
      const dur = st.duration_minutes != null ? ` • ${Math.round(st.duration_minutes)} min` : "";
      add([st.lat, st.lng], pill("#F59E0B", `${st.label || `Stop ${i + 1}`}${dur}`));
    });

    fitTo(map, route.map((p) => [p.lat, p.lng]));
    return () => cleanups.forEach((fn) => fn());
  }, [map, route, stops]);

  useEffect(() => {
    const p = route[playbackIndex];
    if (!map || playbackIndex < 0 || !p) return;
    const m = htmlMarker(map, [p.lat, p.lng], pill("#111827", `🚗 ${p.time}`));
    map.panTo({ lat: p.lat, lng: p.lng });
    return m.remove;
  }, [map, playbackIndex, route]);

  return <MapFrame ref={ref} error={error} height={height} label="Trip route" />;
};

export default RouteMap;
