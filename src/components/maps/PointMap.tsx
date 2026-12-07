import React, { useEffect } from "react";
import { hoverLabel, useGoogleMap } from "./google";
import MapFrame from "./MapFrame";

interface PointMapProps {
  latitude: number;
  longitude: number;
  locationName?: string;
  height?: string;
  className?: string;
}

/** One place with a pin on it. */
const PointMap: React.FC<PointMapProps> = ({ latitude, longitude, locationName = "Selected Location", height = "200px", className = "" }) => {
  const { ref, map, error } = useGoogleMap({ zoom: 15 });

  useEffect(() => {
    if (!map || !latitude || !longitude) return;
    const position = { lat: latitude, lng: longitude };
    map.setCenter(position);
    const marker = new google.maps.Marker({ map, position, title: locationName });
    const unhover = hoverLabel(map, marker, locationName);
    return () => {
      unhover();
      marker.setMap(null);
    };
  }, [map, latitude, longitude, locationName]);

  return <MapFrame ref={ref} error={error} height={height} className={className} label={locationName} />;
};

export default PointMap;
