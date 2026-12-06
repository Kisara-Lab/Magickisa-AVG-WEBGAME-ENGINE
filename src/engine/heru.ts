import type { HeruLineConfig } from "./types";

export interface HeruMetricsSample {
  rationality: number;
  noise: number;
  entropy: number;
}

/**
 * Computes how closely `currentFreq` matches `targetFreq` within `tolerance`.
 * Returns a normalized resonance ratio in [0, 1].
 */
export function computeFreqMatch(
  currentFreq: number,
  targetFreq: number,
  tolerance = 4,
): number {
  const tol = Math.max(0.5, tolerance);
  const diff = Math.abs(currentFreq - targetFreq);
  if (diff <= tol * 0.2) return 1;
  // Smooth falloff up to 3x tolerance
  const span = tol * 3;
  if (diff >= span) return 0;
  return Math.max(0, Math.min(1, 1 - (diff - tol * 0.2) / (span - tol * 0.2)));
}

function deterministicHexByte(index: number, seed: number): string {
  const val = ((index * 73 + seed * 37 + 19) ^ (index * 13)) & 0xff;
  return val.toString(16).toUpperCase().padStart(2, "0");
}

/**
 * Decodes `subtext` progressively from deterministic hex garble based on `matchRatio` in [0, 1].
 */
export function decodeHeruSubtext(
  subtext: string,
  matchRatio: number,
  seed = 1,
): string {
  if (!subtext) return "";
  const ratio = Math.max(0, Math.min(1, matchRatio));
  if (ratio >= 0.96) return subtext;

  const chars = Array.from(subtext);
  const out: string[] = [];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (ch === " " || ch === "\n") {
      out.push(ch);
      continue;
    }
    // Pseudo-random per-character threshold in [0.05, 0.95]
    const threshold = (((i * 29 + seed * 17) % 19) + 1) / 20;
    if (ratio >= threshold) {
      out.push(ch);
    } else {
      out.push(`0x${deterministicHexByte(i, seed)}`);
    }
  }
  return out.join(" ").replace(/ (?=[^\s0])/g, (m, offset, str) => {
    // Keep readable spacing for decoded characters while separating hex tokens
    const prev = str[offset - 1];
    const next = str[offset + 1];
    if (prev && next && !/[0-9A-F]/.test(prev) && !/[0-9A-F]/.test(next)) {
      return "";
    }
    return m;
  });
}

/**
 * Computes instantaneous HERU telemetry metrics (rationality, noise, entropy) in [0, 100].
 */
export function sampleHeruMetrics(
  config: HeruLineConfig | undefined,
  timeSeconds: number,
): HeruMetricsSample {
  const hasError = Boolean(config?.error);
  const baseRat = config?.rationality ?? (hasError ? 42 : 78);
  const baseNoise = config?.noise ?? (hasError ? 74 : 18);
  const baseEntropy = config?.entropy ?? (hasError ? 82 : 22);

  const jitter = (freq: number, amp: number) =>
    Math.sin(timeSeconds * freq) * amp + Math.cos(timeSeconds * freq * 1.7) * (amp * 0.5);

  const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));
  return {
    rationality: clamp(baseRat + jitter(2.3, hasError ? 8 : 3)),
    noise: clamp(baseNoise + jitter(hasError ? 9.5 : 3.1, hasError ? 14 : 4)),
    entropy: clamp(baseEntropy + jitter(hasError ? 11.2 : 2.7, hasError ? 15 : 4)),
  };
}
