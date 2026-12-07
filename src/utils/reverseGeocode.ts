// Turns a GPS point into an address with Google's Geocoder (needs the Geocoding API).
// It goes through the Maps JavaScript API because a website-restricted key is refused
// by the plain web service.
import { loadGoogleMaps } from "@/components/maps/google";

export interface ReverseGeocodeResult {
  address: string;
  displayName: string;
}

// Lookups are billed, so each place is asked for once. About 11 m precision is enough
// for an address and stops a jittering GPS signal from costing a lookup each time.
const cache = new Map<string, Promise<ReverseGeocodeResult>>();
const MAX_CACHE = 500;

export const reverseGeocode = (latitude: number, longitude: number): Promise<ReverseGeocodeResult> => {
  const key = `${latitude.toFixed(4)},${longitude.toFixed(4)}`;
  const known = cache.get(key);
  if (known) return known;

  const request = loadGoogleMaps()
    .then(() => new google.maps.Geocoder().geocode({ location: { lat: latitude, lng: longitude } }))
    .then(({ results }) => {
      // Skip "plus code" results such as "6FR5+2X Lagos", which people can't read.
      const best = results.find((r) => !r.types.includes("plus_code")) ?? results[0];
      if (!best) throw new Error("No address for this point");
      return { address: best.formatted_address, displayName: best.formatted_address };
    })
    .catch(() => {
      cache.delete(key); // try again next time
      return {
        address: `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`,
        displayName: `Latitude: ${latitude.toFixed(6)} | Longitude: ${longitude.toFixed(6)}`,
      };
    });

  cache.set(key, request);
  if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value as string);
  return request;
};
