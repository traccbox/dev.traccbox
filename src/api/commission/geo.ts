import type { LatLng } from "./types";

const M_PER_DEG = 111320;

/** Moves a point by metres north/east. Fine for the short distances used here. */
export function offsetMeters([lat, lng]: LatLng, north: number, east: number): LatLng {
  return [lat + north / M_PER_DEG, lng + east / (M_PER_DEG * Math.cos((lat * Math.PI) / 180))];
}

/** A polygon around a path, `meters` either side. Used to draw the approved corridor. */
export function corridorPolygon(path: LatLng[], meters: number): LatLng[] {
  if (path.length < 2) return [];
  const side = (sign: 1 | -1) =>
    path.map((p, i) => {
      const a = path[Math.max(0, i - 1)];
      const b = path[Math.min(path.length - 1, i + 1)];
      const dNorth = (b[0] - a[0]) * M_PER_DEG;
      const dEast = (b[1] - a[1]) * M_PER_DEG * Math.cos((p[0] * Math.PI) / 180);
      const len = Math.hypot(dNorth, dEast) || 1;
      // Perpendicular to the direction of travel.
      return offsetMeters(p, (sign * meters * dEast) / len, (-sign * meters * dNorth) / len);
    });
  return [...side(1), ...side(-1).reverse()];
}

/** Subdivides a path so a smooth detour can be drawn along it. */
export function densify(path: LatLng[], perSegment: number): LatLng[] {
  const out: LatLng[] = [];
  for (let i = 0; i < path.length - 1; i += 1) {
    for (let s = 0; s < perSegment; s += 1) {
      const t = s / perSegment;
      out.push([path[i][0] + (path[i + 1][0] - path[i][0]) * t, path[i][1] + (path[i + 1][1] - path[i][1]) * t]);
    }
  }
  out.push(path[path.length - 1]);
  return out;
}
