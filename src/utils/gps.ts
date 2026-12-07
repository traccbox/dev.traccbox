/** The performance API sends `gps` as an object; older records may be plain text. */
export function gpsText(gps: unknown): string | null {
  if (!gps) return null;
  if (typeof gps === "string") return gps;
  const { address, lat, lng } = gps as { address?: unknown; lat?: unknown; lng?: unknown };
  if (typeof address === "string" && address.trim()) return address;
  return typeof lat === "number" && typeof lng === "number" ? `${lat.toFixed(6)}, ${lng.toFixed(6)}` : null;
}
