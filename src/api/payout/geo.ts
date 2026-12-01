import type { WorkAreaBoundary } from "@/api/geoFencing/typesGeoFencing";
import type { PayoutSite } from "./types";

/*
 * Client-side geofence preview. The server decides whether a clock event is
 * accepted; these helpers only tell the user what to expect beforehand.
 * Coordinates are [latitude, longitude].
 */

export function distanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const r = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return Math.round(r * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export interface SiteLocation {
  name: string;
  boundary: WorkAreaBoundary;
}

const isUsable = (b: any): b is WorkAreaBoundary =>
  (b?.kind === "circle" && b.center?.length === 2 && b.radius > 0) ||
  (b?.kind === "polygon" && b.points?.length >= 3) ||
  (b?.kind === "multipolygon" && b.rings?.length > 0);

/** Every boundary the server returned for a site. Empty when it returned none. */
export function siteLocations(site?: PayoutSite): SiteLocation[] {
  if (!site) return [];
  const fromLocations = (site.locations || [])
    .filter((location) => isUsable(location.boundary))
    .map((location) => ({
      name: location.name || site.name,
      boundary: location.boundary as WorkAreaBoundary,
    }));
  if (fromLocations.length) return fromLocations;
  const { latitude, longitude, geofence_radius } = site;
  if (latitude == null || longitude == null || !geofence_radius) return [];
  return [
    {
      name: site.name,
      boundary: {
        kind: "circle",
        center: [latitude, longitude],
        radius: geofence_radius,
      },
    },
  ];
}

export function describeSite(site?: PayoutSite): string {
  const locations = siteLocations(site);
  if (!locations.length) return "No boundary data";
  if (locations.length > 1) return `${locations.length} locations`;
  const { boundary } = locations[0];
  if (boundary.kind === "circle") return `${boundary.radius} m radius`;
  return boundary.kind === "polygon" ? "Polygon boundary" : "Multi-part boundary";
}

function inRing(lat: number, lng: number, ring: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [latI, lngI] = ring[i];
    const [latJ, lngJ] = ring[j];
    if (
      latI > lat !== latJ > lat &&
      lng < ((lngJ - lngI) * (lat - latI)) / (latJ - latI) + lngI
    ) {
      inside = !inside;
    }
  }
  return inside;
}

export interface GeofencePreview {
  inside: boolean;
  /** Distance to the nearest circle centre, when the site has circles. */
  distanceToCenter?: number;
}

/** `null` means there is not enough boundary data to tell. */
export function previewGeofence(
  site: PayoutSite | undefined,
  latitude: number,
  longitude: number,
): GeofencePreview | null {
  const locations = siteLocations(site);
  if (!locations.length) return null;
  let inside = false;
  let distanceToCenter: number | undefined;
  for (const { boundary } of locations) {
    if (boundary.kind === "circle") {
      const distance = distanceMeters(latitude, longitude, ...boundary.center);
      distanceToCenter = Math.min(distance, distanceToCenter ?? distance);
      inside ||= distance <= boundary.radius;
    } else if (boundary.kind === "polygon") {
      inside ||= inRing(latitude, longitude, boundary.points);
    } else {
      inside ||= boundary.rings.some((ring) => inRing(latitude, longitude, ring));
    }
  }
  return { inside, distanceToCenter };
}
