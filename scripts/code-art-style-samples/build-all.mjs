import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { renderSvgToPng } from './utils.mjs';
import { buildStyle01Svg } from './style_01_ink_watercolor.mjs';
import { buildStyle02Svg } from './style_02_charcoal_pen_sketch.mjs';
import { buildStyle03Svg } from './style_03_tv_cel_cartoon.mjs';
import { buildStyle04Svg } from './style_04_retro_upa_cartoon.mjs';
import { buildStyle05Svg } from './style_05_paper_cutout.mjs';
import { buildStyle06Svg } from './style_06_stained_glass.mjs';

const outDir = path.resolve('out/code-art-style-samples');

const styles = [
  {
    slug: '01_storybook_ink_watercolor',
    label: '01. Hand-Drawn: Storybook Ink & Watercolor',
    build: buildStyle01Svg,
  },
  {
    slug: '02_charcoal_pen_sketch',
    label: '02. Hand-Drawn: Charcoal, Pen & Pastel Noir',
    build: buildStyle02Svg,
  },
  {
    slug: '03_modern_tv_cel_cartoon',
    label: '03. Cartoon: Modern TV Cel Animation',
    build: buildStyle03Svg,
  },
  {
    slug: '04_retro_upa_geometric_cartoon',
    label: '04. Cartoon: 1950s UPA Flat Geometric',
    build: buildStyle04Svg,
  },
  {
    slug: '05_layered_paper_cutout',
    label: '05. Paper Cutout: Multi-Layer Shadowbox',
    build: buildStyle05Svg,
  },
  {
    slug: '06_stained_glass_mosaic',
    label: '06. Wildcard: Illuminated Stained Glass',
    build: buildStyle06Svg,
  },
];

for (const s of styles) {
  const svg = s.build();
  const svgPath = path.join(outDir, `${s.slug}.svg`);
  const pngPath = path.join(outDir, `${s.slug}.png`);
  renderSvgToPng(svg, svgPath, pngPath);
  console.log(`Rendered ${s.slug}.png`);
}

// Build crisp 3x2 labeled comparison sheet via Python PIL
const pyScript = `
import os
from PIL import Image, ImageDraw, ImageFont

out_dir = ${JSON.stringify(outDir)}
items = ${JSON.stringify(styles.map((s) => [s.slug + '.png', s.label]))}

tile_w, tile_h = 540, 960
pad = 28
header_h = 84
caption_h = 52
cols, rows = 3, 2

sheet_w = pad + cols * (tile_w + pad)
sheet_h = header_h + pad + rows * (tile_h + caption_h + pad)

canvas = Image.new('RGB', (sheet_w, sheet_h), (20, 22, 30))
draw = ImageDraw.Draw(canvas)

font_candidates = [
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
]
font_path = next((p for p in font_candidates if os.path.exists(p)), None)
title_font = ImageFont.truetype(font_path, 34) if font_path else ImageFont.load_default()
label_font = ImageFont.truetype(font_path, 19) if font_path else ImageFont.load_default()

draw.text((pad, 24), '6 Code-Generated SVG Art Style Candidates (100% Procedural Code)', fill=(246, 244, 238), font=title_font)

for idx, (fname, label) in enumerate(items):
    r, c = divmod(idx, cols)
    x = pad + c * (tile_w + pad)
    y = header_h + pad + r * (tile_h + caption_h + pad)

    img = Image.open(os.path.join(out_dir, fname)).convert('RGB')
    img = img.resize((tile_w, tile_h), Image.Resampling.LANCZOS)
    canvas.paste(img, (x, y))

    # Label bar under tile
    draw.rectangle([x, y + tile_h, x + tile_w, y + tile_h + caption_h], fill=(32, 35, 48))
    draw.text((x + 14, y + tile_h + 15), label, fill=(242, 240, 234), font=label_font)

sheet_path = os.path.join(out_dir, 'all_6_code_styles_sheet.png')
canvas.save(sheet_path)
print('Saved', sheet_path)
`;

execFileSync('python3', ['-c', pyScript], { stdio: 'inherit' });
