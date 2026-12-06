import test from "node:test";
import assert from "node:assert/strict";
import { formatStoryText } from "../src/engine/interpolation";
import { readPreferences } from "../src/game/preferences";
import { memoryStorage } from "../src/game/persistence";

test("#109 formatStoryText strips emphasis markers and interpolates variables", () => {
  const vars = { heroine: "雪乃", count: 3 };
  assert.equal(
    formatStoryText("**{{heroine}}**第 {{ count }} 次回头。", vars),
    "雪乃第 3 次回头。",
  );
  assert.equal(formatStoryText("**{{missing}}**", vars), "");
});

test("#116 readPreferences persists and defaults reduceMotion", () => {
  const storage = memoryStorage();
  const initial = readPreferences(storage, "proj-1");
  assert.equal(initial.reduceMotion, false);

  storage.setItem(
    "magickisa:player-preferences:proj-1",
    JSON.stringify({ reduceMotion: true }),
  );
  const updated = readPreferences(storage, "proj-1");
  assert.equal(updated.reduceMotion, true);
});
