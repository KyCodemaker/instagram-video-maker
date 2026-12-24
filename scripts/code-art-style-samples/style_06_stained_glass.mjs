import path from 'node:path';
import { W, H, createRng, renderSvgToPng } from './utils.mjs';

export function buildStyle06Svg() {
  const rng = createRng(606);
  const lead = '#14151C';
  const leadHighlight = '#36394A';

  // Helper: Draw a backlit stained-glass pane with subtle internal glow & heavy soldered lead came!
  function glassPane(d, fill, { strokeW = 7.5, shine = true } = {}) {
    return `
      <path d="${d}" fill="${fill}" stroke="${lead}" stroke-width="${strokeW}" stroke-linejoin="round" />
      ${shine ? `<path d="${d}" fill="url(#glassRippleOverlay)" opacity="0.28" pointer-events="none" />` : ''}
    `;
  }

  // --- CELESTIAL SUNBURST RADIAL CATHEDRAL GLASS SKY (centered at lighthouse beacon / sun at 540, 560) ---
  const sunCx = 540;
  const sunCy = 520;
  const ringRadii = [82, 165, 275, 415, 585, 790, 1080];
  const ringPalettes = [
    ['#FFF6B0', '#FFE37A', '#FFD254'],
    ['#FFC442', '#F7A62D', '#FFCE5C'],
    ['#F08729', '#E66B2C', '#F29C38'],
    ['#C9483B', '#B83D5E', '#D4603E'],
    ['#6B3A7A', '#4D3D8A', '#804178'],
    ['#273878', '#1F4B8C', '#34357A'],
    ['#162A5E', '#1B3A6E', '#1E2554'],
  ];

  const radialSkyPanes = [];
  for (let rIdx = 0; rIdx < ringRadii.length; rIdx++) {
    const rInner = rIdx === 0 ? 0 : ringRadii[rIdx - 1];
    const rOuter = ringRadii[rIdx];
    const segs = rIdx === 0 ? 8 : (rIdx < 3 ? 16 : 24);
    const pal = ringPalettes[rIdx];
    const angleOffset = (rIdx % 2) * (Math.PI / segs);
    for (let s = 0; s < segs; s++) {
      const a0 = angleOffset + (s / segs) * Math.PI * 2;
      const a1 = angleOffset + ((s + 1) / segs) * Math.PI * 2;
      // Only build panes that appear above the ocean horizon (y <= 1220)
      const midY = sunCy + Math.sin((a0 + a1) / 2) * ((rInner + rOuter) / 2);
      if (midY > 1280) continue;

      const x0i = sunCx + Math.cos(a0) * rInner;
      const y0i = sunCy + Math.sin(a0) * rInner;
      const x1i = sunCx + Math.cos(a1) * rInner;
      const y1i = sunCy + Math.sin(a1) * rInner;
      const x0o = sunCx + Math.cos(a0) * rOuter;
      const y0o = sunCy + Math.sin(a0) * rOuter;
      const x1o = sunCx + Math.cos(a1) * rOuter;
      const y1o = sunCy + Math.sin(a1) * rOuter;

      let d;
      if (rInner === 0) {
        d = `M ${sunCx} ${sunCy} L ${x0o.toFixed(1)} ${y0o.toFixed(1)} A ${rOuter} ${rOuter} 0 0 1 ${x1o.toFixed(1)} ${y1o.toFixed(1)} Z`;
      } else {
        d = `M ${x0i.toFixed(1)} ${y0i.toFixed(1)} L ${x0o.toFixed(1)} ${y0o.toFixed(1)} A ${rOuter} ${rOuter} 0 0 1 ${x1o.toFixed(1)} ${y1o.toFixed(1)} L ${x1i.toFixed(1)} ${y1i.toFixed(1)} A ${rInner} ${rInner} 0 0 0 ${x0i.toFixed(1)} ${y0i.toFixed(1)} Z`;
      }
      const col = pal[(s + Math.floor(rng() * 2)) % pal.length];
      radialSkyPanes.push(glassPane(d, col, { strokeW: 6.5 }));
    }
  }

  // Radiant golden glass core orb + decorative stained-glass stars in upper sky!
  const celestialStars = [
    [225, 290, 26], [855, 285, 26], [190, 560, 18], [895, 550, 18], [330, 195, 16], [750, 195, 16],
  ].map(([sx, sy, sr]) => {
    const pts = [];
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      const rad = k % 2 === 0 ? sr : sr * 0.42;
      pts.push(`${(sx + Math.cos(a) * rad).toFixed(1)},${(sy + Math.sin(a) * rad).toFixed(1)}`);
    }
    return glassPane(`M ${pts.join(' L ')} Z`, '#FFF3A8', { strokeW: 5.5 });
  }).join('');

  // --- SWIRLING ART NOUVEAU STAINED-GLASS OCEAN WAVES (faceted emerald, turquoise, sapphire, foam-opal!) ---
  const waveBands = [
    { y: 1185, amp: 24, freq: 2.2, colors: ['#1E5B94', '#2672A8', '#1A4E82'] },
    { y: 1275, amp: 32, freq: 2.5, colors: ['#1F7C9E', '#2B96B0', '#18668A'] },
    { y: 1380, amp: 38, freq: 2.0, colors: ['#229699', '#38B3AD', '#1C7C85'] },
    { y: 1500, amp: 44, freq: 2.3, colors: ['#186C82', '#268C99', '#14536E'] },
    { y: 1635, amp: 46, freq: 1.9, colors: ['#124B73', '#1C628A', '#0E3B61'] },
    { y: 1775, amp: 42, freq: 2.1, colors: ['#0D3459', '#154470', '#0A2747'] },
  ];

  const oceanPanes = [];
  for (let b = 0; b < waveBands.length; b++) {
    const band = waveBands[b];
    const nextY = b < waveBands.length - 1 ? waveBands[b + 1].y : 1940;
    const cols = 10;
    const stagger = (b % 2) * 0.5;
    for (let c = -1; c <= cols; c++) {
      const x0 = ((c + stagger) / cols) * W;
      const x1 = ((c + 1 + stagger) / cols) * W;
      const xm = (x0 + x1) / 2;
      const wy = (x, rowY, amp, freq, phase) =>
        rowY + Math.sin((x / W) * Math.PI * 2 * freq + phase) * amp;

      const pTop0 = wy(x0, band.y, band.amp, band.freq, b * 1.1);
      const pTopM = wy(xm, band.y, band.amp, band.freq, b * 1.1);
      const pTop1 = wy(x1, band.y, band.amp, band.freq, b * 1.1);

      const nextBand = waveBands[b + 1] || { y: 1940, amp: 15, freq: 2 };
      const pBot0 = wy(x0, nextY, nextBand.amp, nextBand.freq, (b + 1) * 1.1);
      const pBotM = wy(xm, nextY, nextBand.amp, nextBand.freq, (b + 1) * 1.1);
      const pBot1 = wy(x1, nextY, nextBand.amp, nextBand.freq, (b + 1) * 1.1);

      // Golden shimmering stained-glass reflection path straight down the center beneath the sun!
      const distCenter = Math.abs(xm - sunCx);
      let col = band.colors[((c + 10) + b) % band.colors.length];
      if (distCenter < 135 && b < 4) {
        col = b === 0 ? '#FFE278' : (b === 1 ? '#F2B84B' : '#58C4B8');
      }
      const d = `M ${x0.toFixed(1)} ${pTop0.toFixed(1)} Q ${xm.toFixed(1)} ${(pTopM - 10).toFixed(1)} ${x1.toFixed(1)} ${pTop1.toFixed(1)} L ${x1.toFixed(1)} ${pBot1.toFixed(1)} Q ${xm.toFixed(1)} ${(pBotM - 10).toFixed(1)} ${x0.toFixed(1)} ${pBot0.toFixed(1)} Z`;
      oceanPanes.push(glassPane(d, col, { strokeW: 7 }));

      // Sparkling opal-white wave crest glass slivers on alternating waves!
      if (((c + 10) + b) % 2 === 0 && b >= 1 && b <= 4) {
        const crestD = `M ${x0.toFixed(1)} ${pTop0.toFixed(1)} Q ${xm.toFixed(1)} ${(pTopM - 12).toFixed(1)} ${x1.toFixed(1)} ${pTop1.toFixed(1)} Q ${xm.toFixed(1)} ${(pTopM + 10).toFixed(1)} ${x0.toFixed(1)} ${(pTop0 + 16).toFixed(1)} Z`;
        oceanPanes.push(glassPane(crestD, '#DDF7F5', { strokeW: 5 }));
      }
    }
  }

  // --- FACETED ROCKY CLIFF & STRIPED RUBY-AND-ALABASTER LIGHTHOUSE (LEFT-CENTER) ---
  const cliffAndLighthouse = `
    <g id="stained-glass-lighthouse">
      <!-- Rocky basalt & amethyst-brown faceted cliff promontory -->
      ${glassPane('M -10 1230 L 140 1120 L 295 1135 L 385 1230 L 220 1265 L -10 1275 Z', '#4B3A4D', { strokeW: 7.5 })}
      ${glassPane('M 140 1120 L 295 1135 L 255 1245 L 110 1255 Z', '#6B5063', { strokeW: 7.5 })}
      ${glassPane('M 295 1135 L 385 1230 L 420 1255 L 255 1245 Z', '#3A2E42', { strokeW: 7.5 })}
      ${glassPane('M -10 1230 L 140 1120 L 110 1255 L -10 1275 Z', '#5C4659', { strokeW: 7.5 })}

      <!-- Lighthouse Keeper's Cottage (ruby roof + glowing golden glass windows!) -->
      ${glassPane('M 62 1038 L 190 1038 L 190 1126 L 62 1126 Z', '#EFE2C4', { strokeW: 7 })}
      ${glassPane('M 42 1038 L 126 974 L 210 1038 Z', '#B82936', { strokeW: 7 })}
      ${glassPane('M 98 1064 L 146 1064 L 146 1124 L 98 1124 Z', '#FFD85E', { strokeW: 6 })}

      <!-- Striped Ruby & Opal-White Lighthouse Tower -->
      ${glassPane('M 204 1132 L 216 1044 L 306 1044 L 318 1132 Z', '#F7EDD4', { strokeW: 7 })}
      ${glassPane('M 216 1044 L 226 956 L 296 956 L 306 1044 Z', '#C92C3A', { strokeW: 7 })}
      ${glassPane('M 226 956 L 234 868 L 288 868 L 296 956 Z', '#F7EDD4', { strokeW: 7 })}
      ${glassPane('M 234 868 L 242 784 L 280 784 L 288 868 Z', '#C92C3A', { strokeW: 7 })}
      <!-- Lighthouse vertical center lead line & tiny glowing porthole -->
      <line x1="261" y1="784" x2="261" y2="1132" stroke="${lead}" stroke-width="6" />
      ${glassPane('M 248 900 L 274 900 L 274 934 L 248 934 Z', '#FFE26B', { strokeW: 5.5 })}

      <!-- Gallery Deck & Glowing Lantern Room -->
      ${glassPane('M 218 764 L 304 764 L 296 786 L 226 786 Z', '#3B455C', { strokeW: 6.5 })}
      ${glassPane('M 232 688 L 290 688 L 290 764 L 232 764 Z', '#FFF7B8', { strokeW: 6.5 })}
      <!-- Lighthouse Dome Roof & Finial -->
      ${glassPane('M 222 688 Q 261 628 300 688 Z', '#B82936', { strokeW: 7 })}
      <line x1="261" y1="636" x2="261" y2="606" stroke="${lead}" stroke-width="7" stroke-linecap="round" />
      <circle cx="261" cy="604" r="9" fill="#FFD85E" stroke="${lead}" stroke-width="5" />

      <!-- Dramatic Translucent Golden Glass Beacon Beam sweeping right across the sky! -->
      ${glassPane('M 290 698 L 995 480 L 1015 620 L 290 756 Z', 'url(#beaconBeamGrad)', { strokeW: 6, shine: false })}
    </g>
  `;

  // --- MAJESTIC STAINED-GLASS SAILING SHIP RIDING THE JEWEL WAVES (RIGHT-CENTER) ---
  const sailingShip = `
    <g id="stained-glass-ship">
      <!-- Wooden amber-mahogany faceted hull -->
      ${glassPane('M 505 1300 L 845 1290 L 795 1388 L 560 1392 Z', '#8C3E24', { strokeW: 7.5 })}
      ${glassPane('M 505 1300 L 675 1296 L 670 1390 L 560 1392 Z', '#A84E2C', { strokeW: 7.5 })}
      ${glassPane('M 526 1265 L 856 1255 L 845 1290 L 505 1300 Z', '#D98E36', { strokeW: 7 })}
      <!-- Tall dark lead mast & yards -->
      <line x1="686" y1="840" x2="686" y2="1285" stroke="${lead}" stroke-width="11" />
      <line x1="590" y1="955" x2="778" y2="945" stroke="${lead}" stroke-width="8" />
      <line x1="555" y1="1090" x2="808" y2="1080" stroke="${lead}" stroke-width="8" />

      <!-- Billowing Opal-Ivory & Honey-Gold Stained-Glass Sails (tessellated panels!) -->
      <!-- Main lower sail -->
      ${glassPane('M 560 1094 Q 625 1165 548 1248 L 686 1244 Q 718 1165 686 1088 Z', '#FBF2D6', { strokeW: 7 })}
      ${glassPane('M 686 1088 Q 718 1165 686 1244 L 802 1236 Q 832 1158 796 1082 Z', '#F2D696', { strokeW: 7 })}
      <!-- Upper topsail -->
      ${glassPane('M 594 958 Q 642 1018 584 1076 L 686 1072 Q 710 1016 686 952 Z', '#FFF7E0', { strokeW: 7 })}
      ${glassPane('M 686 952 Q 710 1016 686 1072 L 778 1066 Q 798 1010 770 948 Z', '#F5DC9E', { strokeW: 7 })}
      <!-- Triangular jib sail in front -->
      ${glassPane('M 484 1254 L 668 964 L 568 1252 Z', '#F5E3B3', { strokeW: 7 })}
      <!-- Fluttering ruby pennant flag at top of mast! -->
      ${glassPane('M 686 844 L 788 864 L 758 886 L 792 904 L 686 912 Z', '#D6323F', { strokeW: 6.5 })}
    </g>
  `;

  // --- ORNATE ART NOUVEAU GOTHIC CATHEDRAL ARCH & JEWEL BORDER FRAMING THE ENTIRE WINDOW ---
  const jewelBorderTiles = [];
  // Left & right vertical stained-glass border columns (exact 16 tiles fitting 372..1844!)
  for (let i = 0; i < 16; i++) {
    const y = 372 + i * 92;
    const colL = i % 2 === 0 ? '#C92C3A' : '#E8A832';
    const colR = i % 2 === 0 ? '#248F8A' : '#E8A832';
    jewelBorderTiles.push(glassPane(`M 14 ${y} L 68 ${y} L 68 ${y + 92} L 14 ${y + 92} Z`, colL, { strokeW: 7.5 }));
    jewelBorderTiles.push(glassPane(`M 1012 ${y} L 1066 ${y} L 1066 ${y + 92} L 1012 ${y + 92} Z`, colR, { strokeW: 7.5 }));
    // Small diamond jewel inset
    jewelBorderTiles.push(glassPane(`M 41 ${y + 20} L 58 ${y + 46} L 41 ${y + 72} L 24 ${y + 46} Z`, '#FFF0A0', { strokeW: 5 }));
    jewelBorderTiles.push(glassPane(`M 1039 ${y + 20} L 1056 ${y + 46} L 1039 ${y + 72} L 1022 ${y + 46} Z`, '#FFF0A0', { strokeW: 5 }));
  }
  // Bottom horizontal border tiles
  for (let x = 68; x < 1012; x += 94.4) {
    const col = Math.round(x) % 2 === 0 ? '#1E6E78' : '#D99429';
    jewelBorderTiles.push(glassPane(`M ${x.toFixed(1)} 1844 L ${(x + 94.4).toFixed(1)} 1844 L ${(x + 94.4).toFixed(1)} 1906 L ${x.toFixed(1)} 1906 Z`, col, { strokeW: 7.5 }));
  }

  const cathedralArchFrame = `
    <g id="cathedral-arch-frame">
      <!-- Outer Gothic pointed arch spandrels in deep royal cobalt & emerald glass -->
      ${glassPane('M 0 0 L 540 0 L 540 72 Q 210 110 68 385 L 0 385 Z', '#192954', { strokeW: 8 })}
      ${glassPane('M 1080 0 L 540 0 L 540 72 Q 870 110 1012 385 L 1080 385 Z', '#192954', { strokeW: 8 })}
      <!-- Decorative golden Art Nouveau rosette medallions in upper corners! -->
      <g>
        ${glassPane('M 126 126 m -68 0 a 68 68 0 1 0 136 0 a 68 68 0 1 0 -136 0', '#247A78', { strokeW: 7.5 })}
        ${glassPane('M 126 126 m -36 0 a 36 36 0 1 0 72 0 a 36 36 0 1 0 -72 0', '#E8A832', { strokeW: 6.5 })}
        ${glassPane('M 126 126 m -14 0 a 14 14 0 1 0 28 0 a 14 14 0 1 0 -28 0', '#D6323F', { strokeW: 5.5 })}

        ${glassPane('M 954 126 m -68 0 a 68 68 0 1 0 136 0 a 68 68 0 1 0 -136 0', '#247A78', { strokeW: 7.5 })}
        ${glassPane('M 954 126 m -36 0 a 36 36 0 1 0 72 0 a 36 36 0 1 0 -72 0', '#E8A832', { strokeW: 6.5 })}
        ${glassPane('M 954 126 m -14 0 a 14 14 0 1 0 28 0 a 14 14 0 1 0 -28 0', '#D6323F', { strokeW: 5.5 })}
      </g>

      <!-- Glowing golden arch molding band -->
      <path d="M 68 385 Q 210 110 540 72 Q 870 110 1012 385" fill="none" stroke="#E8A832" stroke-width="26" />
      <path d="M 68 385 Q 210 110 540 72 Q 870 110 1012 385" fill="none" stroke="${lead}" stroke-width="9" />
      <path d="M 88 395 Q 222 132 540 94 Q 858 132 992 395" fill="none" stroke="${lead}" stroke-width="9" />

      <!-- Side & bottom jewel borders -->
      ${jewelBorderTiles.join('')}

      <!-- Heavy outer architectural iron frame -->
      <rect x="7" y="7" width="${W - 14}" height="${H - 14}" fill="none" stroke="${lead}" stroke-width="16" />
      <rect x="7" y="7" width="${W - 14}" height="${H - 14}" fill="none" stroke="${leadHighlight}" stroke-width="2.5" opacity="0.55" />
    </g>
  `;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <defs>
    <!-- Backlit cathedral sun glow radiating through the stained glass! -->
    <radialGradient id="cathedralBacklight" cx="50%" cy="28%" r="65%">
      <stop offset="0%" stop-color="#FFFBE0" stop-opacity="0.48" />
      <stop offset="32%" stop-color="#FFD466" stop-opacity="0.22" />
      <stop offset="72%" stop-color="#0D1530" stop-opacity="0.06" />
      <stop offset="100%" stop-color="#070A17" stop-opacity="0.38" />
    </radialGradient>

    <linearGradient id="beaconBeamGrad" x1="0%" y1="50%" x2="100%" y2="50%">
      <stop offset="0%" stop-color="#FFF8BA" stop-opacity="0.88" />
      <stop offset="45%" stop-color="#FFD86B" stop-opacity="0.48" />
      <stop offset="100%" stop-color="#FFB940" stop-opacity="0.12" />
    </linearGradient>

    <!-- Diagonal glass reflection gradient -->
    <linearGradient id="glassRippleOverlay" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.65" />
      <stop offset="48%" stop-color="#FFFFFF" stop-opacity="0.05" />
      <stop offset="100%" stop-color="#000000" stop-opacity="0.35" />
    </linearGradient>

    <!-- Rippled antique cathedral glass refraction texture -->
    <filter id="cathedralGlassTex" x="0%" y="0%" width="100%" height="100%">
      <feTurbulence type="turbulence" baseFrequency="0.032 0.055" numOctaves="3" seed="14" result="ripples" />
      <feSpecularLighting in="ripples" surfaceScale="2.6" specularConstant="0.55" specularExponent="18" lighting-color="#FFFDF0" result="spec">
        <fePointLight x="540" y="520" z="320" />
      </feSpecularLighting>
      <feComposite in="spec" in2="SourceAlpha" operator="in" />
    </filter>
  </defs>

  <rect width="${W}" height="${H}" fill="#0E1529" />

  <!-- Radial celestial stained-glass sky -->
  <g id="sky-tessellation">
    ${radialSkyPanes.join('')}
    <!-- Central glowing golden sun disc with stylized stained-glass rays -->
    <circle cx="${sunCx}" cy="${sunCy}" r="82" fill="#FFF4A6" stroke="${lead}" stroke-width="8" />
    <circle cx="${sunCx}" cy="${sunCy}" r="42" fill="#FFFDE0" stroke="${lead}" stroke-width="6.5" />
    ${celestialStars}
  </g>

  <!-- Swirling Art Nouveau jewel-toned ocean waves -->
  <g id="ocean-tessellation">
    ${oceanPanes.join('')}
  </g>

  <!-- Lighthouse & rocky headland -->
  ${cliffAndLighthouse}

  <!-- Sailing ship riding the waves -->
  ${sailingShip}

  <!-- Cathedral glass ripple specular sheen (under the dark lead arch!) -->
  <rect width="${W}" height="${H}" filter="url(#cathedralGlassTex)" opacity="0.28" style="mix-blend-mode: screen;" pointer-events="none" />

  <!-- Cathedral Arch & Jewel Border Frame -->
  ${cathedralArchFrame}

  <!-- Backlit luminous vignette -->
  <rect width="${W}" height="${H}" fill="url(#cathedralBacklight)" style="mix-blend-mode: overlay;" pointer-events="none" />
</svg>`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const svg = buildStyle06Svg();
  const outDir = path.resolve('out/code-art-style-samples');
  renderSvgToPng(
    svg,
    path.join(outDir, '06_stained_glass_mosaic.svg'),
    path.join(outDir, '06_stained_glass_mosaic.png')
  );
  console.log('Rendered 06_stained_glass_mosaic.png');
}
