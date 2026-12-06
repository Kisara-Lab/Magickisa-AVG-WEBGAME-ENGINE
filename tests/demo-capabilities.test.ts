import test from "node:test";
import assert from "node:assert/strict";
import { blankProject } from "../scripts/blank-project";
import { assertProject, validateProject } from "../src/engine/schema";
import { analyzeGraph } from "../src/engine/graph";
import { StoryRuntime } from "../src/engine/runtime";
import { createSave } from "../src/engine/save";

test("triggerHotspot applies effects, enforces once, and jumps to target", () => {
  const p = assertProject(blankProject("modern"));
  p.variables = {
    cluesFound: { type: "number", initial: 0 },
    hasKey: { type: "boolean", initial: false },
  };
  p.materials = [
    {
      id: "desk-note",
      title: "办公桌便条",
      category: "线索",
      body: "密码是 0421",
      unlock: { type: "flag", key: "hasKey" },
    },
  ];
  p.nodes = [
    {
      id: "office",
      title: "警局办公室",
      lines: [{ id: "o1", text: "点击场景中的可疑位置进行搜证。" }],
      parallax: [
        { id: "bg", src: "/bg-far.png", depth: 0.2, opacity: 1 },
        { id: "fg", src: "/bg-near.png", depth: 0.8, opacity: 0.9 },
      ],
      hotspots: [
        {
          id: "desk",
          label: "搜查办公桌",
          x: 20,
          y: 30,
          width: 25,
          height: 20,
          once: true,
          effects: [
            { type: "set", key: "hasKey", value: true },
            { type: "increment", key: "cluesFound", amount: 1 },
          ],
        },
        {
          id: "door",
          label: "前往审讯室",
          x: 70,
          y: 25,
          width: 15,
          height: 50,
          condition: { type: "flag", key: "hasKey" },
          target: "hall",
        },
      ],
    },
    {
      id: "hall",
      title: "走廊",
      lines: [{ id: "h1", text: "进入走廊。" }],
    },
  ];
  p.startNodeId = "office";
  const project = assertProject(p);

  const rt = new StoryRuntime(project, createSave(project));
  // Door hotspot condition not met yet -> no-op
  rt.triggerHotspot("door");
  assert.equal(rt.save.nodeId, "office");

  // Desk hotspot triggers once
  rt.triggerHotspot("desk");
  assert.equal(rt.save.variables.hasKey, true);
  assert.equal(rt.save.variables.cluesFound, 1);
  assert.ok(rt.save.unlockedMaterials.includes("desk-note"));

  // Second click on once hotspot is ignored
  rt.triggerHotspot("desk");
  assert.equal(rt.save.variables.cluesFound, 1);

  // Door hotspot now unlocked -> jumps to hall
  rt.triggerHotspot("door");
  assert.equal(rt.save.nodeId, "hall");

  const graph = analyzeGraph(project);
  assert.ok(graph.edges.some((e) => e.id === "hotspot:door" && e.to === "hall"));
});

test("synthesizeClues matches order-independent recipes and unlocks result", () => {
  const p = assertProject(blankProject("modern"));
  p.variables = {
    truthReady: { type: "boolean", initial: false },
    hasM2: { type: "boolean", initial: false },
  };
  p.materials = [
    { id: "m1", title: "通话记录", category: "物证", body: "22:00 通话" },
    {
      id: "m2",
      title: "门禁日志",
      category: "物证",
      body: "22:05 刷卡",
      unlock: { type: "flag", key: "hasM2" },
    },
    {
      id: "m3",
      title: "不在场伪证",
      category: "推论",
      body: "时间线矛盾",
      unlock: { type: "flag", key: "truthReady" },
    },
  ];
  p.syntheses = [
    {
      id: "syn-1",
      title: "戳穿时间线",
      ingredients: ["m1", "m2"],
      resultMaterialId: "m3",
      effects: [{ type: "set", key: "truthReady", value: true }],
    },
  ];
  const project = assertProject(p);
  const save = createSave(project);
  save.unlockedMaterials = ["m1"];

  const rt = new StoryRuntime(project, save);
  // Missing m2
  assert.equal(rt.synthesizeClues("m1", "m2").ok, false);

  // Unlock m2 and synthesize in reverse order (m2, m1)
  rt.save.unlockedMaterials.push("m2");
  const res = rt.synthesizeClues("m2", "m1");
  assert.equal(res.ok, true);
  assert.equal(res.resultMaterialId, "m3");
  assert.ok(rt.save.unlockedMaterials.includes("m3"));
  assert.equal(rt.save.variables.truthReady, true);

  // Duplicate synthesis rejected
  assert.equal(rt.synthesizeClues("m1", "m2").ok, false);
});

test("timeoutChoice routes to timeoutTarget or falls back to first choice", () => {
  const p = assertProject(blankProject("modern"));
  p.nodes = [
    {
      id: "qte1",
      title: "限时质询",
      lines: [{ id: "q1", text: "快做决定！" }],
      choiceTimeLimit: 5,
      timeoutTarget: "late",
      choices: [{ id: "c1", label: "立刻反驳", target: "fast" }],
    },
    {
      id: "qte2",
      title: "无超时目标",
      lines: [{ id: "q2", text: "默认选第一项" }],
      choiceTimeLimit: 3,
      choices: [{ id: "c2", label: "默认选项", target: "fast" }],
    },
    { id: "fast", title: "快速反击", lines: [{ id: "f1", text: "成功" }] },
    { id: "late", title: "错失时机", lines: [{ id: "l1", text: "超时" }] },
  ];
  p.startNodeId = "qte1";
  const project = assertProject(p);

  const rt1 = new StoryRuntime(project, createSave(project));
  rt1.timeoutChoice();
  assert.equal(rt1.save.nodeId, "late");

  const rt2 = new StoryRuntime(project, createSave(project));
  rt2.jump("qte2");
  rt2.advance();
  rt2.timeoutChoice();
  assert.equal(rt2.save.nodeId, "fast");

  const graph = analyzeGraph(project);
  assert.ok(graph.edges.some((e) => e.id === "choice:timeout" && e.to === "late"));
});

test("validateProject reports invalid synthesis ingredients", () => {
  const p = assertProject(blankProject("modern"));
  p.syntheses = [
    {
      id: "bad-syn",
      title: "无效合成",
      ingredients: ["missing-a", "missing-b"],
      resultMaterialId: "missing-c",
    },
  ];
  const issues = validateProject(p);
  assert.ok(issues.some((i) => i.path === "syntheses.0.ingredients.0"));
  assert.ok(issues.some((i) => i.path === "syntheses.0.resultMaterialId"));
});
