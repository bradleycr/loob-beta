"use client";

// SpaceIcon — the drawing that stands for a space on the map.
//
// A space gets a hand-drawn pixel-art building in the same style as the
// companions (public/creatures/pixel): warm palette, dark brown outline,
// transparent background, crisp edges. Futura House and Foresight Berlin Node
// have their own buildings; every other space gets the building for its type
// (or the default house).
//
// A picture a person uploaded for their own space still wins; the automatic
// initials pictures Loob generates do not count as uploads and never show
// here. If an uploaded picture fails to load, the pixel building takes over —
// never a broken image.

import React, { useEffect, useMemo, useState } from "react";
import {
  SPACE_ICON_COLS,
  SPACE_ICON_ROWS,
  pickSpaceIconKey,
  pixelIconFor,
  pixelRuns,
  type SpaceIconKey,
} from "@/lib/map/spaceIconArt";
import { isUploadedPlaceImage } from "@/lib/map/loobricates";

export type SpaceIconProps = {
  name: string;
  type?: string | null;
  /** The space's saved picture, if any. Only real uploads win over the icon. */
  image?: string | null;
  /** Rendered height in CSS px (the width follows the 16:20 drawing). */
  height?: number;
  /** Decorative by default: the space name is always printed beside it. */
  label?: string;
  className?: string;
};

function PixelBuilding({ iconKey, height }: { iconKey: SpaceIconKey; height: number }) {
  const runs = useMemo(() => pixelRuns(iconKey), [iconKey]);
  const icon = useMemo(() => pixelIconFor(iconKey), [iconKey]);
  // 16 x 20 keeps the same proportion as the 192 x 192 companion sheets.
  const width = Math.round((height * SPACE_ICON_COLS) / SPACE_ICON_ROWS);
  return (
    <svg
      className="space-icon__art"
      width={width}
      height={height}
      viewBox={`0 0 ${SPACE_ICON_COLS} ${SPACE_ICON_ROWS}`}
      shapeRendering="crispEdges"
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
      focusable="false"
      style={{ display: "block", shapeRendering: "crispEdges" }}
    >
      {runs.map((run, i) => (
        <rect key={i} x={run.x} y={run.y} width={run.w} height={1} fill={run.fill} />
      ))}
    </svg>
  );
}

export default function SpaceIcon({
  name,
  type,
  image,
  height = 44,
  label,
  className,
}: SpaceIconProps) {
  const iconKey = useMemo(() => pickSpaceIconKey(name, type), [name, type]);
  const upload = useMemo(
    () => (isUploadedPlaceImage(image) ? String(image).trim() : null),
    [image]
  );
  const [failed, setFailed] = useState(false);

  // A new upload URL gets its own chance to load.
  useEffect(() => {
    setFailed(false);
  }, [upload]);

  const showUpload = Boolean(upload) && !failed;

  return (
    <span
      className={`space-icon${className ? ` ${className}` : ""}`}
      data-icon={iconKey}
      data-kind={showUpload ? "photo" : "drawing"}
      role={label ? "img" : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : true}
      style={{ height, width: showUpload ? height : Math.round((height * SPACE_ICON_COLS) / SPACE_ICON_ROWS) }}
    >
      {showUpload ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          className="space-icon__photo"
          src={upload as string}
          alt=""
          onError={() => setFailed(true)}
          loading="lazy"
          decoding="async"
        />
      ) : (
        <PixelBuilding iconKey={iconKey} height={height} />
      )}
    </span>
  );
}
