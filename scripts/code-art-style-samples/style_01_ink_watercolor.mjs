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
  renderSvgToPng,
} from './utils.mjs';

export function buildStyle01Svg() {
  const rng = createRng(101);
  let uid = 1;
  const nextId = (p) => `${p}_${uid++}`;

  const inkColor = '#2E231C';

  // Helper: Organic watercolor wash blob with darker drying edge ("cauliflower bloom")
  function washShape(pts, fill, {
    opacity = 0.72,
    edgeColor = null,
    edgeOpacity = 0.25,
    amp = 4.5,
    seed = 10,
    filter = 'url(#wcWash)',
    bleedX = 0,
    bleedY = 0,
  } = {}) {
    const shifted = pts.map(([x, y]) => [x + bleedX, y + bleedY]);
    const wPts = wobblePolyline(shifted, { step: 16, amp, freq: 0.045, seed, closed: true });
    const d = pointsToSmoothPath(wPts, true);
    const edge = edgeColor || fill;
    return `
      <g filter="${filter}">
        <path d="${d}" fill="${fill}" fill-opacity="${opacity}" stroke="${edge}" stroke-width="5" stroke-opacity="${edgeOpacity}" />
      </g>`;
  }

  // Helper: Multi-pass wet-on-wet wash (two overlapping slightly offset washes for real watercolor unevenness)
  function wetWash(pts, color1, color2, opts = {}) {
    const s = opts.seed ?? Math.floor(rng() * 10000);
    const base = washShape(pts, color1, {
      opacity: opts.opacity ?? 0.65,
      amp: opts.amp ?? 5.5,
      seed: s,
      bleedX: opts.bleedX ?? 2,
      bleedY: opts.bleedY ?? 2,
      edgeOpacity: opts.edgeOpacity ?? 0.28,
    });
    const over = washShape(pts, color2 || color1, {
      opacity: (opts.opacity ?? 0.65) * 0.55,
      amp: (opts.amp ?? 5.5) * 1.35,
      seed: s + 77,
      bleedX: (opts.bleedX ?? 2) - 4,
      bleedY: (opts.bleedY ?? 2) + 3,
      edgeOpacity: 0.14,
      filter: 'url(#wcSoft)',
    });
    return base + over;
  }

  // Helper: Calligraphic fountain-pen ink stroke (tapered ribbon + occasional delicate double sketch pass)
  function inkStroke(pts, {
    width = 3.0,
    amp = 2.0,
    seed = null,
    closed = false,
    color = inkColor,
    opacity = 0.92,
    taper = true,
    doubleLine = false,
  } = {}) {
    const s = seed ?? Math.floor(rng() * 10000);
    const wPts = wobblePolyline(pts, { step: 10, amp, freq: 0.075, seed: s, closed });
    const ribbon = inkRibbonPath(wPts, {
      baseWidth: width,
      minFactor: 0.38,
      maxFactor: 1.42,
      taperEnds: taper,
      seed: s + 13,
      closed,
    });
    let out = `<path d="${ribbon}" fill="${color}" fill-opacity="${opacity}" />`;
    if (doubleLine) {
      const wPts2 = wobblePolyline(pts, { step: 14, amp: amp * 1.4, freq: 0.06, seed: s + 99, closed });
      const d2 = pointsToSmoothPath(wPts2, closed);
      out += `<path d="${d2}" fill="none" stroke="${color}" stroke-width="${(width * 0.35).toFixed(1)}" stroke-opacity="${(opacity * 0.42).toFixed(2)}" stroke-linecap="round" />`;
    }
    return out;
  }

  // Helper: Rounded rect points
  function rectPts(x, y, w, h) {
    return [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ];
  }

  // Helper: Inked box with slight overshot storybook corners
  function inkBox(x, y, w, h, width = 2.8, seedBase = 10) {
    const ov = 4;
    return [
      inkStroke([[x - ov, y], [x + w + ov, y]], { width, seed: seedBase + 1, amp: 1.8 }),
      inkStroke([[x + w, y - ov], [x + w, y + h + ov]], { width, seed: seedBase + 2, amp: 1.8 }),
      inkStroke([[x + w + ov, y + h], [x - ov, y + h]], { width, seed: seedBase + 3, amp: 1.8 }),
      inkStroke([[x, y + h + ov], [x, y - ov]], { width, seed: seedBase + 4, amp: 1.8 }),
    ].join('');
  }

  // --- FLOORBOARDS WATERCOLOR WASH & PLANKS ---
  const floorBase = wetWash(
    rectPts(-20, 1115, 1120, 825),
    '#D58C5A',
    '#C47242',
    { opacity: 0.62, amp: 10, seed: 201, edgeOpacity: 0.22 }
  );
  // Extra warm watery pools on the wood floor (letting warm paper breathe near edges!)
  const floorPools = [
    washShape(sampleEllipse(540, 1520, 420, 290, 26), '#B86234', { opacity: 0.34, amp: 18, seed: 205, filter: 'url(#wcSoft)' }),
    washShape(sampleEllipse(260, 1740, 250, 160, 22), '#DC9B6B', { opacity: 0.35, amp: 16, seed: 209, filter: 'url(#wcSoft)' }),
    washShape(sampleEllipse(840, 1730, 240, 165, 22), '#C26C3B', { opacity: 0.30, amp: 16, seed: 213, filter: 'url(#wcSoft)' }),
    // Soft paper vignette fade at very bottom corners so it feels like a storybook page
    washShape(sampleEllipse(60, 1890, 160, 120, 16), '#FAF4E6', { opacity: 0.55, amp: 18, seed: 217, filter: 'url(#wcSoft)' }),
    washShape(sampleEllipse(1020, 1890, 160, 120, 16), '#FAF4E6', { opacity: 0.50, amp: 18, seed: 219, filter: 'url(#wcSoft)' }),
  ].join('');

  // Perspective plank seams
  const plankXs = [95, 225, 360, 495, 625, 760, 895, 1015];
  const floorPlankLines = plankXs
    .map((topX, idx) => {
      const botX = 540 + (topX - 540) * 1.28;
      return inkStroke([[topX, 1125], [botX, 1915]], {
        width: 1.7,
        amp: 2.2,
        seed: 240 + idx * 7,
        opacity: 0.45,
        taper: false,
      });
    })
    .join('');

  // --- WALL & DIAGONAL SUNLIGHT SHADOW ---
  const wallSunlightWash = `
    <rect x="0" y="0" width="${W}" height="1130" fill="url(#wallPaperGrad)" />
    ${washShape(
      [[0, 0], [1080, 0], [1080, 480], [0, 520]],
      '#F7ECCF',
      { opacity: 0.45, amp: 14, seed: 301, filter: 'url(#wcSoft)' }
    )}
    ${washShape(
      [[1080, 485], [1080, 1130], [565, 1130]],
      '#E2CFAF',
      { opacity: 0.52, amp: 8, seed: 305, filter: 'url(#wcSoft)' }
    )}
    ${washShape(
      [[1080, 620], [1080, 1130], [690, 1130]],
      '#D6BE99',
      { opacity: 0.28, amp: 10, seed: 309, filter: 'url(#wcSoft)' }
    )}
  `;

  // --- UPPER LEFT LOCKED SAGE-GREEN WALL CABINET ---
  const wallCabinet = `
    <g id="wall-cabinet">
      <!-- Soft cast watercolor shadow on wall -->
      ${washShape(rectPts(8, 412, 268, 245), '#8D826E', { opacity: 0.22, amp: 5, seed: 401, filter: 'url(#wcSoft)' })}
      <!-- Cabinet body wash -->
      ${wetWash(rectPts(0, 398, 250, 240), '#8EA484', '#6E8566', { opacity: 0.78, amp: 4, seed: 405 })}
      <!-- Side bevel -->
      ${washShape([[250, 398], [268, 408], [268, 634], [250, 638]], '#53684D', { opacity: 0.72, amp: 3, seed: 409 })}
      <!-- Subtle lighter watercolor lift on left door -->
      ${washShape(rectPts(12, 414, 96, 198), '#C3D3B7', { opacity: 0.34, amp: 6, seed: 411, filter: 'url(#wcSoft)' })}
      <!-- Ink outlines -->
      ${inkBox(-6, 398, 256, 240, 2.8, 420)}
      ${inkStroke([[250, 398], [268, 408], [268, 634], [250, 638]], { width: 2.3, seed: 430 })}
      <!-- Center door split -->
      ${inkStroke([[108, 402], [108, 636]], { width: 2.1, seed: 435 })}
      <!-- Door inset panels -->
      ${inkStroke([[12, 418], [94, 418], [94, 614], [12, 614]], { width: 1.3, opacity: 0.45, seed: 440 })}
      ${inkStroke([[122, 418], [236, 418], [236, 614], [122, 614]], { width: 1.3, opacity: 0.45, seed: 445 })}
      <!-- Brass padlock & hasp -->
      ${washShape(rectPts(89, 578, 36, 32), '#E7BE62', { opacity: 0.9, amp: 1.8, seed: 450 })}
      ${inkStroke(sampleEllipse(107, 577, 11, 13, 14, Math.PI, Math.PI * 2), { width: 2.4, seed: 455 })}
      ${inkBox(89, 578, 36, 32, 2.3, 460)}
      <!-- Handles behind lock -->
      ${inkStroke([[76, 566], [76, 608]], { width: 2.4, seed: 465 })}
      ${inkStroke([[138, 566], [138, 608]], { width: 2.4, seed: 466 })}
      <circle cx="107" cy="593" r="3.4" fill="${inkColor}" />
      <path d="M 107 593 L 105 602 L 109 602 Z" fill="${inkColor}" />
    </g>
  `;

  // --- KITCHEN COUNTER, LOWER CABINETS & APPLIANCES ---
  const counterSection = `
    <g id="kitchen-counter">
      <!-- Lower sage-green cabinetry -->
      ${wetWash(rectPts(-10, 858, 706, 265), '#83997B', '#677E60', { opacity: 0.78, amp: 5, seed: 501 })}
      <!-- Warm candle bounce glow on right side of lower cabinet -->
      ${washShape(sampleEllipse(540, 970, 145, 130, 20), '#FFF0C2', { opacity: 0.46, amp: 10, seed: 505, filter: 'url(#wcSoft)' })}
      <!-- Cabinet panel lines -->
      ${inkStroke([[-10, 860], [695, 860], [695, 1122]], { width: 2.6, seed: 510 })}
      ${inkStroke([[326, 864], [326, 1118]], { width: 2.2, seed: 512 })}
      ${inkStroke([[350, 882], [670, 882], [670, 1098], [350, 1098], [350, 882]], { width: 1.6, opacity: 0.5, seed: 514 })}
      ${inkStroke([[20, 882], [306, 882], [306, 1098], [20, 1098]], { width: 1.6, opacity: 0.5, seed: 516 })}

      <!-- Wooden countertop -->
      ${wetWash([[0, 818], [712, 818], [728, 845], [0, 845]], '#D6A16C', '#BD834D', { opacity: 0.85, amp: 3.5, seed: 520 })}
      ${washShape(rectPts(0, 844, 726, 18), '#A76E3E', { opacity: 0.82, amp: 2.2, seed: 524 })}
      ${inkStroke([[-5, 818], [712, 818], [728, 844], [728, 860], [-5, 860]], { width: 2.7, seed: 528 })}
      ${inkStroke([[-5, 844], [728, 844]], { width: 2.1, seed: 530 })}

      <!-- Dark wooden breadbox / coffee canister (left) -->
      ${wetWash(rectPts(64, 712, 92, 116), '#7C5742', '#5A3B2A', { opacity: 0.82, amp: 3, seed: 540 })}
      ${inkBox(64, 712, 92, 116, 2.4, 545)}

      <!-- Blender with orange smoothie -->
      <!-- Pitcher body -->
      ${washShape([[236, 682], [322, 682], [312, 782], [246, 782]], '#EEF2EE', { opacity: 0.55, amp: 2.5, seed: 550 })}
      <!-- Orange smoothie inside -->
      ${wetWash([[241, 712], [317, 712], [311, 778], [247, 778]], '#EB9B4C', '#D67A2E', { opacity: 0.86, amp: 3, seed: 554 })}
      <!-- Blender dark base -->
      ${washShape([[244, 780], [314, 780], [325, 830], [234, 830]], '#565A5C', { opacity: 0.82, amp: 2.5, seed: 558 })}
      <!-- Blender lid & handle -->
      ${inkStroke([[232, 682], [326, 682], [314, 782], [244, 782], [232, 682]], { width: 2.3, seed: 562 })}
      ${inkStroke([[244, 782], [234, 830], [325, 830], [314, 782]], { width: 2.3, seed: 564 })}
      ${inkStroke([[255, 682], [258, 666], [300, 666], [303, 682]], { width: 2.1, seed: 566 })}
      ${inkStroke([[270, 666], [272, 650], [286, 650], [288, 666]], { width: 1.9, seed: 568 })}
      ${inkStroke([[322, 702], [342, 702], [336, 764], [315, 764]], { width: 2.6, seed: 570 })}
      <!-- Measurement ticks -->
      ${inkStroke([[256, 725], [270, 725]], { width: 1.4, opacity: 0.55, seed: 572 })}
      ${inkStroke([[257, 742], [268, 742]], { width: 1.4, opacity: 0.55, seed: 573 })}
      ${inkStroke([[258, 759], [270, 759]], { width: 1.4, opacity: 0.55, seed: 574 })}

      <!-- Black induction stovetop pad -->
      ${washShape([[338, 816], [588, 816], [600, 834], [326, 834]], '#3A3A3A', { opacity: 0.84, amp: 2, seed: 580 })}
      ${inkStroke([[338, 816], [588, 816], [600, 834], [326, 834], [338, 816]], { width: 2.2, seed: 582 })}

      <!-- Copper cooking pot & wooden spoon -->
      ${wetWash([[412, 746], [516, 746], [512, 822], [416, 822]], '#C97B55', '#A95C3A', { opacity: 0.88, amp: 2.8, seed: 586 })}
      <!-- Highlight gleam on copper pot -->
      ${washShape(rectPts(424, 754, 18, 58), '#F7D2B5', { opacity: 0.55, amp: 2, seed: 588, filter: 'url(#wcSoft)' })}
      ${inkStroke(sampleEllipse(464, 746, 52, 7, 18), { width: 2.3, seed: 590, closed: true })}
      ${inkStroke([[412, 746], [416, 822], [512, 822], [516, 746]], { width: 2.4, seed: 592 })}
      <!-- Side handles -->
      ${inkStroke([[412, 758], [399, 761], [401, 770], [413, 768]], { width: 2.1, seed: 594 })}
      ${inkStroke([[516, 758], [529, 761], [527, 770], [515, 768]], { width: 2.1, seed: 595 })}
      <!-- Wooden spoon leaning upright -->
      ${washShape([[539, 724], [548, 724], [556, 818], [547, 818]], '#CFA063', { opacity: 0.86, amp: 1.5, seed: 596 })}
      ${inkStroke([[539, 724], [548, 724], [556, 818], [547, 818], [539, 724]], { width: 2.0, seed: 598 })}
    </g>
  `;

  // --- CHAIRS (BACK LAYER) ---
  const chairs = `
    <g id="chairs">
      <!-- Left chair back legs & seat -->
      ${wetWash([[0, 1455], [218, 1455], [218, 1498], [0, 1498]], '#B37A4D', '#8C5832', { opacity: 0.86, amp: 3, seed: 601 })}
      ${wetWash(rectPts(152, 1496, 26, 300), '#9C663D', '#7C4B28', { opacity: 0.85, amp: 2.5, seed: 603 })}
      ${inkStroke([[-4, 1455], [218, 1455], [218, 1498], [-4, 1498]], { width: 2.6, seed: 605 })}
      ${inkStroke([[152, 1498], [156, 1796], [176, 1796], [178, 1498]], { width: 2.5, seed: 607 })}

      <!-- Right chair back legs & seat -->
      ${wetWash([[862, 1455], [1084, 1455], [1084, 1498], [862, 1498]], '#B37A4D', '#8C5832', { opacity: 0.86, amp: 3, seed: 611 })}
      ${wetWash(rectPts(902, 1496, 26, 300), '#9C663D', '#7C4B28', { opacity: 0.85, amp: 2.5, seed: 613 })}
      ${inkStroke([[1084, 1455], [862, 1455], [862, 1498], [1084, 1498]], { width: 2.6, seed: 615 })}
      ${inkStroke([[902, 1498], [904, 1796], [924, 1796], [928, 1498]], { width: 2.5, seed: 617 })}
    </g>
  `;

  // --- UNDER-TABLE LEGS & SHOES ---
  const underTableLegs = `
    <g id="under-table-legs">
      <!-- Floor contact shadows under shoes & table legs -->
      ${washShape(sampleEllipse(388, 1716, 105, 24, 18), '#7A4626', { opacity: 0.34, amp: 5, seed: 620, filter: 'url(#wcSoft)' })}
      ${washShape(sampleEllipse(705, 1705, 108, 25, 18), '#7A4626', { opacity: 0.34, amp: 5, seed: 622, filter: 'url(#wcSoft)' })}

      <!-- Young man's legs & shoes (left) -->
      ${wetWash([[314, 1408], [386, 1408], [382, 1692], [318, 1692]], '#4D5157', '#33363C', { opacity: 0.86, amp: 3, seed: 625 })}
      <!-- Back shoe -->
      ${wetWash([[370, 1648], [462, 1656], [464, 1676], [362, 1678]], '#463A32', '#2E251F', { opacity: 0.88, amp: 2, seed: 628 })}
      <!-- Front shoe -->
      ${wetWash([[315, 1682], [448, 1694], [452, 1720], [312, 1718]], '#52443A', '#352B24', { opacity: 0.9, amp: 2, seed: 630 })}
      ${inkStroke([[314, 1410], [318, 1686]], { width: 2.7, seed: 632 })}
      ${inkStroke([[384, 1410], [380, 1686]], { width: 2.7, seed: 634 })}
      ${inkStroke([[314, 1684], [382, 1684], [448, 1696], [452, 1718], [392, 1722], [314, 1716], [314, 1684]], { width: 2.6, seed: 636 })}
      ${inkStroke([[382, 1652], [458, 1658], [462, 1676], [380, 1678]], { width: 2.2, seed: 638 })}

      <!-- Elder man's legs & shoes (right) -->
      ${wetWash([[706, 1408], [768, 1408], [766, 1684], [708, 1684]], '#4F4E4B', '#363532', { opacity: 0.86, amp: 3, seed: 641 })}
      ${wetWash([[768, 1408], [826, 1408], [822, 1648], [768, 1648]], '#3E3D3A', '#2B2A27', { opacity: 0.86, amp: 3, seed: 643 })}
      <!-- Back shoe -->
      ${wetWash([[636, 1638], [728, 1636], [732, 1662], [634, 1660]], '#483C34', '#2F2620', { opacity: 0.88, amp: 2, seed: 645 })}
      <!-- Front shoe -->
      ${wetWash([[652, 1676], [766, 1674], [768, 1708], [648, 1706]], '#52443A', '#342A23', { opacity: 0.9, amp: 2, seed: 647 })}
      ${inkStroke([[706, 1410], [708, 1676]], { width: 2.7, seed: 649 })}
      ${inkStroke([[768, 1410], [766, 1676]], { width: 2.7, seed: 651 })}
      ${inkStroke([[824, 1410], [820, 1646]], { width: 2.5, seed: 653 })}
      ${inkStroke([[766, 1676], [708, 1676], [652, 1684], [648, 1706], [712, 1710], [768, 1704], [766, 1676]], { width: 2.6, seed: 655 })}
      ${inkStroke([[706, 1638], [640, 1642], [636, 1660], [706, 1662]], { width: 2.2, seed: 657 })}
    </g>
  `;

  // --- DINING TABLE & TABLETOP ---
  const table = `
    <g id="dining-table">
      <!-- Table front legs -->
      ${wetWash(rectPts(200, 1410, 34, 456), '#B57E50', '#8E5A33', { opacity: 0.88, amp: 2.4, seed: 660 })}
      ${wetWash(rectPts(844, 1410, 34, 456), '#B57E50', '#8E5A33', { opacity: 0.88, amp: 2.4, seed: 662 })}
      <!-- Inner back table legs -->
      ${wetWash(rectPts(258, 1412, 24, 290), '#8B5934', '#6C4223', { opacity: 0.8, amp: 2, seed: 664 })}
      ${wetWash(rectPts(796, 1412, 24, 290), '#8B5934', '#6C4223', { opacity: 0.8, amp: 2, seed: 666 })}
      <!-- Leg ink outlines -->
      ${inkStroke([[200, 1412], [204, 1864], [228, 1866], [234, 1412]], { width: 2.6, seed: 668 })}
      ${inkStroke([[844, 1412], [848, 1866], [872, 1864], [878, 1412]], { width: 2.6, seed: 670 })}

      <!-- Tabletop bright off-white cloth/wood -->
      ${wetWash([[220, 1134], [860, 1134], [952, 1344], [128, 1344]], '#FBF7EC', '#F1E8D5', { opacity: 0.94, amp: 3, seed: 674 })}
      <!-- Table front apron -->
      ${wetWash(rectPts(128, 1344, 824, 68), '#EDE3CF', '#DDD0B6', { opacity: 0.92, amp: 2.5, seed: 678 })}
      <!-- Under-lip shadow -->
      ${washShape(rectPts(136, 1346, 808, 14), '#A6967D', { opacity: 0.35, amp: 2, seed: 680 })}
      <!-- Table ink outlines -->
      ${inkStroke([[220, 1134], [860, 1134], [952, 1344], [128, 1344], [220, 1134]], { width: 2.8, seed: 682, doubleLine: true })}
      ${inkStroke([[128, 1344], [128, 1412], [952, 1412], [952, 1344]], { width: 2.8, seed: 684 })}
      ${inkStroke([[138, 1368], [942, 1368]], { width: 1.5, opacity: 0.45, seed: 686 })}
    </g>
  `;

  // --- TABLETOP PROPS (FRAME, PLATES, NAPKINS, GLASSES, VASE, ROSES, CANDLE) ---
  const tabletopProps = `
    <g id="tabletop-props">
      <!-- Warm candlelight glow radiating across background & vase -->
      <circle cx="540" cy="998" r="195" fill="url(#candleGlowOuter)" />
      ${washShape(sampleEllipse(540, 998, 118, 118, 24), '#F7C968', { opacity: 0.34, amp: 12, seed: 701, filter: 'url(#wcSoft)' })}
      ${washShape(sampleEllipse(540, 995, 62, 66, 20), '#FFF5C4', { opacity: 0.72, amp: 6, seed: 703, filter: 'url(#wcSoft)' })}

      <!-- Framed wedding photo (right of vase) -->
      ${wetWash(rectPts(596, 976, 128, 162), '#D7BA72', '#BA984C', { opacity: 0.88, amp: 2, seed: 706 })}
      ${washShape(rectPts(610, 990, 100, 134), '#FAF2DC', { opacity: 0.94, amp: 1.5, seed: 708 })}
      <!-- Couple silhouettes inside frame -->
      ${washShape(sampleEllipse(644, 1044, 14, 16, 14), '#7A644B', { opacity: 0.72, amp: 1.2, seed: 710 })}
      ${washShape([[624, 1122], [628, 1068], [658, 1068], [662, 1122]], '#6B5844', { opacity: 0.72, amp: 1.5, seed: 712 })}
      ${washShape(sampleEllipse(676, 1050, 13, 14, 14), '#9E8566', { opacity: 0.65, amp: 1.2, seed: 714 })}
      ${washShape([[658, 1122], [664, 1072], [692, 1072], [698, 1122]], '#EFE2C5', { opacity: 0.88, amp: 1.5, seed: 716 })}
      ${inkBox(596, 976, 128, 162, 2.5, 718)}
      ${inkBox(610, 990, 100, 134, 1.8, 722)}
      ${inkStroke(sampleEllipse(644, 1044, 13, 15, 14), { width: 1.6, opacity: 0.65, seed: 724, closed: true })}
      ${inkStroke([[626, 1122], [629, 1068], [658, 1068], [661, 1122]], { width: 1.6, opacity: 0.65, seed: 726 })}
      ${inkStroke(sampleEllipse(676, 1050, 12, 13, 14), { width: 1.5, opacity: 0.6, seed: 728, closed: true })}
      ${inkStroke([[662, 1122], [666, 1072], [692, 1072], [696, 1122]], { width: 1.5, opacity: 0.6, seed: 730 })}

      <!-- Left plate & meal -->
      ${washShape(sampleEllipse(312, 1205, 92, 30, 22), '#E2E7E6', { opacity: 0.82, amp: 2, seed: 732 })}
      ${wetWash(sampleEllipse(312, 1196, 56, 17, 18), '#E69A4B', '#CA762C', { opacity: 0.88, amp: 2.2, seed: 734 })}
      ${inkStroke(sampleEllipse(312, 1205, 92, 30, 24), { width: 2.4, seed: 736, closed: true })}
      ${inkStroke(sampleEllipse(312, 1202, 66, 20, 20), { width: 1.5, opacity: 0.5, seed: 738, closed: true })}
      ${inkStroke(sampleEllipse(312, 1196, 54, 15, 18), { width: 1.8, seed: 740, closed: true })}

      <!-- Right plate & meal -->
      ${washShape(sampleEllipse(768, 1205, 92, 30, 22), '#E2E7E6', { opacity: 0.82, amp: 2, seed: 742 })}
      ${wetWash(sampleEllipse(768, 1196, 56, 17, 18), '#E69A4B', '#CA762C', { opacity: 0.88, amp: 2.2, seed: 744 })}
      ${inkStroke(sampleEllipse(768, 1205, 92, 30, 24), { width: 2.4, seed: 746, closed: true })}
      ${inkStroke(sampleEllipse(768, 1202, 66, 20, 20), { width: 1.5, opacity: 0.5, seed: 748, closed: true })}
      ${inkStroke(sampleEllipse(768, 1196, 54, 15, 18), { width: 1.8, seed: 750, closed: true })}

      <!-- Folded crimson napkins -->
      ${wetWash([[232, 1244], [388, 1244], [396, 1272], [224, 1272]], '#C24646', '#9B2E32', { opacity: 0.88, amp: 2, seed: 752 })}
      ${inkStroke([[232, 1244], [388, 1244], [396, 1272], [224, 1272], [232, 1244]], { width: 2.4, seed: 754 })}
      ${inkStroke([[226, 1260], [392, 1260]], { width: 1.6, opacity: 0.65, seed: 756 })}

      ${wetWash([[692, 1244], [848, 1244], [856, 1272], [684, 1272]], '#C24646', '#9B2E32', { opacity: 0.88, amp: 2, seed: 758 })}
      ${inkStroke([[692, 1244], [848, 1244], [856, 1272], [684, 1272], [692, 1244]], { width: 2.4, seed: 760 })}
      ${inkStroke([[686, 1260], [852, 1260]], { width: 1.6, opacity: 0.65, seed: 762 })}

      <!-- Water glasses -->
      ${washShape([[354, 1082], [404, 1082], [398, 1158], [360, 1158]], '#E8ECEA', { opacity: 0.72, amp: 1.6, seed: 764 })}
      ${inkStroke(sampleEllipse(379, 1082, 25, 6, 16), { width: 2.0, seed: 766, closed: true })}
      ${inkStroke([[354, 1082], [360, 1158], [398, 1158], [404, 1082]], { width: 2.1, seed: 768 })}

      ${washShape([[678, 1082], [728, 1082], [722, 1158], [684, 1158]], '#E8ECEA', { opacity: 0.72, amp: 1.6, seed: 770 })}
      ${inkStroke(sampleEllipse(703, 1082, 25, 6, 16), { width: 2.0, seed: 772, closed: true })}
      ${inkStroke([[678, 1082], [684, 1158], [722, 1158], [728, 1082]], { width: 2.1, seed: 774 })}

      <!-- Ceramic vase + red watercolor roses behind candle -->
      ${wetWash([[506, 1054], [574, 1054], [590, 1212], [490, 1212]], '#F2EFE5', '#DDD7C6', { opacity: 0.9, amp: 2, seed: 776 })}
      ${inkStroke([[506, 1054], [574, 1054], [590, 1212], [490, 1212], [506, 1054]], { width: 2.3, seed: 778 })}

      <!-- Rose leaves -->
      ${washShape([[486, 1050], [510, 1034], [520, 1056]], '#5F7E56', { opacity: 0.85, amp: 1.5, seed: 780 })}
      ${washShape([[594, 1050], [570, 1034], [562, 1056]], '#5F7E56', { opacity: 0.85, amp: 1.5, seed: 781 })}
      <!-- Watercolor rose blooms -->
      ${wetWash(sampleEllipse(506, 1032, 22, 18, 14), '#D95353', '#A62D34', { opacity: 0.88, amp: 2.4, seed: 782 })}
      ${wetWash(sampleEllipse(574, 1032, 22, 18, 14), '#D95353', '#A62D34', { opacity: 0.88, amp: 2.4, seed: 784 })}
      ${wetWash(sampleEllipse(540, 1018, 22, 19, 14), '#E56761', '#B5383E', { opacity: 0.86, amp: 2.2, seed: 786 })}
      <!-- Delicate sketchy rose petal curls -->
      ${inkStroke(sampleEllipse(506, 1032, 21, 17, 14), { width: 2.0, seed: 788, closed: true })}
      ${inkStroke(sampleEllipse(574, 1032, 21, 17, 14), { width: 2.0, seed: 790, closed: true })}
      ${inkStroke([[496, 1030], [506, 1024], [514, 1032], [504, 1038]], { width: 1.5, seed: 792 })}
      ${inkStroke([[564, 1030], [574, 1024], [582, 1032], [572, 1038]], { width: 1.5, seed: 794 })}

      <!-- Brass candlestick & tall white taper candle -->
      ${wetWash(sampleEllipse(540, 1236, 40, 15, 16), '#D4A84A', '#A87D28', { opacity: 0.9, amp: 1.6, seed: 796 })}
      ${wetWash([[526, 1138], [554, 1138], [548, 1234], [532, 1234]], '#DAB052', '#B1852E', { opacity: 0.9, amp: 1.4, seed: 798 })}
      ${inkStroke([[526, 1138], [554, 1138], [548, 1230], [578, 1238], [540, 1250], [502, 1238], [532, 1230], [526, 1138]], { width: 2.3, seed: 800 })}

      <!-- Wax candle shaft -->
      ${washShape(rectPts(528, 1006, 24, 134), '#FFFBF0', { opacity: 0.96, amp: 1.2, seed: 802 })}
      ${inkStroke([[528, 1006], [552, 1006], [552, 1140], [528, 1140], [528, 1006]], { width: 2.2, seed: 804 })}
      <!-- Wick & delicate flame -->
      ${inkStroke([[540, 1006], [540, 994]], { width: 1.8, seed: 806 })}
      ${washShape([[540, 932], [556, 974], [540, 998], [524, 974]], '#F7B733', { opacity: 0.9, amp: 1.4, seed: 808 })}
      ${washShape([[540, 954], [548, 978], [540, 994], [532, 978]], '#FFFDF0', { opacity: 0.95, amp: 1.0, seed: 810 })}
      ${inkStroke([[540, 932], [554, 974], [540, 998], [526, 974], [540, 932]], { width: 1.7, opacity: 0.72, seed: 812 })}
    </g>
  `;

  // --- LEFT CHARACTER: YOUNG MAN (STORYBOOK PROPORTIONS) ---
  const leftCharTorsoPts = [
    [130, 898],
    [194, 922],
    [224, 1020],
    [206, 1170],
    [152, 1344],
    [112, 1372],
    [-8, 1348],
    [-12, 1150],
    [34, 992],
  ];
  const leftCharArmPts = [
    ...sampleCubic([92, 998], [134, 976], [174, 992], [202, 1034], 8),
    ...sampleCubic([202, 1034], [254, 1094], [344, 1152], [456, 1196], 10),
    [448, 1236],
    ...sampleCubic([448, 1236], [340, 1206], [244, 1166], [164, 1114], 10),
    ...sampleCubic([164, 1114], [116, 1084], [84, 1054], [92, 998], 6),
  ];
  const leftCharHeadPts = [
    ...sampleCubic([178, 744], [250, 738], [280, 788], [278, 842], 12),
    ...sampleCubic([278, 842], [292, 856], [290, 868], [275, 872], 5), // gentle upturned storybook nose
    ...sampleCubic([275, 872], [274, 902], [254, 916], [220, 910], 8),
    ...sampleCubic([220, 910], [184, 906], [156, 874], [156, 822], 8),
    ...sampleCubic([156, 822], [154, 772], [164, 748], [178, 744], 6),
  ];

  const leftCharacter = `
    <g id="young-man">
      <!-- Seated hip/trousers -->
      ${wetWash([[0, 1340], [148, 1352], [360, 1396], [372, 1456], [22, 1456], [-10, 1420]], '#565A5F', '#393D42', { opacity: 0.88, amp: 3.5, seed: 820 })}
      ${inkStroke([[-6, 1348], [136, 1364], [358, 1408], [368, 1455], [-6, 1455]], { width: 2.7, seed: 822 })}

      <!-- Red tie peeking along chest -->
      ${wetWash([[204, 946], [226, 956], [218, 1142], [192, 1128]], '#C4403E', '#96282A', { opacity: 0.88, amp: 2, seed: 824 })}
      ${inkStroke([[206, 946], [226, 956], [216, 1140], [194, 1128], [206, 946]], { width: 2.3, seed: 826 })}

      <!-- White collared shirt torso -->
      ${wetWash(leftCharTorsoPts, '#FAF6EC', '#EAE2D0', { opacity: 0.94, amp: 3, seed: 828 })}
      <!-- Subtle watercolor shadow fold on shirt back -->
      ${washShape([[0, 1080], [92, 1060], [108, 1344], [-8, 1348]], '#DFD6C3', { opacity: 0.45, amp: 6, seed: 830, filter: 'url(#wcSoft)' })}
      ${inkStroke(leftCharTorsoPts, { width: 2.9, seed: 832, closed: true, doubleLine: true })}
      <!-- Belt -->
      ${washShape([[0, 1330], [146, 1346], [142, 1372], [0, 1360]], '#594232', { opacity: 0.88, amp: 1.8, seed: 834 })}
      ${inkStroke([[-4, 1332], [148, 1348]], { width: 2.5, seed: 836 })}
      ${inkStroke([[-4, 1358], [142, 1372]], { width: 2.5, seed: 837 })}

      <!-- Neck & Collar -->
      ${wetWash([[154, 882], [206, 892], [198, 938], [136, 922]], '#F5D4B3', '#E4B891', { opacity: 0.92, amp: 2, seed: 838 })}
      ${inkStroke([[156, 886], [138, 916]], { width: 2.4, seed: 840 })}
      ${inkStroke([[204, 904], [198, 938]], { width: 2.4, seed: 841 })}
      <!-- Crisp shirt collar -->
      ${washShape([[126, 902], [198, 926], [220, 958], [166, 954], [116, 924]], '#FFFDF8', { opacity: 0.96, amp: 1.5, seed: 842 })}
      ${inkStroke([[126, 902], [198, 926], [220, 958], [166, 954], [116, 924], [126, 902]], { width: 2.4, seed: 844 })}

      <!-- Head & warm storybook skin wash -->
      ${wetWash(leftCharHeadPts, '#F8DBBC', '#EBBF98', { opacity: 0.94, amp: 2.2, seed: 846 })}
      <!-- Rosy cheek bloom -->
      ${washShape(sampleEllipse(244, 868, 16, 11, 12), '#E89782', { opacity: 0.36, amp: 2.5, seed: 848, filter: 'url(#wcSoft)' })}
      <!-- Head ink outline -->
      ${inkStroke(leftCharHeadPts, { width: 2.7, seed: 850, closed: true })}
      <!-- Ear -->
      ${washShape(sampleEllipse(185, 848, 12, 17, 12), '#F4CFA9', { opacity: 0.9, amp: 1.2, seed: 852 })}
      ${inkStroke(sampleEllipse(185, 848, 12, 16, 12, 0.7, 5.5), { width: 2.2, seed: 854 })}
      ${inkStroke([[182, 842], [188, 850], [183, 856]], { width: 1.5, seed: 855 })}
      <!-- Gentle eye, brow & warm smile -->
      <ellipse cx="255" cy="836" rx="4.2" ry="5.2" fill="${inkColor}" />
      ${inkStroke([[243, 821], [262, 818]], { width: 2.0, seed: 856 })}
      ${inkStroke([[248, 886], [262, 888], [272, 883]], { width: 2.1, seed: 858 })}

      <!-- Tousled chestnut hair (layered wash + wispy fountain-pen strands) -->
      ${wetWash([
        [152, 842], [136, 804], [142, 756], [176, 728], [228, 722],
        [278, 742], [292, 766], [266, 780], [228, 782], [198, 812], [192, 842], [170, 862]
      ], '#7D5B42', '#5A3E2A', { opacity: 0.9, amp: 3.2, seed: 860 })}
      ${inkStroke([
        [168, 862], [146, 834], [136, 796], [146, 752], [182, 726],
        [232, 720], [282, 744], [294, 766], [264, 780], [224, 784], [196, 822]
      ], { width: 2.7, seed: 862 })}
      <!-- Loose wispy hair ink strokes -->
      ${inkStroke([[164, 748], [218, 738], [268, 756]], { width: 1.6, opacity: 0.65, seed: 864 })}
      ${inkStroke([[154, 782], [196, 766], [244, 768]], { width: 1.5, opacity: 0.6, seed: 866 })}
      ${inkStroke([[274, 740], [296, 752]], { width: 1.7, opacity: 0.75, seed: 868 })}

      <!-- Outstretched white shirt sleeve + cuff -->
      ${wetWash(leftCharArmPts, '#FCF8EF', '#EAE2CF', { opacity: 0.96, amp: 2.4, seed: 870 })}
      ${inkStroke(leftCharArmPts, { width: 2.8, seed: 872, closed: true })}
      <!-- Elbow crease ticks -->
      ${inkStroke([[254, 1138], [276, 1118]], { width: 1.7, opacity: 0.6, seed: 874 })}
      ${inkStroke([[274, 1168], [294, 1146]], { width: 1.6, opacity: 0.55, seed: 875 })}
      <!-- Shirt cuff -->
      ${inkStroke([[434, 1186], [422, 1228]], { width: 2.2, seed: 876 })}

      <!-- Hand reaching gently to center -->
      ${wetWash([[450, 1198], [508, 1204], [546, 1222], [538, 1236], [492, 1238], [448, 1230]], '#F7D7B7', '#E7BA92', { opacity: 0.94, amp: 1.6, seed: 878 })}
      ${inkStroke([[450, 1198], [508, 1204], [546, 1222], [536, 1236], [488, 1238], [448, 1230]], { width: 2.4, seed: 880 })}
      ${inkStroke([[498, 1222], [532, 1228]], { width: 1.5, opacity: 0.65, seed: 882 })}
    </g>
  `;

  // --- RIGHT CHARACTER: ELDERLY MAN (STORYBOOK PROPORTIONS) ---
  const rightCharTorsoPts = [
    [944, 926],
    [1018, 978],
    [1086, 1152],
    [1086, 1384],
    [938, 1412],
    [888, 1296],
    [856, 1140],
    [884, 962],
  ];
  const rightCharArmPts = [
    ...sampleCubic([992, 1022], [964, 984], [924, 982], [888, 1022], 8),
    ...sampleCubic([888, 1022], [826, 1088], [728, 1148], [608, 1198], 10),
    [618, 1236],
    ...sampleCubic([618, 1236], [734, 1202], [834, 1162], [916, 1116], 10),
    ...sampleCubic([916, 1116], [964, 1088], [998, 1056], [992, 1022], 6),
  ];
  const rightCharHeadPts = [
    ...sampleCubic([892, 766], [826, 760], [786, 804], [790, 862], 12),
    ...sampleCubic([790, 862], [770, 882], [774, 896], [794, 898], 5), // gentle aquiline elder nose
    ...sampleCubic([794, 898], [798, 928], [824, 944], [860, 934], 8),
    ...sampleCubic([860, 934], [906, 924], [932, 884], [932, 834], 8),
    ...sampleCubic([932, 834], [932, 788], [916, 770], [892, 766], 6),
  ];

  const rightCharacter = `
    <g id="elderly-man">
      <!-- Seated hip/trousers -->
      ${wetWash([[1086, 1358], [928, 1372], [724, 1408], [724, 1458], [1086, 1458]], '#52514E', '#383735', { opacity: 0.88, amp: 3.5, seed: 890 })}
      ${inkStroke([[1086, 1368], [930, 1384], [724, 1412], [724, 1456], [1086, 1456]], { width: 2.7, seed: 892 })}

      <!-- Charcoal suit jacket body -->
      ${wetWash(rightCharTorsoPts, '#5C5B57', '#3E3D3A', { opacity: 0.88, amp: 3.5, seed: 894 })}
      <!-- Warm candlelight highlight wash along front chest -->
      ${washShape([[860, 1010], [926, 1010], [912, 1240], [858, 1200]], '#8A8476', { opacity: 0.32, amp: 6, seed: 896, filter: 'url(#wcSoft)' })}
      ${inkStroke(rightCharTorsoPts, { width: 2.9, seed: 898, closed: true, doubleLine: true })}

      <!-- Red tie & crisp white shirt collar peeking at chest -->
      ${wetWash([[852, 956], [880, 962], [872, 1038], [850, 1024]], '#BA3D3C', '#8F2628', { opacity: 0.9, amp: 1.6, seed: 900 })}
      ${inkStroke([[854, 956], [878, 962], [870, 1036], [850, 1022]], { width: 2.2, seed: 902 })}
      ${washShape([[934, 916], [868, 944], [858, 976], [914, 962], [956, 934]], '#FAF6EC', { opacity: 0.96, amp: 1.5, seed: 904 })}
      ${inkStroke([[934, 916], [868, 944], [858, 976], [914, 962], [956, 934], [934, 916]], { width: 2.4, seed: 906 })}

      <!-- Neck -->
      ${wetWash([[884, 910], [932, 898], [946, 932], [892, 946]], '#F2CEAC', '#DFB08A', { opacity: 0.92, amp: 1.8, seed: 908 })}
      ${inkStroke([[930, 898], [946, 930]], { width: 2.3, seed: 910 })}

      <!-- Head & warm gentle skin wash -->
      ${wetWash(rightCharHeadPts, '#F6D6B7', '#E6B78F', { opacity: 0.94, amp: 2.2, seed: 912 })}
      <!-- Warm cheek blush & candle warmth on forehead -->
      ${washShape(sampleEllipse(834, 896, 15, 11, 12), '#E39580', { opacity: 0.34, amp: 2.2, seed: 914, filter: 'url(#wcSoft)' })}
      ${inkStroke(rightCharHeadPts, { width: 2.7, seed: 916, closed: true })}

      <!-- White fluffy elder hair tuft on back/side of head -->
      ${wetWash([
        [872, 772], [918, 774], [948, 804], [956, 852], [940, 888],
        [912, 884], [916, 846], [898, 810], [872, 796]
      ], '#F4F1E9', '#DDD9CC', { opacity: 0.94, amp: 3.2, seed: 918 })}
      ${inkStroke([[876, 770], [924, 774], [950, 808], [956, 854], [938, 890], [912, 884]], { width: 2.4, seed: 920 })}
      <!-- Wispy white hair strokes -->
      ${inkStroke([[910, 798], [938, 822], [940, 856]], { width: 1.5, opacity: 0.55, seed: 922 })}
      ${inkStroke([[856, 766], [876, 756]], { width: 1.6, opacity: 0.65, seed: 923 })}

      <!-- Ear -->
      ${washShape(sampleEllipse(904, 872, 12, 17, 12), '#F1CAA6', { opacity: 0.9, amp: 1.2, seed: 924 })}
      ${inkStroke(sampleEllipse(904, 872, 12, 16, 12, -2.5, 2.2), { width: 2.2, seed: 926 })}

      <!-- Gentle elder facial lines, brow, eye, smile & wire-rim glasses -->
      ${inkStroke([[800, 816], [824, 812]], { width: 1.5, opacity: 0.55, seed: 928 })}
      ${inkStroke([[804, 826], [826, 824]], { width: 1.4, opacity: 0.5, seed: 929 })}
      ${inkStroke([[798, 840], [822, 838]], { width: 2.1, seed: 930 })}
      <ellipse cx="811" cy="860" rx="3.8" ry="4.5" fill="${inkColor}" />
      <!-- Warm smile & laugh lines -->
      ${inkStroke([[794, 908], [812, 916], [834, 912], [846, 904]], { width: 2.2, seed: 932 })}
      ${inkStroke([[840, 896], [852, 908]], { width: 1.5, opacity: 0.55, seed: 934 })}
      <!-- Round vintage spectacles -->
      ${inkStroke(sampleEllipse(808, 862, 15, 16, 18), { width: 2.2, seed: 936, closed: true })}
      ${inkStroke([[823, 860], [898, 864]], { width: 2.0, seed: 938 })}

      <!-- Outstretched dark jacket sleeve -->
      ${wetWash(rightCharArmPts, '#5C5B57', '#3E3D3A', { opacity: 0.94, amp: 2.4, seed: 940 })}
      <!-- Subtle warm rim highlight on top edge of sleeve -->
      ${washShape([[936, 994], [780, 1122], [612, 1200], [616, 1212], [786, 1134], [944, 1006]], '#9A9383', { opacity: 0.36, amp: 2, seed: 942, filter: 'url(#wcSoft)' })}
      ${inkStroke(rightCharArmPts, { width: 2.8, seed: 944, closed: true })}
      <!-- White shirt cuff peeking -->
      ${washShape([[618, 1196], [628, 1232], [608, 1236], [598, 1202]], '#FAF6EC', { opacity: 0.95, amp: 1.2, seed: 946 })}
      ${inkStroke([[618, 1196], [628, 1232], [608, 1236], [598, 1202], [618, 1196]], { width: 2.2, seed: 948 })}

      <!-- Elder's hand tenderly clasping young man's hand -->
      ${wetWash([[604, 1202], [550, 1212], [520, 1226], [534, 1240], [584, 1238], [610, 1230]], '#F3CEAA', '#DFB28A', { opacity: 0.95, amp: 1.5, seed: 950 })}
      ${inkStroke([[604, 1202], [550, 1212], [520, 1226], [534, 1240], [584, 1238], [610, 1230]], { width: 2.4, seed: 952 })}
      ${inkStroke([[568, 1224], [532, 1230]], { width: 1.5, opacity: 0.65, seed: 954 })}
    </g>
  `;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <defs>
    <linearGradient id="wallPaperGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#FBF6E9" />
      <stop offset="62%" stop-color="#F6EEDB" />
      <stop offset="100%" stop-color="#EFE4CA" />
    </linearGradient>

    <radialGradient id="candleGlowOuter" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#FFF4BE" stop-opacity="0.72" />
      <stop offset="35%" stop-color="#F8CE70" stop-opacity="0.34" />
      <stop offset="72%" stop-color="#F0BC62" stop-opacity="0.10" />
      <stop offset="100%" stop-color="#F0BC62" stop-opacity="0" />
    </radialGradient>

    <!-- Watercolor wet-edge organic displacement -->
    <filter id="wcWash" x="-8%" y="-8%" width="116%" height="116%">
      <feTurbulence type="fractalNoise" baseFrequency="0.022" numOctaves="4" seed="7" result="noise" />
      <feDisplacementMap in="SourceGraphic" in2="noise" scale="7" xChannelSelector="R" yChannelSelector="G" result="disp" />
      <feGaussianBlur in="disp" stdDeviation="0.6" />
    </filter>

    <!-- Softer blurred watercolor bloom -->
    <filter id="wcSoft" x="-12%" y="-12%" width="124%" height="124%">
      <feTurbulence type="fractalNoise" baseFrequency="0.016" numOctaves="3" seed="19" result="noise" />
      <feDisplacementMap in="SourceGraphic" in2="noise" scale="11" xChannelSelector="R" yChannelSelector="G" result="disp" />
      <feGaussianBlur in="disp" stdDeviation="3.2" />
    </filter>

    <!-- Cold-press watercolor paper tooth overlay -->
    <filter id="paperGrain" x="0%" y="0%" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.65" numOctaves="4" seed="42" result="grain" />
      <feDiffuseLighting in="grain" lighting-color="#FFFDF6" surfaceScale="1.25" result="lit">
        <feDistantLight azimuth="45" elevation="62" />
      </feDiffuseLighting>
      <feColorMatrix type="saturate" values="0.15" />
    </filter>
  </defs>

  <!-- Base watercolor paper -->
  <rect width="${W}" height="${H}" fill="#FAF4E6" />

  ${wallSunlightWash}
  ${floorBase}
  ${floorPools}
  ${floorPlankLines}
  ${wallCabinet}
  ${counterSection}
  ${chairs}
  ${underTableLegs}
  ${table}
  ${tabletopProps}
  ${leftCharacter}
  ${rightCharacter}

  <!-- Cold-press paper grain texture blended cleanly across entire canvas -->
  <rect width="${W}" height="${H}" filter="url(#paperGrain)" opacity="0.22" style="mix-blend-mode: multiply;" pointer-events="none" />
</svg>`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const svg = buildStyle01Svg();
  const outDir = path.resolve('out/code-art-style-samples');
  renderSvgToPng(
    svg,
    path.join(outDir, '01_storybook_ink_watercolor.svg'),
    path.join(outDir, '01_storybook_ink_watercolor.png')
  );
  console.log('Rendered 01_storybook_ink_watercolor.png');
}
