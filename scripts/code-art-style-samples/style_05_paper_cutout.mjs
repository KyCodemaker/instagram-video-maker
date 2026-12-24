import path from 'node:path';
import {
  W,
  H,
  createRng,
  scissorCutPolygon,
  sampleEllipse,
  renderSvgToPng,
} from './utils.mjs';

export function buildStyle05Svg() {
  const rng = createRng(505);

  // Helper: Hand-cut cardstock polygon with crisp paper-thickness rim bevel & depth shadow
  function cutPaper(pts, fill, {
    shadow = 'url(#zShadow2)',
    edgeColor = '#FFF8EA',
    edgeOpacity = 0.42,
    jitter = 2.6,
    subdivide = 30,
    seed = null,
    pattern = null,
  } = {}) {
    const s = seed ?? Math.floor(rng() * 10000);
    const d = scissorCutPolygon(pts, { jitter, subdivide, seed: s });
    return `
      <g filter="${shadow}">
        <path d="${d}" fill="${fill}" />
        ${pattern ? `<path d="${d}" fill="${pattern}" />` : ''}
        <!-- Subtle paper-thickness highlight edge catching top-left studio light -->
        <path d="${d}" fill="none" stroke="${edgeColor}" stroke-width="2.2" stroke-opacity="${edgeOpacity}" stroke-linejoin="miter" />
      </g>
    `;
  }

  // Helper: Faceted cut-paper pine tree (stacked overlapping paper triangles!)
  function paperPine(cx, baseY, scale, colFront, colBack, shadow, seedBase) {
    const tiers = [
      { yTop: -230, yBot: -135, hw: 44 },
      { yTop: -175, yBot: -65, hw: 66 },
      { yTop: -110, yBot: 10, hw: 86 },
    ];
    const trunk = cutPaper(
      [
        [cx - 12 * scale, baseY - 12 * scale],
        [cx + 12 * scale, baseY - 12 * scale],
        [cx + 16 * scale, baseY + 42 * scale],
        [cx - 16 * scale, baseY + 42 * scale],
      ],
      '#6E4B3A',
      { shadow, seed: seedBase, jitter: 1.6 }
    );
    const foliage = tiers
      .reverse()
      .map((t, i) => {
        const pts = [
          [cx, baseY + t.yTop * scale],
          [cx + t.hw * scale, baseY + t.yBot * scale],
          [cx + t.hw * 0.45 * scale, baseY + (t.yBot - 8) * scale],
          [cx, baseY + (t.yBot + 8) * scale],
          [cx - t.hw * 0.45 * scale, baseY + (t.yBot - 8) * scale],
          [cx - t.hw * scale, baseY + t.yBot * scale],
        ];
        // Folded crease right half slightly darker like folded origami cardstock!
        const foldPts = [
          [cx, baseY + t.yTop * scale],
          [cx + t.hw * scale, baseY + t.yBot * scale],
          [cx + t.hw * 0.45 * scale, baseY + (t.yBot - 8) * scale],
          [cx, baseY + (t.yBot + 8) * scale],
        ];
        return (
          cutPaper(pts, colFront, { shadow, seed: seedBase + 10 + i * 5, jitter: 2.2 }) +
          `<path d="${scissorCutPolygon(foldPts, { jitter: 1.4, subdivide: 26, seed: seedBase + 30 + i })}" fill="${colBack}" opacity="0.45" />`
        );
      })
      .join('');
    return trunk + foliage;
  }

  // --- LAYER 1 (DEEPEST): NIGHT SKY CARDSTOCK WITH PUNCHED-OUT GLOWING STARS & HANGING GOLD FOIL MOON ---
  const punchedStars = Array.from({ length: 34 }, (_, i) => {
    const sx = 120 + rng() * 840;
    const sy = 110 + rng() * 510;
    const r = 4 + rng() * 6.5;
    if (i % 6 === 0) {
      // Die-cut 5-point paper star punched through dark cardstock
      const pts = [];
      for (let k = 0; k < 10; k++) {
        const a = -Math.PI / 2 + (k * Math.PI) / 5;
        const rad = k % 2 === 0 ? r * 2.2 : r * 0.9;
        pts.push(`${(sx + Math.cos(a) * rad).toFixed(1)},${(sy + Math.sin(a) * rad).toFixed(1)}`);
      }
      return `<polygon points="${pts.join(' ')}" fill="#FFF3C4" filter="url(#punchedHole)" />`;
    }
    return `<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="${r.toFixed(1)}" fill="#FFF4CC" opacity="0.92" filter="url(#punchedHole)" />`;
  }).join('');

  // Hanging metallic-gold foil crescent moon on a crisp white cotton string!
  const foilMoon = `
    <g id="hanging-foil-moon">
      <line x1="752" y1="0" x2="752" y2="262" stroke="#F6EFE2" stroke-width="2.6" opacity="0.82" />
      <g filter="url(#zShadow2)">
        <path d="M 768 250 A 104 104 0 1 0 848 418 A 78 78 0 1 1 768 250 Z" fill="url(#goldFoil)" stroke="#FFF8D8" stroke-width="2.2" />
      </g>
      <!-- Tiny hanging paper star charm on separate thread -->
      <line x1="654" y1="0" x2="654" y2="335" stroke="#F6EFE2" stroke-width="2" opacity="0.72" />
      <polygon points="654,316 663,336 684,338 668,352 673,372 654,361 635,372 640,352 624,338 645,336" fill="url(#goldFoil)" filter="url(#zShadow2)" stroke="#FFF8D8" stroke-width="1.6" />
    </g>
  `;

  // Layered scalloped paper clouds suspended in sky
  const paperClouds = `
    ${cutPaper(
      [[70, 505], [140, 445], [225, 456], [295, 412], [385, 448], [455, 476], [468, 520], [58, 520]],
      '#6E7FA3',
      { shadow: 'url(#zShadow2)', seed: 101, jitter: 2.2 }
    )}
    ${cutPaper(
      [[105, 535], [175, 488], [260, 495], [338, 464], [420, 504], [434, 545], [95, 545]],
      '#9BAAC4',
      { shadow: 'url(#zShadow2)', seed: 105, jitter: 2.0 }
    )}
    ${cutPaper(
      [[645, 588], [728, 534], [818, 548], [902, 506], [998, 548], [1028, 600], [632, 600]],
      '#8698B8',
      { shadow: 'url(#zShadow2)', seed: 109, jitter: 2.2 }
    )}
  `;

  // --- LAYER 2: FAR SCISSOR-CUT PASTEL CARDSTOCK MOUNTAINS ---
  const mountainLayers = `
    ${cutPaper(
      [[-20, 880], [180, 640], [340, 775], [535, 585], [735, 760], [910, 625], [1100, 795], [1100, 1140], [-20, 1140]],
      '#5C6F8C',
      { shadow: 'url(#zShadow3)', seed: 201, jitter: 3.0 }
    )}
    <!-- Snow-cap paper triangles glued onto mountain peaks! -->
    ${cutPaper([[535, 585], [608, 650], [568, 642], [538, 668], [504, 640], [468, 654]], '#E8E4D8', { shadow: 'url(#zShadow1)', seed: 204, jitter: 1.8 })}
    ${cutPaper([[910, 625], [976, 686], [938, 678], [912, 698], [882, 676], [848, 688]], '#E8E4D8', { shadow: 'url(#zShadow1)', seed: 206, jitter: 1.8 })}

    ${cutPaper(
      [[-20, 945], [225, 795], [445, 925], [705, 815], [945, 915], [1100, 845], [1100, 1260], [-20, 1260]],
      '#46666D',
      { shadow: 'url(#zShadow3)', seed: 210, jitter: 3.2 }
    )}
  `;

  // --- LAYER 3: MID-GROUND PAPER HILL + COZY CUT-PAPER COTTAGE WITH GLOWING VELLUM WINDOWS ---
  const cottageLayer = `
    ${cutPaper(
      [[-20, 1085], [190, 995], [460, 1068], [760, 965], [1100, 1045], [1100, 1460], [-20, 1460]],
      '#4D7D69',
      { shadow: 'url(#zShadow3)', seed: 220, jitter: 3.2 }
    )}

    <!-- Cute layered paper-craft pines behind cottage -->
    ${paperPine(220, 1055, 0.72, '#3D6B5A', '#294C42', 'url(#zShadow2)', 230)}
    ${paperPine(890, 1018, 0.78, '#3D6B5A', '#294C42', 'url(#zShadow2)', 240)}
    ${paperPine(975, 1062, 0.65, '#335C4F', '#224038', 'url(#zShadow2)', 250)}

    <!-- COZY PAPER-CRAFT COTTAGE ON THE RIGHT HILL -->
    <g id="paper-cottage" transform="translate(712 965)">
      <!-- Curly overlapping cut-paper smoke puffs rising from chimney! -->
      ${[
        [52, -162, 16], [66, -196, 21], [84, -234, 25], [108, -278, 22], [128, -318, 17],
      ].map(([cx, cy, r], i) =>
        cutPaper(sampleEllipse(cx, cy, r, r * 0.88, 12), '#F4EEE0', {
          shadow: 'url(#zShadow1)', seed: 260 + i * 3, jitter: 1.5, subdivide: 14,
        })
      ).join('')}

      <!-- Brick chimney -->
      ${cutPaper([[32, -144], [68, -144], [72, -74], [28, -74]], '#A85744', { shadow: 'url(#zShadow2)', seed: 275, jitter: 1.5 })}
      <!-- Cream cardstock cottage walls -->
      ${cutPaper([[-92, -64], [92, -64], [96, 56], [-96, 56]], '#F4E9D2', { shadow: 'url(#zShadow2)', seed: 277, jitter: 2.0 })}
      <!-- Corrugated terracotta craft-paper pitched roof! -->
      ${cutPaper([[-118, -56], [0, -146], [118, -56], [104, -44], [0, -124], [-104, -44]], '#C45B3F', {
        shadow: 'url(#zShadow3)', seed: 279, jitter: 2.0, pattern: 'url(#corrugatedCraft)',
      })}
      ${cutPaper([[-108, -56], [0, -138], [108, -56]], '#D66D4E', {
        shadow: 'url(#zShadow2)', seed: 281, jitter: 1.8, pattern: 'url(#corrugatedCraft)',
      })}
      <!-- Wooden cut-paper door -->
      ${cutPaper([[-22, -4], [22, -4], [24, 56], [-24, 56]], '#7A4E36', { shadow: 'url(#zShadow1)', seed: 283, jitter: 1.3 })}
      <!-- Glowing translucent vellum windows radiating warm light! -->
      <circle cx="-54" cy="-12" r="46" fill="url(#vellumGlow)" />
      <circle cx="54" cy="-12" r="46" fill="url(#vellumGlow)" />
      <rect x="-72" y="-32" width="36" height="40" fill="#FFE282" stroke="#7A4E36" stroke-width="5" />
      <line x1="-54" y1="-32" x2="-54" y2="8" stroke="#7A4E36" stroke-width="3.5" />
      <line x1="-72" y1="-12" x2="-36" y2="-12" stroke="#7A4E36" stroke-width="3.5" />
      <rect x="36" y="-32" width="36" height="40" fill="#FFE282" stroke="#7A4E36" stroke-width="5" />
      <line x1="54" y1="-32" x2="54" y2="8" stroke="#7A4E36" stroke-width="3.5" />
      <line x1="36" y1="-12" x2="72" y2="-12" stroke="#7A4E36" stroke-width="3.5" />
    </g>
  `;

  // --- LAYER 4: RIPPLED STACKED PAPER RIVER RIBBONS & ARCHED CORRUGATED BRIDGE ---
  const riverAndBridge = `
    <!-- Stacked overlapping wavy cut-paper river layers -->
    ${cutPaper(
      [[-20, 1290], [220, 1255], [480, 1305], [760, 1250], [1100, 1285], [1100, 1650], [-20, 1650]],
      '#356E87',
      { shadow: 'url(#zShadow3)', seed: 301, jitter: 2.8 }
    )}
    ${cutPaper(
      [[-20, 1345], [240, 1315], [520, 1365], [810, 1312], [1100, 1348], [1100, 1650], [-20, 1650]],
      '#478CA6',
      { shadow: 'url(#zShadow2)', seed: 303, jitter: 2.6 }
    )}
    ${cutPaper(
      [[-20, 1412], [260, 1384], [560, 1428], [840, 1380], [1100, 1410], [1100, 1650], [-20, 1650]],
      '#68ACC2',
      { shadow: 'url(#zShadow2)', seed: 305, jitter: 2.4 }
    )}
    <!-- Crisp white cut-paper foam ripples centered cleanly inside open river -->
    ${cutPaper([[355, 1455], [495, 1445], [488, 1460], [348, 1468]], '#E8F4F5', { shadow: 'url(#zShadow1)', seed: 307, jitter: 1.4 })}
    ${cutPaper([[545, 1502], [678, 1492], [672, 1508], [538, 1516]], '#E8F4F5', { shadow: 'url(#zShadow1)', seed: 309, jitter: 1.4 })}

    <!-- Foreground mossy cut-paper riverbanks -->
    ${cutPaper([[-20, 1225], [275, 1245], [355, 1355], [240, 1525], [-20, 1545]], '#3C755E', { shadow: 'url(#zShadow3)', seed: 311, jitter: 3.0 })}
    ${cutPaper([[1100, 1220], [815, 1240], [728, 1365], [845, 1520], [1100, 1545]], '#3C755E', { shadow: 'url(#zShadow3)', seed: 313, jitter: 3.0 })}

    <!-- Arched Corrugated Kraft-Cardboard Bridge spanning the stream! -->
    <g id="cardboard-bridge">
      <!-- Bridge wooden railing posts -->
      ${[305, 420, 540, 660, 775].map((px, idx) => {
        const archY = 1218 - Math.sin(((px - 260) / 560) * Math.PI) * 56;
        return cutPaper([[px - 8, archY - 62], [px + 8, archY - 62], [px + 9, archY + 12], [px - 9, archY + 12]], '#9B6C47', {
          shadow: 'url(#zShadow2)', seed: 320 + idx * 3, jitter: 1.2, pattern: 'url(#corrugatedCraft)',
        });
      }).join('')}
      <!-- Handrail arc -->
      ${cutPaper(
        [[278, 1184], [415, 1138], [540, 1126], [665, 1138], [802, 1184], [802, 1204], [665, 1158], [540, 1146], [415, 1158], [278, 1204]],
        '#B68358',
        { shadow: 'url(#zShadow2)', seed: 340, jitter: 1.5, pattern: 'url(#corrugatedCraft)' }
      )}
      <!-- Main arched bridge deck -->
      ${cutPaper(
        [[245, 1266], [395, 1218], [540, 1205], [685, 1218], [835, 1266], [835, 1345], [690, 1288], [540, 1272], [390, 1288], [245, 1345]],
        '#A47249',
        { shadow: 'url(#zShadow3)', seed: 344, jitter: 2.0, pattern: 'url(#corrugatedCraft)' }
      )}
    </g>
  `;

  // --- LAYER 5: PAPER-CRAFT HEROES ON THE BRIDGE (TRAVELER + ORIGAMI FOX!) ---
  const bridgeCharacters = `
    <g id="paper-traveler">
      <!-- Legs -->
      ${cutPaper([[418, 1148], [442, 1148], [438, 1236], [416, 1236]], '#2D3C54', { shadow: 'url(#zShadow2)', seed: 360, jitter: 1.2 })}
      ${cutPaper([[454, 1148], [478, 1148], [486, 1234], [462, 1234]], '#2D3C54', { shadow: 'url(#zShadow2)', seed: 362, jitter: 1.2 })}
      <!-- Layered paper-craft hooded cloak (burnt ochre cardstock!) -->
      ${cutPaper([[406, 1022], [476, 1022], [516, 1166], [380, 1168]], '#D98C36', { shadow: 'url(#zShadow3)', seed: 364, jitter: 2.0 })}
      <!-- Folded lapel accent -->
      ${cutPaper([[446, 1024], [476, 1022], [514, 1164], [464, 1166]], '#E8A44A', { shadow: 'url(#zShadow1)', seed: 366, jitter: 1.5 })}
      <!-- Paper-craft crimson scarf -->
      ${cutPaper([[362, 1036], [414, 1018], [486, 1020], [482, 1054], [416, 1052], [354, 1068]], '#C9423B', { shadow: 'url(#zShadow2)', seed: 368, jitter: 1.6 })}
      <!-- Paper-doll head + knit beanie hat! -->
      ${cutPaper(sampleEllipse(448, 980, 38, 40, 14), '#F5D4B3', { shadow: 'url(#zShadow2)', seed: 370, jitter: 1.6 })}
      <!-- Tiny cut-paper eye & rosy cheek -->
      <circle cx="468" cy="978" r="4.2" fill="#23222A" />
      <circle cx="460" cy="990" r="7" fill="#E6877C" opacity="0.65" />
      <!-- Cut-paper beanie & pom-pom -->
      ${cutPaper([[404, 968], [416, 932], [456, 924], [488, 944], [492, 968]], '#387A7A', { shadow: 'url(#zShadow2)', seed: 372, jitter: 1.6 })}
      ${cutPaper(sampleEllipse(436, 918, 14, 14, 10), '#F6EFE2', { shadow: 'url(#zShadow1)', seed: 374, jitter: 1.4 })}
      <!-- Extended paper arm holding glowing vellum lantern -->
      ${cutPaper([[454, 1058], [526, 1072], [522, 1098], [452, 1092]], '#E8A44A', { shadow: 'url(#zShadow2)', seed: 376, jitter: 1.4 })}
      <!-- Glowing translucent vellum lantern -->
      <circle cx="536" cy="1130" r="64" fill="url(#vellumGlow)" />
      <line x1="528" y1="1084" x2="536" y2="1108" stroke="#2D2B33" stroke-width="3" />
      ${cutPaper([[520, 1108], [552, 1108], [548, 1152], [524, 1152]], '#FFF0A0', { shadow: 'url(#zShadow2)', seed: 378, jitter: 1.0 })}
      ${cutPaper([[514, 1108], [536, 1094], [558, 1108]], '#3B3640', { shadow: 'url(#zShadow1)', seed: 380, jitter: 1.0 })}
    </g>

    <!-- ADORABLE LAYERED SCISSOR-CUT RED FOX SITTING ON RIGHT SIDE OF BRIDGE! -->
    <g id="paper-fox">
      <!-- Fluffy cut-paper tail + glued white paper tip -->
      ${cutPaper([[658, 1198], [716, 1156], [748, 1178], [724, 1222], [658, 1226]], '#D95B2B', { shadow: 'url(#zShadow2)', seed: 390, jitter: 1.8 })}
      ${cutPaper([[708, 1162], [748, 1178], [734, 1204], [704, 1192]], '#FBF5E8', { shadow: 'url(#zShadow1)', seed: 392, jitter: 1.4 })}
      <!-- Seated fox torso -->
      ${cutPaper([[614, 1144], [662, 1152], [684, 1226], [608, 1226]], '#E36835', { shadow: 'url(#zShadow2)', seed: 394, jitter: 1.6 })}
      <!-- Cream chest bib glued on front -->
      ${cutPaper([[612, 1148], [642, 1156], [634, 1216], [608, 1210]], '#FAF2E1', { shadow: 'url(#zShadow1)', seed: 396, jitter: 1.3 })}
      <!-- Faceted origami-style fox head + triangular ears! -->
      ${cutPaper([[624, 1112], [636, 1078], [654, 1112]], '#C94B22', { shadow: 'url(#zShadow1)', seed: 398, jitter: 1.2 })}
      ${cutPaper([[646, 1114], [664, 1082], [674, 1120]], '#E36835', { shadow: 'url(#zShadow1)', seed: 400, jitter: 1.2 })}
      ${cutPaper([[582, 1136], [634, 1106], [674, 1122], [662, 1158], [616, 1158]], '#E8703A', { shadow: 'url(#zShadow2)', seed: 402, jitter: 1.5 })}
      <!-- White cheek triangle + cute black dot nose & eye -->
      ${cutPaper([[582, 1136], [628, 1134], [654, 1156], [616, 1158]], '#FAF2E1', { shadow: 'url(#zShadow1)', seed: 404, jitter: 1.2 })}
      <circle cx="584" cy="1136" r="5" fill="#232026" />
      <circle cx="624" cy="1126" r="4" fill="#232026" />
    </g>
  `;

  // --- LAYER 6: FOREGROUND LAYERED PINE TREES ---
  const foregroundPines = `
    ${paperPine(112, 1460, 1.35, '#2E6152', '#1C4038', 'url(#zShadow4)', 420)}
    ${paperPine(975, 1485, 1.3, '#2E6152', '#1C4038', 'url(#zShadow4)', 440)}
  `;

  // --- LAYER 7 (CLOSEST): DRAMATIC SHADOWBOX PROSCENIUM ARCH & SCISSOR-CUT FOREGROUND FERNS ---
  const shadowboxArch = `
    <g id="shadowbox-foreground-frame">
      <!-- Bottom foreground scalloped hillside & kraft border -->
      ${cutPaper(
        [[-30, 1595], [220, 1550], [450, 1625], [685, 1618], [895, 1545], [1110, 1595], [1110, 1950], [-30, 1950]],
        '#1D423D',
        { shadow: 'url(#zShadow4)', seed: 501, jitter: 3.0 }
      )}
      <!-- Cut-paper botanical fern fronds layered in foreground corners! -->
      ${cutPaper(
        [[20, 1790], [95, 1690], [160, 1630], [235, 1605], [200, 1675], [275, 1665], [210, 1735], [290, 1745], [185, 1810], [80, 1845]],
        '#367A63',
        { shadow: 'url(#zShadow4)', seed: 505, jitter: 2.0 }
      )}
      ${cutPaper(
        [[1060, 1785], [980, 1680], [905, 1625], [825, 1595], [865, 1670], [785, 1668], [860, 1735], [775, 1752], [890, 1815], [1005, 1845]],
        '#367A63',
        { shadow: 'url(#zShadow4)', seed: 509, jitter: 2.0 }
      )}
      <!-- Warm cream & coral paper flowers glued in bottom grass -->
      ${[
        [308, 1680, '#E87356'], [365, 1720, '#F5CE67'], [745, 1685, '#E87356'], [690, 1735, '#F6EFE0'],
      ].map(([fx, fy, col], i) => `
        <g filter="url(#zShadow2)">
          <circle cx="${fx}" cy="${fy - 10}" r="9" fill="${col}" />
          <circle cx="${fx + 10}" cy="${fy - 2}" r="9" fill="${col}" />
          <circle cx="${fx + 6}" cy="${fy + 10}" r="9" fill="${col}" />
          <circle cx="${fx - 6}" cy="${fy + 10}" r="9" fill="${col}" />
          <circle cx="${fx - 10}" cy="${fy - 2}" r="9" fill="${col}" />
          <circle cx="${fx}" cy="${fy}" r="6" fill="#2A2630" />
        </g>
      `).join('')}

      <!-- Top overhanging scalloped cut-paper forest canopy arch! -->
      ${cutPaper(
        [[-30, -30], [1110, -30], [1110, 275], [985, 225], [895, 145], [770, 108], [625, 86], [465, 92], [325, 124], [195, 165], [95, 235], [-30, 295]],
        '#173336',
        { shadow: 'url(#zShadow4)', seed: 520, jitter: 3.0 }
      )}

      <!-- Outer kraft-cardboard shadowbox matte frame around the 9:16 edge! -->
      <path d="M 0 0 H 1080 V 1920 H 0 Z M 46 46 V 1874 H 1034 V 46 Z" fill="#EFE4CE" fill-rule="evenodd" filter="url(#zShadow4)" />
      <rect x="46" y="46" width="988" height="1828" fill="none" stroke="#C9B799" stroke-width="4" />
    </g>
  `;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <defs>
    <linearGradient id="skyCardstock" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#192542" />
      <stop offset="55%" stop-color="#283B63" />
      <stop offset="100%" stop-color="#4B5B82" />
    </linearGradient>

    <linearGradient id="goldFoil" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFF2B0" />
      <stop offset="35%" stop-color="#E8B848" />
      <stop offset="70%" stop-color="#FFE082" />
      <stop offset="100%" stop-color="#B88224" />
    </linearGradient>

    <radialGradient id="vellumGlow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#FFF3A8" stop-opacity="0.88" />
      <stop offset="48%" stop-color="#FFB94E" stop-opacity="0.34" />
      <stop offset="100%" stop-color="#FFB94E" stop-opacity="0" />
    </radialGradient>

    <!-- Ribbed corrugated cardboard pattern -->
    <pattern id="corrugatedCraft" width="12" height="12" patternUnits="userSpaceOnUse">
      <rect width="5" height="12" fill="#000000" opacity="0.1" />
      <rect x="5" width="2" height="12" fill="#FFFFFF" opacity="0.08" />
    </pattern>

    <!-- Multi-plane physical Z-depth drop shadows (the heart of paper-cutout realism!) -->
    <filter id="zShadow1" x="-10%" y="-10%" width="125%" height="125%">
      <feDropShadow dx="3" dy="5" stdDeviation="3.5" flood-color="#0C101C" flood-opacity="0.34" />
    </filter>
    <filter id="zShadow2" x="-12%" y="-12%" width="130%" height="130%">
      <feDropShadow dx="6" dy="10" stdDeviation="7.5" flood-color="#0B0F1A" flood-opacity="0.44" />
    </filter>
    <filter id="zShadow3" x="-15%" y="-15%" width="135%" height="135%">
      <feDropShadow dx="9" dy="16" stdDeviation="12" flood-color="#0A0D18" flood-opacity="0.54" />
    </filter>
    <filter id="zShadow4" x="-15%" y="-15%" width="135%" height="135%">
      <feDropShadow dx="12" dy="22" stdDeviation="16" flood-color="#070A12" flood-opacity="0.65" />
    </filter>

    <!-- Inner glow for die-cut punched star holes -->
    <filter id="punchedHole" x="-50%" y="-50%" width="200%" height="200%">
      <feDropShadow dx="0" dy="0" stdDeviation="4" flood-color="#FFE699" flood-opacity="0.85" />
    </filter>

    <!-- Fibrous matte cotton cardstock texture across entire shadowbox -->
    <filter id="cardstockTexture" x="0%" y="0%" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.78" numOctaves="4" seed="61" result="fibers" />
      <feDiffuseLighting in="fibers" lighting-color="#FFFDF8" surfaceScale="1.4" result="lit">
        <feDistantLight azimuth="38" elevation="60" />
      </feDiffuseLighting>
      <feColorMatrix type="saturate" values="0.1" />
    </filter>
  </defs>

  <!-- Layer 1: Deep starry cardstock sky -->
  <rect width="${W}" height="${H}" fill="url(#skyCardstock)" />
  ${punchedStars}
  ${foilMoon}
  ${paperClouds}

  <!-- Layer 2: Far scissor-cut mountains -->
  ${mountainLayers}

  <!-- Layer 3: Mid-ground hill & cottage -->
  ${cottageLayer}

  <!-- Layer 4: Layered paper river & corrugated bridge -->
  ${riverAndBridge}

  <!-- Layer 5: Paper-craft traveler & origami fox -->
  ${bridgeCharacters}

  <!-- Layer 6: Foreground pines -->
  ${foregroundPines}

  <!-- Layer 7: Shadowbox proscenium arch & kraft frame -->
  ${shadowboxArch}

  <!-- Subtle matte cardstock fiber texture across the physical diorama -->
  <rect width="${W}" height="${H}" filter="url(#cardstockTexture)" opacity="0.18" style="mix-blend-mode: multiply;" pointer-events="none" />
</svg>`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const svg = buildStyle05Svg();
  const outDir = path.resolve('out/code-art-style-samples');
  renderSvgToPng(
    svg,
    path.join(outDir, '05_layered_paper_cutout.svg'),
    path.join(outDir, '05_layered_paper_cutout.png')
  );
  console.log('Rendered 05_layered_paper_cutout.png');
}
