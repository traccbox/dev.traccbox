import React, { useEffect, useRef } from "react";
import { BoundaryShape } from "./types";
import { WorkAreaBoundary } from "@/api/geoFencing/typesGeoFencing";
import { fitTo, hoverLabel, LAGOS, LatLng, toLatLng, useGoogleMap } from "@/components/maps/google";
import MapFrame from "@/components/maps/MapFrame";

/** Minimal shape the map needs — works for both list items and drafts. */
export interface MapArea {
  id: string;
  name: string;
  type?: string;
  boundary?: WorkAreaBoundary | null;
  locations?: { name: string; boundary?: WorkAreaBoundary | null }[];
}

const TYPE_COLOR: Record<string, string> = {
  office: "#1658E5",
  branch: "#1658E5",
  sales_territory: "#8B5CF6",
  warehouse: "#F59E0B",
  service_zone: "#10B981",
  delivery_zone: "#EC4899",
  client_location: "#06B6D4",
  construction_site: "#EF4444",
  market: "#14B8A6",
  custom: "#6366F1",
};

interface Props {
  areas: MapArea[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  height?: string | number;
  satellite?: boolean;

  interactiveDraw?: {
    shape: BoundaryShape | null;
    onChange: (shape: BoundaryShape) => void;
    mode: "circle" | "polygon";
    radius?: number;
  };

  centerOverride?: [number, number];
  zoomOverride?: number;
}

export default function WorkAreaMap({
  areas,
  selectedId,
  onSelect,
  height = 500,
  satellite = false,
  interactiveDraw,
  centerOverride,
  zoomOverride,
}: Props) {
  const { ref, map, error } = useGoogleMap({
    center: toLatLng(centerOverride || LAGOS),
    zoom: zoomOverride || 13,
  });
  const drawShapeRef = useRef<google.maps.Circle | google.maps.Polygon | google.maps.Polyline | null>(null);
  const polyPointsRef = useRef<LatLng[]>([]);

  // The latest drawing settings, so click listeners don't need re-registering every render.
  const interactiveDrawRef = useRef(interactiveDraw);
  useEffect(() => {
    interactiveDrawRef.current = interactiveDraw;
  }, [interactiveDraw]);

  // One handler for clicks on the map and on shapes already drawn there.
  const drawAtRef = useRef((event: google.maps.MapMouseEvent) => {
    const draw = interactiveDrawRef.current;
    if (!draw || !event.latLng) return;
    const point: LatLng = [event.latLng.lat(), event.latLng.lng()];
    if (draw.mode === "circle") {
      draw.onChange({ kind: "circle", center: point, radius: draw.radius || 200 });
      return;
    }
    polyPointsRef.current = [...polyPointsRef.current, point];
    draw.onChange({ kind: "polygon", points: [...polyPointsRef.current] });
  });

  useEffect(() => {
    map?.setMapTypeId(satellite ? "hybrid" : "roadmap");
  }, [map, satellite]);

  /** Saved work areas */
  useEffect(() => {
    if (!map) return;
    const cleanups: (() => void)[] = [];

    const add = (shape: google.maps.Circle | google.maps.Polygon, label: string, id: string) => {
      const click = shape.addListener("click", (e: google.maps.MapMouseEvent) => {
        onSelect?.(id);
        drawAtRef.current(e);
      });
      const unhover = hoverLabel(map, shape, label);
      cleanups.push(() => {
        unhover();
        click.remove();
        shape.setMap(null);
      });
    };

    areas.forEach((area) => {
      const color = TYPE_COLOR[area.type ?? ""] || "#1658E5";
      const isSelected = area.id === selectedId;
      const style = {
        map,
        strokeColor: color,
        strokeWeight: isSelected ? 3 : 1.5,
        fillColor: color,
        fillOpacity: isSelected ? 0.35 : 0.15,
      };

      // An area can contain multiple locations.
      const shapes: { label: string; boundary: BoundaryShape }[] = area.locations?.length
        ? area.locations
            .filter((location) => location.boundary)
            .map((location) => ({
              label: `${area.name} — ${location.name}`,
              boundary: location.boundary as WorkAreaBoundary,
            }))
        : area.boundary
          ? [{ label: area.name, boundary: area.boundary }]
          : [];

      shapes.forEach(({ label, boundary }) => {
        if (boundary.kind === "circle") {
          add(new google.maps.Circle({ ...style, center: toLatLng(boundary.center), radius: boundary.radius }), label, area.id);
        }
        if (boundary.kind === "polygon" && boundary.points?.length) {
          add(new google.maps.Polygon({ ...style, paths: boundary.points.map(toLatLng) }), label, area.id);
        }
        if (boundary.kind === "multipolygon" && boundary.rings?.length) {
          boundary.rings.forEach((ring, ringIdx) => {
            if (!ring || ring.length < 3) return;
            add(new google.maps.Polygon({ ...style, paths: ring.map(toLatLng) }), ringIdx === 0 ? label : `${label} (part ${ringIdx + 1})`, area.id);
          });
        }
      });
    });

    return () => cleanups.forEach((fn) => fn());
  }, [map, areas, selectedId, onSelect]);

  /** Bring the selected area into view */
  useEffect(() => {
    if (!map || !selectedId) return;
    const selected = areas.find((area) => area.id === selectedId);
    if (!selected) return;

    const boundaries = selected.locations?.length
      ? selected.locations.map((location) => location.boundary).filter((b): b is WorkAreaBoundary => !!b)
      : selected.boundary
        ? [selected.boundary]
        : [];

    const points: LatLng[] = [];
    boundaries.forEach((boundary) => {
      if (boundary.kind === "circle") {
        const [lat, lng] = boundary.center;
        const latOffset = boundary.radius / 111111;
        const lngOffset = boundary.radius / (111111 * Math.cos((lat * Math.PI) / 180));
        points.push([lat - latOffset, lng - lngOffset], [lat + latOffset, lng + lngOffset]);
      }
      if (boundary.kind === "polygon" && boundary.points?.length) points.push(...boundary.points);
      if (boundary.kind === "multipolygon" && boundary.rings?.length) boundary.rings.forEach((ring) => points.push(...ring));
    });

    fitTo(map, points, 40, 16);
  }, [map, areas, selectedId]);

  /** Clicks on the map while drawing */
  useEffect(() => {
    if (!map) return;
    const click = map.addListener("click", (e: google.maps.MapMouseEvent) => drawAtRef.current(e));
    return () => click.remove();
  }, [map]);

  // Reset polygon points when switching mode
  useEffect(() => {
    polyPointsRef.current = [];
  }, [interactiveDraw?.mode]);

  /** The shape being drawn */
  useEffect(() => {
    drawShapeRef.current?.setMap(null);
    drawShapeRef.current = null;

    const shape = interactiveDraw?.shape;
    if (!map || !shape) return;

    // Not clickable, so the next point can be placed on top of it.
    const style = { map, strokeColor: "#1658E5", strokeWeight: 3, fillColor: "#1658E5", fillOpacity: 0.25, clickable: false };
    if (shape.kind === "circle") {
      drawShapeRef.current = new google.maps.Circle({ ...style, center: toLatLng(shape.center), radius: shape.radius });
    } else if (shape.kind === "polygon" && shape.points?.length) {
      // With one or two points there is no area yet, so show them as a line with dots.
      drawShapeRef.current =
        shape.points.length < 3
          ? new google.maps.Polyline({
              map,
              path: shape.points.map(toLatLng),
              strokeColor: "#1658E5",
              strokeWeight: 3,
              clickable: false,
              icons: [{ icon: { path: google.maps.SymbolPath.CIRCLE, scale: 4, fillOpacity: 1 }, offset: "0" }, { icon: { path: google.maps.SymbolPath.CIRCLE, scale: 4, fillOpacity: 1 }, offset: "100%" }],
            })
          : new google.maps.Polygon({ ...style, paths: shape.points.map(toLatLng) });
    }

    return () => {
      drawShapeRef.current?.setMap(null);
    };
  }, [map, interactiveDraw?.shape]);

  /** Update map center */
  useEffect(() => {
    if (!map || !centerOverride) return;
    map.setCenter(toLatLng(centerOverride));
    if (zoomOverride) map.setZoom(zoomOverride);
  }, [map, centerOverride, zoomOverride]);

  return <MapFrame ref={ref} error={error} height={height} label="Work areas" />;
}
