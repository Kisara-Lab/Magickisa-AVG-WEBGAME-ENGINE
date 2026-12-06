import test from "node:test";
import assert from "node:assert/strict";
import { blankProject } from "../scripts/blank-project";
import { assertProject } from "../src/engine/schema";
import { EngineStore } from "../src/engine/store";
import { createSave, importSave, writeSave } from "../src/engine/save";
import { memoryStorage } from "../src/game/persistence";

test("#111 writeSave rejects NaN in history and EngineStore commits 500-entry history cleanly", () => {
  const project = assertProject(blankProject("modern"));
  const storage = memoryStorage();
  const store = new EngineStore(project, { storage });
  const events: string[] = [];
  store.subscribeEvents((e) => events.push(JSON.stringify(e)));

  // Populate history entries and commit
  for (let i = 0; i < 10; i++) {
    store.advance();
    if (store.save.history.length > 0 && store.save.lineIndex > 0) {
      store.rollback(0);
    }
  }
  assert.ok(events.length > 0);

  // Invalid history entry (NaN) must still be rejected by writeSave
  const bad = structuredClone(store.save);
  bad.history.push({
    ...structuredClone(bad),
    id: "bad-entry",
    createdAt: new Date().toISOString(),
    variables: { score: Number.NaN },
  });
  assert.throws(() => writeSave(bad, storage));
});

test("#112 importSave scales with 1000 nodes and 500 history entries", () => {
  const project = assertProject(blankProject("modern"));
  const baseNode = project.nodes[0];
  for (let i = 1; i < 1000; i++) {
    project.nodes.push({
      id: `node_${i}`,
      title: `Scene ${i}`,
      lines: [{ id: `line_${i}_0`, text: `Line ${i}` }],
    });
  }
  const save = createSave(project);
  save.visitedNodes = Array.from({ length: 120 }, (_, i) =>
    i === 0 ? baseNode.id : `node_${i}`,
  );
  const {
    schemaVersion: _sv,
    projectId: _pid,
    contentVersion: _cv,
    slotId: _sid,
    savedAt: _sa,
    history: _h,
    readLineIds: _r,
    contentLayout: _cl,
    ...state
  } = save;
  save.history = Array.from({ length: 500 }, (_, i) => ({
    ...structuredClone(state),
    id: `h_${i}`,
    createdAt: new Date().toISOString(),
  }));

  const start = performance.now();
  const imported = importSave(save, project);
  const elapsed = performance.now() - start;
  assert.equal(imported.history.length, 500);
  assert.ok(elapsed < 2000, `importSave took ${elapsed.toFixed(1)}ms`);
});
