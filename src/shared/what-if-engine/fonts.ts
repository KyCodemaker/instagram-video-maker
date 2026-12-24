import { loadFont as loadBricolage } from "@remotion/google-fonts/BricolageGrotesque";
import { loadFont as loadMono } from "@remotion/google-fonts/FragmentMono";
import { loadFont as loadHand } from "@remotion/google-fonts/Kalam";

loadBricolage("normal", { weights: ["600", "700", "800"], subsets: ["latin"] });
loadMono("normal", { weights: ["400"], subsets: ["latin"] });
loadHand("normal", { weights: ["400", "700"], subsets: ["latin"] });

export const FONT = {
  title: "Bricolage Grotesque",
  ui: "Fragment Mono",
  hand: "Kalam",
};
