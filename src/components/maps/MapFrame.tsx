import React from "react";

/** The box a Google map is drawn in, with a plain message if the map can't be shown. */
const MapFrame = React.forwardRef<
  HTMLDivElement,
  { error?: string; height: string | number; className?: string; label?: string }
>(({ error, height, className = "", label = "Map" }, ref) => (
  <div style={{ height }} className={`relative z-0 w-full overflow-hidden rounded-xl bg-gray-100 ${className}`}>
    <div ref={ref} className="h-full w-full" role="region" aria-label={label} />
    {error ? (
      <div role="alert" className="absolute inset-0 flex items-center justify-center bg-gray-100 p-4 text-center text-sm text-gray-600">
        {error}
      </div>
    ) : null}
  </div>
));
MapFrame.displayName = "MapFrame";

export default MapFrame;
