---
trigger: glob
globs: **/src/videos/**/*.tsx, **/src/shared/scenes/**/*.tsx
description: Layout and typography rules for Instagram/mobile videos (Remotion compositions 1080×1920). Ensures safe zones and readable text on small phones.
---

# Instagram / mobile video rules

Videos are 1080×1920 (portrait) and posted on Instagram. Follow these rules so content is easy to view on small phones with average vision.

## Safe zones (10% margins)

- **Left and right 10% of the screen must be empty.** No text, UI, or important content in the outer 10% horizontally.
- **Top and bottom 10% of the screen must be empty.** No text, UI, or important content in the outer 10% vertically.

**Implementation:**

- Use **SAFE_ZONE_H** (108px) for left/right insets. Import from `src/constants`.
- Use **SAFE_ZONE_V** (192px) for top/bottom insets when placing content near top or bottom edges.
- Content must sit between x = 108 and x = 972, and between y = 192 and y = 1728.
- For containers (cards, option blocks, quote blocks, etc.), use `left: SAFE_ZONE_H` and `right: SAFE_ZONE_H` (or equivalent padding), not smaller values like 80 or 100.

## Text size and hierarchy

- **Less important text** (labels, “OR”, “Pause if you need more time”, “ANSWER”, “Hint 1”, subtitles, etc.): minimum **36px** so it’s readable. Keep it at **36px** so it always stays **smaller than important text** in the same scene.
- **Important text** (titles, options, quote, answer, percentages, etc.): minimum **48px** for easy reading; **52px+** preferred. Never go below **40px** for important content.

**Hierarchy rule:** In every scene, less important text must be **smaller** than the smallest important text nearby. Cap less important at **36px**; set important text to **40px or more** so labels never match or exceed titles/options/quote/answer.

## Top Captions & No Useless Top Labels

- **Never place decorative scene/chapter labels at the top of the screen** (e.g., `"PART 1"`, `"SCENE 2"`, `"THE TWIST"`). That space belongs to captions.
- **When a video includes voiceover or dialogue, place `<KaraokeCaptions placement="top" fontSize={48} />` in the top safe zone (`SAFE_ZONE_V`) instead of the bottom**, keeping captions clear of Instagram's bottom UI/description overlay and leaving the bottom artwork unobstructed.
- Frame character heads and key focal props cleanly below `y ≈ 330` so top captions never cover faces.

## Checklist for new scenes

- [ ] No content in left/right 10% (use SAFE_ZONE_H for horizontal insets/padding).
- [ ] No content in top/bottom 10% (use SAFE_ZONE_V when placing near top/bottom).
- [ ] No useless scene/chapter labels at the top; `<KaraokeCaptions placement="top" fontSize={48} />` (when voiced) occupies the top safe zone instead of the bottom.
- [ ] Less important text is 36px and smaller than any important text in the scene.
- [ ] Important text is at least 40px (prefer 48px+ for primary content).
