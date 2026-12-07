import React, { useEffect, useRef, useState } from "react";
import { StaffLocations } from "@/hooks/useLocationTracking";
import { format } from "date-fns";
import { reverseGeocode } from "@/utils/reverseGeocode";
import { escapeHtml } from "@/utils/safe";
import { fitTo, htmlMarker, HtmlMarker, toLatLng, useGoogleMap } from "./google";
import MapFrame from "./MapFrame";

// Teardrop pin for a staff member
const STAFF_PIN = `<div style="background:#3388ff;width:24px;height:24px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);border:2px solid white;box-shadow:0 2px 4px rgba(0,0,0,0.3);margin-bottom:5px"></div>`;

interface StaffInfo {
  name: string;
  role?: string;
  jobTitle?: string;
  department?: string;
}

interface LocationMapProps {
  staffLocations: StaffLocations;
  selectedStaffId?: string | null;
  showAll?: boolean;
  height?: string;
  className?: string;
  staffNames?: Record<string, string>; // Map staff IDs to names
  staffInfo?: Record<string, StaffInfo>; // Map staff IDs to full info
}

const LocationMap: React.FC<LocationMapProps> = ({
  staffLocations,
  selectedStaffId,
  showAll = true,
  height = "600px",
  className = "",
  staffNames = {},
  staffInfo = {},
}) => {
  const { ref, map, error } = useGoogleMap({ zoom: 10 });
  const markersRef = useRef<Map<string, HtmlMarker>>(new Map());
  const popupsRef = useRef<Map<string, string>>(new Map());
  const infoRef = useRef<google.maps.InfoWindow | null>(null);
  const openIdRef = useRef<string | null>(null);
  const addressesRef = useRef<Map<string, string>>(new Map()); // Cache addresses by staffId
  const [addresses, setAddresses] = useState<Record<string, string>>({});
  const positionsRef = useRef<Record<string, [number, number]>>({});
  const lastFitKeyRef = useRef<string>(""); // re-fit only when visible staff change

  // Update markers when locations change
  useEffect(() => {
    if (!map) return;

    const markers = markersRef.current;

    // Determine which locations to show
    const locationsToShow: StaffLocations = {};

    if (showAll) {
      Object.assign(locationsToShow, staffLocations);
    } else if (selectedStaffId && staffLocations[selectedStaffId]) {
      locationsToShow[selectedStaffId] = staffLocations[selectedStaffId];
    }

    // Remove markers that are no longer needed
    Array.from(markers.keys()).forEach((staffId) => {
      if (!locationsToShow[staffId]) {
        markers.get(staffId)?.remove();
        markers.delete(staffId);
        popupsRef.current.delete(staffId);
        if (openIdRef.current === staffId) {
          infoRef.current?.close();
          openIdRef.current = null;
        }
      }
    });

    // Fetch addresses for all visible locations (async)
    const fetchAddresses = async () => {
      const addressPromises = Object.entries(locationsToShow).map(
        async ([staffId, location]) => {
          const { latitude, longitude } = location;

          if (!latitude || !longitude) return;

          // Server already resolved the address: no third-party lookup needed
          if (location.address) return;

          // Fetch address if not already cached
          if (!addressesRef.current.has(staffId)) {
            try {
              const geocodeResult = await reverseGeocode(latitude, longitude);
              addressesRef.current.set(staffId, geocodeResult.displayName);
              setAddresses((prev) => ({
                ...prev,
                [staffId]: geocodeResult.displayName,
              }));
            } catch {
              const fallback = `Latitude: ${latitude.toFixed(
                6,
              )} | Longitude: ${longitude.toFixed(6)}`;
              addressesRef.current.set(staffId, fallback);
              setAddresses((prev) => ({
                ...prev,
                [staffId]: fallback,
              }));
            }
          }
        },
      );

      await Promise.all(addressPromises);
    };

    fetchAddresses();

    // Add or update markers for visible locations
    Object.entries(locationsToShow).forEach(([staffId, location]) => {
      const { latitude, longitude, timestamp, task_status } = location;

      if (!latitude || !longitude) return;

      const info = staffInfo[staffId];
      const staffName = info?.name || staffNames[staffId] || staffId;
      const staffRole = info?.role;
      const staffJobTitle = info?.jobTitle;
      const formattedTime = timestamp
        ? format(new Date(timestamp), "PPp")
        : "Unknown";

      // Get address from cache or use coordinates as fallback
      const address =
        location.address ||
        addressesRef.current.get(staffId) ||
        addresses[staffId] ||
        `Latitude: ${latitude.toFixed(6)} | Longitude: ${longitude.toFixed(6)}`;

      // Create popup content with enhanced information (matching the sample format)
      const popupContent = `
        <div style="min-width: 250px; padding: 12px;">
          <h3 style="margin: 0 0 8px 0; font-weight: 600; font-size: 16px; color: #1a1a1a;">${escapeHtml(staffName)}</h3>
          ${
            staffRole
              ? `<p style="margin: 0 0 8px 0; font-size: 13px; color: #4a5568; font-weight: 500;">${escapeHtml(staffRole)}${
                  staffJobTitle ? ` • ${escapeHtml(staffJobTitle)}` : ""
                }</p>`
              : ""
          }
          <hr style="margin: 8px 0; border: none; border-top: 1px solid #e2e8f0;" />
          <p style="margin: 6px 0; font-size: 13px; color: #374151; line-height: 1.5;">
            ${escapeHtml(address)}
          </p> 

          <hr style="margin: 8px 0; border: none; border-top: 1px solid #e2e8f0;" />
          ${
            location.geofence
              ? `<p style="margin: 4px 0; font-size: 12px; color: #666;"><strong>Work Area:</strong> <span style="color: ${
                  location.geofence.inside ? "#10b981" : "#ef4444"
                }">${location.geofence.inside ? "Inside" : "Outside"}</span>${
                  location.geofence.can_clock_in === false
                    ? " • cannot clock in"
                    : ""
                }${
                  location.geofence.reason
                    ? `<br/><span style="color:#6b7280">${escapeHtml(location.geofence.reason)}</span>`
                    : ""
                }${
                  location.geofence.violation_opened
                    ? `<br/><span style="color:#ef4444">Violation opened</span>`
                    : ""
                }</p>`
              : ""
          }
          <p style="margin: 4px 0; font-size: 12px; color: #666;">
            <strong>Task Status:</strong> <span style="color: ${
              task_status === "completed"
                ? "#10b981"
                : task_status === "overdue"
                  ? "#ef4444"
                  : task_status === "pending"
                  ? "#f59e0b"
                  : "#6b7280"
            }">${escapeHtml(task_status || "N/A")}</span>
          </p>
          ${
            location.speed != null
              ? `<p style="margin: 4px 0; font-size: 12px; color: #666;"><strong>Speed:</strong> ${(location.speed * 3.6).toFixed(1)} km/h${
                  location.heading != null ? ` • Heading ${Math.round(location.heading)}°` : ""
                }</p>`
              : ""
          }
          ${
            location.accuracy != null
              ? `<p style="margin: 4px 0; font-size: 12px; color: #666;"><strong>Accuracy:</strong> ±${Math.round(location.accuracy)} m</p>`
              : ""
          }
          <p style="margin: 4px 0; font-size: 12px; color: #666;">
            <strong>Last Updated:</strong> ${formattedTime}
          </p>
          <p style="margin: 6px 0 0 0; font-size: 10px; color: #9ca3af;">
            Staff ID: ${escapeHtml(staffId)}
          </p>
        </div>
      `;

      popupsRef.current.set(staffId, popupContent);
      const existing = markers.get(staffId);
      if (existing) {
        existing.setPosition([latitude, longitude]);
      } else {
        const marker = htmlMarker(map, [latitude, longitude], STAFF_PIN, {
          anchor: "bottom",
          title: staffName,
          onClick: () => {
            infoRef.current ??= new google.maps.InfoWindow();
            openIdRef.current = staffId;
            infoRef.current.setContent(popupsRef.current.get(staffId) ?? "");
            infoRef.current.setPosition(toLatLng(positionsRef.current[staffId]));
            infoRef.current.setOptions({ pixelOffset: new google.maps.Size(0, -30) });
            infoRef.current.open({ map });
          },
        });
        markers.set(staffId, marker);
      }
      positionsRef.current[staffId] = [latitude, longitude];

      // Keep an open popup up to date
      if (openIdRef.current === staffId) {
        infoRef.current?.setContent(popupContent);
        infoRef.current?.setPosition({ lat: latitude, lng: longitude });
      }
    });

    // Fit map bounds to show all visible markers
    const validLocations = Object.values(locationsToShow).filter(
      (loc) => loc.latitude && loc.longitude,
    );
    const fitKey = Object.keys(locationsToShow).sort().join(",");
    if (validLocations.length > 0 && fitKey !== lastFitKeyRef.current) {
      lastFitKeyRef.current = fitKey;
      fitTo(map, validLocations.map((loc) => [loc.latitude, loc.longitude]), 50, 16);
    }
  }, [
    map,
    staffLocations,
    selectedStaffId,
    showAll,
    staffNames,
    staffInfo,
    addresses,
  ]);

  return <MapFrame ref={ref} error={error} height={height} className={className} label="Staff locations" />;
};

export default LocationMap;
