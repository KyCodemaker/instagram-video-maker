import { Composition, Folder } from "remotion";
import { FPS, HEIGHT, WIDTH } from "./constants";
import { withLayoutProbe } from "./shared/components/LayoutProbe";
import {
  StarterReel,
  STARTER_REEL_DURATION,
} from "./videos/starter-reel";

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
    </Folder>
  );
};
