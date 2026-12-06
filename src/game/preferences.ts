import type { StorageAdapter } from "../engine/types";
import { fontSizeLimits } from "../engine/readingLimits";
export interface PlayerPreferences {
  fontSize: number;
  lineHeight: number;
  opacity: number;
  characterDelay: number;
  autoDelay: number;
  wheel: boolean;
  musicLabel: boolean;
  reduceMotion: boolean;
  volume: number;
  muted: boolean;
  bgmVolume: number;
  voiceVolume: number;
  soundVolume: number;
}
export const defaultPreferences: PlayerPreferences = {
  fontSize: 21,
  lineHeight: 1.8,
  opacity: 0.9,
  characterDelay: 0,
  autoDelay: 2.6,
  wheel: true,
  musicLabel: true,
  reduceMotion: false,
  volume: 1,
  muted: false,
  bgmVolume: 1,
  voiceVolume: 1,
  soundVolume: 1,
};
export const preferenceKey = (id: string) =>
  `magickisa:player-preferences:${id}`;
export function readPreferences(
  storage: StorageAdapter,
  id: string,
  audio?: { volume: number; muted: boolean },
  defaults?: Partial<PlayerPreferences>,
): PlayerPreferences {
  const raw = storage.getItem(preferenceKey(id));
  const input = raw
    ? JSON.parse(raw)
    : { musicLabel: storage.getItem("magickisa:music-label") !== "off" };
  const p = { ...defaultPreferences, ...defaults, ...audio };
  for (const [key, min, max] of [
    ["fontSize", fontSizeLimits.min, fontSizeLimits.max],
    ["lineHeight", 1.4, 2.4],
    ["opacity", 0.75, 1],
    ["characterDelay", 0, 120],
    ["autoDelay", 1, 10],
    ["volume", 0, 1],
    ["bgmVolume", 0, 1],
    ["voiceVolume", 0, 1],
    ["soundVolume", 0, 1],
  ] as const)
    if (typeof input[key] === "number" && Number.isFinite(input[key]))
      p[key] = Math.max(min, Math.min(max, input[key]));
  for (const key of ["wheel", "musicLabel", "reduceMotion", "muted"] as const)
    if (typeof input[key] === "boolean") p[key] = input[key];
  return p;
}
export function graphemes(text: string) {
  return Array.from(
    new Intl.Segmenter("zh", { granularity: "grapheme" }).segment(text),
    (entry) => entry.segment,
  );
}
