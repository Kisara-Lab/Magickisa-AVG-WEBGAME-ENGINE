import test from "node:test";
import assert from "node:assert/strict";
import { blankProject } from "../scripts/blank-project";
import { assertProject, validateProject } from "../src/engine/schema";
import { StoryRuntime } from "../src/engine/runtime";
import { createSave } from "../src/engine/save";
import { analyzeGraph } from "../src/engine/graph";
import { variableDiagnostics } from "../src/engine/logicDiagnostics";
import { mapProjectResources } from "../src/engine/projectResources";
import { renameVariable } from "../src/authoring/renameVariable";
import { emptyStudioData } from "../src/studio/investigationModel";
import { usages } from "../src/studio/discovery";
import type { AuthorProject } from "../src/studio/model";

function buildMinigameProject() {
  const p = assertProject(blankProject("modern"));
  p.variables = {
    shooterScore: { type: "number", initial: 0 },
    shooterOutcome: { type: "string", initial: "" },
    medalCount: { type: "number", initial: 0 },
  };
  p.minigames = [
    {
      id: "mg-shooter",
      title: "星际突围",
      mode: "registered",
      componentId: "space-shooter",
      scoreVariable: "shooterScore",
      outcomeVariable: "shooterOutcome",
      config: { targetScore: 100, duration: 30 },
      onWin: [{ type: "increment", key: "medalCount", amount: 1 }],
    },
    {
      id: "mg-iframe",
      title: "外部解谜",
      mode: "iframe",
      src: "/assets/minigames/puzzle.html",
    },
  ];
  p.nodes = [
    {
      id: "intro",
      title: "出击前",
      lines: [
        {
          id: "intro-l1",
          text: "准备迎击敌机！",
          minigame: {
            minigameId: "mg-shooter",
            winTarget: "win-route",
            loseTarget: "lose-route",
          },
        },
      ],
    },
    {
      id: "node-trigger",
      title: "第二关",
      lines: [{ id: "nt-1", text: "准备进入第二关。" }],
      minigame: { minigameId: "mg-shooter" },
      routes: [
        {
          id: "r-high",
          target: "win-route",
          condition: {
            type: "count",
            key: "shooterScore",
            operator: "gte",
            value: 150,
          },
        },
      ],
      next: "lose-route",
    },
    {
      id: "win-route",
      title: "胜利路线",
      lines: [{ id: "w-1", text: "突破防线！" }],
    },
    {
      id: "lose-route",
      title: "失败路线",
      lines: [{ id: "l-1", text: "迫降基地。" }],
    },
  ];
  p.startNodeId = "intro";
  return assertProject(p);
}

test("line-level minigame blocks advance, writes score/outcome, applies onWin, and routes to winTarget", () => {
  const project = buildMinigameProject();
  const runtime = new StoryRuntime(project, createSave(project));

  assert.equal(runtime.pendingMinigame?.definition.id, "mg-shooter");
  assert.equal(runtime.pendingMinigame?.source, "line");

  // Cannot advance past line while minigame is active
  runtime.advance();
  assert.equal(runtime.save.nodeId, "intro");

  runtime.updateMinigameProgress({ score: 50 });
  assert.equal(runtime.save.variables.shooterScore, 50);

  runtime.completeMinigame({
    outcome: "win",
    score: 120,
    variables: { medalCount: 2 },
  });
  assert.equal(runtime.pendingMinigame, null);
  assert.equal(runtime.save.variables.shooterScore, 120);
  assert.equal(runtime.save.variables.shooterOutcome, "win");
  // variables sets medalCount=2 then onWin increments by 1 -> 3
  assert.equal(runtime.save.variables.medalCount, 3);
  assert.equal(runtime.save.nodeId, "win-route");
});

test("node-level minigame triggers after lines and feeds into conditional routes", () => {
  const project = buildMinigameProject();
  const save = createSave(project);
  save.nodeId = "node-trigger";
  const runtime = new StoryRuntime(project, save);

  assert.equal(runtime.pendingMinigame, null);
  runtime.advance(); // finish line -> triggers node-level minigame
  assert.equal(
    (runtime.pendingMinigame as { source: string } | null)?.source,
    "node",
  );

  runtime.completeMinigame({ outcome: "win", score: 180 });
  assert.equal(runtime.pendingMinigame, null);

  runtime.advance(); // routes by shooterScore >= 150 -> win-route
  assert.equal(runtime.save.nodeId, "win-route");
});

test("validateProject, graph, mapProjectResources, usages, diagnostics, and renameVariable cover minigames", () => {
  const project = buildMinigameProject();
  assert.equal(validateProject(project).length, 0);

  const bad = structuredClone(project);
  bad.minigames![1].src = "javascript:alert(1)";
  assert.ok(
    validateProject(bad).some((i) => i.path === "minigames.1.src"),
  );

  const graph = analyzeGraph(project);
  assert.ok(
    graph.edges.some(
      (e) =>
        e.kind === "route" &&
        e.id?.startsWith("minigame:") &&
        e.to === "win-route",
    ),
  );

  const mapped = mapProjectResources(project, (s) => `/sub${s}`);
  assert.equal(mapped.minigames?.[1].src, "/sub/assets/minigames/puzzle.html");

  const allUsages = usages(project as AuthorProject);
  assert.ok(
    allUsages.some(
      (u) => u.kind === "assets" && u.target === "/assets/minigames/puzzle.html",
    ),
  );

  assert.equal(variableDiagnostics(project).length, 0);

  const renamed = renameVariable(
    project,
    emptyStudioData(),
    "shooterScore",
    "flightScore",
  );
  assert.equal(renamed.project.minigames?.[0].scoreVariable, "flightScore");
});
