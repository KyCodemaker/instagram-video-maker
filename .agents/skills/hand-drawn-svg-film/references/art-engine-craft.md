# Art Engine Craft & The 4 Curated SVG Styles

This reference captures the exact craft techniques that separate authentic hand-drawn SVG animation (matching `resources/style_01_ink_watercolor.png`) from simplified vector cutouts.

---

## 1. Reference Architecture (`scripts/<slug>-svg/art-kit.mjs`)

Build your project's art engine on top of `scripts/svg-film-kit/storybook-kit.mjs` and the shared deterministic geometry primitives in `scripts/code-art-style-samples/utils.mjs` (`W`, `H`, `CHROME_BIN`, `wobblePolyline`, `pointsToSmoothPath`, `inkRibbonPath`, `sampleCubic`, `sampleEllipse`).

### Exact 3D Camera Projection Coupling
- Mirror the Phase 1 3D scene's camera (`makeCam(pos, look, fovDeg)` + `evaluateCamera(f30)`) inside `art-kit.mjs`.
- Project room corners, baseboards, receding floorboard seams, furniture corners, prop anchors, and character torso/head/limb targets directly from 3D world space into 2D canvas space at every 12 fps frame (`f30 = frame12 * 2.5`).
- Keep camera motion smooth and true to the 3D reference while **never** tracing low-poly 3D contours verbatim.

### Mandatory Reusable Craft Primitives (`ink-watercolor` Default)
To hit exact parity with `resources/style_01_ink_watercolor.png` on Pass 1 (avoiding the "simple shapes" failure mode):

1. **Luminous Cold-Press Paper Base (Never Muddy Dark Tints):**
   - Ground every scene on warm cream paper (`#FAF4E6`, wall paper gradient `#FBF6E9 -> #F6EEDB -> #EFE4CA`).
   - Even in dusk, night, or twilight moods (`candleDusk`, `blueHour`), keep paper luminance bright and breathable—apply only delicate transparent tints (`opacity 0.03–0.055`, never heavy dark multiply slabs) and let localized shadow washes carry the mood.
   - Finish the top of the SVG with the full-frame `#paperGrain` `feDiffuseLighting` overlay (`mix-blend-mode: multiply`, `opacity="0.22"`).

2. **`paperKnockout` Before Translucent Foreground Washes:**
   - Watercolor washes (`wetWash`) are naturally semi-transparent (`opacity <= 0.90`). Without a knockout, background cabinets or walls bleed visibly through foreground faces and clothes; conversely, cranking fills to flat `opacity="1.0"` kills the watercolor texture.
   - **Solution:** Draw a wobbled warm-paper `#FAF4E6` `paperKnockout(pts)` silhouette immediately behind foreground characters, hands, and hero props, then paint translucent `wetWash` layers on top. That blocks behind-layer bleed cleanly while keeping pigment pooling airy and uneven.

3. **Multi-Pass `wetWash` + Feathered `wcSoft` Glazes (Zero Hard Drying Rings):**
   - Combine a base `#wcWash` pass (`feTurbulence` + `feDisplacementMap` scale `7` + subtle `0.6` blur, soft drying-edge stroke `edgeOpacity ~0.26–0.28`) with a slightly shifted secondary `#wcSoft` glaze (`scale 11`, `stdDeviation 3.2`).
   - **Critical detail:** Interior glazes, cheek blushes, floor pigment pools, diagonal sunlight wedges, and fabric shading rendered through `#wcSoft` **must default to `edgeOpacity: 0`** (no stroke) so they melt organically into surrounding washes instead of forming harsh outline rings.

4. **Calligraphic Fountain-Pen Ink (`#2E231C`, Never Pure `#000` Uniform Strokes):**
   - Draw outlines as variable-width filled ribbons (`inkRibbonPath` over `wobblePolyline`, `minFactor ~0.38`, `maxFactor ~1.42`, tapered open ends) in dark sepia-charcoal `#2E231C` (`opacity ~0.90–0.92`).
   - Add subtle `doubleLine` fine sketch echoes (`0.35×` width, `0.42×` opacity) on hero contours and furniture.
   - Use **overshot storybook corners** (`inkBox` / `inkQuad` extending `2–5 px` past architectural and furniture vertices) instead of sterile CAD-sharp corners.
   - Keep **12 fps traditional animation boil** gentle and organic (`boilSeed = seed + frame12 * 97` with capped hero wobble `amp <= 1.45`)—enough to breathe like hand-inked paper, never frantic static buzz.

5. **Dedicated Hand-Drawn Prop & Environment Helpers (Zero Bare `<rect>`/`<circle>`/`<ellipse>` Cutouts):**
   - Never build rooms or hero props out of plain unstyled primitives. Build dedicated art helpers for every recurring element:
     - **Environments:** Diagonal sunlight shadow wedges, honey-oak translucent floor washes with pigment pools, soft `#FAF4E6` corner paper fades, baseboards, receding 3D-projected plank seams, paneled doors, molding trims, wainscoting, and wall decor.
     - **Props:** Sculpted silhouettes with organic ink seams, watercolor shading gradients, material cues (glass reflections, brass bevels, molded ridges, brushed grain, stitched seams, flickering multi-layer flames with blue base + subsurface wax glow, curling translucent steam).
     - **Characters:** Curved `sampleCubic` draped clothing and sleeves (replacing 3D tubes/spheres), sculpted 3/4 and profile heads with distinct noses/brows/laugh lines/accessories, rosy watercolor cheek blooms (`#E89782`), blinking dot-eyes, and tousled wispy fountain-pen hair locks (never helmet caps).

---

## 2. Opt-In Alternate Styles (When Explicitly Requested)

Always inspect the matching `resources/style_0*.png` and `scripts/code-art-style-samples/` reference before implementing:

- **`charcoal-noir`** ([style_02_charcoal_noir.png](../resources/style_02_charcoal_noir.png), `style_02_charcoal_pen_sketch.mjs`):
  - Toned warm-grey/ivory sketch paper, textured dry-media charcoal smudging, directional cross-hatching (`generateHatchLines`), stark dramatic chiaroscuro shafts, and restrained warm pastel/amber highlights for suspense and mystery.
- **`tv-cel`** ([style_03_tv_cel.png](../resources/style_03_tv_cel.png), `style_03_tv_cel_cartoon.mjs`):
  - Crisp colored/inked outer linework (weighted clean contours without frantic boil), rich harmonious gouache/painted backgrounds, clean 2-tone cel shadow planes on characters, and warm rim-lighting (*Hilda / Gravity Falls* clarity).
- **`retro-upa`** ([style_04_retro_upa.png](../resources/style_04_retro_upa.png), `style_04_retro_upa_cartoon.mjs`):
  - Mid-century flat graphic geometry with deliberate off-register print fills, textured paper/dry-brush overlays, bold asymmetric silhouettes, economical floating ink details, and limited punchy palettes (*Saul Bass / Mary Blair*).

---

## 3. Parallel Headless Chrome CDP Rasterization (`render-all.mjs`)

SVG filters like `feDiffuseLighting` (`#paperGrain`) and `mix-blend-mode: multiply` render inconsistently in lightweight SVG rasterizers (librsvg/resvg/Sharp). **Always rasterize via headless Chrome** (exact same engine as `scripts/code-art-style-samples/utils.mjs`):
- Reuse up to **8 persistent headless Chrome processes** connected over raw WebSocket CDP (`ws` package, `--headless --disable-gpu --no-sandbox --force-device-scale-factor=1 --window-size=1080,1920`).
- Navigate each worker tab to `file://<svgPath>`, wait for `Page.loadEventFired`, and call `Page.captureScreenshot({ format: 'png' })`.
- Always implement these CLI flags in `scripts/<slug>-svg/render-all.mjs` (using `parseRenderCliArgs` and `rasterizeSvgFrames` from `scripts/svg-film-kit/cdp-rasterizer.mjs`):
  - `--test`: 4 representative keyframes per shot across the entire film (fast visual QA before full render).
  - `--from <f12> --to <f12>`: Re-render a single edited shot in seconds.
  - `--frames <f1,f2,...>`: Surgical inspection of specific problem frames.
  - `--resume`: Skip frames whose PNG already exists.
