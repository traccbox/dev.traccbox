import type { SiteCheck, WorkLocation } from "./types";

/** Default geofence when a location has none. */
export const DEFAULT_RADIUS_M = 150;

/** Inside the radius is on site; up to twice the radius is "near"; further is off site. */
export function siteCheck(distanceM: number | undefined, location?: Pick<WorkLocation, "geofenceRadius">): SiteCheck {
  if (distanceM === undefined) return "unknown";
  const r = location?.geofenceRadius || DEFAULT_RADIUS_M;
  if (distanceM <= r) return "on_site";
  return distanceM <= r * 2 ? "near_site" : "off_site";
}

export const SITE_LABEL: Record<SiteCheck, string> = {
  on_site: "On site",
  near_site: "Near site",
  off_site: "Off site",
  unknown: "Location not checked",
};
