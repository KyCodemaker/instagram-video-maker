import path from 'node:path';
import { W, H, createRng, renderSvgToPng } from './utils.mjs';

export function buildStyle04Svg() {
  const rng = createRng(404);

  // Mid-Century UPA Palette (Saul Bass / Mary Blair / 1950s Atomic Diner!)
  const cream = '#F7EED8';
  const tealDark = '#18545C';
  const tealMid = '#287B80';
  const tealLight = '#58A8A4';
  const mustard = '#E9B23B';
  const vermilion = '#DF4B34';
  const coral = '#F07556';
  const espresso = '#261D1A';
  const walnut = '#7A452B';

  // Helper: 1950s atomic starburst sparkle
  function atomicStar(cx, cy, r, col = mustard) {
    return `<path d="M ${cx} ${cy - r} Q ${cx + r * 0.14} ${cy - r * 0.14} ${cx + r} ${cy} Q ${cx + r * 0.14} ${cy + r * 0.14} ${cx} ${cy + r} Q ${cx - r * 0.14} ${cy + r * 0.14} ${cx - r} ${cy} Q ${cx - r * 0.14} ${cy - r * 0.14} ${cx} ${cy - r} Z" fill="${col}" />`;
  }

  // Retro 1950s sunburst wall clock (asymmetric mid-century brass spikes!)
  const clockSpikes = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    const rOuter = i % 2 === 0 ? 118 : 88;
    const x1 = 540 + Math.cos(a) * 44;
    const y1 = 290 + Math.sin(a) * 44;
    const x2 = 540 + Math.cos(a) * rOuter;
    const y2 = 290 + Math.sin(a) * rOuter;
    const dot = i % 2 === 0 ? `<circle cx="${x2.toFixed(1)}" cy="${y2.toFixed(1)}" r="8" fill="${vermilion}" />` : '';
    return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${mustard}" stroke-width="5" stroke-linecap="round" />${dot}`;
  }).join('');

  // Geometric retro ceramic backsplash tiles (tilted subtle grid!)
  const tiles = [];
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 11; col++) {
      const tx = 18 + col * 96;
      const ty = 640 + row * 72;
      const isAlt = (row + col) % 2 === 0;
      const fill = isAlt ? '#20686E' : '#2C7E83';
      tiles.push(`<rect x="${tx}" y="${ty}" width="88" height="64" fill="${fill}" />`);
      if ((row === 1 && col % 3 === 1) || (row === 2 && col % 4 === 2)) {
        tiles.push(atomicStar(tx + 44, ty + 32, 16, mustard));
      }
    }
  }

  // Retro checkerboard perspective diner floor!
  const floorSquares = [];
  const rows = 8;
  for (let r = 0; r < rows; r++) {
    const t0 = r / rows;
    const t1 = (r + 1) / rows;
    const y0 = 1480 + t0 * t0 * 440;
    const y1 = 1480 + t1 * t1 * 440;
    const cols = 8;
    for (let c = -2; c < cols + 2; c++) {
      const s0 = 1 + t0 * 0.9;
      const s1 = 1 + t1 * 0.9;
      const x0a = 540 + ((c - cols / 2) * 145) * s0;
      const x0b = 540 + ((c + 1 - cols / 2) * 145) * s0;
      const x1a = 540 + ((c - cols / 2) * 145) * s1;
      const x1b = 540 + ((c + 1 - cols / 2) * 145) * s1;
      const isDark = (r + c + 20) % 2 === 0;
      floorSquares.push(
        `<polygon points="${x0a.toFixed(1)},${y0.toFixed(1)} ${x0b.toFixed(1)},${y0.toFixed(1)} ${x1b.toFixed(1)},${y1.toFixed(1)} ${x1a.toFixed(1)},${y1.toFixed(1)}" fill="${isDark ? tealDark : cream}" />`
      );
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <defs>
    <!-- Subtle vintage 1950s screenprint / paper grain -->
    <filter id="retroPrint" x="0%" y="0%" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.72" numOctaves="3" seed="55" result="n" />
      <feColorMatrix type="saturate" values="0" />
      <feComponentTransfer>
        <feFuncA type="linear" slope="0.09" />
      </feComponentTransfer>
    </filter>

    <pattern id="halftoneDots" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(28)">
      <circle cx="4" cy="4" r="2.2" fill="${espresso}" opacity="0.16" />
    </pattern>

    <pattern id="diagonalStripes" width="18" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
      <rect width="7" height="18" fill="${espresso}" opacity="0.18" />
    </pattern>
  </defs>

  <!-- UPPER WALL: Crisp Mid-Century Cream & Angled Teal Color-Block -->
  <rect width="${W}" height="${H}" fill="${cream}" />
  <polygon points="0,0 1080,0 1080,640 0,640" fill="${tealDark}" />
  <!-- Geometric diagonal accent band behind clock -->
  <polygon points="0,0 440,0 245,640 0,640" fill="${tealMid}" />
  <polygon points="720,0 1080,0 1080,640 895,640" fill="#13454C" />

  <!-- Mid-century Atomic Sunburst Wall Clock -->
  <g id="sunburst-clock">
    ${clockSpikes}
    <circle cx="540" cy="290" r="52" fill="${cream}" />
    <circle cx="540" cy="290" r="42" fill="none" stroke="${tealDark}" stroke-width="4" />
    <line x1="540" y1="290" x2="540" y2="260" stroke="${espresso}" stroke-width="5.5" stroke-linecap="round" />
    <line x1="540" y1="290" x2="564" y2="298" stroke="${vermilion}" stroke-width="4.5" stroke-linecap="round" />
    <circle cx="540" cy="290" r="6" fill="${espresso}" />
  </g>

  <!-- Hanging Mid-Century Cone Pendant Lamps + Crisp Graphic Light Cones! -->
  <g id="pendant-lamps">
    <!-- Left pendant lamp -->
    <line x1="255" y1="0" x2="255" y2="395" stroke="${espresso}" stroke-width="5" />
    <polygon points="205,470 305,470 505,1290 15,1290" fill="${mustard}" opacity="0.16" />
    <polygon points="235,395 275,395 312,472 198,472" fill="${vermilion}" />
    <polygon points="262,395 275,395 312,472 282,472" fill="#B53220" />
    <ellipse cx="255" cy="472" rx="57" ry="11" fill="${mustard}" />

    <!-- Right pendant lamp -->
    <line x1="825" y1="0" x2="825" y2="365" stroke="${espresso}" stroke-width="5" />
    <polygon points="775,440 875,440 1065,1290 585,1290" fill="${mustard}" opacity="0.16" />
    <polygon points="805,365 845,365 882,442 768,442" fill="${mustard}" />
    <polygon points="832,365 845,365 882,442 852,442" fill="#C98F22" />
    <ellipse cx="825" cy="442" rx="57" ry="11" fill="${cream}" />
  </g>

  <!-- Retro Diner Backsplash Tiles -->
  <rect x="0" y="635" width="${W}" height="310" fill="${tealDark}" />
  ${tiles.join('')}
  <!-- Mid-century floating shelf mounted cleanly above the beatnik's beret! -->
  <polygon points="48,596 405,596 395,614 38,614" fill="${walnut}" />
  <rect x="78" y="516" width="44" height="80" fill="${vermilion}" />
  <rect x="78" y="506" width="44" height="14" fill="${mustard}" />
  <polygon points="154,596 168,520 214,520 228,596" fill="${cream}" />
  <rect x="172" y="542" width="38" height="22" fill="${tealLight}" />
  <circle cx="295" cy="554" r="42" fill="${espresso}" />
  <circle cx="295" cy="554" r="15" fill="${coral}" />
  <circle cx="295" cy="554" r="4" fill="${cream}" />

  <!-- Lower Diner Wall -->
  <rect x="0" y="940" width="${W}" height="545" fill="${cream}" />
  <rect x="0" y="940" width="${W}" height="545" fill="url(#halftoneDots)" />

  <!-- Perspective Checkerboard Floor -->
  <g id="checkerboard-floor">
    ${floorSquares.join('')}
    <rect x="0" y="1480" width="${W}" height="18" fill="${espresso}" opacity="0.22" />
  </g>

  <!-- === CHARACTER 1 (RIGHT): CHEERFUL 1950s BARISTA BEHIND COUNTER (LINELESS UPA GEOMETRY!) === -->
  <g id="upa-barista">
    <!-- Crisp trapezoidal retro mint-chambray diner uniform torso (pops against cream wall!) -->
    <polygon points="695,888 892,882 938,1165 656,1165" fill="#C9E3DF" />
    <polygon points="815,885 892,882 938,1165 842,1165" fill="#A9CFCB" />
    <!-- Bright vermilion bowtie (two crisp triangles + square!) -->
    <polygon points="764,895 796,912 764,929" fill="${vermilion}" />
    <polygon points="828,895 796,912 828,929" fill="${vermilion}" />
    <rect x="789" y="905" width="14" height="14" fill="#B53220" />
    <!-- Pocket with subtle stripe -->
    <polygon points="835,965 882,965 886,1012 838,1012" fill="${tealLight}" />

    <!-- Sleek angular neck -->
    <polygon points="776,832 820,832 814,904 780,904" fill="#F0B98E" />

    <!-- Iconic UPA Geometric Head (sharp tilted rectangle + crisp triangular nose!) -->
    <polygon points="738,708 866,698 854,846 742,848" fill="#F6C8A0" />
    <!-- Geometric shadow plane splitting face cleanly in two! -->
    <polygon points="808,702 866,698 854,846 802,847" fill="#E5AE82" />
    <!-- Sharp triangular mid-century nose -->
    <polygon points="740,756 704,788 742,794" fill="#F6C8A0" />
    <!-- Crisp cheerful minimalist dot eye, eyebrow bar & arched smile -->
    <rect x="748" y="742" width="24" height="7" fill="${espresso}" />
    <circle cx="760" cy="762" r="6" fill="${espresso}" />
    <path d="M 744 812 Q 768 828 794 810 Z" fill="${espresso}" />
    <path d="M 756 818 Q 768 824 782 817" stroke="${cream}" stroke-width="4" fill="none" />
    <!-- Rosy geometric circle cheek -->
    <circle cx="786" cy="792" r="14" fill="${coral}" opacity="0.52" />
    <!-- Hair wedge & iconic 1950s slanted paper diner cap! -->
    <polygon points="820,702 874,704 868,782 836,770" fill="${walnut}" />
    <polygon points="736,708 880,686 862,626 718,656" fill="${cream}" />
    <polygon points="724,678 874,654 880,686 736,708" fill="${vermilion}" />

    <!-- Angular pouring arm reaching left with chrome diamond coffee pot! -->
    <polygon points="712,924 756,942 664,1045 628,1016" fill="#C9E3DF" />
    <!-- Stylized flat hand -->
    <polygon points="628,1014 662,1036 638,1064 606,1044" fill="#F6C8A0" />

    <!-- Atomic-age slanted glass/chrome coffee carafe pouring steaming arc! -->
    <g transform="translate(568 1030) rotate(-32)">
      <polygon points="-44,36 44,36 24,-34 -24,-34" fill="${tealLight}" opacity="0.82" />
      <polygon points="-38,36 38,36 30,2 -30,2" fill="${espresso}" />
      <rect x="-28" y="-44" width="56" height="14" fill="${mustard}" />
      <!-- Angular handle -->
      <path d="M 24 -26 L 56 -26 L 48 20 L 32 20" fill="none" stroke="${espresso}" stroke-width="10" stroke-linejoin="miter" />
    </g>
    <!-- Crisp graphic coffee pour stream into cup! -->
    <path d="M 526 1054 Q 492 1085 486 1152" fill="none" stroke="${espresso}" stroke-width="9" stroke-linecap="round" />
    <path d="M 524 1054 Q 496 1085 490 1150" fill="none" stroke="${walnut}" stroke-width="3.5" stroke-linecap="round" />
  </g>

  <!-- === MID-CENTURY BOOMERANG DINER COUNTER === -->
  <g id="diner-counter">
    <!-- Counter front panel (mustard & ribbed walnut stripes!) -->
    <polygon points="290,1205 1080,1205 1080,1515 335,1515" fill="${mustard}" />
    <polygon points="290,1205 1080,1205 1080,1515 335,1515" fill="url(#diagonalStripes)" />
    <!-- Bold vermilion horizontal racing stripe -->
    <polygon points="304,1298 1080,1298 1080,1346 312,1346" fill="${vermilion}" />
    <polygon points="322,1470 1080,1470 1080,1515 335,1515" fill="${espresso}" />
    <!-- Overhanging Formica boomerang countertop -->
    <polygon points="240,1152 1080,1152 1080,1208 268,1208" fill="${cream}" />
    <polygon points="268,1194 1080,1194 1080,1212 276,1212" fill="${tealLight}" />

    <!-- Geometric Ceramic Coffee Cup & Saucer + Stylized Graphic Steam Swirls -->
    <ellipse cx="484" cy="1164" rx="52" ry="11" fill="${vermilion}" />
    <polygon points="452,1112 516,1112 504,1160 464,1160" fill="${cream}" />
    <polygon points="484,1112 516,1112 504,1160 484,1160" fill="#E3D7BD" />
    <path d="M 514 1122 L 534 1122 L 528 1146 L 508 1146" fill="none" stroke="${cream}" stroke-width="7" />
    <!-- Stylized mid-century squiggle steam -->
    <path d="M 468 1096 Q 450 1068 472 1040 Q 492 1012 470 982" fill="none" stroke="${cream}" stroke-width="6" stroke-linecap="round" opacity="0.88" />
    <path d="M 500 1090 Q 518 1062 496 1034 Q 478 1008 502 984" fill="none" stroke="${mustard}" stroke-width="4.5" stroke-linecap="round" opacity="0.8" />

    <!-- Retro Pie Dome & Pie Slice on Counter -->
    <polygon points="835,1158 955,1158 942,1170 848,1170" fill="${tealMid}" />
    <polygon points="856,1156 934,1156 926,1116 864,1132" fill="${mustard}" />
    <polygon points="856,1156 934,1156 930,1138 860,1144" fill="${vermilion}" />
    <path d="M 838 1156 A 58 64 0 0 1 954 1156 Z" fill="${tealLight}" opacity="0.32" />
    <circle cx="896" cy="1086" r="9" fill="${cream}" />
  </g>

  <!-- === CHARACTER 2 (LEFT): COOL 1950s BEATNIK / JAZZ MUSICIAN ON SPLAYED DINER STOOL === -->
  <g id="upa-beatnik">
    <!-- Classic 1950s splayed-leg chrome & vinyl barstool! -->
    <polygon points="158,1440 176,1440 104,1855 82,1855" fill="${espresso}" />
    <polygon points="292,1440 310,1440 374,1855 352,1855" fill="${espresso}" />
    <polygon points="224,1440 242,1440 238,1815 220,1815" fill="#4A3F3A" />
    <!-- Footrest ring -->
    <rect x="115" y="1685" width="234" height="14" rx="4" fill="${tealLight}" />
    <!-- Thick vermilion vinyl cushion -->
    <polygon points="118,1395 344,1395 332,1448 130,1448" fill="${vermilion}" />
    <polygon points="118,1395 344,1395 340,1414 122,1414" fill="${coral}" />

    <!-- Tapered sleek mid-century legs & ultra-pointy jazz shoes! -->
    <polygon points="210,1315 322,1352 386,1638 346,1648 272,1412 168,1404" fill="${tealDark}" />
    <polygon points="262,1360 322,1352 386,1638 364,1644" fill="#103B42" />
    <!-- Pointy black mid-century shoes -->
    <polygon points="342,1636 388,1628 456,1668 338,1672" fill="${espresso}" />
    <polygon points="274,1666 320,1658 386,1696 270,1700" fill="#3D312C" />

    <!-- Bold sleek black turtleneck wedge torso (iconic UPA silhouette!) -->
    <polygon points="122,922 268,904 316,1338 112,1382 76,1140" fill="${espresso}" />
    <!-- Graphic teal lapel/vest accent wedge -->
    <polygon points="222,912 268,904 294,1190 236,1170" fill="#382C28" />
    <!-- Turtleneck collar cylinder -->
    <polygon points="168,856 238,852 246,924 162,926" fill="${espresso}" />

    <!-- Angular geometric profile head facing right toward coffee! -->
    <polygon points="144,704 268,696 278,842 158,862" fill="#F2BE94" />
    <polygon points="144,704 202,700 206,854 158,862" fill="#DF9F73" />
    <!-- Sharp triangular nose jutting right -->
    <polygon points="270,746 312,780 274,788" fill="#F2BE94" />
    <!-- Cool beatnik goatee & relaxed smile -->
    <polygon points="246,844 278,842 268,872" fill="${espresso}" />
    <line x1="234" y1="818" x2="268" y2="814" stroke="${espresso}" stroke-width="5" stroke-linecap="round" />
    <!-- Cool thick-rimmed geometric jazz spectacles! -->
    <rect x="234" y="736" width="38" height="28" fill="${cream}" />
    <rect x="234" y="736" width="38" height="28" fill="none" stroke="${espresso}" stroke-width="6.5" />
    <circle cx="256" cy="750" r="5" fill="${espresso}" />
    <line x1="176" y1="748" x2="234" y2="748" stroke="${espresso}" stroke-width="5.5" />
    <!-- Sleek angular hair & jaunty tilted vermilion beret! -->
    <polygon points="134,704 218,700 186,784 142,786" fill="${espresso}" />
    <polygon points="104,686 272,642 290,688 122,718" fill="${vermilion}" />
    <polygon points="186,650 202,626 212,652" fill="${vermilion}" />

    <!-- Reaching geometric arm resting elbow near counter -->
    <polygon points="154,978 214,966 320,1112 438,1124 434,1164 286,1166 138,1044" fill="${espresso}" />
    <!-- Stylized geometric hand with long playful fingers -->
    <polygon points="434,1122 478,1114 484,1134 452,1148 432,1158" fill="#F2BE94" />
  </g>

  <!-- Playful Mid-Century Floating Atomic Sparkles & Offset Graphic Accents -->
  ${atomicStar(112, 165, 28, mustard)}
  ${atomicStar(955, 195, 22, coral)}
  ${atomicStar(438, 138, 16, cream)}
  ${atomicStar(636, 488, 18, cream)}
  ${atomicStar(145, 515, 20, mustard)}

  <!-- Subtle vintage 1950s print texture overlay -->
  <rect width="${W}" height="${H}" filter="url(#retroPrint)" pointer-events="none" />
</svg>`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const svg = buildStyle04Svg();
  const outDir = path.resolve('out/code-art-style-samples');
  renderSvgToPng(
    svg,
    path.join(outDir, '04_retro_upa_geometric_cartoon.svg'),
    path.join(outDir, '04_retro_upa_geometric_cartoon.png')
  );
  console.log('Rendered 04_retro_upa_geometric_cartoon.png');
}
