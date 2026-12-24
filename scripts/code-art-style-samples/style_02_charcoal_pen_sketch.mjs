import path from 'node:path';
import {
  W,
  H,
  createRng,
  wobblePolyline,
  pointsToSmoothPath,
  inkRibbonPath,
  sampleCubic,
  sampleEllipse,
  generateHatchLines,
  renderSvgToPng,
} from './utils.mjs';

export function buildStyle02Svg() {
  const rng = createRng(2026);
  let cid = 1;
  const clips = [];

  const ink = '#191614';
  const charcoal = '#2B2622';
  const warmGrey = '#5C554C';

  // Helper: Organic velvety charcoal smudge + selective shadow-edge crosshatching
  function charcoalWash(pts, fill, {
    opacity = 0.72,
    amp = 3.2,
    seed = null,
    filter = 'url(#charcoalSmudge)',
    hatches = [],
  } = {}) {
    const s = seed ?? Math.floor(rng() * 10000);
    const wPts = wobblePolyline(pts, { step: 14, amp, freq: 0.06, seed: s, closed: true });
    const d = pointsToSmoothPath(wPts, true);
    let out = `<path d="${d}" fill="${fill}" fill-opacity="${opacity}" filter="${filter}" />`;

    if (hatches.length > 0) {
      const id = `ch2c_${cid++}`;
      clips.push(`<clipPath id="${id}"><path d="${d}" /></clipPath>`);
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const [x, y] of pts) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
      const bw = Math.max(12, maxX - minX);
      const bh = Math.max(12, maxY - minY);
      const hSvg = hatches.map((h, i) =>
        generateHatchLines({
          x: minX - 10,
          y: minY - 10,
          w: bw + 20,
          h: bh + 20,
          angleDeg: h.angle ?? -45,
          spacing: h.spacing ?? 10,
          wobbleAmp: h.wobble ?? 1.8,
          stroke: h.stroke ?? ink,
          strokeWidth: h.width ?? 1.4,
          opacity: h.opacity ?? 0.5,
          seed: s + 100 + i * 31,
          breakProb: h.breakProb ?? 0.22,
        })
      ).join('');
      out += `<g clip-path="url(#${id})">${hSvg}</g>`;
    }
    return out;
  }

  // Expressive dip-pen / sharpened charcoal contour with calligraphic taper & occasional dry double-pass
  function penLine(pts, {
    width = 3.0,
    amp = 1.9,
    seed = null,
    closed = false,
    color = ink,
    opacity = 0.94,
    sketchEcho = true,
  } = {}) {
    const s = seed ?? Math.floor(rng() * 10000);
    const wPts = wobblePolyline(pts, { step: 10, amp, freq: 0.085, seed: s, closed });
    const ribbon = inkRibbonPath(wPts, {
      baseWidth: width,
      minFactor: 0.22,
      maxFactor: 1.6,
      taperEnds: !closed,
      seed: s + 17,
      closed,
    });
    let out = `<path d="${ribbon}" fill="${color}" fill-opacity="${opacity}" />`;
    if (sketchEcho) {
      const wPts2 = wobblePolyline(pts, { step: 15, amp: amp * 1.65, freq: 0.06, seed: s + 71, closed });
      out += `<path d="${pointsToSmoothPath(wPts2, closed)}" fill="none" stroke="${color}" stroke-width="${(width * 0.34).toFixed(1)}" stroke-opacity="${(opacity * 0.38).toFixed(2)}" stroke-linecap="round" />`;
    }
    return out;
  }

  // Helper: Ornate Haussmann Juliet balcony railing
  function balcony(x, y, w, h, seed) {
    const bars = [];
    for (let bx = x + 8; bx < x + w - 4; bx += 11) {
      bars.push(penLine([[bx, y], [bx, y + h]], { width: 1.4, amp: 0.8, seed: seed + bx, sketchEcho: false, opacity: 0.78 }));
    }
    return `
      ${penLine([[x - 4, y], [x + w + 4, y]], { width: 2.6, amp: 1.0, seed: seed + 1, sketchEcho: false })}
      ${penLine([[x - 2, y + h], [x + w + 2, y + h]], { width: 2.4, amp: 1.0, seed: seed + 2, sketchEcho: false })}
      ${bars.join('')}
    `;
  }

  // --- 1. DRAMATIC CHARCOAL STORMY SKY WITH LUMINOUS RAW-PAPER BREAK BEHIND LAMP ---
  const sky = `
    <rect width="${W}" height="${H}" fill="url(#paperBase)" />
    <!-- Feathered charcoal atmospheric storm sky (gradual tone, no hard polygon wall!) -->
    <rect width="${W}" height="920" fill="url(#charcoalSkyGrad)" filter="url(#charcoalSmudge)" />
    <!-- Sweeping expressive diagonal charcoal cloud strokes in upper sky -->
    ${charcoalWash([[-40, -20], [1120, -20], [1120, 320], [820, 260], [520, 390], [210, 290], [-40, 410]], '#231F1C', {
      opacity: 0.45,
      amp: 16,
      seed: 101,
      filter: 'url(#charcoalSoft)',
      hatches: [{ angle: -16, spacing: 18, width: 1.8, opacity: 0.22 }],
    })}
    <!-- Luminous raw cream-paper atmospheric mist opening down the rainy boulevard -->
    <ellipse cx="675" cy="610" rx="410" ry="430" fill="url(#mistBreak)" />
    <!-- Rich golden-amber chalk-pastel streetlight glow -->
    <circle cx="772" cy="465" r="295" fill="url(#lampAmberGlow)" />
    <circle cx="772" cy="465" r="145" fill="url(#lampCoreGlow)" />
  `;

  // --- 2. PERSPECTIVE HAUSSMANN PARISIAN BOULEVARD ARCHITECTURE ---
  const architecture = `
    <g id="boulevard-architecture">
      <!-- Distant misty cathedral spire & mansard rooflines receding to vanishing point (640, 1085) -->
      <path d="M 455 1135 L 455 775 L 525 745 L 548 778 L 598 778 L 622 602 L 646 778 L 718 758 L 758 784 L 845 762 L 845 1135 Z" fill="#8D8477" fill-opacity="0.34" filter="url(#charcoalSmudge)" />
      ${penLine([[622, 602], [608, 765]], { width: 1.8, opacity: 0.35, seed: 112, sketchEcho: false })}
      ${penLine([[622, 602], [638, 765]], { width: 1.8, opacity: 0.35, seed: 113, sketchEcho: false })}

      <!-- LEFT HAUSSMANN BUILDING (strong 1-point perspective sweeping inward!) -->
      <!-- Sloped slate mansard roof + dormer windows + chimneys -->
      ${charcoalWash([[-20, 225], [148, 285], [220, 455], [-20, 415]], '#2B2723', {
        opacity: 0.78, amp: 3, seed: 120,
        hatches: [{ angle: -42, spacing: 9, width: 1.4, opacity: 0.45 }],
      })}
      ${penLine([[-10, 228], [148, 285], [220, 455], [-10, 415]], { width: 3.2, seed: 121 })}
      <!-- Tall stone chimney stack -->
      ${charcoalWash([[24, 175], [82, 195], [82, 276], [24, 256]], '#38332E', { opacity: 0.8, seed: 122 })}
      ${penLine([[24, 175], [82, 195], [82, 276], [24, 256], [24, 175]], { width: 2.5, seed: 123 })}
      <!-- Facade wall receding in perspective -->
      ${charcoalWash([[-20, 415], [220, 455], [220, 1145], [-20, 1215]], '#645D53', {
        opacity: 0.56, amp: 2.5, seed: 125,
        hatches: [
          { angle: 90, spacing: 18, stroke: charcoal, width: 1.1, opacity: 0.25 },
          { angle: -38, spacing: 22, stroke: charcoal, width: 1.0, opacity: 0.2 },
        ],
      })}
      <!-- Recessed mid-left cafe facade -->
      ${charcoalWash([[220, 565], [472, 675], [472, 1138], [220, 1145]], '#787065', {
        opacity: 0.44, amp: 2.5, seed: 127,
        hatches: [{ angle: 90, spacing: 20, stroke: charcoal, width: 1.0, opacity: 0.22 }],
      })}
      <!-- Horizontal limestone cornice moldings -->
      ${penLine([[-10, 415], [220, 455]], { width: 4.0, seed: 130 })}
      ${penLine([[-10, 648], [220, 668]], { width: 2.8, seed: 131 })}
      ${penLine([[-10, 868], [220, 872]], { width: 2.8, seed: 132 })}
      ${penLine([[220, 455], [220, 1145]], { width: 3.4, seed: 133 })}
      ${penLine([[220, 565], [472, 675], [472, 1138]], { width: 2.6, seed: 134 })}

      <!-- Tall French windows with Juliet balconies (some warmly lit with ochre chalk pastel!) -->
      ${[
        [36, 478, 54, 134, false], [122, 492, 50, 132, true],
        [36, 692, 54, 136, true], [122, 700, 50, 134, false],
        [258, 694, 48, 98, true], [332, 722, 44, 92, false], [398, 748, 38, 84, true],
      ].map(([wx, wy, ww, wh, lit], idx) => `
        <path d="M ${wx} ${wy + 18} Q ${wx + ww / 2} ${wy - 4} ${wx + ww} ${wy + 18} L ${wx + ww} ${wy + wh} L ${wx} ${wy + wh} Z" fill="${lit ? '#E8A53A' : '#2C2824'}" fill-opacity="${lit ? '0.68' : '0.52'}" filter="url(#charcoalSmudge)" />
        ${lit ? `<ellipse cx="${wx + ww / 2}" cy="${wy + wh / 2}" rx="${ww * 0.9}" ry="${wh * 0.65}" fill="#F6C35A" opacity="0.2" />` : ''}
        ${penLine([[wx, wy + wh], [wx, wy + 18], [wx + ww / 2, wy + 5], [wx + ww, wy + 18], [wx + ww, wy + wh], [wx, wy + wh]], { width: 2.1, seed: 140 + idx * 5, sketchEcho: false })}
        ${penLine([[wx + ww / 2, wy + 6], [wx + ww / 2, wy + wh]], { width: 1.3, opacity: 0.6, seed: 170 + idx, sketchEcho: false })}
        ${idx < 4 ? balcony(wx - 4, wy + wh - 34, ww + 8, 34, 200 + idx * 10) : ''}
      `).join('')}

      <!-- Glowing Arched Bistro Storefront & Burgundy Awning -->
      ${charcoalWash([[188, 920], [456, 938], [456, 1140], [188, 1148]], '#EFA63C', {
        opacity: 0.56, amp: 2.2, seed: 250, filter: 'url(#charcoalSmudge)',
      })}
      <!-- Cafe silhouette warm glow spilling onto wet sidewalk -->
      <ellipse cx="322" cy="1055" rx="165" ry="120" fill="#F2B449" opacity="0.22" />
      <!-- Scalloped crimson awning -->
      ${charcoalWash([[176, 892], [464, 916], [478, 962], [164, 944]], '#8C2522', {
        opacity: 0.86, amp: 2, seed: 254,
        hatches: [{ angle: 90, spacing: 18, stroke: ink, width: 3.0, opacity: 0.48 }],
      })}
      ${penLine([[176, 892], [464, 916], [478, 962], [164, 944], [176, 892]], { width: 2.8, seed: 256 })}

      <!-- RIGHT BUILDING FACADE IN PERSPECTIVE -->
      ${charcoalWash([[855, 515], [1100, 395], [1100, 1205], [855, 1138]], '#4A443D', {
        opacity: 0.62, amp: 3, seed: 260,
        hatches: [
          { angle: 90, spacing: 14, stroke: ink, width: 1.3, opacity: 0.35 },
          { angle: 36, spacing: 20, stroke: ink, width: 1.1, opacity: 0.24 },
        ],
      })}
      ${penLine([[855, 1138], [855, 515], [1100, 395]], { width: 3.2, seed: 262 })}
      <!-- Right building warm lit tall windows -->
      ${[
        [902, 595, 52, 128, true], [984, 558, 56, 138, false],
        [902, 785, 52, 134, false], [984, 762, 56, 144, true],
      ].map(([wx, wy, ww, wh, lit], idx) => `
        <rect x="${wx}" y="${wy}" width="${ww}" height="${wh}" fill="${lit ? '#E8A53A' : '#262320'}" fill-opacity="${lit ? '0.68' : '0.52'}" filter="url(#charcoalSmudge)" />
        ${penLine([[wx, wy], [wx + ww, wy], [wx + ww, wy + wh], [wx, wy + wh], [wx, wy]], { width: 2.1, seed: 270 + idx * 4, sketchEcho: false })}
        ${balcony(wx - 4, wy + wh - 34, ww + 8, 34, 290 + idx * 10)}
      `).join('')}
    </g>
  `;

  // --- 3. WIND-SWEPT AUTUMN BRANCHES & FLOATING GOLDEN/CRIMSON LEAVES ---
  const autumnTree = `
    <g id="autumn-boughs">
      ${penLine([[-20, 265], [125, 224], [285, 255], [440, 198], [545, 212]], { width: 13, amp: 3.5, seed: 310 })}
      ${penLine([[160, 232], [255, 132], [380, 92], [472, 78]], { width: 7.5, amp: 3, seed: 312 })}
      ${penLine([[285, 255], [375, 326], [468, 342]], { width: 5.5, amp: 2.6, seed: 314 })}
      ${penLine([[340, 228], [442, 148], [520, 144]], { width: 4.2, amp: 2.2, seed: 316 })}
      <!-- Delicate wind-blown leaves drifting diagonally through the rain -->
      ${Array.from({ length: 32 }, (_, i) => {
        const lx = 30 + rng() * 680;
        const ly = 70 + rng() * 380 + (lx > 420 ? (lx - 420) * 0.55 : 0);
        const s = 0.75 + rng() * 0.9;
        const rot = -45 + rng() * 90;
        const col = rng() > 0.45 ? '#D87A2A' : (rng() > 0.45 ? '#B83228' : '#E8AE38');
        return `<path d="M -12 0 Q 0 -8 14 0 Q 0 8 -12 0 Z" transform="translate(${lx.toFixed(1)} ${ly.toFixed(1)}) rotate(${rot.toFixed(1)}) scale(${s.toFixed(2)})" fill="${col}" fill-opacity="${(0.65 + rng() * 0.3).toFixed(2)}" stroke="${ink}" stroke-width="1.2" stroke-opacity="0.55" />`;
      }).join('')}
    </g>
  `;

  // --- 4. WET RAIN-SLICKED COBBLESTONE STREET WITH PAINTERLY REFLECTIONS & RAIN RIPPLES ---
  const street = `
    <g id="wet-boulevard">
      <!-- Wet dark charcoal asphalt/cobbles with rich depth gradient -->
      <rect x="0" y="1135" width="${W}" height="785" fill="url(#wetStreetGrad)" filter="url(#charcoalSmudge)" />
      <!-- Subtle perspective sidewalk on left -->
      ${charcoalWash([[-20, 1135], [470, 1135], [75, 1930], [-20, 1930]], '#5C554B', {
        opacity: 0.52, amp: 2.5, seed: 330,
        hatches: [{ angle: -34, spacing: 14, stroke: charcoal, width: 1.2, opacity: 0.28 }],
      })}
      ${penLine([[468, 1135], [72, 1930]], { width: 4.2, seed: 332 })}
      ${penLine([[482, 1135], [104, 1930]], { width: 2.2, opacity: 0.65, seed: 334 })}

      <!-- Sweeping painterly golden reflections of streetlamp & cafe in wet pavement -->
      <g filter="url(#charcoalSoft)">
        <ellipse cx="752" cy="1535" rx="135" ry="340" fill="url(#wetLampReflect)" />
        <ellipse cx="320" cy="1340" rx="140" ry="155" fill="url(#wetCafeReflect)" />
      </g>
      <!-- Broken sparkling chalk-pastel light glints across cobblestones -->
      <g filter="url(#charcoalSmudge)">
        ${Array.from({ length: 22 }, (_, i) => {
          const y = 1230 + i * 31 + (rng() - 0.5) * 12;
          const w = 28 + rng() * (65 + i * 5.2);
          const cx = 768 - i * 3.2 + (rng() - 0.5) * 65;
          const op = Math.max(0.18, 0.78 - i * 0.024);
          return `<ellipse cx="${cx.toFixed(1)}" cy="${y.toFixed(1)}" rx="${(w / 2).toFixed(1)}" ry="${(2.5 + rng() * 3.5).toFixed(1)}" fill="${i % 3 === 0 ? '#FFF4C2' : '#ECA23B'}" fill-opacity="${op.toFixed(2)}" />`;
        }).join('')}
        <!-- Subtle crimson puddle reflection beneath traveler's red umbrella -->
        <ellipse cx="445" cy="1715" rx="95" ry="145" fill="#B82C26" fill-opacity="0.22" />
        ${Array.from({ length: 8 }, (_, i) => {
          const y = 1620 + i * 26 + (rng() - 0.5) * 8;
          const w = 48 + rng() * 88;
          const cx = 445 + (rng() - 0.5) * 38;
          return `<ellipse cx="${cx.toFixed(1)}" cy="${y.toFixed(1)}" rx="${(w / 2).toFixed(1)}" ry="${(2.2 + rng() * 3).toFixed(1)}" fill="#D13B32" fill-opacity="${(0.48 - i * 0.04).toFixed(2)}" />`;
        }).join('')}
      </g>

      <!-- Concentric rain-splash puddle rings catching amber light! -->
      ${[
        [635, 1690, 26], [855, 1595, 20], [545, 1795, 32], [790, 1775, 24], [250, 1745, 22],
      ].map(([rx, ry, rr]) => `
        <ellipse cx="${rx}" cy="${ry}" rx="${rr}" ry="${(rr * 0.34).toFixed(1)}" fill="none" stroke="#F6D888" stroke-width="1.6" stroke-opacity="0.45" />
        <ellipse cx="${rx}" cy="${ry}" rx="${(rr * 1.55).toFixed(1)}" ry="${(rr * 0.52).toFixed(1)}" fill="none" stroke="#F6D888" stroke-width="1.1" stroke-opacity="0.24" />
      `).join('')}

      <!-- Loose charcoal perspective cobble strokes -->
      ${Array.from({ length: 42 }, (_, i) => {
        const t = i / 42;
        const y = 1190 + t * t * 705;
        const x = 140 + rng() * 880;
        const w = 22 + t * 64;
        return penLine([[x, y], [x + w * 0.5, y - 3], [x + w, y]], {
          width: 1.2 + t * 1.5,
          amp: 1.1,
          opacity: 0.34,
          seed: 350 + i * 3,
          sketchEcho: false,
        });
      }).join('')}
    </g>
  `;

  // --- 5. ORNATE CAST-IRON PARISIAN STREETLAMP ---
  const streetLamp = `
    <g id="parisian-lamp">
      <!-- Cast-iron fluted post with subtle warm golden edge catchlight -->
      <path d="M 762 552 L 782 552 L 792 1285 L 752 1285 Z" fill="#181614" />
      <path d="M 738 1195 Q 772 1178 806 1195 L 822 1326 Q 772 1344 722 1326 Z" fill="#161412" />
      <!-- Ornate Art Nouveau iron scroll brackets -->
      ${penLine([[772, 578], [724, 560], [712, 526], [740, 522]], { width: 4.5, seed: 400 })}
      ${penLine([[772, 578], [820, 560], [832, 526], [804, 522]], { width: 4.5, seed: 401 })}
      <!-- Radiant warm glass lantern housing -->
      <polygon points="730,425 814,425 796,542 748,542" fill="#FFF4C2" />
      <polygon points="746,442 798,442 788,528 756,528" fill="#FFFFFF" opacity="0.92" />
      <!-- Curved cast-iron pagoda cap & finial -->
      <path d="M 710 426 Q 748 408 772 374 Q 796 408 834 426 Z" fill="#151311" />
      ${penLine([[772, 374], [772, 344]], { width: 4.2, seed: 404, sketchEcho: false })}
      ${penLine([[730, 425], [748, 542], [796, 542], [814, 425]], { width: 3.8, seed: 406, sketchEcho: false })}
      ${penLine([[772, 425], [772, 542]], { width: 2.8, seed: 407, sketchEcho: false })}
    </g>
  `;

  // --- 6. EXPRESSIVE ANATOMICAL HERO: TRAVELER IN FLOWING BELTED TRENCH COAT & CRIMSON UMBRELLA ---
  // Graceful curved wind-blown silhouette (NOT a stiff polygon!), lit dramatically along right edge by amber streetlamp!
  const coatSilhouette = [
    ...sampleCubic([420, 1020], [456, 1004], [496, 1012], [516, 1044], 6),
    ...sampleCubic([516, 1044], [534, 1110], [546, 1175], [532, 1216], 8),
    ...sampleCubic([532, 1216], [568, 1300], [588, 1396], [556, 1468], 10), // billowing coat skirt right
    ...sampleCubic([556, 1468], [468, 1492], [362, 1494], [286, 1456], 10), // graceful curving hem
    ...sampleCubic([286, 1456], [312, 1364], [336, 1278], [356, 1216], 8), // wind-swept waist flare left
    ...sampleCubic([356, 1216], [344, 1136], [364, 1054], [420, 1020], 8),
  ];

  const umbrellaDome = [
    ...sampleCubic([252, 916], [336, 760], [564, 750], [656, 892], 18),
    ...sampleCubic([656, 892], [608, 872], [562, 878], [532, 902], 6),
    ...sampleCubic([532, 902], [486, 882], [434, 882], [392, 908], 6),
    ...sampleCubic([392, 908], [344, 888], [294, 892], [252, 916], 6),
  ];

  const headProfile = [
    ...sampleCubic([438, 914], [484, 910], [512, 938], [508, 968], 8),
    [522, 982], [506, 988], // expressive sculpted nose
    ...sampleCubic([506, 988], [504, 1008], [486, 1020], [454, 1016], 6),
    ...sampleCubic([454, 1016], [420, 1008], [412, 968], [438, 914], 8),
  ];

  const hero = `
    <g id="charcoal-traveler">
      <!-- Dramatic diagonal cast shadow stretching across wet cobbles -->
      ${charcoalWash([[368, 1615], [536, 1615], [270, 1815], [95, 1770]], '#12100E', {
        opacity: 0.62, amp: 4, seed: 410, filter: 'url(#charcoalSoft)',
      })}

      <!-- Natural striding trousers & rain-glinted leather boots -->
      ${charcoalWash([[386, 1460], [438, 1462], [406, 1606], [362, 1602]], '#1D1A18', {
        opacity: 0.94, amp: 2, seed: 412,
        hatches: [{ angle: -50, spacing: 7, width: 1.5, opacity: 0.55 }],
      })}
      ${charcoalWash([[462, 1456], [512, 1458], [536, 1604], [486, 1606]], '#24211E', {
        opacity: 0.94, amp: 2, seed: 414,
      })}
      <!-- Sculpted boots with crisp amber rim catchlight -->
      ${charcoalWash([[356, 1594], [408, 1598], [452, 1622], [448, 1632], [350, 1628]], '#131110', { opacity: 0.98, amp: 1.4, seed: 416 })}
      ${charcoalWash([[484, 1594], [536, 1596], [584, 1620], [580, 1630], [480, 1626]], '#131110', { opacity: 0.98, amp: 1.4, seed: 418 })}
      ${penLine([[538, 1604], [574, 1620]], { width: 2.2, color: '#F6C762', opacity: 0.72, seed: 419, sketchEcho: false })}

      <!-- Flowing belted charcoal trench coat (soft velvety charcoal + shadow-side crosshatching ONLY!) -->
      ${charcoalWash(coatSilhouette, '#322E2A', {
        opacity: 0.92,
        amp: 2.6,
        seed: 420,
        hatches: [
          { angle: -48, spacing: 11, stroke: ink, width: 1.4, opacity: 0.45 },
        ],
      })}
      <!-- Deep shadow fold on back-left half of trench coat -->
      ${charcoalWash([
        [420, 1020], [364, 1054], [356, 1216], [286, 1456], [428, 1478], [442, 1216], [448, 1044],
      ], '#1C1917', {
        opacity: 0.56, amp: 3, seed: 422,
        hatches: [{ angle: -42, spacing: 8, stroke: '#0E0C0B', width: 1.5, opacity: 0.55 }],
      })}
      <!-- Warm glowing golden-amber chalk-pastel rim light along right edge of coat! -->
      <path d="M 514 1046 C 534 1112 544 1175 530 1216 C 566 1300 584 1394 554 1466 L 534 1462 C 556 1392 542 1302 512 1216 C 524 1176 516 1114 498 1048 Z" fill="#F4BC4D" fill-opacity="0.62" filter="url(#charcoalSmudge)" />
      <!-- Graceful dip-pen coat contour, upturned collar, cinched belt & drapery folds -->
      ${penLine(coatSilhouette, { width: 3.6, seed: 424, closed: true })}
      ${penLine([[354, 1214], [444, 1222], [534, 1214]], { width: 4.8, seed: 426 })}
      <!-- Belt tie sash fluttering left -->
      ${penLine([[368, 1218], [326, 1278], [304, 1326]], { width: 3.4, seed: 427 })}
      <!-- Flowing vertical skirt drapery folds -->
      ${penLine([[418, 1222], [386, 1350], [364, 1474]], { width: 2.3, opacity: 0.72, seed: 428 })}
      ${penLine([[474, 1222], [486, 1352], [496, 1472]], { width: 2.3, opacity: 0.72, seed: 429 })}

      <!-- Wind-swept crimson chalk-pastel scarf billowing dynamically behind shoulder! -->
      ${charcoalWash([
        ...sampleCubic([408, 1006], [452, 996], [496, 1002], [506, 1028], 6),
        ...sampleCubic([506, 1028], [462, 1052], [382, 1058], [286, 1096], 8),
        ...sampleCubic([286, 1096], [248, 1076], [252, 1058], [298, 1042], 6),
        ...sampleCubic([298, 1042], [352, 1028], [386, 1018], [408, 1006], 6),
      ], '#BA2E27', {
        opacity: 0.92, amp: 2.4, seed: 432,
        hatches: [{ angle: -18, spacing: 11, stroke: '#5E110D', width: 1.3, opacity: 0.38 }],
      })}
      ${penLine([[408, 1006], [502, 1016], [492, 1040], [382, 1056], [282, 1096], [252, 1068], [324, 1036], [408, 1006]], { width: 3.0, seed: 434 })}

      <!-- Umbrella shaft tucked cleanly behind shoulder/neck (never crossing over the face!) -->
      ${penLine([[454, 868], [450, 1018]], { width: 4.5, seed: 444, sketchEcho: false })}

      <!-- Graceful sketched head looking up toward golden streetlamp -->
      ${charcoalWash(headProfile, '#EED9BE', { opacity: 0.96, amp: 1.5, seed: 436 })}
      <!-- Warm amber lamp glow kissing forehead & nose -->
      <path d="M 488 920 C 508 934 516 958 518 982 L 502 992 C 502 962 496 938 476 924 Z" fill="#FFE08F" fill-opacity="0.58" />
      <!-- Back-of-jaw charcoal shadow -->
      ${charcoalWash([[416, 956], [456, 964], [468, 1016], [426, 1008]], '#8B7662', { opacity: 0.35, amp: 2, seed: 437 })}
      ${penLine(headProfile, { width: 2.8, seed: 438, closed: true })}
      <!-- Expressive charcoal hair swept by wind -->
      ${charcoalWash([
        [414, 982], [398, 942], [418, 902], [468, 896], [508, 916],
        [482, 928], [452, 942], [438, 982], [416, 1002],
      ], '#191614', { opacity: 0.96, amp: 2.2, seed: 440 })}
      ${penLine([[482, 952], [498, 949]], { width: 2.6, seed: 441, sketchEcho: false })}
      <ellipse cx="491" cy="962" rx="3.4" ry="4.0" fill="${ink}" />
      ${penLine([[486, 1000], [502, 998]], { width: 2.0, seed: 442, sketchEcho: false })}

      <!-- Naturally curved left arm holding umbrella handle -->
      ${charcoalWash([
        ...sampleCubic([426, 1044], [462, 1044], [492, 1068], [494, 1118], 6),
        [456, 1126],
        ...sampleCubic([456, 1126], [436, 1094], [420, 1072], [426, 1044], 6),
      ], '#2A2622', { opacity: 0.94, amp: 1.6, seed: 446 })}
      ${penLine([[426, 1044], [478, 1062], [494, 1118], [456, 1126], [426, 1072]], { width: 3.1, seed: 448 })}
      <!-- Gloved hand gripping umbrella handle -->
      <ellipse cx="472" cy="1118" rx="14" ry="11" fill="#1C1917" stroke="${ink}" stroke-width="2" />

      <!-- Forward outstretched coat sleeve carrying glowing antique brass pocket lantern -->
      ${charcoalWash([
        ...sampleCubic([486, 1074], [534, 1094], [574, 1126], [602, 1152], 6),
        [588, 1178],
        ...sampleCubic([588, 1178], [546, 1164], [502, 1144], [474, 1124], 6),
      ], '#34302B', { opacity: 0.96, amp: 1.6, seed: 450 })}
      ${penLine([[486, 1074], [552, 1106], [602, 1152], [588, 1178], [516, 1152], [474, 1124]], { width: 3.2, seed: 452 })}
      <!-- Golden rim along top of outstretched sleeve -->
      ${penLine([[498, 1078], [596, 1148]], { width: 3.5, color: '#F5C45A', opacity: 0.72, seed: 453, sketchEcho: false })}
      <!-- Gloved hand & glowing pocket lantern -->
      <circle cx="604" cy="1164" r="12" fill="#1C1917" stroke="${ink}" stroke-width="2" />
      <circle cx="614" cy="1226" r="88" fill="url(#lampAmberGlow)" opacity="0.82" />
      <rect x="598" y="1202" width="32" height="46" rx="4" fill="#FFF4BC" stroke="${ink}" stroke-width="3.2" />
      <rect x="606" y="1210" width="16" height="30" rx="2" fill="#FFFFFF" opacity="0.9" />
      <path d="M 591 1202 L 614 1184 L 637 1202 Z" fill="${ink}" />
      <path d="M 604 1188 Q 610 1164 618 1188" fill="none" stroke="${ink}" stroke-width="2.8" />

      <!-- ICONIC CRIMSON CHALK-PASTEL UMBRELLA CATCHING GOLDEN STREETLIGHT -->
      ${charcoalWash(umbrellaDome, '#C22F28', {
        opacity: 0.94,
        amp: 2.2,
        seed: 460,
        hatches: [
          { angle: -34, spacing: 11, stroke: '#5C110E', width: 1.4, opacity: 0.42 },
        ],
      })}
      <!-- Rich golden-amber chalk-pastel light sweeping over the right curve of the umbrella -->
      <path d="M 454 786 Q 564 786 644 880 Q 566 826 458 808 Z" fill="#FBC455" fill-opacity="0.72" filter="url(#charcoalSmudge)" />
      ${penLine(umbrellaDome, { width: 3.8, seed: 462, closed: true })}
      ${penLine([[454, 784], [452, 750]], { width: 4.0, seed: 464, sketchEcho: false })}
      ${penLine([[454, 784], [392, 908]], { width: 2.4, opacity: 0.72, seed: 465, sketchEcho: false })}
      ${penLine([[454, 784], [532, 902]], { width: 2.4, opacity: 0.72, seed: 466, sketchEcho: false })}
    </g>
  `;

  // --- 7. CINEMATIC DIAGONAL FALLING RAIN (BRIGHT LIT STREAKS NEAR LAMP, SOFT CHARCOAL IN SHADOW) ---
  const rain = Array.from({ length: 155 }, (_, i) => {
    const x0 = rng() * (W + 280) - 90;
    const y0 = rng() * (H - 100);
    const len = 50 + rng() * 140;
    const dx = -len * 0.25;
    const dy = len;
    const distLamp = Math.hypot(x0 - 772, y0 - 465);
    const distLantern = Math.hypot(x0 - 614, y0 - 1226);
    const isLit = distLamp < 350 || distLantern < 150 || rng() < 0.28;
    const col = isLit ? '#FFF6DD' : '#231F1C';
    const op = isLit ? (0.3 + rng() * 0.48) : (0.12 + rng() * 0.2);
    const sw = isLit ? (1.0 + rng() * 1.4) : (0.8 + rng() * 1.0);
    return `<line x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${(x0 + dx).toFixed(1)}" y2="${(y0 + dy).toFixed(1)}" stroke="${col}" stroke-width="${sw.toFixed(1)}" stroke-opacity="${op.toFixed(2)}" stroke-linecap="round" />`;
  }).join('');

  // Subtle dark charcoal corner vignette + hand-drawn sketchbook edge border
  const frameAndVignette = `
    <rect width="${W}" height="${H}" fill="url(#noirVignette)" pointer-events="none" />
    <g opacity="0.65">
      ${penLine([[20, 20], [1060, 20], [1060, 1900], [20, 1900], [20, 20]], { width: 3.0, amp: 1.8, seed: 900, sketchEcho: false })}
    </g>
  `;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <defs>
    <linearGradient id="paperBase" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#D2C8B7" />
      <stop offset="52%" stop-color="#E4DAC8" />
      <stop offset="100%" stop-color="#B9AF9E" />
    </linearGradient>

    <linearGradient id="charcoalSkyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#1E1B18" stop-opacity="0.82" />
      <stop offset="45%" stop-color="#35302B" stop-opacity="0.52" />
      <stop offset="80%" stop-color="#5C544B" stop-opacity="0.16" />
      <stop offset="100%" stop-color="#5C544B" stop-opacity="0" />
    </linearGradient>

    <linearGradient id="wetStreetGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#4A443D" stop-opacity="0.72" />
      <stop offset="45%" stop-color="#34302B" stop-opacity="0.82" />
      <stop offset="100%" stop-color="#1F1C19" stop-opacity="0.92" />
    </linearGradient>

    <radialGradient id="mistBreak" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#FAF3E4" stop-opacity="0.92" />
      <stop offset="55%" stop-color="#ECE2CF" stop-opacity="0.52" />
      <stop offset="100%" stop-color="#ECE2CF" stop-opacity="0" />
    </radialGradient>

    <radialGradient id="lampAmberGlow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#FFF5C4" stop-opacity="0.95" />
      <stop offset="30%" stop-color="#F7BD47" stop-opacity="0.62" />
      <stop offset="68%" stop-color="#D67C24" stop-opacity="0.2" />
      <stop offset="100%" stop-color="#D67C24" stop-opacity="0" />
    </radialGradient>

    <radialGradient id="lampCoreGlow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.85" />
      <stop offset="45%" stop-color="#FFE488" stop-opacity="0.45" />
      <stop offset="100%" stop-color="#FFE488" stop-opacity="0" />
    </radialGradient>

    <radialGradient id="wetLampReflect" cx="50%" cy="28%" r="55%">
      <stop offset="0%" stop-color="#FAD06B" stop-opacity="0.58" />
      <stop offset="55%" stop-color="#DC8D2E" stop-opacity="0.28" />
      <stop offset="100%" stop-color="#DC8D2E" stop-opacity="0" />
    </radialGradient>

    <radialGradient id="wetCafeReflect" cx="50%" cy="40%" r="55%">
      <stop offset="0%" stop-color="#F2B449" stop-opacity="0.32" />
      <stop offset="100%" stop-color="#F2B449" stop-opacity="0" />
    </radialGradient>

    <radialGradient id="noirVignette" cx="52%" cy="46%" r="65%">
      <stop offset="60%" stop-color="#141210" stop-opacity="0" />
      <stop offset="100%" stop-color="#141210" stop-opacity="0.42" />
    </radialGradient>

    <!-- Organic dry charcoal & chalk-pastel paper tooth -->
    <filter id="charcoalSmudge" x="-6%" y="-6%" width="112%" height="112%">
      <feTurbulence type="fractalNoise" baseFrequency="0.48 0.24" numOctaves="4" seed="41" result="grain" />
      <feDisplacementMap in="SourceGraphic" in2="grain" scale="4.6" xChannelSelector="R" yChannelSelector="G" result="disp" />
      <feComposite in="disp" in2="grain" operator="arithmetic" k1="0.28" k2="0.88" k3="0" k4="0" />
    </filter>

    <!-- Soft velvety smudged charcoal clouds / reflections -->
    <filter id="charcoalSoft" x="-12%" y="-12%" width="124%" height="124%">
      <feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="3" seed="19" result="n" />
      <feDisplacementMap in="SourceGraphic" in2="n" scale="14" xChannelSelector="R" yChannelSelector="G" result="d" />
      <feGaussianBlur in="d" stdDeviation="6" />
    </filter>

    <!-- Heavy laid cotton Ingres charcoal paper texture -->
    <filter id="ingresPaper" x="0%" y="0%" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.92 0.42" numOctaves="4" seed="92" result="noise" />
      <feDiffuseLighting in="noise" lighting-color="#FFFDF8" surfaceScale="1.8" result="lit">
        <feDistantLight azimuth="42" elevation="58" />
      </feDiffuseLighting>
      <feColorMatrix type="saturate" values="0.1" />
    </filter>

    ${clips.join('\n')}
  </defs>

  ${sky}
  ${architecture}
  ${autumnTree}
  ${street}
  ${streetLamp}
  ${hero}
  ${rain}
  ${frameAndVignette}

  <!-- Laid Ingres charcoal paper tooth across canvas -->
  <rect width="${W}" height="${H}" filter="url(#ingresPaper)" opacity="0.26" style="mix-blend-mode: multiply;" pointer-events="none" />
</svg>`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const svg = buildStyle02Svg();
  const outDir = path.resolve('out/code-art-style-samples');
  renderSvgToPng(
    svg,
    path.join(outDir, '02_charcoal_pen_sketch.svg'),
    path.join(outDir, '02_charcoal_pen_sketch.png')
  );
  console.log('Rendered upgraded 02_charcoal_pen_sketch.png');
}
