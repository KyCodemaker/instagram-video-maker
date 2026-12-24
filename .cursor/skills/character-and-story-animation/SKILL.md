---
name: character-and-story-animation
description: Animate expressive 2D cartoon characters (lip-synced to voiceover captions, with blinking eyes, facial expressions, and posed limbs), stick-figure explainers, texting stories, and polished motion graphics with contact-sheet visual QA. Use when building character-driven skits, narrated story shorts, or reviewing motion quality.
---

# Character & Story Animation + Visual QA Loop

Build expressive character-driven animations, narrated story skits, and high-craft motion graphics in Remotion, verified with contact-sheet visual self-review.

## 1. Visual Clarity & When to Use Characters vs. Cards

- **Never crowd a character next to a dense dashboard card.**
  - In a **Character Skit (Mode A)**, the 1–2 `<ExpressiveCharacter />` rigs are the centerpiece of the screen, paired with **`<KaraokeCaptions placement="top" fontSize={48} />` in the top safe zone** (never place useless chapter/title labels at the top, and avoid placing captions at the bottom where Instagram UI overlays sit).
  - In a **Card / Dilemma / Poll Reel (Mode B)**, keep the card clean and centered, and use literal custom SVG illustrations for the specific subject of the round (e.g., an actual goose, an actual dog, a button) rather than reusing a generic human stick figure with a text label!
- **Visual Literalness Rule**: `<ExpressiveCharacter />` is a **human cartoon character**. Never label a human `<ExpressiveCharacter />` as `"🐕 THE DOG"` or `"🪿 THE GOOSE"`. If you need an animal or object, draw a dedicated SVG illustration of that animal/object (or generate an image asset).
- **No Demonstration-Style Word & Symbol Pop-In Scenes (CRITICAL)**: Never fall back to flat slide-deck or blueprint-grid explainer shots (`<Schematic />`, `<SchBox />`, `<SchLabel />`, static `<Arrow>` + popping `X`/`✓` symbols, or labeled boxes with minimal animation). When a beat explains science, physics, biology, or rules, stage it through **continuous living animation** inside the story world—characters physically acting out the barrier or reaction, smooth camera push-ins into an animated anatomical or mechanical cutaway (inflating lungs, flowing blood cells, diffusing/expanding particles, moving mechanisms), and shifting environmental motion. Keep UI overlays strictly to minimal live telemetry rather than using popping words and symbols as the animation.

## 2. Drop-In Lip-Synced 2D Human Character (`src/shared/components/ExpressiveCharacter.tsx`)

When building a human character skit or presenter scene:

```tsx
import { ExpressiveCharacter } from "../../../shared/components/ExpressiveCharacter";

<ExpressiveCharacter
  expression="shocked"   // "normal" | "shocked" | "smug" | "angry" | "happy" | "spiral" | "deadpan" | "side-eye"
  pose="panic"           // "idle" | "point-up" | "shrug" | "panic" | "facepalm" | "cheer" | "thinking"
  hat="chef"             // "none" | "cap" | "crown" | "chef" | "glasses"
  shirtColor="#f97316"
  accentColor="#fbbf24"
  scale={1.15}
  captions={captions}    // Auto-animates mouth openness when words are spoken!
/>
```

## 3. Drop-In Word-Synced Karaoke Captions (`src/shared/components/KaraokeCaptions.tsx`)

Use `<KaraokeCaptions />` **only on visual/character/3D scenes (Mode A)** where there is no large text card already displaying the script:

```tsx
import { KaraokeCaptions } from "../../../shared/components/KaraokeCaptions";

<KaraokeCaptions
  captionsSrc="voiceover/my-reel.captions.json"
  placement="top"
  fontSize={48}
  highlightColor="#fbbf24"
  highlightTextColor="#0f172a"
/>
```

## 4. Mandatory Visual Review Loop (layout probe + motion audit + contact sheets)

A still frame can't show a snap, a skate, a teleport, or a one-frame blink, and a sparse contact sheet skips whole beats. Run all three before reporting completion:

```bash
node scripts/audit-frames.mjs <PascalName> --every 2        # measured text layout on every 2nd frame; must exit 0
node scripts/motion-audit.mjs --video out/<PascalName>.mp4 --meta public/voiceover/<slug>.meta.json --at <hand-off frames>
node scripts/contact-sheet.mjs --video out/<PascalName>.mp4 --every 1.0 --cols 6 --rows 3 --size 300
```
`--at` lists the frame of every state switch and key physical interaction in the code (stops, stand-ups, walks, turns, pick-ups, placements, prop swaps, multi-step tasks, foreground gestures, and layer or card swaps). Read every motion sheet—plus dense frame strips around any intricate character-prop sequence—and treat each jump, contact gap, or layering flaw that isn't an intended punch as a bug. Read the contact sheet PNGs with `Read` and verify:
- [ ] **One focal zone per frame**: Keep each beat centered on one visual anchor; never run competing text cards alongside duplicated bottom subtitles.
- [ ] **Progressive reveal**: Reveal setup, twist, and reaction sequentially across beats rather than dumping every label on frame 0.
- [ ] **Legible yet kinetic holds**: Keep reveals visible long enough to read comfortably while maintaining subtle camera drift, physics, or character motion so no beat stalls dead.
- [ ] **Any flaw you notice is a fail to fix**, never "acceptable" or "fine-ish".
- [ ] **Spacious framing & full-coverage camera pans**: Give each beat breathing room by spreading larger scenes across the world stage and panning/zooming the camera deliberately onto the active subject or clue rather than cramming everything into one tight viewport; verify that walls, floors, skies, and backdrops fill the entire frame throughout every pan, shake, and zoom without exposing blank edges.
- [ ] **Literal visuals, complete geometry & fresh staging**: Draw entities literally (never label a human figure as an animal), connect all structural/mechanical components (frames, wheels, chains, ground shadows), keep standing ankles unsplayed (`legL: { a: -8, b: 0 }, legR: { a: 8, b: 0 }`), seat props strictly on horizontal surfaces at the floor plane, and build bespoke premise-driven environments rather than recycling stock sets.
- [ ] **Living animation, zero demonstration-slide pop-ins**: Confirm no shot devolves into a blueprint grid or flat slide where labeled boxes, arrows, X/check icons, or static dots merely pop into place with minimal motion; every explanatory beat must feature continuous character, environmental, or living cutaway animation.

## 5. Motion Continuity Rules (the bugs a still can't show)

Every one of these looks fine in a single frame and wrong in motion. Build them in, then prove them with `scripts/motion-audit.mjs --at <frame>` strips.

- **Hand motions over; never switch them.** A walk cycle that becomes a standing pose, a seated pose that stands, a stand that starts walking, or a forward walk that reverses must ease over 6–10 frames: `handOff(t, t0, fromFn, toFn, 8)` or `mixPose(a, b, k)` from `src/shared/what-if-engine/motion.ts`. `t < X ? walkPose(...) : poseAt(...)` is a one-frame snap.
- **Walk cycles follow distance, not time.** `walkAlong(x0, x1, u, ground, scale)` derives the leg phase from distance travelled (`STRIDE_PER_RAD` = 42 px per radian at scale 1), so feet stay planted at any speed and under any easing. A time-driven phase on a slow move pedals in place while the feet skate, and moving a standing pose sideways is sliding. If a character changes x, they walk.
- **Turn through the front.** Ease `yaw` from one profile to the other through 0; never flip `facing` in one visible frame.
- **Props keep continuity, physical contact & authentic action.** A moved, picked-up, or placed prop starts exactly where it visibly was (with hands physically reaching and gripping it—never floating into hands or flying across a reach gap), rotates smoothly rather than snapping angles in one frame, preserves object permanence (never materializing mid-gesture with a sudden limb snap), and stays visibly tracked until release. When characters perform physical tasks (cutting, mixing, lighting, assembling, etc.), animate both a recognizable tool and tangible multi-stage changes in the subject—plus natural follow-through—rather than miming over static shapes, and distinguish key props through silhouette, scale, and material cues (not color alone).
- **Accurate depth layering & perspective foreground framing.** Maintain physically consistent front-to-back draw order across garments (sleeves over/under arms, tucked shirts under waistbands), contents inside containers, and characters relative to furniture and foreground objects. A character behind a table stays behind it, and still keeps complete lower-body anatomy (including legs) whenever gaps or translucent surfaces could reveal them. When framing foreground or over-the-shoulder limbs near the camera, anchor them naturally to the frame edge with believable foreshortening rather than flat limbs poking in from the side.
- **Seamless joints, stable bends & cohesive anatomy.** Keep shoulder, elbow, wrist, and garment boundaries visually continuous with zero seam gaps, double-stroked overlaps, background-bleed artifacts, occluded arms, or severed shoulder flaps. Keep joint bend directions stable across consecutive frames so elbows/knees never flip abruptly or jitter, avoid unnatural limb twists through torsos or props, and move torso, waist, and hips cohesively during leans so the body never shears apart. Lock hair volumes strictly to the cranium circle across yaw turns, layering back-hair cleanly behind the torso, `<Face>` on the mid/lower face, and front hair above eyebrows.
- **No mid-shot actor pops & clean spacing.** Walk entering actors smoothly in from off-frame or park them visibly from frame 0—never mount characters mid-shot (`{t >= N && <Hero />}`). Keep adjacent characters well spaced so reaching limbs or props never stab across another actor's face or torso, holding action poses smoothly to beat transitions.
- **Face readability, two-eye angles & neck alignment.** Route VFX, counters, and badges clear of heads/faces (`y < HEAD.y - HEAD.r` or alongside); size facial features generously inside the skull; prefer 3/4 views (`|yaw| ~ 0.25–0.65`) where both eyes read clearly instead of ambiguous one-eyed profiles; align neck columns along the torso collar spine tangent.
- **Enclosure headroom, off-hero camera cuts & clear contrast.** Clip enclosed characters cleanly inside ceilings and walls (`<clipPath>`) with visible headroom. When narration describes threats or reactions outside the hero's immediate spot, cut, zoom, or pan the camera directly to stage that action rather than idling on a talking head. Establish crisp figure-ground contrast matched to mood—never muddy neutrals, blank white glare, or unreadable black voids.
- **Visual Literalness on Referenced Body Parts & Systems.** Whenever narration calls out a physical injury, sensation, or mechanism on a character or object, cut into a close-up and animate that exact part changing directly rather than scattering generic particles over an unchanged silhouette.
- **Emotion-matched expressions, multi-beat choreography & complete prop geometry.** Match `<Face>` expressions faithfully to emotional intent, stage physical impacts across clear beats (wind-up -> contact + recoil -> aftermath), and draw every major vehicle or prop with full believable geometry and ground/rider contact points.
- **Values and labels transition.** Numbers roll, cards swap with `HudSwap` (old shrinks out, then new springs in), and nothing on screen vanishes for a frame because a pop animation restarted from scale 0. Don't render text that is fully hidden behind something; mount it when it comes into view.
