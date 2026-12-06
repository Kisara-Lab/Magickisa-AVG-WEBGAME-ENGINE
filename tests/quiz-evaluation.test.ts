import test from "node:test";
import assert from "node:assert/strict";
import { blankProject } from "../scripts/blank-project";
import { assertProject, validateProject } from "../src/engine/schema";
import { StoryRuntime } from "../src/engine/runtime";
import { createSave } from "../src/engine/save";
import { resolveEvaluation } from "../src/engine/evaluation";
import { analyzeGraph } from "../src/engine/graph";
import { variableDiagnostics } from "../src/engine/logicDiagnostics";
import { mapProjectResources } from "../src/engine/projectResources";
import { renameVariable } from "../src/authoring/renameVariable";
import { emptyStudioData } from "../src/studio/investigationModel";
import { usages } from "../src/studio/discovery";
import type { AuthorProject } from "../src/studio/model";

function buildQuizProject() {
  const p = assertProject(blankProject("modern"));
  p.variables = {
    score: { type: "number", initial: 0 },
  };
  p.evaluations = [
    {
      id: "quiz-eval",
      title: "推理测试评估",
      scoreKey: "score",
      maxScore: 100,
      tiers: [
        {
          id: "tier-s",
          minScore: 80,
          grade: "S",
          title: "名侦探",
          summary: "总分 {{score}} 分，推理完美！",
          target: "ending-s",
        },
        {
          id: "tier-b",
          minScore: 50,
          maxScore: 79,
          grade: "B",
          title: "见习生",
          summary: "总分 {{score}} 分，还需细心。",
          target: "ending-b",
        },
        {
          id: "tier-c",
          maxScore: 49,
          grade: "C",
          title: "重修",
          summary: "总分 {{score}} 分。",
        },
      ],
    },
  ];
  p.nodes = [
    {
      id: "q1",
      title: "第一题",
      lines: [
        {
          id: "q1-l1",
          text: "请观察现场照片并回答。",
          image: "/assets/clue-photo.png",
        },
      ],
      choices: [
        {
          id: "q1-right",
          label: "左撇子",
          target: "hub",
          effects: [{ type: "increment", key: "score", amount: 80 }],
          feedback: {
            correct: true,
            message: "答对了！当前得分 {{score}}。",
          },
        },
        {
          id: "q1-wrong",
          label: "右撇子",
          target: "hub",
          effects: [{ type: "increment", key: "score", amount: 10 }],
          feedback: {
            correct: false,
            message: "不对，再仔细看看照片。",
            retryOnWrong: true,
          },
        },
      ],
    },
    {
      id: "hub",
      title: "成绩汇总",
      evaluationId: "quiz-eval",
      lines: [{ id: "hub-l1", text: "测试结束，正在生成评估。" }],
      routes: [
        {
          id: "r-high",
          label: "高分线",
          target: "ending-s",
          condition: { type: "count", key: "score", operator: "gte", value: 90 },
        },
      ],
      next: "ending-c",
    },
    {
      id: "ending-s",
      title: "S 线",
      lines: [{ id: "es-1", text: "进入 S 故事线" }],
    },
    {
      id: "ending-b",
      title: "B 线",
      lines: [{ id: "eb-1", text: "进入 B 故事线" }],
    },
    {
      id: "ending-c",
      title: "C 线",
      lines: [{ id: "ec-1", text: "进入 C 故事线" }],
    },
  ];
  p.startNodeId = "q1";
  return assertProject(p);
}

test("quiz choice feedback supports retryOnWrong and routes by score + evaluation", () => {
  const project = buildQuizProject();
  const runtime = new StoryRuntime(project, createSave(project));
  assert.equal(runtime.line?.image, "/assets/clue-photo.png");

  runtime.advance();
  assert.equal(runtime.choices.length, 2);

  // Wrong answer with retryOnWrong stays on q1
  runtime.choose("q1-wrong");
  assert.equal(runtime.save.nodeId, "q1");
  assert.equal(runtime.save.variables.score, 10);
  assert.equal(runtime.pendingFeedback?.correct, false);
  assert.equal(runtime.pendingFeedback?.retryOnWrong, true);

  runtime.dismissFeedback();
  assert.equal(runtime.pendingFeedback, null);
  assert.equal(runtime.save.nodeId, "q1");
  assert.equal(runtime.choices.length, 2);

  // Correct answer shows feedback then moves to hub
  runtime.choose("q1-right");
  assert.equal(runtime.save.variables.score, 90);
  const rightFb = runtime.pendingFeedback as {
    correct?: boolean;
    message: string;
  } | null;
  assert.equal(rightFb?.correct, true);
  assert.equal(rightFb?.message, "答对了！当前得分 90。");

  runtime.advance(); // advance dismisses non-retry feedback
  assert.equal(runtime.save.nodeId, "hub");

  // Finish hub line -> evaluation resolves to S tier
  runtime.advance();
  const evaluation = runtime.currentEvaluation;
  assert.ok(evaluation);
  assert.equal(evaluation.grade, "S");
  assert.equal(evaluation.summary, "总分 90 分，推理完美！");

  // Next advance uses conditional route r-high (score >= 90) -> ending-s
  runtime.advance();
  assert.equal(runtime.save.nodeId, "ending-s");
});

test("resolveEvaluation matches score tiers and falls back to tier.target when node.next is absent", () => {
  const project = buildQuizProject();
  const hub = project.nodes.find((n) => n.id === "hub")!;
  delete hub.next;

  const evalRes = resolveEvaluation(project.evaluations![0], { score: 65 });
  assert.equal(evalRes.grade, "B");
  assert.equal(evalRes.target, "ending-b");

  const save = createSave(project);
  save.nodeId = "hub";
  save.variables.score = 65;
  const runtime = new StoryRuntime(project, save);
  runtime.advance(); // finish hub line
  assert.equal(runtime.currentEvaluation?.grade, "B");
  runtime.advance(); // routes to ending-b via evaluation tier target
  assert.equal(runtime.save.nodeId, "ending-b");
});

test("graph, validation, resource mapping, usages, diagnostics, and renameVariable cover quiz/evaluation/routes/image", () => {
  const project = buildQuizProject();
  assert.equal(validateProject(project).length, 0);

  const graph = analyzeGraph(project);
  assert.ok(graph.edges.some((e) => e.kind === "route" && e.to === "ending-s"));

  const mapped = mapProjectResources(project, (s) => `/sub${s}`);
  assert.equal(mapped.nodes[0].lines[0].image, "/sub/assets/clue-photo.png");

  const allUsages = usages(project as AuthorProject);
  assert.ok(
    allUsages.some(
      (u) => u.kind === "assets" && u.target === "/assets/clue-photo.png",
    ),
  );
  assert.ok(
    allUsages.some((u) => u.kind === "script" && u.target === "ending-b"),
  );

  assert.equal(variableDiagnostics(project).length, 0);

  const renamed = renameVariable(
    project,
    emptyStudioData(),
    "score",
    "quizScore",
  );
  assert.equal(renamed.project.evaluations?.[0].scoreKey, "quizScore");
  assert.equal(
    renamed.project.nodes[0].choices?.[0].feedback?.message,
    "答对了！当前得分 {{quizScore}}。",
  );
  assert.equal(
    (renamed.project.nodes[1].routes?.[0].condition as { key: string }).key,
    "quizScore",
  );
});
