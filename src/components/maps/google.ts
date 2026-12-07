/**
 * Shared Google Maps setup for every map on the dashboard.
 * The key comes from VITE_GOOGLE_MAPS_API_KEY (.env on your computer, the project settings
 * on the host). It must be a browser key restricted to our websites.
 */
import { useEffect, useRef, useState } from "react";
import { importLibrary, setOptions } from "@googlemaps/js-api-loader";

export type LatLng = [number, number];

export const LAGOS: LatLng = [6.5244, 3.3792];

export const toLatLng = ([lat, lng]: LatLng) => ({ lat, lng });

const KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

let loading: Promise<unknown> | null = null;
let rejected = false;
const rejectionListeners = new Set<() => void>();

export function loadGoogleMaps(): Promise<unknown> {
  if (!KEY) return Promise.reject(new Error("Google Maps key is not set"));
  if (!loading) {
    // Google calls this when the key is refused (wrong website, API off, no billing).
    (window as unknown as { gm_authFailure: () => void }).gm_authFailure = () => {
      rejected = true;
      rejectionListeners.forEach((fn) => fn());
    };
    setOptions({ key: KEY, v: "weekly" });
    loading = Promise.all([importLibrary("maps"), importLibrary("geocoding")]).catch((error) => {
      loading = null; // let the next map try again, e.g. after the network returns
      throw error;
    });
  }
  return loading;
}

export const MAP_UNAVAILABLE = {
  key: "The map isn't set up yet: the Google Maps key is missing.",
  refused: "Google refused the map key. Check its website restrictions, enabled APIs and billing.",
  network: "The map couldn't load. Check your internet connection and refresh.",
};

/** Creates one map inside `ref`. `map` is null until Google has loaded. */
export function useGoogleMap(options: google.maps.MapOptions = {}) {
  const ref = useRef<HTMLDivElement>(null);
  const optionsRef = useRef(options);
  const [map, setMap] = useState<google.maps.Map | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    const onRejected = () => setError(MAP_UNAVAILABLE.refused);
    rejectionListeners.add(onRejected);
    if (rejected) onRejected();

    loadGoogleMaps()
      .then(() => {
        const node = ref.current;
        if (!alive || !node) return;
        setMap(
          new google.maps.Map(node, {
            center: toLatLng(LAGOS),
            zoom: 11,
            streetViewControl: false,
            mapTypeControl: false,
            fullscreenControl: true,
            clickableIcons: false,
            ...optionsRef.current,
          }),
        );
      })
      .catch(() => alive && setError(KEY ? MAP_UNAVAILABLE.network : MAP_UNAVAILABLE.key));

    return () => {
      alive = false;
      rejectionListeners.delete(onRejected);
    };
  }, []);

  return { ref, map, error };
}

/** Zoom to show every point, without zooming in closer than `maxZoom`. */
export function fitTo(map: google.maps.Map, points: LatLng[], padding = 48, maxZoom = 17) {
  if (!points.length) return;
  const bounds = new google.maps.LatLngBounds();
  points.forEach((p) => bounds.extend(toLatLng(p)));
  map.fitBounds(bounds, padding);
  google.maps.event.addListenerOnce(map, "idle", () => {
    if ((map.getZoom() ?? 0) > maxZoom) map.setZoom(maxZoom);
  });
}

export interface HtmlMarker {
  setPosition: (p: LatLng) => void;
  remove: () => void;
}

/**
 * A marker drawn with our own HTML (name pills, A/B dots). Escape any server text in `html`.
 * `anchor` says which part of the element sits on the point.
 */
export function htmlMarker(
  map: google.maps.Map,
  position: LatLng,
  html: string,
  { anchor = "center", title, onClick }: { anchor?: "center" | "bottom"; title?: string; onClick?: (el: HTMLElement) => void } = {},
): HtmlMarker {
  let at = toLatLng(position);
  const el = document.createElement("div");
  el.style.position = "absolute";
  el.style.transform = anchor === "bottom" ? "translate(-50%,-100%)" : "translate(-50%,-50%)";
  el.innerHTML = html;
  if (title) el.title = title;
  if (onClick) {
    el.style.cursor = "pointer";
    el.setAttribute("role", "button");
    el.tabIndex = 0;
    el.addEventListener("click", () => onClick(el));
    el.addEventListener("keydown", (e) => e.key === "Enter" && onClick(el));
  }

  // Built here because google.maps only exists after the script has loaded.
  const overlay = new google.maps.OverlayView();
  overlay.onAdd = () => {
    overlay.getPanes()?.overlayMouseTarget.appendChild(el);
    if (onClick) google.maps.OverlayView.preventMapHitsFrom(el);
  };
  overlay.draw = () => {
    const px = overlay.getProjection()?.fromLatLngToDivPixel(new google.maps.LatLng(at));
    if (!px) return;
    el.style.left = `${px.x}px`;
    el.style.top = `${px.y}px`;
  };
  overlay.onRemove = () => el.remove();
  overlay.setMap(map);

  return {
    setPosition: (p) => {
      at = toLatLng(p);
      overlay.draw();
    },
    remove: () => overlay.setMap(null),
  };
}

/** Shows `text` next to the pointer while it is over a shape. Returns a cleanup. */
export function hoverLabel(
  map: google.maps.Map,
  shape: google.maps.Circle | google.maps.Polygon | google.maps.Marker,
  text: string,
) {
  const info = new google.maps.InfoWindow({ disableAutoPan: true, headerDisabled: true });
  const content = document.createElement("div");
  content.textContent = text; // text only, never HTML
  content.style.cssText = "font:600 12px Inter,sans-serif;color:#111827;padding:6px 2px";
  info.setContent(content);
  const over = shape.addListener("mouseover", (e: google.maps.MapMouseEvent) => {
    if (!e.latLng) return;
    info.setPosition(e.latLng);
    info.open({ map, shouldFocus: false });
  });
  const out = shape.addListener("mouseout", () => info.close());
  return () => {
    over.remove();
    out.remove();
    info.close();
  };
}
