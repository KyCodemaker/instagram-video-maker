export const COLORS = {
  amberLight: "#fffbeb",
  amber50: "#fef3c7",
  amber400: "#fbbf24",
  amber500: "#f59e0b",
  orange500: "#f97316",
  orange600: "#ea580c",
  purple500: "#a855f7",
  pink500: "#ec4899",
  teal500: "#14b8a6",
  cyan500: "#06b6d4",
  green500: "#22c55e",
  green600: "#16a34a",
  gray900: "#111827",
  gray800: "#1f2937",
  gray700: "#374151",
  gray400: "#9ca3af",
  gray100: "#f3f4f6",
  white: "#ffffff",
};

export const WIDTH = 1080;
export const HEIGHT = 1920;
export const FPS = 30;

/** 10% of width – use for left/right safe zone (Instagram/mobile). */
export const SAFE_ZONE_H = Math.round(WIDTH * 0.1);
/** 10% of height – use for top/bottom safe zone (Instagram/mobile). */
export const SAFE_ZONE_V = Math.round(HEIGHT * 0.1);
