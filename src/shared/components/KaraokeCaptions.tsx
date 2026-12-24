import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AbsoluteFill,
  cancelRender,
  continueRender,
  delayRender,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { Caption } from "@remotion/captions";
import { loadFont } from "@remotion/google-fonts/Poppins";
import { SAFE_ZONE_H, SAFE_ZONE_V } from "../../constants";

const { fontFamily } = loadFont("normal", {
  weights: ["700", "800"],
  subsets: ["latin"],
});

export interface KaraokeCaptionsProps {
  /** Direct Caption[] array or path in public/ (e.g. "voiceover/my-reel.captions.json") */
  captions?: Caption[];
  captionsSrc?: string;
  /** Vertical placement in the 1080x1920 frame (default: bottom safe zone, y ~ 1420) */
  placement?: "bottom" | "center" | "top";
  /** Custom bottom offset in px (default 300px to clear Instagram Reels bottom UI overlay) */
  bottomOffset?: number;
  /** Highlight pill background color for active word */
  highlightColor?: string;
  /** Text color inside the active word highlight pill */
  highlightTextColor?: string;
  /** How many milliseconds of words to group into one caption phrase (default 950ms = 2-4 words) */
  combineTokensWithinMilliseconds?: number;
  /** Font size in px (default 48px, obeying >= 48px primary text rule while fitting 1 row) */
  fontSize?: number;
}

interface SingleRowPage {
  startMs: number;
  endMs: number;
  tokens: {
    text: string;
    fromMs: number;
    toMs: number;
  }[];
}

const MAX_CHARS_PER_ROW = 21;
const MAX_WORDS_PER_ROW = 4;

/**
 * Groups word-level captions into strict single-row phrases so the caption box
 * is ALWAYS 1 row tall and never wraps or jumps between 1 and 2 rows.
 */
function buildSingleRowPages(
  captions: Caption[],
  maxCombineMs: number
): SingleRowPage[] {
  const pages: SingleRowPage[] = [];
  let currentTokens: SingleRowPage["tokens"] = [];
  let currentChars = 0;

  const flush = () => {
    if (currentTokens.length === 0) return;
    pages.push({
      startMs: currentTokens[0].fromMs,
      endMs: currentTokens[currentTokens.length - 1].toMs,
      tokens: currentTokens,
    });
    currentTokens = [];
    currentChars = 0;
  };

  for (const cap of captions) {
    const word = cap.text.trim();
    if (!word) continue;

    const prevToken = currentTokens[currentTokens.length - 1];
    const gapMs = prevToken ? cap.startMs - prevToken.toMs : 0;
    const durationMs =
      currentTokens.length > 0 ? cap.endMs - currentTokens[0].fromMs : 0;
    const nextChars =
      currentChars === 0 ? word.length : currentChars + 1 + word.length;

    const shouldSplit =
      currentTokens.length > 0 &&
      (currentTokens.length >= MAX_WORDS_PER_ROW ||
        nextChars > MAX_CHARS_PER_ROW ||
        gapMs > 320 ||
        durationMs > maxCombineMs);

    if (shouldSplit) {
      flush();
    }

    currentTokens.push({
      text: word,
      fromMs: cap.startMs,
      toMs: cap.endMs,
    });
    currentChars =
      currentChars === 0 ? word.length : currentChars + 1 + word.length;

    // Always break after sentence-ending punctuation or colon/comma pauses
    if (/[.!?]["']?$/.test(word) || (/[,:;]$/.test(word) && currentTokens.length >= 2)) {
      flush();
    }
  }

  flush();
  return pages;
}

export const KaraokeCaptions: React.FC<KaraokeCaptionsProps> = ({
  captions: propCaptions,
  captionsSrc,
  placement = "bottom",
  bottomOffset = 300,
  highlightColor = "#fbbf24",
  highlightTextColor = "#0f172a",
  combineTokensWithinMilliseconds = 950,
  fontSize = 48,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const [fetchedCaptions, setFetchedCaptions] = useState<Caption[] | null>(
    propCaptions ?? null
  );
  const [handle] = useState(() =>
    captionsSrc && !propCaptions ? delayRender("Loading captions JSON") : null
  );

  const loadJson = useCallback(async () => {
    if (!captionsSrc || propCaptions) return;
    try {
      const res = await fetch(staticFile(captionsSrc));
      const data = (await res.json()) as Caption[];
      setFetchedCaptions(data);
      if (handle !== null) continueRender(handle);
    } catch (err) {
      if (handle !== null) cancelRender(err);
    }
  }, [captionsSrc, propCaptions, handle]);

  useEffect(() => {
    loadJson();
  }, [loadJson]);

  const activeCaptions = propCaptions ?? fetchedCaptions;

  const pages = useMemo(() => {
    if (!activeCaptions || activeCaptions.length === 0) return [];
    return buildSingleRowPages(activeCaptions, combineTokensWithinMilliseconds);
  }, [activeCaptions, combineTokensWithinMilliseconds]);

  if (!activeCaptions || pages.length === 0) {
    return null;
  }

  const currentTimeMs = (frame / fps) * 1000;

  const activePageIndex = pages.findIndex((page, i) => {
    const nextPage = pages[i + 1];
    const pageEndMs = nextPage
      ? Math.min(nextPage.startMs, page.endMs + 220)
      : page.endMs + 240;
    return currentTimeMs >= page.startMs && currentTimeMs < pageEndMs;
  });

  if (activePageIndex === -1) return null;
  const page = pages[activePageIndex];

  const justifyContent =
    placement === "top"
      ? "flex-start"
      : placement === "center"
        ? "center"
        : "flex-end";

  return (
    <AbsoluteFill
      style={{
        pointerEvents: "none",
        justifyContent,
        alignItems: "center",
        paddingLeft: SAFE_ZONE_H,
        paddingRight: SAFE_ZONE_H,
        paddingTop: placement === "top" ? SAFE_ZONE_V + 24 : SAFE_ZONE_V,
        paddingBottom:
          placement === "bottom"
            ? Math.max(SAFE_ZONE_V, bottomOffset)
            : SAFE_ZONE_V,
        fontFamily,
      }}
    >
      <div
        style={{
          background: "rgba(15, 23, 42, 0.88)",
          border: "2.5px solid rgba(255, 255, 255, 0.22)",
          borderRadius: 24,
          padding: "14px 24px",
          height: 92,
          boxShadow: "0 12px 32px rgba(0, 0, 0, 0.55)",
          display: "flex",
          flexWrap: "nowrap",
          whiteSpace: "nowrap",
          justifyContent: "center",
          alignItems: "center",
          gap: "4px",
          maxWidth: 1080 - SAFE_ZONE_H * 2,
        }}
      >
        {page.tokens.map((token, idx) => {
          const nextToken = page.tokens[idx + 1];
          const activeEndMs = nextToken
            ? Math.min(nextToken.fromMs, token.toMs + 80)
            : token.toMs + 100;
          const isActive =
            currentTimeMs >= token.fromMs && currentTimeMs < activeEndMs;

          return (
            <span
              key={`${token.fromMs}-${idx}`}
              style={{
                display: "inline-block",
                fontSize,
                fontWeight: 800,
                lineHeight: 1.15,
                // Identical padding whether active or inactive so the box NEVER changes size or wraps mid-phrase
                padding: "4px 10px",
                borderRadius: 12,
                backgroundColor: isActive ? highlightColor : "transparent",
                color: isActive ? highlightTextColor : "#ffffff",
                textShadow: isActive
                  ? "none"
                  : "0 2px 8px rgba(0, 0, 0, 0.85)",
              }}
            >
              {token.text}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
