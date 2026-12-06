import test from "node:test";
import assert from "node:assert/strict";
import {
  formatSceneLinesAsText,
  parseSceneTextToLines,
} from "../src/studio/scriptText";
import type { StoryLine } from "../src/engine/types";

test("scriptText round-trips speakers, narration, escaped colons, and preserves line IDs and bindings", () => {
  const existing: StoryLine[] = [
    {
      id: "scene1-line",
      speaker: "雪乃",
      text: "你好。",
      voice: "/assets/v1.mp3",
    },
    {
      id: "scene1-line-2",
      text: "旁白：窗外下雨了。",
      characterId: "heroine",
      expression: "sad",
    },
  ];

  const text = formatSceneLinesAsText(existing);
  assert.equal(text, "雪乃：你好。\n旁白\\：窗外下雨了。");

  // Edit line 2 text, add a new line 3
  const edited = "雪乃：你好。\n旁白\\：雨停了。\n雪乃：我们走吧。";
  const parsed = parseSceneTextToLines(
    edited,
    existing,
    "scene1",
    existing.map((l) => l.id),
  );

  assert.equal(parsed.length, 3);
  assert.equal(parsed[0].id, "scene1-line");
  assert.equal(parsed[0].voice, "/assets/v1.mp3");
  assert.equal(parsed[0].speaker, "雪乃");
  assert.equal(parsed[0].text, "你好。");

  // Positional fallback preserves ID and character/expression bindings
  assert.equal(parsed[1].id, "scene1-line-2");
  assert.equal(parsed[1].characterId, "heroine");
  assert.equal(parsed[1].expression, "sad");
  assert.equal(parsed[1].speaker, undefined);
  assert.equal(parsed[1].text, "旁白：雨停了。");

  // New line gets fresh unique ID
  assert.ok(parsed[2].id.startsWith("scene1-line"));
  assert.notEqual(parsed[2].id, "scene1-line");
  assert.notEqual(parsed[2].id, "scene1-line-2");
  assert.equal(parsed[2].speaker, "雪乃");
  assert.equal(parsed[2].text, "我们走吧。");
});
