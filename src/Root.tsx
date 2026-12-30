import { Composition, Folder, Still } from "remotion";
import { FPS, HEIGHT, WIDTH } from "./constants";
import { withLayoutProbe } from "./shared/components/LayoutProbe";
import {
  StarterReel,
  STARTER_REEL_DURATION,
} from "./videos/starter-reel";
import { StyleStill } from "./videos/finch-style-tests";
import { TEASER_FRAMES, PawtakerTeaser } from "./videos/pawtaker-teaser";

// Register new compositions inside the "Instagram" folder.
// Wrap every composition with withLayoutProbe so scripts/audit-frames.mjs can measure it.
export const RemotionRoot = () => {
  return (
    <Folder name="Instagram">
      <Composition
        id="StarterReel"
        component={withLayoutProbe(StarterReel)}
        durationInFrames={STARTER_REEL_DURATION}
        fps={FPS}
        width={WIDTH}
        height={HEIGHT}
      />
      <Composition
        id="PawtakerTeaser"
        component={withLayoutProbe(PawtakerTeaser)}
        durationInFrames={TEASER_FRAMES}
        fps={FPS}
        width={WIDTH}
        height={HEIGHT}
        defaultProps={{ samples: 5, scale: 0.667 }}
      />
      <Folder name="Finch-style-tests">
        {(["lamplight", "institution", "candlelit", "inkblot", "pawtaker", "pawtaker-close", "bench"] as const).map((look) => (
          <Still
            key={look}
            id={`Finch-${look}`}
            component={withLayoutProbe(StyleStill)}
            width={WIDTH}
            height={HEIGHT}
            defaultProps={{ look, samples: 64, scale: 1 }}
          />
        ))}
      </Folder>
    </Folder>
  );
};
