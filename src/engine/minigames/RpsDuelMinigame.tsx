import { useMemo, useState } from "react";
import { minigameRegistry, type MinigameComponentProps } from "../minigame";
import {
  RPS_EMOJI,
  RPS_HANDS,
  RPS_LABEL,
  createRpsState,
  parseRpsConfig,
  pickOpponentHand,
  resolveRpsRound,
  type RpsHand,
} from "./rpsLogic";

export function RpsDuelMinigame({
  definition,
  config,
  variables,
  onProgress,
  onFinish,
}: MinigameComponentProps) {
  const parsed = useMemo(() => parseRpsConfig(config), [config]);
  const [state, setState] = useState(() => createRpsState(parsed));
  const [doubleDown, setDoubleDown] = useState(false);
  const [nextOpponentHand, setNextOpponentHand] = useState<RpsHand>(() =>
    pickOpponentHand(createRpsState(parsed), parsed),
  );

  const hasHint = !!(parsed.hintVariable && variables[parsed.hintVariable]);
  const lastLog = state.history.at(-1);

  const play = (hand: RpsHand) => {
    if (state.finishedOutcome) return;
    const next = resolveRpsRound(
      state,
      hand,
      nextOpponentHand,
      doubleDown,
      parsed,
    );
    setState(next);
    setDoubleDown(false);
    onProgress?.({ score: next.score });
    if (!next.finishedOutcome) {
      setNextOpponentHand(pickOpponentHand(next, parsed));
    }
  };

  return (
    <div className="minigame-rps">
      <div className="rps-hud">
        <div>
          <strong>{parsed.opponentName}</strong>
          <span className="rps-stars">
            {"★".repeat(state.opponentHp)}
            {"☆".repeat(Math.max(0, parsed.opponentHp - state.opponentHp))}
          </span>
        </div>
        <div className="rps-center-meta">
          <span>
            {definition.title} · 第 {state.round + (state.finishedOutcome ? 0 : 1)} 回合
          </span>
          <strong>
            {parsed.mode === "restricted" ? "限定卡牌猜拳" : "经典猜拳"} · 得分{" "}
            {state.score}
          </strong>
        </div>
        <div>
          <strong>你</strong>
          <span className="rps-stars">
            {"★".repeat(state.playerHp)}
            {"☆".repeat(Math.max(0, parsed.playerHp - state.playerHp))}
          </span>
        </div>
      </div>

      {!state.finishedOutcome && (
        <div className="rps-tell">
          <p>{parsed.tells[nextOpponentHand]}</p>
          {hasHint && (
            <p className="rps-hint" role="status">
              读心洞察：{parsed.opponentName} 下一手大概率会出{" "}
              <strong>
                {RPS_EMOJI[nextOpponentHand]} {RPS_LABEL[nextOpponentHand]}
              </strong>
            </p>
          )}
        </div>
      )}

      {lastLog && (
        <div className={`rps-last-round ${lastLog.result}`} role="status">
          第 {lastLog.round} 回合：你出 {RPS_EMOJI[lastLog.player]}{" "}
          {RPS_LABEL[lastLog.player]} vs {parsed.opponentName}出{" "}
          {RPS_EMOJI[lastLog.opponent]} {RPS_LABEL[lastLog.opponent]} →{" "}
          <strong>
            {lastLog.result === "win"
              ? `胜${lastLog.doubleDown ? "（加倍 ×2）" : ""}`
              : lastLog.result === "lose"
                ? `负${lastLog.doubleDown ? "（加倍 ×2）" : ""}`
                : "平局"}
          </strong>
        </div>
      )}

      {state.finishedOutcome ? (
        <div className="rps-result">
          <strong>
            {state.finishedOutcome === "win" ? "对决胜利！" : "对决落败"}
          </strong>
          <p>
            最终得分：{state.score} · 剩余星数 {state.playerHp} vs{" "}
            {state.opponentHp}
          </p>
          <button
            type="button"
            className="rps-finish-btn"
            onClick={() =>
              onFinish({
                outcome: state.finishedOutcome!,
                score: state.score,
              })
            }
          >
            结算并继续
          </button>
        </div>
      ) : (
        <>
          {parsed.allowDoubleDown && (
            <label className="rps-double-toggle">
              <input
                type="checkbox"
                checked={doubleDown}
                onChange={(e) => setDoubleDown(e.target.checked)}
              />
              本回合加倍下注（胜负扣 2 星，双倍得分）
            </label>
          )}
          <div className="rps-hands">
            {RPS_HANDS.map((hand) => {
              const count = state.playerCards[hand];
              const disabled =
                parsed.mode === "restricted" && count <= 0;
              return (
                <button
                  key={hand}
                  type="button"
                  className="rps-hand-btn"
                  disabled={disabled}
                  onClick={() => play(hand)}
                >
                  <span className="rps-emoji">{RPS_EMOJI[hand]}</span>
                  <span>{RPS_LABEL[hand]}</span>
                  {parsed.mode === "restricted" && (
                    <small>余 {count} 张</small>
                  )}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

minigameRegistry.set("rps-duel", RpsDuelMinigame);
