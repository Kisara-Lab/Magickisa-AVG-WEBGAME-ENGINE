import type { Value } from "../types";

export type RpsHand = "rock" | "paper" | "scissors";
export type RpsMode = "classic" | "restricted";
export type RpsAiStyle = "random" | "biased" | "counter" | "pattern";

export const RPS_HANDS: readonly RpsHand[] = ["rock", "paper", "scissors"];

export const RPS_LABEL: Record<RpsHand, string> = {
  rock: "石头",
  paper: "布",
  scissors: "剪刀",
};

export const RPS_EMOJI: Record<RpsHand, string> = {
  rock: "✊",
  paper: "✋",
  scissors: "✌️",
};

export interface RpsParsedConfig {
  mode: RpsMode;
  opponentName: string;
  playerHp: number;
  opponentHp: number;
  cards: Record<RpsHand, number>;
  aiStyle: RpsAiStyle;
  biasHand: RpsHand;
  pattern: RpsHand[];
  allowDoubleDown: boolean;
  hintVariable: string;
  tells: Partial<Record<RpsHand, string>>;
}

export interface RpsRoundLog {
  round: number;
  player: RpsHand;
  opponent: RpsHand;
  result: "win" | "lose" | "draw";
  doubleDown: boolean;
}

export interface RpsDuelState {
  round: number;
  playerHp: number;
  opponentHp: number;
  score: number;
  playerCards: Record<RpsHand, number>;
  opponentCards: Record<RpsHand, number>;
  lastPlayerHand?: RpsHand;
  history: RpsRoundLog[];
  finishedOutcome: "win" | "lose" | null;
}

function asHand(value: unknown, fallback: RpsHand = "rock"): RpsHand {
  return value === "rock" || value === "paper" || value === "scissors"
    ? value
    : fallback;
}

export function parseRpsConfig(raw: Record<string, Value>): RpsParsedConfig {
  const mode: RpsMode = raw.mode === "restricted" ? "restricted" : "classic";
  const aiStyle: RpsAiStyle =
    raw.aiStyle === "biased" ||
    raw.aiStyle === "counter" ||
    raw.aiStyle === "pattern"
      ? raw.aiStyle
      : "random";
  const cardsObj =
    raw.cards && typeof raw.cards === "object" && !Array.isArray(raw.cards)
      ? (raw.cards as Record<string, unknown>)
      : {};
  const cardCount = (k: RpsHand) =>
    Math.max(0, Math.floor(Number(cardsObj[k] ?? 3) || 3));
  const patternRaw = Array.isArray(raw.pattern)
    ? raw.pattern.map((x) => asHand(x))
    : (["rock", "scissors", "paper"] as RpsHand[]);
  const tellsRaw =
    raw.tells && typeof raw.tells === "object" && !Array.isArray(raw.tells)
      ? (raw.tells as Record<string, unknown>)
      : {};
  return {
    mode,
    opponentName:
      typeof raw.opponentName === "string" && raw.opponentName.trim()
        ? raw.opponentName.trim()
        : "对手",
    playerHp: Math.max(1, Math.floor(Number(raw.playerHp ?? 3) || 3)),
    opponentHp: Math.max(1, Math.floor(Number(raw.opponentHp ?? 3) || 3)),
    cards: {
      rock: cardCount("rock"),
      paper: cardCount("paper"),
      scissors: cardCount("scissors"),
    },
    aiStyle,
    biasHand: asHand(raw.biasHand, "rock"),
    pattern: patternRaw.length ? patternRaw : ["rock", "scissors", "paper"],
    allowDoubleDown: raw.allowDoubleDown !== false,
    hintVariable:
      typeof raw.hintVariable === "string" ? raw.hintVariable.trim() : "",
    tells: {
      rock:
        typeof tellsRaw.rock === "string"
          ? tellsRaw.rock
          : "「稳扎稳打，拳头才是最实在的。」",
      paper:
        typeof tellsRaw.paper === "string"
          ? tellsRaw.paper
          : "「呵，这次我打算张开手掌接住你的攻势。」",
      scissors:
        typeof tellsRaw.scissors === "string"
          ? tellsRaw.scissors
          : "「破绽已经很明显了，一刀两断吧。」",
    },
  };
}

export function createRpsState(config: RpsParsedConfig): RpsDuelState {
  return {
    round: 0,
    playerHp: config.playerHp,
    opponentHp: config.opponentHp,
    score: 0,
    playerCards: { ...config.cards },
    opponentCards: { ...config.cards },
    history: [],
    finishedOutcome: null,
  };
}

export function judgeRps(
  player: RpsHand,
  opponent: RpsHand,
): "win" | "lose" | "draw" {
  if (player === opponent) return "draw";
  if (
    (player === "rock" && opponent === "scissors") ||
    (player === "scissors" && opponent === "paper") ||
    (player === "paper" && opponent === "rock")
  ) {
    return "win";
  }
  return "lose";
}

function counterHand(hand: RpsHand): RpsHand {
  return hand === "rock" ? "paper" : hand === "paper" ? "scissors" : "rock";
}

export function pickOpponentHand(
  state: RpsDuelState,
  config: RpsParsedConfig,
  rng: () => number = Math.random,
): RpsHand {
  const available =
    config.mode === "restricted"
      ? RPS_HANDS.filter((h) => state.opponentCards[h] > 0)
      : [...RPS_HANDS];
  const pool = available.length ? available : [...RPS_HANDS];

  if (config.aiStyle === "pattern") {
    const preferred = config.pattern[state.round % config.pattern.length];
    if (pool.includes(preferred)) return preferred;
  }
  if (config.aiStyle === "counter" && state.lastPlayerHand) {
    const preferred = counterHand(state.lastPlayerHand);
    if (pool.includes(preferred)) return preferred;
  }
  if (config.aiStyle === "biased" && pool.includes(config.biasHand)) {
    if (rng() < 0.65) return config.biasHand;
  }
  return pool[Math.floor(rng() * pool.length) % pool.length];
}

export function resolveRpsRound(
  state: RpsDuelState,
  playerHand: RpsHand,
  opponentHand: RpsHand,
  doubleDown: boolean,
  config: RpsParsedConfig,
): RpsDuelState {
  if (state.finishedOutcome) return state;
  if (config.mode === "restricted" && state.playerCards[playerHand] <= 0) {
    return state;
  }

  const result = judgeRps(playerHand, opponentHand);
  const dmg = doubleDown && config.allowDoubleDown ? 2 : 1;
  let playerHp = state.playerHp;
  let opponentHp = state.opponentHp;
  let score = state.score;

  if (result === "win") {
    opponentHp = Math.max(0, opponentHp - dmg);
    score += 100 * dmg;
  } else if (result === "lose") {
    playerHp = Math.max(0, playerHp - dmg);
    score = Math.max(0, score - 50 * dmg);
  } else {
    score += 20;
  }

  const playerCards = { ...state.playerCards };
  const opponentCards = { ...state.opponentCards };
  if (config.mode === "restricted") {
    playerCards[playerHand] = Math.max(0, playerCards[playerHand] - 1);
    opponentCards[opponentHand] = Math.max(0, opponentCards[opponentHand] - 1);
  }

  let finishedOutcome: "win" | "lose" | null = null;
  if (opponentHp <= 0) finishedOutcome = "win";
  else if (playerHp <= 0) finishedOutcome = "lose";
  else if (config.mode === "restricted") {
    const playerLeft =
      playerCards.rock + playerCards.paper + playerCards.scissors;
    if (playerLeft === 0) {
      finishedOutcome = playerHp >= opponentHp ? "win" : "lose";
    }
  }

  return {
    round: state.round + 1,
    playerHp,
    opponentHp,
    score,
    playerCards,
    opponentCards,
    lastPlayerHand: playerHand,
    history: [
      ...state.history,
      {
        round: state.round + 1,
        player: playerHand,
        opponent: opponentHand,
        result,
        doubleDown: doubleDown && config.allowDoubleDown,
      },
    ],
    finishedOutcome,
  };
}
