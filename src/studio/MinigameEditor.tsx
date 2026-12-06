import type { MinigameDefinition } from "../engine/types";
import { uniqueId, type AuthorProject } from "./model";
import { Card, ConditionEditor, EffectsEditor, Field } from "./fields";

export function MinigameEditor({
  project,
  onChange,
}: {
  project: AuthorProject;
  onChange: (p: AuthorProject) => void;
}) {
  const minigames = project.minigames ?? [];
  const update = (next: MinigameDefinition[]) =>
    onChange({
      ...project,
      minigames: next.length ? next : undefined,
    });

  return (
    <Card
      title={`小游戏配置 · ${minigames.length}`}
      action={
        <div style={{ display: "flex", gap: 8 }}>
          <button
            type="button"
            onClick={() => {
              const id = uniqueId(
                "shooter",
                minigames.map((m) => m.id),
              );
              update([
                ...minigames,
                {
                  id,
                  title: "星际突围（打飞机）",
                  description: "躲避敌机并击落目标，达到目标分数即可通关。",
                  mode: "registered",
                  componentId: "space-shooter",
                  scoreVariable: "minigameScore",
                  outcomeVariable: "minigameOutcome",
                  config: { targetScore: 100, duration: 30, lives: 3 },
                },
              ]);
            }}
          >
            添加内置打飞机范例
          </button>
          <button
            type="button"
            onClick={() => {
              const id = uniqueId(
                "rps",
                minigames.map((m) => m.id),
              );
              update([
                ...minigames,
                {
                  id,
                  title: "心理猜拳对决",
                  description: "支持经典/限定卡牌猜拳、加倍下注与读心提示。",
                  mode: "registered",
                  componentId: "rps-duel",
                  scoreVariable: "minigameScore",
                  outcomeVariable: "minigameOutcome",
                  config: {
                    mode: "restricted",
                    opponentName: "神秘赌徒",
                    playerHp: 3,
                    opponentHp: 3,
                    aiStyle: "counter",
                    allowDoubleDown: true,
                  },
                },
              ]);
            }}
          >
            添加猜拳对决范例
          </button>
          <button
            type="button"
            onClick={() => {
              const id = uniqueId(
                "minigame",
                minigames.map((m) => m.id),
              );
              update([
                ...minigames,
                {
                  id,
                  title: "自定义小游戏",
                  mode: "iframe",
                  src: "/assets/minigames/demo.html",
                  scoreVariable: "minigameScore",
                  outcomeVariable: "minigameOutcome",
                },
              ]);
            }}
          >
            新增 iframe 小游戏
          </button>
        </div>
      }
    >
      <p className="st-muted">
        支持注册组件（如内置 space-shooter 打飞机）或独立 HTML/Canvas（iframe + postMessage 协议）。可在菜单自由游玩或绑定到台词/场景流程中。
      </p>
      {minigames.map((m, i) => {
        const patch = (next: MinigameDefinition) =>
          update(minigames.map((v, j) => (j === i ? next : v)));
        return (
          <div className="st-rule" key={m.id}>
            <div className="st-inline">
              <strong>
                {m.title || m.id} <small>{m.id}</small>
              </strong>
              <button
                type="button"
                className="danger"
                onClick={() => update(minigames.filter((_, j) => j !== i))}
              >
                删除小游戏
              </button>
            </div>
            <div className="st-fields">
              <Field
                label="标题"
                value={m.title}
                onChange={(title) => patch({ ...m, title })}
              />
              <Field
                label="简介"
                value={m.description ?? ""}
                onChange={(description) => patch({ ...m, description })}
              />
              <Field
                label="接入方式"
                value={m.mode}
                options={[
                  { value: "registered", label: "注册组件 (minigameRegistry)" },
                  { value: "iframe", label: "独立 HTML 沙盒 (iframe)" },
                ]}
                onChange={(mode) =>
                  patch({
                    ...m,
                    mode: mode as MinigameDefinition["mode"],
                  })
                }
              />
              {m.mode === "registered" ? (
                <Field
                  label="组件 ID"
                  value={m.componentId ?? ""}
                  onChange={(componentId) => patch({ ...m, componentId })}
                />
              ) : (
                <Field
                  label="页面路径 / URL"
                  value={m.src ?? ""}
                  onChange={(src) => patch({ ...m, src })}
                />
              )}
              <Field
                label="写入分数变量"
                value={m.scoreVariable ?? ""}
                onChange={(scoreVariable) => patch({ ...m, scoreVariable })}
              />
              <Field
                label="写入胜负变量"
                value={m.outcomeVariable ?? ""}
                onChange={(outcomeVariable) => patch({ ...m, outcomeVariable })}
              />
            </div>
            {m.mode === "registered" && m.componentId === "rps-duel" && (
              <div className="st-rule">
                <strong>猜拳对决参数</strong>
                <div className="st-fields">
                  <Field
                    label="对决模式"
                    value={String(m.config?.mode ?? "classic")}
                    options={[
                      { value: "classic", label: "经典无限猜拳" },
                      { value: "restricted", label: "限定卡牌猜拳" },
                    ]}
                    onChange={(mode) =>
                      patch({
                        ...m,
                        config: { ...m.config, mode },
                      })
                    }
                  />
                  <Field
                    label="对手名称"
                    value={String(m.config?.opponentName ?? "对手")}
                    onChange={(opponentName) =>
                      patch({
                        ...m,
                        config: { ...m.config, opponentName },
                      })
                    }
                  />
                  <Field
                    label="AI 性格"
                    value={String(m.config?.aiStyle ?? "random")}
                    options={[
                      { value: "random", label: "随机出拳" },
                      { value: "biased", label: "偏好某拳" },
                      { value: "counter", label: "反制上一手" },
                      { value: "pattern", label: "固定套路循环" },
                    ]}
                    onChange={(aiStyle) =>
                      patch({
                        ...m,
                        config: { ...m.config, aiStyle },
                      })
                    }
                  />
                  <Field
                    label="玩家星数/HP"
                    type="number"
                    value={Number(m.config?.playerHp ?? 3)}
                    onChange={(v) =>
                      patch({
                        ...m,
                        config: {
                          ...m.config,
                          playerHp: Math.max(1, Number(v) || 3),
                        },
                      })
                    }
                  />
                  <Field
                    label="对手星数/HP"
                    type="number"
                    value={Number(m.config?.opponentHp ?? 3)}
                    onChange={(v) =>
                      patch({
                        ...m,
                        config: {
                          ...m.config,
                          opponentHp: Math.max(1, Number(v) || 3),
                        },
                      })
                    }
                  />
                  <Field
                    label="读心提示变量名（可选）"
                    value={String(m.config?.hintVariable ?? "")}
                    onChange={(hintVariable) =>
                      patch({
                        ...m,
                        config: { ...m.config, hintVariable },
                      })
                    }
                  />
                </div>
              </div>
            )}
            <ConditionEditor
              materials={project.materials}
              label="菜单解锁条件"
              nodes={project.nodes}
              value={m.unlock}
              onChange={(unlock) => {
                const next = { ...m };
                if (unlock) next.unlock = unlock;
                else delete next.unlock;
                patch(next);
              }}
            />
            <EffectsEditor
              audio={project.audio}
              materials={project.materials}
              label="胜利时效果 (onWin)"
              value={m.onWin}
              onChange={(onWin) => patch({ ...m, onWin })}
            />
            <EffectsEditor
              audio={project.audio}
              materials={project.materials}
              label="失败时效果 (onLose)"
              value={m.onLose}
              onChange={(onLose) => patch({ ...m, onLose })}
            />
            <EffectsEditor
              audio={project.audio}
              materials={project.materials}
              label="结束通用效果 (onComplete)"
              value={m.onComplete}
              onChange={(onComplete) => patch({ ...m, onComplete })}
            />
          </div>
        );
      })}
    </Card>
  );
}
