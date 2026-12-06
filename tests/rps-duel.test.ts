import test from "node:test";
import assert from "node:assert/strict";
import { blankProject } from "../scripts/blank-project";
import { assertProject } from "../src/engine/schema";
import { StoryRuntime } from "../src/engine/runtime";
import { createSave } from "../src/engine/save";
import { minigameRegistry } from "../src/engine/minigame";
import "../src/engine/minigames/RpsDuelMinigame";
import {
  createRpsState,
  judgeRps,
  parseRpsConfig,
  pickOpponentHand,
  resolveRpsRound,
} from "../src/engine/minigames/rpsLogic";

test("parseRpsConfig and createRpsState apply defaults and custom options", () => {
  const def = parseRpsConfig({});
  assert.equal(def.mode, "classic");
  assert.equal(def.opponentName, "对手");
  assert.equal(def.playerHp, 3);
  assert.equal(def.opponentHp, 3);
  assert.equal(def.aiStyle, "random");
  assert.equal(def.allowDoubleDown, true);
  assert.deepEqual(def.cards, { rock: 3, paper: 3, scissors: 3 });

  const custom = parseRpsConfig({
    mode: "restricted",
    opponentName: "零号赌徒",
    playerHp: 4,
    opponentHp: 5,
    cards: { rock: 2, paper: 1, scissors: 4 },
    aiStyle: "pattern",
    pattern: ["paper", "rock"],
    allowDoubleDown: false,
    hintVariable: "hasMindRead",
    tells: { rock: "指节发白" },
  });
  assert.equal(custom.mode, "restricted");
  assert.equal(custom.opponentName, "零号赌徒");
  assert.equal(custom.playerHp, 4);
  assert.equal(custom.opponentHp, 5);
  assert.deepEqual(custom.cards, { rock: 2, paper: 1, scissors: 4 });
  assert.equal(custom.aiStyle, "pattern");
  assert.deepEqual(custom.pattern, ["paper", "rock"]);
  assert.equal(custom.allowDoubleDown, false);
  assert.equal(custom.hintVariable, "hasMindRead");
  assert.equal(custom.tells.rock, "指节发白");

  const state = createRpsState(custom);
  assert.equal(state.round, 0);
  assert.equal(state.playerHp, 4);
  assert.equal(state.opponentHp, 5);
  assert.deepEqual(state.playerCards, { rock: 2, paper: 1, scissors: 4 });
  assert.deepEqual(state.opponentCards, { rock: 2, paper: 1, scissors: 4 });
  assert.equal(state.finishedOutcome, null);
});

test("judgeRps evaluates win, lose, and draw matrix", () => {
  assert.equal(judgeRps("rock", "scissors"), "win");
  assert.equal(judgeRps("paper", "rock"), "win");
  assert.equal(judgeRps("scissors", "paper"), "win");

  assert.equal(judgeRps("rock", "paper"), "lose");
  assert.equal(judgeRps("paper", "scissors"), "lose");
  assert.equal(judgeRps("scissors", "rock"), "lose");

  assert.equal(judgeRps("rock", "rock"), "draw");
  assert.equal(judgeRps("paper", "paper"), "draw");
  assert.equal(judgeRps("scissors", "scissors"), "draw");
});

test("pickOpponentHand handles pattern, counter, biased, and restricted depletion", () => {
  const patternCfg = parseRpsConfig({
    aiStyle: "pattern",
    pattern: ["paper", "scissors"],
  });
  let state = createRpsState(patternCfg);
  assert.equal(pickOpponentHand(state, patternCfg, () => 0), "paper");
  state = { ...state, round: 1 };
  assert.equal(pickOpponentHand(state, patternCfg, () => 0), "scissors");

  const counterCfg = parseRpsConfig({ aiStyle: "counter" });
  state = createRpsState(counterCfg);
  state = { ...state, lastPlayerHand: "rock" };
  assert.equal(pickOpponentHand(state, counterCfg, () => 0), "paper");
  state = { ...state, lastPlayerHand: "paper" };
  assert.equal(pickOpponentHand(state, counterCfg, () => 0), "scissors");

  const biasedCfg = parseRpsConfig({ aiStyle: "biased", biasHand: "scissors" });
  state = createRpsState(biasedCfg);
  assert.equal(pickOpponentHand(state, biasedCfg, () => 0.1), "scissors");

  const restrictedCfg = parseRpsConfig({
    mode: "restricted",
    aiStyle: "pattern",
    pattern: ["rock"],
    cards: { rock: 1, paper: 1, scissors: 1 },
  });
  state = createRpsState(restrictedCfg);
  state = {
    ...state,
    opponentCards: { rock: 0, paper: 0, scissors: 1 },
  };
  assert.equal(pickOpponentHand(state, restrictedCfg, () => 0), "scissors");
});

test("resolveRpsRound handles classic doubleDown, draws, and HP termination", () => {
  const cfg = parseRpsConfig({
    mode: "classic",
    playerHp: 3,
    opponentHp: 3,
    allowDoubleDown: true,
  });
  let state = createRpsState(cfg);

  // Draw gives +20 score and no HP loss
  state = resolveRpsRound(state, "rock", "rock", false, cfg);
  assert.equal(state.playerHp, 3);
  assert.equal(state.opponentHp, 3);
  assert.equal(state.score, 20);
  assert.equal(state.finishedOutcome, null);

  // Win with doubleDown deals 2 HP damage and +200 score
  state = resolveRpsRound(state, "paper", "rock", true, cfg);
  assert.equal(state.opponentHp, 1);
  assert.equal(state.score, 220);
  assert.equal(state.finishedOutcome, null);

  // Final win drops opponentHp to 0 -> finishedOutcome = "win"
  state = resolveRpsRound(state, "scissors", "paper", false, cfg);
  assert.equal(state.opponentHp, 0);
  assert.equal(state.score, 320);
  assert.equal(state.finishedOutcome, "win");

  // Further rounds after finishedOutcome are ignored
  const after = resolveRpsRound(state, "rock", "paper", false, cfg);
  assert.equal(after.round, state.round);
});

test("resolveRpsRound handles restricted card depletion and 0-cards-left termination", () => {
  const cfg = parseRpsConfig({
    mode: "restricted",
    playerHp: 3,
    opponentHp: 3,
    cards: { rock: 1, paper: 1, scissors: 1 },
  });
  // Set custom 1-card-each state
  let state = createRpsState(cfg);
  assert.deepEqual(state.playerCards, { rock: 1, paper: 1, scissors: 1 });

  // Round 1: draw consumes both rock cards
  state = resolveRpsRound(state, "rock", "rock", false, cfg);
  assert.equal(state.playerCards.rock, 0);
  assert.equal(state.opponentCards.rock, 0);
  assert.equal(state.finishedOutcome, null);

  // Using depleted card is a no-op
  const noop = resolveRpsRound(state, "rock", "paper", false, cfg);
  assert.equal(noop.round, state.round);

  // Round 2: player wins with paper vs rock (or scissors) -> opponentHp=2
  state = resolveRpsRound(state, "paper", "paper", false, cfg);
  assert.equal(state.playerCards.paper, 0);
  assert.equal(state.finishedOutcome, null);

  // Round 3: last card played, player loses -> playerHp=2 < opponentHp=3 -> lose
  state = resolveRpsRound(state, "scissors", "rock", false, cfg);
  assert.equal(state.playerCards.scissors, 0);
  assert.equal(state.playerHp, 2);
  assert.equal(state.opponentHp, 3);
  assert.equal(state.finishedOutcome, "lose");
});

test("rps-duel is registered in minigameRegistry and integrates with StoryRuntime", () => {
  assert.ok(minigameRegistry.has("rps-duel"));

  const p = assertProject(blankProject("modern"));
  p.variables = {
    duelScore: { type: "number", initial: 0 },
    duelOutcome: { type: "string", initial: "" },
    winFlag: { type: "boolean", initial: false },
  };
  p.minigames = [
    {
      id: "mg-rps",
      title: "心理猜拳",
      mode: "registered",
      componentId: "rps-duel",
      scoreVariable: "duelScore",
      outcomeVariable: "duelOutcome",
      onWin: [{ type: "set", key: "winFlag", value: true }],
      config: { mode: "classic", opponentName: "赌徒", playerHp: 3, opponentHp: 3 },
    },
  ];
  p.nodes = [
    {
      id: "start",
      title: "开始",
      lines: [
        {
          id: "l1",
          speaker: "旁白",
          text: "准备猜拳",
          minigame: {
            minigameId: "mg-rps",
            winTarget: "winNode",
            loseTarget: "loseNode",
          },
        },
      ],
      next: "winNode",
    },
    {
      id: "winNode",
      title: "胜利",
      lines: [{ id: "w1", speaker: "旁白", text: "你赢了！" }],
    },
    {
      id: "loseNode",
      title: "失败",
      lines: [{ id: "f1", speaker: "旁白", text: "你输了！" }],
    },
  ];
  p.startNodeId = "start";
  const project = assertProject(p);

  const rt = new StoryRuntime(project, createSave(project));
  assert.equal(rt.pendingMinigame?.definition.componentId, "rps-duel");

  rt.completeMinigame({ outcome: "win", score: 320 });
  assert.equal(rt.pendingMinigame, null);
  assert.equal(rt.save.variables.duelScore, 320);
  assert.equal(rt.save.variables.duelOutcome, "win");
  assert.equal(rt.save.variables.winFlag, true);
  assert.equal(rt.save.nodeId, "winNode");
});
