import type { StoryLine } from "../engine/types";
import { uniqueId } from "./model";

export function formatSceneLinesAsText(lines: StoryLine[]): string {
  return lines
    .map((line) => {
      const escapedText = line.text.replace(/\n/g, "\\n");
      if (line.speaker?.trim()) {
        return `${line.speaker.trim()}：${escapedText}`;
      }
      return escapedText.replace(/^([^:：\s][^:：]{0,24}?)([:：])/, "$1\\$2");
    })
    .join("\n");
}

export function parseSceneTextToLines(
  raw: string,
  existing: StoryLine[],
  nodeId: string,
  allLineIds: string[],
): StoryLine[] {
  const rawLines = raw
    .split(/\r?\n/)
    .map((s) => s.trimEnd())
    .filter((s) => s.trim().length > 0);

  const parsed = rawLines.map((line) => {
    const withNewlines = line.replace(/\\n/g, "\n");
    const match = withNewlines.match(
      /^([^:：\s][^:：]{0,24}?)(?<!\\)[:：]\s*(.*)$/s,
    );
    if (match) {
      return {
        speaker: match[1].trim(),
        text: match[2].replace(/\\([:：])/g, "$1"),
      };
    }
    return {
      speaker: undefined,
      text: withNewlines.replace(/\\([:：])/g, "$1"),
    };
  });

  const usedExisting = new Set<number>();
  const matchedIndices = new Array<number>(parsed.length).fill(-1);

  // Pass 1: exact (speaker, text) match
  for (let i = 0; i < parsed.length; i++) {
    const p = parsed[i];
    const idx = existing.findIndex(
      (e, j) =>
        !usedExisting.has(j) &&
        (e.speaker || undefined) === p.speaker &&
        e.text === p.text,
    );
    if (idx >= 0) {
      usedExisting.add(idx);
      matchedIndices[i] = idx;
    }
  }

  // Pass 2: positional fallback for edited lines so IDs & bindings survive
  for (let i = 0; i < parsed.length; i++) {
    if (matchedIndices[i] >= 0) continue;
    if (i < existing.length && !usedExisting.has(i)) {
      usedExisting.add(i);
      matchedIndices[i] = i;
    }
  }

  const usedIds = [...allLineIds];
  return parsed.map((p, i) => {
    const prevIdx = matchedIndices[i];
    if (prevIdx >= 0) {
      const prev = existing[prevIdx];
      return {
        ...structuredClone(prev),
        speaker: p.speaker,
        text: p.text,
      };
    }
    const id = uniqueId(`${nodeId}-line`, usedIds);
    usedIds.push(id);
    return p.speaker
      ? { id, speaker: p.speaker, text: p.text }
      : { id, text: p.text };
  });
}
