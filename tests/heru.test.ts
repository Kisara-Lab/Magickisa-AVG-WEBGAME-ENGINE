import test from "node:test";
import assert from "node:assert/strict";
import { blankProject } from "../scripts/blank-project";
import { assertProject, validateProject } from "../src/engine/schema";
import { analyzeGraph } from "../src/engine/graph";
import { StoryRuntime } from "../src/engine/runtime";
import { createSave } from "../src/engine/save";
import {
  computeFreqMatch,
  decodeHeruSubtext,
  sampleHeruMetrics,
} from "../src/engine/heru";

test("computeFreqMatch and decodeHeruSubtext decode progressively by frequency match", () => {
  assert.equal(computeFreqMatch(68, 68, 4), 1);
  assert.equal(computeFreqMatch(68.5, 68, 4), 1);
  const mid = computeFreqMatch(72, 68, 4);
  assert.ok(mid > 0 && mid < 1);
  assert.equal(computeFreqMatch(90, 68, 4), 0);

  const subtext = "CORE_ERR: 昨晚十点我在场";
  const garbled = decodeHeruSubtext(subtext, 0, 5);
  assert.ok(garbled.includes("0x"));
  assert.notEqual(garbled, subtext);

  const clear = decodeHeruSubtext(subtext, 0.98, 5);
  assert.equal(clear, subtext);
});

test("sampleHeruMetrics stays bounded in [0, 100] and spikes on error lines", () => {
  const calm = sampleHeruMetrics({ rationality: 85, noise: 10, entropy: 12 }, 0.5);
  assert.ok(calm.rationality >= 0 && calm.rationality <= 100);
  assert.ok(calm.noise >= 0 && calm.noise <= 100);
  assert.ok(calm.entropy >= 0 && calm.entropy <= 100);

  const lie = sampleHeruMetrics({ error: { keyword: "不在场" } }, 0.5);
  assert.ok(lie.noise > calm.noise);
  assert.ok(lie.entropy > calm.entropy);
});

test("StoryRuntime.resolveHeruAction applies effects and routes for break, wrong, and timeout", () => {
  const p = assertProject(blankProject("modern"));
  p.variables = {
    trust: { type: "number", initial: 3 },
    broken: { type: "boolean", initial: false },
  };
  p.materials = [
    {
      id: "receipt",
      title: "便利店小票",
      category: "物证",
      body: "22:05 购买记录",
    },
  ];
  p.nodes = [
    {
      id: "interrogate",
      title: "审讯室",
      heruMode: true,
      lines: [
        {
          id: "l1",
          speaker: "仿生人",
          text: "昨晚十点我一直在充电站。",
          heru: {
            enabled: true,
            rationality: 40,
            noise: 78,
            entropy: 85,
            targetFreq: 72.5,
            tolerance: 4,
            subtext: "ERR_LOG: 22:05 离开充电站",
            error: {
              keyword: "一直在充电站",
              timeLimit: 6,
              evidenceId: "receipt",
              breakTarget: "confess",
              onBreak: [{ type: "set", key: "broken", value: true }],
              onWrong: [{ type: "increment", key: "trust", amount: -1 }],
              timeoutTarget: "missed",
              onTimeout: [{ type: "increment", key: "trust", amount: -1 }],
            },
          },
        },
      ],
      next: "missed",
    },
    {
      id: "confess",
      title: "击破成功",
      lines: [{ id: "c1", text: "系统崩溃，承认谎言。" }],
    },
    {
      id: "missed",
      title: "错失良机",
      lines: [{ id: "m1", text: "对方稳住了核心进程。" }],
    },
  ];
  p.startNodeId = "interrogate";
  const project = assertProject(p);

  const errCfg = project.nodes[0].lines[0].heru!.error!;

  // Wrong evidence stays on current node and applies onWrong
  const rtWrong = new StoryRuntime(project, createSave(project));
  rtWrong.resolveHeruAction("wrong", errCfg);
  assert.equal(rtWrong.save.nodeId, "interrogate");
  assert.equal(rtWrong.save.variables.trust, 2);

  // Break moves to breakTarget and applies onBreak
  rtWrong.resolveHeruAction("break", errCfg);
  assert.equal(rtWrong.save.nodeId, "confess");
  assert.equal(rtWrong.save.variables.broken, true);

  // Timeout moves to timeoutTarget and applies onTimeout
  const rtTimeout = new StoryRuntime(project, createSave(project));
  rtTimeout.resolveHeruAction("timeout", errCfg);
  assert.equal(rtTimeout.save.nodeId, "missed");
  assert.equal(rtTimeout.save.variables.trust, 2);

  // Graph edges include HERU break & timeout routes
  const graph = analyzeGraph(project);
  assert.ok(graph.edges.some((e) => e.id === "heru:l1:break" && e.to === "confess"));
  assert.ok(graph.edges.some((e) => e.id === "heru:l1:timeout" && e.to === "missed"));
});

test("validateProject reports missing HERU evidenceId", () => {
  const p = assertProject(blankProject("modern"));
  p.nodes[0].lines[0].heru = {
    enabled: true,
    error: {
      keyword: "谎言",
      evidenceId: "non-existent-clue",
    },
  };
  const issues = validateProject(p);
  assert.ok(issues.some((i) => i.path.endsWith(".heru.error.evidenceId")));
});
