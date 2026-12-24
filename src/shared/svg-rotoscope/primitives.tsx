import React, { useMemo } from 'react';
import { WIDTH, HEIGHT } from '../../constants';
import {
  type Point2D,
  type SvgArtStyle,
  DEFAULT_SVG_ART_STYLE,
  wobblePolyline,
  pointsToSmoothPath,
  inkRibbonPath,
  generateHatchPathD,
} from './geometry';
import { SvgStyleDefs, SVG_STYLE_PALETTES } from './SvgStyleDefs';

interface SvgStyleCanvasProps {
  style?: SvgArtStyle;
  /** Smooth 2D post-camera zoom (>= 1.0). */
  zoom?: number;
  /** Normalized focal center X (0..1, default 0.5). */
  cx?: number;
  /** Normalized focal center Y (0..1, default 0.5). */
  cy?: number;
  /** Optional custom background color override. */
  background?: string;
  idPrefix?: string;
  children: React.ReactNode;
}

/**
 * Full-bleed 1080x1920 SVG canvas with deterministic 30 fps 2D camera transform
 * and style-matched paper/print texture overlays.
 */
export const SvgStyleCanvas: React.FC<SvgStyleCanvasProps> = ({
  style = DEFAULT_SVG_ART_STYLE,
  zoom = 1,
  cx = 0.5,
  cy = 0.5,
  background,
  idPrefix = '',
  children,
}) => {
  const bg =
    background ??
    (style === 'ink-watercolor'
      ? SVG_STYLE_PALETTES['ink-watercolor'].paper
      : style === 'charcoal-noir'
        ? SVG_STYLE_PALETTES['charcoal-noir'].paper
        : style === 'retro-upa'
          ? SVG_STYLE_PALETTES['retro-upa'].cream
          : SVG_STYLE_PALETTES['tv-cel'].skyTop);

  const fx = cx * WIDTH;
  const fy = cy * HEIGHT;
  const cameraTransform =
    zoom !== 1 || cx !== 0.5 || cy !== 0.5
      ? `translate(${WIDTH / 2}, ${HEIGHT / 2}) scale(${zoom}) translate(${-fx}, ${-fy})`
      : undefined;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      width={WIDTH}
      height={HEIGHT}
      style={{ display: 'block', width: WIDTH, height: HEIGHT }}
    >
      <SvgStyleDefs style={style} idPrefix={idPrefix} />
      <rect width={WIDTH} height={HEIGHT} fill={bg} />

      <g transform={cameraTransform}>{children}</g>

      {style === 'ink-watercolor' && (
        <rect
          width={WIDTH}
          height={HEIGHT}
          filter={`url(#${idPrefix}paperGrain)`}
          opacity={0.22}
          style={{ mixBlendMode: 'multiply' }}
          pointerEvents="none"
        />
      )}
      {style === 'charcoal-noir' && (
        <rect
          width={WIDTH}
          height={HEIGHT}
          filter={`url(#${idPrefix}ingresPaper)`}
          opacity={0.26}
          style={{ mixBlendMode: 'multiply' }}
          pointerEvents="none"
        />
      )}
      {style === 'retro-upa' && (
        <rect
          width={WIDTH}
          height={HEIGHT}
          filter={`url(#${idPrefix}retroPrint)`}
          pointerEvents="none"
        />
      )}
    </svg>
  );
};

interface ParallaxLayerProps {
  /** Depth multiplier: < 1 moves slower (far background), 1 = hero plane, > 1 moves faster (foreground). */
  depth?: number;
  /** Camera pan offset in pixels (x, y). */
  panX?: number;
  panY?: number;
  /** Camera zoom factor (1.0 = neutral). Scales around canvas center weighted by depth. */
  zoom?: number;
  children: React.ReactNode;
}

/**
 * Multi-plane 2.5D camera parallax layer for fluid, non-stiff SVG animation.
 * Foreground silhouettes (depth > 1) sweep past faster while distant skies/hills (depth < 1) drift gently.
 */
export const ParallaxLayer: React.FC<ParallaxLayerProps> = ({
  depth = 1,
  panX = 0,
  panY = 0,
  zoom = 1,
  children,
}) => {
  const layerZoom = 1 + (zoom - 1) * depth;
  const tx = panX * depth;
  const ty = panY * depth;
  const transform = `translate(${(WIDTH / 2 + tx).toFixed(2)}, ${(HEIGHT / 2 + ty).toFixed(2)}) scale(${layerZoom.toFixed(4)}) translate(${-WIDTH / 2}, ${-HEIGHT / 2})`;
  return <g transform={transform}>{children}</g>;
};

interface WatercolorWashProps {
  points: readonly Point2D[];
  color: string;
  secondaryColor?: string;
  opacity?: number;
  amp?: number;
  seed?: number;
  soft?: boolean;
  idPrefix?: string;
}

/** Multi-pass wet-on-wet watercolor pigment wash with subtle drying bloom edge. */
export const WatercolorWash: React.FC<WatercolorWashProps> = ({
  points,
  color,
  secondaryColor,
  opacity = 0.72,
  amp = 4.5,
  seed = 10,
  soft = false,
  idPrefix = '',
}) => {
  const { d1, d2 } = useMemo(() => {
    const w1 = wobblePolyline(points, {
      step: 16,
      amp,
      freq: 0.045,
      seed,
      closed: true,
    });
    const d1Str = pointsToSmoothPath(w1, true);
    if (!secondaryColor) return { d1: d1Str, d2: null };
    const shifted = points.map(([x, y]): Point2D => [x - 3, y + 2]);
    const w2 = wobblePolyline(shifted, {
      step: 16,
      amp: amp * 1.35,
      freq: 0.045,
      seed: seed + 77,
      closed: true,
    });
    return { d1: d1Str, d2: pointsToSmoothPath(w2, true) };
  }, [points, secondaryColor, amp, seed]);

  return (
    <>
      <g filter={`url(#${idPrefix}${soft ? 'wcSoft' : 'wcWash'})`}>
        <path
          d={d1}
          fill={color}
          fillOpacity={opacity}
          stroke={color}
          strokeWidth={5}
          strokeOpacity={0.25}
        />
      </g>
      {d2 && secondaryColor && (
        <g filter={`url(#${idPrefix}wcSoft)`}>
          <path
            d={d2}
            fill={secondaryColor}
            fillOpacity={opacity * 0.55}
            stroke={secondaryColor}
            strokeWidth={4}
            strokeOpacity={0.14}
          />
        </g>
      )}
    </>
  );
};

interface InkStrokeProps {
  points: readonly Point2D[];
  width?: number;
  amp?: number;
  seed?: number;
  closed?: boolean;
  color?: string;
  opacity?: number;
  taper?: boolean;
  sketchEcho?: boolean;
}

/** Calligraphic fountain-pen / dip-pen variable-width ink stroke. */
export const InkStroke: React.FC<InkStrokeProps> = ({
  points,
  width = 2.8,
  amp = 1.9,
  seed = 7,
  closed = false,
  color = SVG_STYLE_PALETTES['ink-watercolor'].ink,
  opacity = 0.92,
  taper = true,
  sketchEcho = false,
}) => {
  const { ribbon, echo } = useMemo(() => {
    const wPts = wobblePolyline(points, {
      step: 10,
      amp,
      freq: 0.078,
      seed,
      closed,
    });
    const r = inkRibbonPath(wPts, {
      baseWidth: width,
      minFactor: 0.32,
      maxFactor: 1.48,
      taperEnds: taper && !closed,
      seed: seed + 13,
      closed,
    });
    if (!sketchEcho) return { ribbon: r, echo: null };
    const wPts2 = wobblePolyline(points, {
      step: 14,
      amp: amp * 1.45,
      freq: 0.06,
      seed: seed + 71,
      closed,
    });
    return { ribbon: r, echo: pointsToSmoothPath(wPts2, closed) };
  }, [points, width, amp, seed, closed, taper, sketchEcho]);

  return (
    <>
      <path d={ribbon} fill={color} fillOpacity={opacity} />
      {echo && (
        <path
          d={echo}
          fill="none"
          stroke={color}
          strokeWidth={width * 0.35}
          strokeOpacity={opacity * 0.4}
          strokeLinecap="round"
        />
      )}
    </>
  );
};

interface CharcoalRegionProps {
  points: readonly Point2D[];
  fill: string;
  opacity?: number;
  amp?: number;
  seed?: number;
  soft?: boolean;
  clipId: string;
  hatches?: ReadonlyArray<{
    angle?: number;
    spacing?: number;
    stroke?: string;
    width?: number;
    opacity?: number;
  }>;
  idPrefix?: string;
}

/** Velvety dry charcoal smudge with optional clipped directional dip-pen crosshatching. */
export const CharcoalRegion: React.FC<CharcoalRegionProps> = ({
  points,
  fill,
  opacity = 0.82,
  amp = 2.8,
  seed = 10,
  soft = false,
  clipId,
  hatches = [],
  idPrefix = '',
}) => {
  const { d, hatchPaths } = useMemo(() => {
    const wPts = wobblePolyline(points, {
      step: 14,
      amp,
      freq: 0.06,
      seed,
      closed: true,
    });
    const pathD = pointsToSmoothPath(wPts, true);
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity;
    for (const [x, y] of points) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
    const bw = Math.max(12, maxX - minX);
    const bh = Math.max(12, maxY - minY);
    const hp = hatches.map((h, i) => ({
      d: generateHatchPathD({
        x: minX - 10,
        y: minY - 10,
        w: bw + 20,
        h: bh + 20,
        angleDeg: h.angle ?? -45,
        spacing: h.spacing ?? 10,
        seed: seed + 100 + i * 31,
      }),
      stroke: h.stroke ?? SVG_STYLE_PALETTES['charcoal-noir'].ink,
      width: h.width ?? 1.4,
      opacity: h.opacity ?? 0.5,
    }));
    return { d: pathD, hatchPaths: hp };
  }, [points, amp, seed, hatches]);

  return (
    <>
      <path
        d={d}
        fill={fill}
        fillOpacity={opacity}
        filter={`url(#${idPrefix}${soft ? 'charcoalSoft' : 'charcoalSmudge'})`}
      />
      {hatchPaths.length > 0 && (
        <>
          <defs>
            <clipPath id={clipId}>
              <path d={d} />
            </clipPath>
          </defs>
          <g clipPath={`url(#${clipId})`}>
            {hatchPaths.map((hp, i) => (
              <path
                key={i}
                d={hp.d}
                fill="none"
                stroke={hp.stroke}
                strokeWidth={hp.width}
                strokeOpacity={hp.opacity}
                strokeLinecap="round"
              />
            ))}
          </g>
        </>
      )}
    </>
  );
};
