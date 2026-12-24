import React from 'react';
import type { SvgArtStyle } from './geometry';

export const SVG_STYLE_PALETTES = {
  'ink-watercolor': {
    paper: '#FAF4E6',
    ink: '#2E231C',
    warmGlow: '#FFF4BE',
    amberGlow: '#F8CE70',
    sage: '#8EA484',
    terracotta: '#D58C5A',
    crimson: '#C24646',
  },
  'charcoal-noir': {
    paper: '#DDD4C3',
    ink: '#191614',
    charcoal: '#2B2622',
    amber: '#F7BD47',
    crimson: '#C22F28',
    mist: '#FAF3E4',
  },
  'tv-cel': {
    ink: '#241833',
    warmInk: '#472530',
    foliageInk: '#152A36',
    skyTop: '#191336',
    skyBottom: '#F0A280',
    goldRim: '#FFF3AE',
    mustard: '#F5BC3D',
    teal: '#3AB5AA',
  },
  'retro-upa': {
    cream: '#F7EED8',
    tealDark: '#18545C',
    tealMid: '#287B80',
    tealLight: '#58A8A4',
    mustard: '#E9B23B',
    vermilion: '#DF4B34',
    coral: '#F07556',
    espresso: '#261D1A',
    walnut: '#7A452B',
  },
} as const;

interface SvgStyleDefsProps {
  style: SvgArtStyle;
  /** Optional prefix if multiple SVGs coexist in one DOM tree. */
  idPrefix?: string;
}

/**
 * Shared SVG `<defs>` (filters, paper textures, screenprint grains, patterns)
 * matching the 4 canonical styles of the `svg-rotoscope` skill.
 */
export const SvgStyleDefs: React.FC<SvgStyleDefsProps> = ({
  style,
  idPrefix = '',
}) => {
  const id = (name: string) => `${idPrefix}${name}`;

  if (style === 'ink-watercolor') {
    return (
      <defs>
        <filter id={id('wcWash')} x="-8%" y="-8%" width="116%" height="116%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.022"
            numOctaves={4}
            seed={7}
            result="noise"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="noise"
            scale={7}
            xChannelSelector="R"
            yChannelSelector="G"
            result="disp"
          />
          <feGaussianBlur in="disp" stdDeviation={0.6} />
        </filter>
        <filter id={id('wcSoft')} x="-12%" y="-12%" width="124%" height="124%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.016"
            numOctaves={3}
            seed={19}
            result="noise"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="noise"
            scale={11}
            xChannelSelector="R"
            yChannelSelector="G"
            result="disp"
          />
          <feGaussianBlur in="disp" stdDeviation={3.2} />
        </filter>
        <filter id={id('paperGrain')} x="0%" y="0%" width="100%" height="100%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.65"
            numOctaves={4}
            seed={42}
            result="grain"
          />
          <feDiffuseLighting
            in="grain"
            lightingColor="#FFFDF6"
            surfaceScale={1.25}
            result="lit"
          >
            <feDistantLight azimuth={45} elevation={62} />
          </feDiffuseLighting>
          <feColorMatrix type="saturate" values="0.15" />
        </filter>
      </defs>
    );
  }

  if (style === 'charcoal-noir') {
    return (
      <defs>
        <filter
          id={id('charcoalSmudge')}
          x="-6%"
          y="-6%"
          width="112%"
          height="112%"
        >
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.48 0.24"
            numOctaves={4}
            seed={41}
            result="grain"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="grain"
            scale={4.6}
            xChannelSelector="R"
            yChannelSelector="G"
            result="disp"
          />
          <feComposite
            in="disp"
            in2="grain"
            operator="arithmetic"
            k1={0.28}
            k2={0.88}
            k3={0}
            k4={0}
          />
        </filter>
        <filter
          id={id('charcoalSoft')}
          x="-12%"
          y="-12%"
          width="124%"
          height="124%"
        >
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.03"
            numOctaves={3}
            seed={19}
            result="n"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="n"
            scale={14}
            xChannelSelector="R"
            yChannelSelector="G"
            result="d"
          />
          <feGaussianBlur in="d" stdDeviation={6} />
        </filter>
        <filter id={id('ingresPaper')} x="0%" y="0%" width="100%" height="100%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.92 0.42"
            numOctaves={4}
            seed={92}
            result="noise"
          />
          <feDiffuseLighting
            in="noise"
            lightingColor="#FFFDF8"
            surfaceScale={1.8}
            result="lit"
          >
            <feDistantLight azimuth={42} elevation={58} />
          </feDiffuseLighting>
          <feColorMatrix type="saturate" values="0.1" />
        </filter>
      </defs>
    );
  }

  if (style === 'retro-upa') {
    return (
      <defs>
        <filter id={id('retroPrint')} x="0%" y="0%" width="100%" height="100%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.72"
            numOctaves={3}
            seed={55}
            result="n"
          />
          <feColorMatrix type="saturate" values="0" />
          <feComponentTransfer>
            <feFuncA type="linear" slope={0.09} />
          </feComponentTransfer>
        </filter>
        <pattern
          id={id('halftoneDots')}
          width={14}
          height={14}
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(28)"
        >
          <circle cx={4} cy={4} r={2.2} fill="#261D1A" opacity={0.16} />
        </pattern>
        <pattern
          id={id('diagonalStripes')}
          width={18}
          height={18}
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-45)"
        >
          <rect width={7} height={18} fill="#261D1A" opacity={0.18} />
        </pattern>
      </defs>
    );
  }

  // tv-cel uses clean atmospheric gradients and crisp tinted vector outlines
  return (
    <defs>
      <radialGradient id={id('tvWarmGlow')} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#FFF9BF" stopOpacity={0.92} />
        <stop offset="40%" stopColor="#FFC947" stopOpacity={0.44} />
        <stop offset="100%" stopColor="#FFC947" stopOpacity={0} />
      </radialGradient>
    </defs>
  );
};
