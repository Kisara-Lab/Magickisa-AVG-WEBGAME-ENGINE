import type { EvaluationProfile, EvaluationTier } from "../engine/types";
import { uniqueId, type AuthorProject } from "./model";
import { Card, Field } from "./fields";
import { TargetPicker } from "./TargetPicker";

export function EvaluationEditor({
  project,
  onChange,
}: {
  project: AuthorProject;
  onChange: (p: AuthorProject) => void;
}) {
  const evaluations = project.evaluations ?? [];
  const update = (next: EvaluationProfile[]) =>
    onChange({
      ...project,
      evaluations: next.length ? next : undefined,
    });

  return (
    <Card
      title={`得分评估方案 · ${evaluations.length}`}
      action={
        <button
          type="button"
          onClick={() => {
            const id = uniqueId(
              "eval",
              evaluations.map((e) => e.id),
            );
            update([
              ...evaluations,
              {
                id,
                title: "测验评估",
                scoreKey: "score",
                maxScore: 100,
                tiers: [
                  {
                    id: "tier-s",
                    minScore: 80,
                    grade: "S",
                    title: "优秀",
                    summary: "你的总分为 {{score}} 分，表现出色！",
                  },
                  {
                    id: "tier-b",
                    minScore: 0,
                    grade: "B",
                    title: "继续加油",
                    summary: "你的总分为 {{score}} 分，再接再厉。",
                  },
                ],
              },
            ]);
          }}
        >
          新增评估方案
        </button>
      }
    >
      <p className="st-muted">
        按数值变量（如 score）的得分区间匹配评估等级与评语，并可在场景逻辑中绑定或指定跳转故事线。
      </p>
      {evaluations.map((ev, i) => {
        const patchEv = (next: EvaluationProfile) =>
          update(evaluations.map((v, j) => (j === i ? next : v)));
        return (
          <div className="st-rule" key={ev.id}>
            <div className="st-inline">
              <strong>
                {ev.title || ev.id} <small>{ev.id}</small>
              </strong>
              <button
                type="button"
                className="danger"
                onClick={() => update(evaluations.filter((_, j) => j !== i))}
              >
                删除方案
              </button>
            </div>
            <div className="st-fields">
              <Field
                label="评估标题"
                value={ev.title}
                onChange={(title) => patchEv({ ...ev, title })}
              />
              <Field
                label="计分变量名"
                value={ev.scoreKey}
                onChange={(scoreKey) => patchEv({ ...ev, scoreKey })}
              />
              <Field
                label="满分（可选）"
                type="number"
                value={ev.maxScore ?? ""}
                onChange={(v) => {
                  const n = Number(v);
                  const next = { ...ev };
                  if (v !== "" && Number.isFinite(n) && n > 0) next.maxScore = n;
                  else delete next.maxScore;
                  patchEv(next);
                }}
              />
            </div>
            <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
              {ev.tiers.map((tier, tIndex) => {
                const patchTier = (nextTier: EvaluationTier) =>
                  patchEv({
                    ...ev,
                    tiers: ev.tiers.map((t, k) => (k === tIndex ? nextTier : t)),
                  });
                return (
                  <div className="st-rule" key={tier.id}>
                    <div className="st-inline">
                      <span>
                        档位 {tIndex + 1}（{tier.grade || "未命名"}）
                      </span>
                      <button
                        type="button"
                        className="danger"
                        onClick={() =>
                          patchEv({
                            ...ev,
                            tiers: ev.tiers.filter((_, k) => k !== tIndex),
                          })
                        }
                      >
                        删除档位
                      </button>
                    </div>
                    <div className="st-fields">
                      <Field
                        label="最低分"
                        type="number"
                        value={tier.minScore ?? ""}
                        onChange={(v) => {
                          const n = Number(v);
                          const next = { ...tier };
                          if (v !== "" && Number.isFinite(n)) next.minScore = n;
                          else delete next.minScore;
                          patchTier(next);
                        }}
                      />
                      <Field
                        label="最高分"
                        type="number"
                        value={tier.maxScore ?? ""}
                        onChange={(v) => {
                          const n = Number(v);
                          const next = { ...tier };
                          if (v !== "" && Number.isFinite(n)) next.maxScore = n;
                          else delete next.maxScore;
                          patchTier(next);
                        }}
                      />
                      <Field
                        label="等级标识"
                        value={tier.grade}
                        onChange={(grade) => patchTier({ ...tier, grade })}
                      />
                      <Field
                        label="档位标题"
                        value={tier.title}
                        onChange={(title) => patchTier({ ...tier, title })}
                      />
                      <Field
                        label="评估评语"
                        value={tier.summary}
                        onChange={(summary) => patchTier({ ...tier, summary })}
                      />
                      <TargetPicker
                        nodes={project.nodes}
                        label="跳转场景（可选）"
                        allowEmpty
                        value={tier.target ?? ""}
                        onChange={(target) => {
                          const next = { ...tier };
                          if (target) next.target = target;
                          else delete next.target;
                          patchTier(next);
                        }}
                      />
                    </div>
                  </div>
                );
              })}
              <button
                type="button"
                onClick={() =>
                  patchEv({
                    ...ev,
                    tiers: [
                      ...ev.tiers,
                      {
                        id: uniqueId(
                          "tier",
                          ev.tiers.map((t) => t.id),
                        ),
                        grade: "A",
                        title: "新评估档位",
                        summary: "得分：{{score}}",
                      },
                    ],
                  })
                }
              >
                添加评估档位
              </button>
            </div>
          </div>
        );
      })}
    </Card>
  );
}
