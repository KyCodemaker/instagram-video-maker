import path from 'node:path';
import { W, H, createRng, renderSvgToPng } from './utils.mjs';

export function buildStyle03Svg() {
  const rng = createRng(3033);
  const ink = '#241833';        // Rich deep plum-espresso outer silhouette ink
  const warmInk = '#472530';    // Warm chestnut-plum inner detail linework for skin & clothes
  const foliageInk = '#152A36'; // Deep pine-navy outline for foreground foliage

  // Helper: Organic windswept studio-TV pine tree (asymmetric curved boughs — NEVER clip-art cones!)
  function studioPine(x, y, s, colLit, colMid, colDark, outlined = true) {
    const st = outlined ? `stroke="${foliageInk}" stroke-width="${(3.8 / Math.sqrt(s)).toFixed(1)}" stroke-linejoin="round"` : '';
    return `
      <g transform="translate(${x} ${y}) scale(${s})">
        <path d="M -9 -18 L 8 -18 L 13 42 L -14 42 Z" fill="#462F3F" ${st} />
        <!-- Layered organic asymmetric boughs -->
        <path d="M -4 -236 C 14 -202 36 -172 48 -144 C 34 -146 22 -142 16 -136 C 42 -106 64 -74 74 -44 C 54 -48 36 -44 26 -36 C 56 -6 80 18 88 46 C 40 58 -40 58 -86 44 C -74 14 -50 -10 -24 -36 C -36 -44 -54 -46 -72 -42 C -58 -76 -38 -108 -14 -136 C -22 -142 -36 -144 -48 -140 C -34 -172 -16 -202 -4 -236 Z" fill="${colMid}" ${st} />
        <!-- Left sunlit/moonlit rim volume -->
        <path d="M -4 -234 C -16 -202 -32 -172 -44 -142 C -26 -144 -14 -138 -8 -134 C -32 -106 -52 -74 -66 -44 C -44 -46 -28 -40 -18 -34 C -44 -8 -66 16 -80 42 C -46 50 -20 50 -8 48 C -22 14 -16 -20 -6 -48 C -16 -86 -10 -150 -4 -234 Z" fill="${colLit}" opacity="0.72" />
        <!-- Right deep cel shadow -->
        <path d="M 6 -180 C 24 -152 38 -138 46 -142 C 34 -110 56 -72 72 -44 C 46 -46 34 -42 26 -36 C 54 -6 76 18 84 44 C 46 54 18 54 4 50 C 20 14 14 -24 6 -58 C 14 -96 10 -142 6 -180 Z" fill="${colDark}" opacity="0.62" />
      </g>
    `;
  }

  // Helper: Storybook hillside cottage with curved eaves, stone chimney & warm window glow
  function hillsideCottage(x, y, s = 1) {
    return `
      <g transform="translate(${x} ${y}) scale(${s})">
        <ellipse cx="0" cy="18" rx="46" ry="12" fill="#1A1530" opacity="0.45" />
        <!-- Chimney & subtle curling twilight smoke -->
        <rect x="18" y="-66" width="12" height="28" rx="2" fill="#5A3954" stroke="${ink}" stroke-width="2.2" />
        <path d="M 24 -70 Q 16 -90 28 -108 Q 40 -126 26 -144" fill="none" stroke="#D5B8CF" stroke-width="5" stroke-linecap="round" opacity="0.34" />
        <!-- Warm plaster cottage walls -->
        <path d="M -36 -30 L 36 -30 L 38 14 L -38 14 Z" fill="#634B7A" stroke="${ink}" stroke-width="2.6" stroke-linejoin="round" />
        <path d="M 8 -30 L 36 -30 L 38 14 L 8 14 Z" fill="#47345E" />
        <!-- Sweeping curved storybook slate roof -->
        <path d="M -48 -24 Q -22 -44 0 -72 Q 22 -44 48 -24 Q 24 -28 0 -28 Q -24 -28 -48 -24 Z" fill="#9E4B63" stroke="${ink}" stroke-width="2.8" stroke-linejoin="round" />
        <!-- Warm glowing arched windows -->
        <circle cx="-16" cy="-8" r="32" fill="#FFD166" opacity="0.22" />
        <circle cx="16" cy="-8" r="32" fill="#FFD166" opacity="0.22" />
        <path d="M -24 -12 A 8 8 0 0 1 -8 -12 L -8 2 L -24 2 Z" fill="#FFE68C" stroke="${ink}" stroke-width="2.2" />
        <path d="M 8 -12 A 8 8 0 0 1 24 -12 L 24 2 L 8 2 Z" fill="#FFE68C" stroke="${ink}" stroke-width="2.2" />
      </g>
    `;
  }

  // Rich starry twilight sky + soft aurora nebula ribbon
  const stars = Array.from({ length: 54 }, (_, i) => {
    const sx = 30 + rng() * 1020;
    const sy = 35 + rng() * 680;
    const r = 1.8 + rng() * 3.8;
    if (i % 8 === 0) {
      const sz = r * 3.1;
      return `<path d="M ${sx} ${sy - sz} Q ${sx} ${sy} ${sx + sz} ${sy} Q ${sx} ${sy} ${sx} ${sy + sz} Q ${sx} ${sy} ${sx - sz} ${sy} Q ${sx} ${sy} ${sx} ${sy - sz} Z" fill="#FFF7CC" opacity="${(0.65 + rng() * 0.35).toFixed(2)}" />`;
    }
    return `<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="${r.toFixed(1)}" fill="#FFF6C9" opacity="${(0.35 + rng() * 0.58).toFixed(2)}" />`;
  }).join('');

  // Painterly layered twilight clouds with warm peach-gold undersides (Ghibli/Hilda vibe!)
  const clouds = `
    <g id="painterly-clouds">
      <path d="M -30 432 C 18 386 78 372 135 394 C 176 334 268 326 322 372 C 368 358 418 386 430 434 C 310 448 110 452 -30 432 Z" fill="#634B87" opacity="0.78" />
      <path d="M -30 424 C 90 418 245 412 426 426 C 392 446 215 452 -30 438 Z" fill="#F2A794" opacity="0.58" />
      <path d="M 148 370 C 194 342 260 342 304 374 C 262 362 204 362 148 370 Z" fill="#9E7EB8" opacity="0.45" />

      <path d="M 635 558 C 675 516 736 508 788 524 C 836 462 938 456 998 504 C 1046 492 1085 516 1110 554 L 1110 584 C 950 594 765 590 635 558 Z" fill="#5D4682" opacity="0.76" />
      <path d="M 638 558 C 770 552 945 546 1110 562 L 1110 584 C 940 592 762 588 638 566 Z" fill="#F5AF92" opacity="0.56" />
    </g>
  `;

  // Layered atmospheric mountain valleys & glowing hillside village
  const landscape = `
    <g id="tv-painted-background">
      <!-- Distant jagged indigo peaks with warm twilight rim light -->
      <path d="M -10 892 L 145 702 L 292 818 L 472 636 L 656 806 L 842 674 L 1018 784 L 1090 726 L 1090 1180 L -10 1180 Z" fill="#4B3B70" />
      <path d="M 472 636 L 656 806 L 606 812 L 472 674 Z" fill="#8C6EA8" opacity="0.52" />
      <path d="M 842 674 L 1018 784 L 972 790 L 842 706 Z" fill="#8C6EA8" opacity="0.48" />
      <path d="M 145 702 L 292 818 L 254 822 L 145 734 Z" fill="#7D629C" opacity="0.42" />

      <!-- Mid-distance misty pine valley -->
      <path d="M -10 956 Q 230 848 530 952 Q 815 1044 1090 905 L 1090 1320 L -10 1320 Z" fill="#372C59" />
      <!-- Moonlit river winding cleanly across far right valley -->
      <path d="M 922 938 Q 842 992 912 1048 Q 982 1104 868 1170 L 952 1170 Q 1036 1108 964 1046 Q 906 992 972 938 Z" fill="#92B4D4" opacity="0.54" />
      <path d="M 934 944 Q 866 994 926 1048 Q 988 1102 892 1164" fill="none" stroke="#FFF3BC" stroke-width="3.5" stroke-linecap="round" opacity="0.52" />

      <!-- Warm lavender-peach valley mist veil -->
      <rect x="0" y="860" width="${W}" height="340" fill="url(#valleyMist)" />

      <!-- Mid-ground dark evergreen ridge + glowing hillside village cottages -->
      <path d="M -10 1122 Q 250 1018 560 1126 Q 845 1222 1090 1082 L 1090 1480 L -10 1480 Z" fill="#2A244A" />
      <!-- Distant soft-lined forest trees (atmospheric depth!) -->
      ${studioPine(96, 1118, 0.66, '#3B5C6E', '#2D475C', '#1D3044', false)}
      ${studioPine(272, 1142, 0.56, '#3B5C6E', '#2D475C', '#1D3044', false)}
      ${studioPine(995, 1122, 0.78, '#365466', '#284054', '#1B2D40', false)}
      ${studioPine(1055, 1168, 0.68, '#304B5E', '#243A4E', '#172738', false)}

      <!-- Cozy lantern-lit cottages nestled on the valley ridge -->
      ${hillsideCottage(774, 1138, 0.94)}
      ${hillsideCottage(896, 1098, 0.76)}
      ${hillsideCottage(176, 1096, 0.84)}
    </g>
  `;

  // Foreground mossy stone overlook + rich grassy cliff + dark framing foliage
  const foregroundOverlook = `
    <g id="foreground-overlook">
      <!-- Sweeping grassy hilltop -->
      <path d="M -20 1455 C 195 1372 440 1368 685 1425 C 845 1462 985 1435 1100 1392 L 1100 1940 L -20 1940 Z" fill="#376B5B" stroke="${foliageInk}" stroke-width="6" />
      <!-- Graphic two-tone cel shadow across lower hillside -->
      <path d="M -20 1588 C 260 1518 575 1538 825 1618 C 945 1656 1035 1630 1100 1605 L 1100 1940 L -20 1940 Z" fill="#224A47" />
      <!-- Golden lantern-bounce light pool on the grass under the explorer! -->
      <ellipse cx="585" cy="1520" rx="235" ry="68" fill="url(#grassLanternPool)" />

      <!-- Weathered mossy stone ledge / trail rocks -->
      <path d="M 792 1622 C 792 1554 855 1512 938 1524 C 1004 1534 1038 1584 1028 1642 C 958 1666 848 1664 792 1622 Z" fill="#5D5978" stroke="${ink}" stroke-width="5.5" stroke-linejoin="round" />
      <path d="M 806 1612 C 858 1644 958 1648 1022 1630 C 1014 1594 988 1572 954 1566 C 910 1586 854 1592 806 1612 Z" fill="#423F5C" />
      <!-- Plush moss draped over top of boulder -->
      <path d="M 838 1546 C 882 1518 952 1520 988 1548 C 966 1564 934 1552 912 1568 C 888 1554 858 1564 838 1546 Z" fill="#5C946E" stroke="${foliageInk}" stroke-width="4" stroke-linejoin="round" />
      <path d="M 852 1536 C 892 1522 938 1524 970 1540" fill="none" stroke="#A6D98C" stroke-width="5.5" stroke-linecap="round" />

      <!-- Framing left & right organic pines -->
      ${studioPine(44, 1465, 1.38, '#3B786B', '#285754', '#183A3D', true)}
      ${studioPine(1048, 1505, 1.24, '#366E64', '#244F4E', '#153438', true)}

      <!-- Expressive curved grass blades & glowing evening wildflowers -->
      ${[
        [185, 1488], [268, 1552], [352, 1462], [702, 1484], [835, 1505], [150, 1712], [755, 1745],
      ].map(([gx, gy], idx) => `
        <path d="M ${gx} ${gy} Q ${gx - 14} ${gy - 22} ${gx - 22} ${gy - 28} Q ${gx - 6} ${gy - 14} ${gx - 2} ${gy} Q ${gx + 4} ${gy - 26} ${gx + 9} ${gy - 36} Q ${gx + 9} ${gy - 16} ${gx + 11} ${gy} Q ${gx + 20} ${gy - 18} ${gx + 28} ${gy - 22} Q ${gx + 16} ${gy - 8} ${gx + 14} ${gy} Z" fill="#1C3F40" stroke="${foliageInk}" stroke-width="2.8" stroke-linejoin="round" />
        ${idx % 2 === 0 ? `<circle cx="${gx + 10}" cy="${gy - 36}" r="6" fill="#FFE285" stroke="${ink}" stroke-width="2.5" />` : ''}
      `).join('')}

      <!-- Grounded character contact shadow -->
      <ellipse cx="468" cy="1628" rx="145" ry="30" fill="#142C30" opacity="0.72" />
    </g>
  `;

  // --- HERO CHARACTER: PRESTIGE TV ANIMATION EXPLORER LEANING FORWARD IN WONDER! ---
  // Dynamic forward-leaning silhouette, windswept layered hair with glossy specular bands, expressive curved eyes with iris gradients & lashes, layered oversized hoodie + scarf + satchel, 4-fingered expressive hands reaching gently toward a glowing firefly!
  const heroCharacter = `
    <g id="prestige-tv-explorer">
      <!-- Adventure canvas backpack + rolled teal camp mat + brass carabiner -->
      <g transform="rotate(-8 340 1240)">
        <path d="M 278 1138 C 254 1164 252 1268 272 1344 C 288 1384 358 1388 394 1364 L 392 1126 C 352 1118 302 1120 278 1138 Z" fill="#D44842" stroke="${ink}" stroke-width="6" stroke-linejoin="round" />
        <path d="M 268 1244 C 296 1256 344 1256 386 1244 L 386 1354 C 354 1376 292 1374 274 1338 Z" fill="#A82F32" />
        <!-- Flap & leather buckle strap -->
        <path d="M 274 1146 C 308 1134 356 1134 390 1146 L 388 1218 C 348 1230 302 1228 272 1214 Z" fill="#E65D53" stroke="${ink}" stroke-width="5" stroke-linejoin="round" />
        <rect x="314" y="1192" width="22" height="58" rx="6" fill="#6E3B2E" stroke="${ink}" stroke-width="4" />
        <rect x="310" y="1218" width="30" height="18" rx="4" fill="#F2C14E" stroke="${ink}" stroke-width="3.5" />
        <!-- Rolled teal sleeping pad -->
        <rect x="266" y="1084" width="106" height="48" rx="24" fill="#3EA69B" stroke="${ink}" stroke-width="5.5" />
        <path d="M 274 1116 C 304 1128 344 1128 368 1114 C 362 1128 344 1132 292 1132 C 278 1132 272 1124 274 1116 Z" fill="#277573" />
        <rect x="294" y="1084" width="14" height="48" fill="#E6B24C" stroke="${ink}" stroke-width="3.5" />
        <rect x="336" y="1084" width="14" height="48" fill="#E6B24C" stroke="${ink}" stroke-width="3.5" />
      </g>

      <!-- Dynamic striding legs (leaning gently forward in curiosity — not stiff vertical sticks!) -->
      <!-- Back leg (left) -->
      <path d="M 384 1408 L 434 1412 L 404 1574 L 358 1568 Z" fill="#2A3152" stroke="${ink}" stroke-width="5.5" stroke-linejoin="round" />
      <!-- Front leg (right, stepped forward) -->
      <path d="M 468 1408 L 520 1408 L 546 1572 L 496 1576 Z" fill="#363F66" stroke="${ink}" stroke-width="5.5" stroke-linejoin="round" />
      <!-- Ribbed cream hiking socks peeking above boots -->
      <rect x="352" y="1548" width="56" height="24" rx="6" fill="#F4EBD6" stroke="${ink}" stroke-width="4" transform="rotate(6 380 1560)" />
      <rect x="492" y="1552" width="58" height="24" rx="6" fill="#F4EBD6" stroke="${ink}" stroke-width="4" transform="rotate(-4 520 1564)" />

      <!-- Chunky expressive laced leather hiking boots -->
      <!-- Back boot -->
      <path d="M 346 1566 L 408 1570 L 414 1604 C 442 1608 456 1622 452 1638 L 336 1636 C 334 1604 338 1582 346 1566 Z" fill="#7D323E" stroke="${ink}" stroke-width="5.5" stroke-linejoin="round" />
      <rect x="334" y="1624" width="118" height="16" rx="6" fill="#2D1E30" stroke="${ink}" stroke-width="4" />
      <!-- Front boot with golden rim catchlight -->
      <path d="M 492 1568 L 556 1566 L 566 1602 C 598 1606 614 1622 610 1638 L 488 1638 C 484 1606 488 1584 492 1568 Z" fill="#9E3E4C" stroke="${ink}" stroke-width="5.5" stroke-linejoin="round" />
      <path d="M 556 1574 L 564 1600 C 592 1604 606 1618 604 1624" fill="none" stroke="#FFD88A" stroke-width="5" stroke-linecap="round" opacity="0.82" />
      <rect x="486" y="1624" width="124" height="16" rx="6" fill="#2D1E30" stroke="${ink}" stroke-width="4" />

      <!-- Back arm holding glowing firefly jar outstretched cleanly -->
      <path d="M 488 1152 C 548 1178 602 1192 664 1174 L 676 1222 C 604 1246 534 1236 472 1204 Z" fill="#F2B738" stroke="${ink}" stroke-width="6" stroke-linejoin="round" />
      <path d="M 498 1162 C 556 1184 606 1194 660 1178" fill="none" stroke="#FFF4B0" stroke-width="7" stroke-linecap="round" opacity="0.88" />
      <!-- Rolled teal sweater cuff -->
      <rect x="646" y="1170" width="24" height="54" rx="10" fill="#3AB0A6" stroke="${ink}" stroke-width="4.5" transform="rotate(-12 658 1197)" />

      <!-- Cozy layered mustard hooded adventure parka (dynamic forward lean!) -->
      <path d="M 382 1114 L 508 1118 C 546 1206 566 1318 572 1418 C 498 1446 404 1444 338 1416 C 344 1318 356 1204 382 1114 Z" fill="#F5BC3D" stroke="${ink}" stroke-width="6" stroke-linejoin="round" />
      <!-- Crisp two-tone cel shadow across back half of parka -->
      <path d="M 382 1114 L 444 1116 C 434 1218 438 1326 452 1434 C 402 1436 362 1428 338 1416 C 344 1318 356 1204 382 1114 Z" fill="#D99024" />
      <!-- Warm golden rim highlight along front edge facing firefly jar! -->
      <path d="M 508 1126 C 538 1204 556 1312 562 1410" fill="none" stroke="#FFF3AE" stroke-width="9" stroke-linecap="round" opacity="0.88" />
      <!-- Parka zipper, wooden toggle buttons & cozy pocket -->
      <path d="M 476 1138 Q 486 1278 492 1430" fill="none" stroke="${warmInk}" stroke-width="4" stroke-linecap="round" />
      ${[1202, 1262, 1322].map((ty, i) => `
        <line x1="${462 + i * 3}" y1="${ty}" x2="${494 + i * 3}" y2="${ty}" stroke="${warmInk}" stroke-width="4" stroke-linecap="round" />
        <rect x="${454 + i * 3}" y="${ty - 6}" width="18" height="12" rx="5" fill="#7D432B" stroke="${ink}" stroke-width="3" />
      `).join('')}
      <path d="M 374 1304 L 438 1306 L 434 1368 C 410 1378 390 1378 368 1364 Z" fill="#E39E2B" stroke="${warmInk}" stroke-width="4" stroke-linejoin="round" />
      <!-- Fluffy cream fur-lined hood resting behind shoulders -->
      <path d="M 342 1106 C 322 1138 332 1184 374 1190 C 408 1192 428 1164 418 1128 Z" fill="#F8EED8" stroke="${ink}" stroke-width="5.5" stroke-linejoin="round" />

      <!-- Flowing windswept knit scarf with cute tassel ends -->
      <path d="M 378 1108 C 316 1126 248 1112 204 1154 C 248 1178 320 1186 398 1158 Z" fill="#2A8F8C" stroke="${ink}" stroke-width="5.5" stroke-linejoin="round" />
      <path d="M 226 1144 L 246 1158 M 258 1138 L 274 1164" stroke="#7AE0D4" stroke-width="5" stroke-linecap="round" opacity="0.7" />
      <path d="M 384 1084 C 434 1072 508 1076 544 1100 C 546 1138 522 1158 466 1160 C 408 1162 374 1142 384 1084 Z" fill="#3AB5AA" stroke="${ink}" stroke-width="5.5" stroke-linejoin="round" />
      <path d="M 404 1136 C 452 1146 504 1142 536 1126" fill="none" stroke="${ink}" stroke-width="3.5" stroke-linecap="round" />

      <!-- Flowing back ponytail catching the breeze -->
      <path d="M 346 936 C 296 968 274 1044 306 1094 C 334 1112 374 1098 394 1068 C 378 1024 382 978 398 946 Z" fill="#3E2442" stroke="${ink}" stroke-width="5.5" stroke-linejoin="round" />
      <path d="M 326 984 C 306 1018 308 1054 328 1082" fill="none" stroke="#784E7D" stroke-width="6" stroke-linecap="round" opacity="0.6" />

      <!-- Neck -->
      <rect x="438" y="1052" width="44" height="44" rx="14" fill="#F0B995" stroke="${ink}" stroke-width="5" />

      <!-- EXPRESSIVE PRESTIGE-TV ANIMATION HEAD (tilted slightly forward with sparkling wonder!) -->
      <g transform="rotate(5 495 955)">
        <!-- Sculpted cheek & soft jaw contour -->
        <path d="M 378 948 C 376 854 446 812 522 820 C 590 828 616 888 610 956 C 606 998 594 1024 574 1046 C 546 1074 510 1082 474 1078 C 414 1072 380 1024 378 948 Z" fill="#FDD9BC" stroke="${ink}" stroke-width="6" />
        <!-- Soft warm cel shadow along back cheek & jaw -->
        <path d="M 382 948 C 382 1022 418 1070 474 1074 C 440 1054 420 1014 418 954 C 418 906 436 864 466 834 C 412 846 382 890 382 948 Z" fill="#EBB28D" />
        <!-- Bright golden candlelight rim light along right cheek & chin! -->
        <path d="M 600 912 C 608 952 598 1002 570 1040 C 554 1058 534 1068 514 1072" fill="none" stroke="#FFF6BF" stroke-width="8.5" stroke-linecap="round" opacity="0.88" />

        <!-- Cute stylized ear with warm inner curve -->
        <circle cx="384" cy="978" r="24" fill="#F6C5A2" stroke="${ink}" stroke-width="5.5" />
        <path d="M 378 968 Q 392 978 380 988" fill="none" stroke="${warmInk}" stroke-width="3.5" stroke-linecap="round" />

        <!-- BIG SOULFUL PRESTIGE-TV EYES (layered iris gradients, dark upper lashes, dual catchlights!) -->
        <!-- Left eye -->
        <ellipse cx="486" cy="956" rx="25" ry="30" fill="#FFFFFF" stroke="${ink}" stroke-width="4.5" />
        <ellipse cx="494" cy="958" rx="16" ry="20" fill="url(#eyeIrisGrad)" />
        <ellipse cx="495" cy="959" rx="9" ry="12" fill="#1C1229" />
        <circle cx="500" cy="948" r="6.5" fill="#FFFFFF" />
        <circle cx="487" cy="968" r="3.2" fill="#FFE88A" />
        <!-- Expressive upper eyelid & lash flick -->
        <path d="M 458 946 C 468 922 504 920 512 946" fill="none" stroke="${ink}" stroke-width="7" stroke-linecap="round" />

        <!-- Right eye -->
        <ellipse cx="568" cy="954" rx="22" ry="28" fill="#FFFFFF" stroke="${ink}" stroke-width="4.5" />
        <ellipse cx="574" cy="956" rx="14" ry="19" fill="url(#eyeIrisGrad)" />
        <ellipse cx="575" cy="957" rx="8" ry="11" fill="#1C1229" />
        <circle cx="579" cy="946" r="6" fill="#FFFFFF" />
        <circle cx="568" cy="966" r="2.8" fill="#FFE88A" />
        <path d="M 546 942 C 556 920 584 920 594 944" fill="none" stroke="${ink}" stroke-width="7" stroke-linecap="round" />

        <!-- Expressive arched eyebrows full of delight -->
        <path d="M 460 912 Q 486 896 512 910" fill="none" stroke="${ink}" stroke-width="5.8" stroke-linecap="round" />
        <path d="M 548 908 Q 570 896 592 912" fill="none" stroke="${ink}" stroke-width="5.8" stroke-linecap="round" />

        <!-- Soft blush ovals + cute upturned nose + delighted radiant smile -->
        <ellipse cx="452" cy="996" rx="20" ry="10" fill="#F28582" opacity="0.54" />
        <ellipse cx="586" cy="992" rx="14" ry="9" fill="#F28582" opacity="0.52" />
        <!-- Tiny freckles! -->
        <circle cx="446" cy="992" r="2.2" fill="#C97665" opacity="0.7" />
        <circle cx="458" cy="998" r="2.2" fill="#C97665" opacity="0.7" />
        <circle cx="466" cy="990" r="2.0" fill="#C97665" opacity="0.7" />
        <path d="M 534 976 Q 550 986 534 995" fill="none" stroke="${warmInk}" stroke-width="4.2" stroke-linecap="round" />
        <!-- Warm open smile with upper teeth glint -->
        <path d="M 504 1018 Q 536 1052 564 1016 Q 536 1024 504 1018 Z" fill="#9E3446" stroke="${ink}" stroke-width="4" stroke-linejoin="round" />
        <path d="M 512 1020 Q 536 1028 556 1020" fill="none" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" />
        <path d="M 520 1034 Q 536 1042 550 1033" fill="none" stroke="#E87A84" stroke-width="4.5" stroke-linecap="round" />

        <!-- WINDSWEPT LAYERED STUDIO HAIR VOLUME + GLOSSY SPECULAR BANDS -->
        <path d="M 364 964 C 346 902 366 822 428 790 C 488 760 572 774 614 824 C 638 854 640 896 616 922 C 600 886 566 864 522 874 C 506 854 484 854 468 878 C 446 864 426 876 418 900 C 402 918 394 944 396 966 Z" fill="#4E2E54" stroke="${ink}" stroke-width="6" stroke-linejoin="round" />
        <!-- Dynamic playful windswept bangs & top cowlicks -->
        <path d="M 480 778 C 506 742 548 740 572 766 C 538 762 518 776 508 786 Z" fill="#4E2E54" stroke="${ink}" stroke-width="5.5" stroke-linejoin="round" />
        <path d="M 588 814 C 626 814 654 834 658 860 C 636 846 618 844 606 852 Z" fill="#4E2E54" stroke="${ink}" stroke-width="5" stroke-linejoin="round" />
        <!-- Glossy lavender-magenta studio cel specular hair ribbon! -->
        <path d="M 412 830 C 464 800 534 804 584 836 C 562 848 536 848 512 840 C 474 832 438 840 412 856 Z" fill="#8E5D94" opacity="0.78" />
        <!-- Golden rim accent on front bang tips -->
        <path d="M 604 834 C 626 856 630 888 614 912" fill="none" stroke="#FFE99E" stroke-width="5" stroke-linecap="round" opacity="0.75" />
      </g>

      <!-- Expressive 4-fingered cartoon hand gripping the jar's wire handle -->
      <g>
        <path d="M 664 1178 C 684 1172 706 1184 704 1202 C 702 1218 686 1226 666 1220 Z" fill="#FDD9BC" stroke="${ink}" stroke-width="5" stroke-linejoin="round" />
        <path d="M 684 1188 L 698 1192 M 684 1200 L 698 1202 M 682 1212 L 694 1212" stroke="${warmInk}" stroke-width="3" stroke-linecap="round" />
      </g>

      <!-- GLOWING ANTIQUE FIREFLY LANTERN JAR -->
      <g id="firefly-lantern" transform="translate(720 1206)">
        <circle cx="0" cy="48" r="180" fill="url(#jarGlow)" />
        <!-- Wire handle -->
        <path d="M -28 -2 Q -24 -44 0 -44 Q 24 -44 28 -2" fill="none" stroke="${ink}" stroke-width="4.8" />
        <!-- Faceted glass jar -->
        <rect x="-40" y="4" width="80" height="96" rx="22" fill="#FFF8C7" fill-opacity="0.92" stroke="${ink}" stroke-width="5.2" />
        <rect x="-28" y="18" width="56" height="68" rx="14" fill="#FFE05C" opacity="0.76" />
        <!-- Tiny sparkling fireflies dancing inside -->
        <circle cx="-12" cy="40" r="6" fill="#FFFFFF" />
        <circle cx="14" cy="56" r="7" fill="#FFFFFF" />
        <circle cx="-6" cy="70" r="4.8" fill="#FFFFFF" />
        <circle cx="10" cy="30" r="4.5" fill="#FFFFFF" />
        <!-- Vintage cork & brass rim -->
        <rect x="-34" y="-12" width="68" height="20" rx="6" fill="#9E764B" stroke="${ink}" stroke-width="4.5" />
        <path d="M -26 24 L -26 62" stroke="#FFFFFF" stroke-width="6.5" stroke-linecap="round" opacity="0.9" />
      </g>

      <!-- Front left arm raised gently in wonder toward a floating firefly! -->
      <path d="M 384 1172 C 354 1226 356 1272 396 1304 L 464 1296 L 456 1254 L 414 1252 C 402 1230 404 1204 418 1184 Z" fill="#E39D29" stroke="${ink}" stroke-width="5.8" stroke-linejoin="round" />
      <rect x="444" y="1248" width="22" height="52" rx="9" fill="#2A8F8C" stroke="${ink}" stroke-width="4.5" />
      <!-- Cute open hand reaching gently upward -->
      <path d="M 464 1258 C 482 1244 504 1248 504 1262 C 504 1276 492 1294 464 1294 Z" fill="#FDD9BC" stroke="${ink}" stroke-width="5" stroke-linejoin="round" />
    </g>
  `;

  // Hero floating fireflies (with delicate glowing golden flight trails!)
  const fireflies = `
    <g id="fireflies">
      <!-- Graceful glowing curved trail of firefly rising from jar toward open sky -->
      <path d="M 718 1176 Q 685 1106 626 1112 Q 576 1116 558 1152" fill="none" stroke="#FFE98A" stroke-width="4" stroke-dasharray="6 10" stroke-linecap="round" opacity="0.58" />
      ${[
        [556, 1154, 10], [678, 1126, 8.5], [768, 1084, 7.5], [818, 1180, 8],
        [635, 1018, 6], [855, 1045, 6.5], [225, 1192, 6], [175, 1348, 7],
        [910, 1312, 7.5], [755, 955, 5.5], [955, 1165, 5.5], [304, 1045, 5],
      ].map(([fx, fy, fr]) => `
        <g>
          <circle cx="${fx}" cy="${fy}" r="${(fr * 4.2).toFixed(1)}" fill="#FFE370" opacity="0.24" />
          <circle cx="${fx}" cy="${fy}" r="${(fr * 1.7).toFixed(1)}" fill="#FFF2A8" opacity="0.72" />
          <circle cx="${fx}" cy="${fy}" r="${(fr * 0.7).toFixed(1)}" fill="#FFFFFF" />
        </g>
      `).join('')}
    </g>
  `;

  // Foreground dark framing botanical silhouette branches in lower corners (instant studio depth!)
  const foregroundFraming = `
    <g id="foreground-depth-framing" opacity="0.95">
      <path d="M -20 1940 L -20 1715 C 32 1735 76 1775 118 1835 C 94 1820 72 1814 54 1818 C 98 1852 146 1894 184 1940 Z" fill="#12262E" stroke="${ink}" stroke-width="4.5" />
      <path d="M 1100 1940 L 1100 1705 C 1040 1732 986 1778 938 1842 C 966 1826 992 1820 1012 1824 C 964 1858 914 1898 872 1940 Z" fill="#12262E" stroke="${ink}" stroke-width="4.5" />
    </g>
  `;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <defs>
    <linearGradient id="twilightSky" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#191336" />
      <stop offset="36%" stop-color="#352861" />
      <stop offset="68%" stop-color="#7B4E7A" />
      <stop offset="100%" stop-color="#F0A280" />
    </linearGradient>

    <radialGradient id="eyeIrisGrad" cx="50%" cy="35%" r="65%">
      <stop offset="0%" stop-color="#6B4A8C" />
      <stop offset="55%" stop-color="#3B2559" />
      <stop offset="100%" stop-color="#1F1233" />
    </radialGradient>

    <radialGradient id="moonGlow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#FFF7C4" stop-opacity="0.78" />
      <stop offset="45%" stop-color="#FFE18C" stop-opacity="0.24" />
      <stop offset="100%" stop-color="#FFE18C" stop-opacity="0" />
    </radialGradient>

    <radialGradient id="jarGlow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#FFF9BF" stop-opacity="0.94" />
      <stop offset="38%" stop-color="#FFC947" stop-opacity="0.46" />
      <stop offset="100%" stop-color="#FFC947" stop-opacity="0" />
    </radialGradient>

    <radialGradient id="grassLanternPool" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#FFE680" stop-opacity="0.34" />
      <stop offset="60%" stop-color="#B0D678" stop-opacity="0.16" />
      <stop offset="100%" stop-color="#B0D678" stop-opacity="0" />
    </radialGradient>

    <linearGradient id="valleyMist" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#C88B9E" stop-opacity="0" />
      <stop offset="50%" stop-color="#F0AE9C" stop-opacity="0.32" />
      <stop offset="100%" stop-color="#C88B9E" stop-opacity="0" />
    </linearGradient>
  </defs>

  <rect width="${W}" height="${H}" fill="url(#twilightSky)" />
  ${stars}

  <!-- Luminous Crescent Moon -->
  <g id="crescent-moon">
    <circle cx="818" cy="278" r="255" fill="url(#moonGlow)" />
    <path d="M 838 154 A 128 128 0 1 0 928 368 A 98 98 0 1 1 838 154 Z" fill="#FFF3B2" stroke="${ink}" stroke-width="5" stroke-linejoin="round" />
    <path d="M 756 216 A 94 94 0 0 0 856 362" fill="none" stroke="#FFFFFF" stroke-width="7.5" stroke-linecap="round" opacity="0.68" />
  </g>

  ${clouds}
  ${landscape}
  ${foregroundOverlook}
  ${heroCharacter}
  ${fireflies}
  ${foregroundFraming}
</svg>`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const svg = buildStyle03Svg();
  const outDir = path.resolve('out/code-art-style-samples');
  renderSvgToPng(
    svg,
    path.join(outDir, '03_modern_tv_cel_cartoon.svg'),
    path.join(outDir, '03_modern_tv_cel_cartoon.png')
  );
  console.log('Rendered upgraded 03_modern_tv_cel_cartoon.png');
}
