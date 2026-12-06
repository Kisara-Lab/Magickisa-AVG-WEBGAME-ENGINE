import { useState } from "react";
import { TargetPicker } from "./TargetPicker";
import { BatchEditor } from "./BatchEditor";
import { LineSelection } from "./LineSelection";
import type { AuthorProject, AuthorNode } from "./model";
import { uniqueId } from "./model";
import type { StoryNode, StoryLine, StoryChoice } from "../engine/types";
import { Card, Field, Check, ConditionEditor, EffectsEditor } from "./fields";
import { Fold } from "./components";
import { PickAsset, registerBackdrop } from "./AssetPicker";
import { formatSceneLinesAsText, parseSceneTextToLines } from "./scriptText";
export function ScriptEditor({
  project,
  node,
  lineIndex,
  setLine,
  onChange,
  onPreview,
  onClone,
  onDelete,
  sourceLevel,
  onProjectChange,
}: {
  project: AuthorProject;
  node: AuthorNode;
  lineIndex: number;
  setLine: (i: number) => void;
  onChange: (n: AuthorNode) => void;
  onPreview: () => void;
  onClone: () => void;
  onDelete: () => void;
  sourceLevel?: number;
  onProjectChange: (p: AuthorProject) => void;
}) {
  const line = node.lines[lineIndex];
  const [fastWrite, setFastWrite] = useState(false);
  const [fastText, setFastText] = useState("");
  const changeLine = (next: StoryLine) =>
    onChange({
      ...node,
      lines: node.lines.map((l, i) => (i === lineIndex ? next : l)),
    });
  return (
    <>
      <BatchEditor
        key={node.id}
        project={project}
        scene={node.id}
        onChange={onProjectChange}
      />
      <LineSelection
        key={`selection:${node.id}`}
        project={project}
        scene={node.id}
        onChange={onProjectChange}
      />
      <div className="st-section-title">
        <div>
          <span className="st-kicker">SCENE / {node.id}</span>
          <input
            className="st-scene-title-input"
            aria-label="场景标题"
            value={node.title}
            onChange={(e) =>
              onChange({
                ...node,
                title: e.target.value,
              })
            }
          />
        </div>
        <div className="st-inline">
          <button onClick={onClone}>复制场景</button>
          <button className="danger" onClick={onDelete}>
            删除场景
          </button>
        </div>
      </div>
      <Fold
        title="场景属性"
        summary={`${node.speaker || "旁白"} · ${node.next || "末场景"}`}
      >
        <div className="st-fields">
          {(
            [
              ["enterSequence", "进入场景演出"],
              ["exitSequence", "场景结束演出"],
            ] as const
          ).map(([key, label]) => (
            <Field
              key={key}
              label={label}
              value={node[key] ?? ""}
              options={[
                { value: "", label: "无" },
                ...(project.sequences ?? []).map((s) => ({
                  value: s.id,
                  label: s.name,
                })),
              ]}
              onChange={(value) => {
                const next = { ...node };
                if (value) next[key] = value;
                else delete next[key];
                onChange(next);
              }}
            />
          ))}
          <Field
            label="场景阅读布局"
            value={node.readingMode ?? ""}
            options={[
              { value: "", label: "沿用作品默认" },
              { value: "adv", label: "ADV 底部对话" },
              { value: "nvl", label: "NVL 全屏文字" },
            ]}
            onChange={(v) => {
              const next = { ...node };
              if (v) next.readingMode = v as "adv" | "nvl";
              else delete next.readingMode;
              onChange(next);
            }}
          />
          <Field
            label="默认说话人"
            value={node.speaker}
            onChange={(speaker) =>
              onChange({
                ...node,
                speaker,
              })
            }
          />
          <TargetPicker
            nodes={project.nodes}
            allowEmpty
            label="下一场景"
            value={node.next ?? ""}
            onChange={(next) => {
              const n = {
                ...node,
              };
              if (next) n.next = next;
              else delete n.next;
              onChange(n);
            }}
          />
          <Field
            label="场景背景"
            value={node.background}
            options={[
              {
                value: "",
                label: "按场景规则自动匹配",
              },
              ...project.backdrops.map((b) => ({
                value: b.id,
                label: b.id,
              })),
            ]}
            onChange={(background) => {
              const n = {
                ...node,
              };
              if (background) n.background = background;
              else delete n.background;
              onChange(n);
            }}
          />
          <PickAsset
            kind="image"
            label="挑选场景背景"
            onPick={(url) => {
              const p = structuredClone(project);
              const background = registerBackdrop(p, url);
              p.nodes = p.nodes.map((n) =>
                n.id === node.id
                  ? {
                      ...n,
                      background,
                    }
                  : n,
              );
              onProjectChange(p);
            }}
          />
        </div>
        <Fold title="章节与演出属性" summary={node.chapter || "高级设置"}>
          <div className="st-fields">
            <Field
              label="所属章节"
              value={node.chapter}
              onChange={(chapter) =>
                onChange({
                  ...node,
                  chapter,
                })
              }
            />
            <Field
              label="目录层级"
              value={String(node.sourceLevel || sourceLevel || 2)}
              options={[
                {
                  value: "1",
                  label: "一级 · 章节",
                },
                {
                  value: "2",
                  label: "二级 · 场景",
                },
                {
                  value: "3",
                  label: "三级 · 小节",
                },
              ]}
              onChange={(v) =>
                onChange({
                  ...node,
                  sourceLevel: Number(v),
                })
              }
            />
            {
              <Field
                label="结局标识"
                value={node.ending}
                onChange={(v) => {
                  const n = {
                    ...node,
                  };
                  if (v) n.ending = v;
                  else delete n.ending;
                  onChange(n);
                }}
              />
            }
            <Field
              label="标签（逗号分隔）"
              value={node.tags?.join(", ")}
              onChange={(v) =>
                onChange({
                  ...node,
                  tags: v
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
            />
            <Field
              label="场景演出"
              value={node.presentation || ""}
              options={[
                {
                  value: "",
                  label: "普通剧情",
                },
                {
                  value: "dedication",
                  label: "开场献词 → OP",
                },
                {
                  value: "ending",
                  label: "结局 → ED",
                },
              ]}
              onChange={(v) => {
                const n = {
                  ...node,
                };
                if (v) {
                  n.presentation = v as "dedication" | "ending";
                } else {
                  delete n.presentation;
                }
                onChange(n);
              }}
            />
            <Check
              label="可游玩场景"
              value={node.playable !== false}
              onChange={(playable) =>
                onChange({
                  ...node,
                  playable,
                })
              }
            />
          </div>
        </Fold>
      </Fold>
      <Card
        title={`台词与演出 · ${node.lines.length} 句`}
        action={
          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              onClick={() => {
                if (!fastWrite) {
                  setFastText(formatSceneLinesAsText(node.lines));
                }
                setFastWrite(!fastWrite);
              }}
            >
              {fastWrite ? "返回列表视图" : "快写模式"}
            </button>
            {!fastWrite && (
              <button
                onClick={() => {
                  const id = uniqueId(
                    `${node.id}-line`,
                    project.nodes.flatMap((n) => n.lines.map((l) => l.id)),
                  );
                  onChange({
                    ...node,
                    lines: [
                      ...node.lines,
                      {
                        id,
                        text: "",
                      },
                    ],
                  });
                  setLine(node.lines.length);
                  requestAnimationFrame(() =>
                    document
                      .querySelector<HTMLTextAreaElement>(
                        ".st-line.selected textarea",
                      )
                      ?.focus(),
                  );
                }}
              >
                添加台词
              </button>
            )}
          </div>
        }
      >
        {fastWrite ? (
          <div style={{ display: "grid", gap: 8 }}>
            <p className="st-muted" style={{ margin: 0 }}>
              每行一句，支持「角色名：台词」或纯旁白（字面冒号用「\：」转义）。应用时会按行对齐保留既有台词 ID 与立绘/配音绑定。
            </p>
            <textarea
              aria-label="场景剧本快写"
              rows={14}
              value={fastText}
              onChange={(e) => setFastText(e.target.value)}
              style={{ width: "100%", fontFamily: "inherit" }}
            />
            <div style={{ display: "flex", gap: 8 }}>
              <button
                className="primary"
                type="button"
                onClick={() => {
                  const allIds = project.nodes.flatMap((n) =>
                    n.lines.map((l) => l.id),
                  );
                  const nextLines = parseSceneTextToLines(
                    fastText,
                    node.lines,
                    node.id,
                    allIds,
                  );
                  onChange({ ...node, lines: nextLines });
                  setLine(Math.min(lineIndex, Math.max(0, nextLines.length - 1)));
                  setFastWrite(false);
                }}
              >
                应用快写内容
              </button>
              <button type="button" onClick={() => setFastWrite(false)}>
                取消
              </button>
            </div>
          </div>
        ) : (
          <>
        <div className="st-line-list">
          {node.lines.map((l, i) => (
            <div
              key={l.id}
              data-line-id={l.id}
              className={`st-line ${lineIndex === i ? "selected" : ""}`}
            >
              <button
                className="st-line-number"
                onClick={() => setLine(i)}
                aria-label={`选择台词 ${i + 1}`}
              >
                {String(i + 1).padStart(2, "0")}
              </button>
              <label>
                <small>{l.speaker || node.speaker || "旁白"}</small>
                <textarea
                  aria-label={
                    lineIndex === i ? "台词正文" : `台词 ${i + 1} 正文`
                  }
                  rows={2}
                  value={l.text}
                  onFocus={() => setLine(i)}
                  onKeyDown={(e) => {
                    if (
                      e.key === "Enter" &&
                      !e.shiftKey &&
                      !e.ctrlKey &&
                      !e.metaKey &&
                      !e.altKey &&
                      !e.nativeEvent.isComposing
                    ) {
                      e.preventDefault();
                      const lines = [...node.lines];
                      lines.splice(i + 1, 0, {
                        id: uniqueId(
                          `${node.id}-line`,
                          project.nodes.flatMap((n) => n.lines.map((x) => x.id)),
                        ),
                        ...(l.speaker ? { speaker: l.speaker } : {}),
                        text: "",
                      });
                      onChange({ ...node, lines });
                      setLine(i + 1);
                      requestAnimationFrame(() =>
                        document
                          .querySelector<HTMLTextAreaElement>(
                            ".st-line.selected textarea",
                          )
                          ?.focus(),
                      );
                    } else if (
                      e.key === "ArrowUp" &&
                      e.currentTarget.selectionStart === 0 &&
                      e.currentTarget.selectionEnd === 0 &&
                      i > 0
                    ) {
                      e.preventDefault();
                      setLine(i - 1);
                      requestAnimationFrame(() =>
                        document
                          .querySelector<HTMLTextAreaElement>(
                            ".st-line.selected textarea",
                          )
                          ?.focus(),
                      );
                    } else if (
                      e.key === "ArrowDown" &&
                      e.currentTarget.selectionStart ===
                        e.currentTarget.value.length &&
                      i < node.lines.length - 1
                    ) {
                      e.preventDefault();
                      setLine(i + 1);
                      requestAnimationFrame(() =>
                        document
                          .querySelector<HTMLTextAreaElement>(
                            ".st-line.selected textarea",
                          )
                          ?.focus(),
                      );
                    }
                  }}
                  onChange={(e) =>
                    onChange({
                      ...node,
                      lines: node.lines.map((v, j) =>
                        j === i
                          ? {
                              ...v,
                              text: e.target.value,
                            }
                          : v,
                      ),
                    })
                  }
                />
              </label>
              <div className="st-line-actions">
                <button
                  aria-label={`复制台词 ${i + 1}`}
                  title="复制台词"
                  onClick={() => {
                    const lines = [...node.lines];
                    lines.splice(i + 1, 0, {
                      ...structuredClone(l),
                      id: uniqueId(
                        `${node.id}-line`,
                        node.lines.map((l) => l.id),
                      ),
                    });
                    onChange({
                      ...node,
                      lines,
                    });
                    setLine(i + 1);
                  }}
                >
                  ⧉
                </button>
                <button
                  aria-label={`在台词 ${i + 1} 后新增`}
                  onClick={() => {
                    const lines = [...node.lines];
                    lines.splice(i + 1, 0, {
                      id: uniqueId(
                        `${node.id}-line`,
                        node.lines.map((l) => l.id),
                      ),
                      text: "",
                    });
                    onChange({
                      ...node,
                      lines,
                    });
                    setLine(i + 1);
                    requestAnimationFrame(() =>
                      document
                        .querySelector<HTMLTextAreaElement>(
                          ".st-line.selected textarea",
                        )
                        ?.focus(),
                    );
                  }}
                >
                  ＋
                </button>
                <button
                  aria-label={`上移台词 ${i + 1}`}
                  disabled={i === 0}
                  onClick={() => {
                    const lines = [...node.lines];
                    [lines[i - 1], lines[i]] = [lines[i], lines[i - 1]];
                    onChange({
                      ...node,
                      lines,
                    });
                    setLine(i - 1);
                  }}
                >
                  ↑
                </button>
                <button
                  aria-label={`下移台词 ${i + 1}`}
                  disabled={i === node.lines.length - 1}
                  onClick={() => {
                    const lines = [...node.lines];
                    [lines[i + 1], lines[i]] = [lines[i], lines[i + 1]];
                    onChange({
                      ...node,
                      lines,
                    });
                    setLine(i + 1);
                  }}
                >
                  ↓
                </button>
                <button
                  aria-label={`删除台词 ${i + 1}`}
                  onClick={() => {
                    onChange({
                      ...node,
                      lines: node.lines.filter((_, j) => j !== i),
                    });
                    setLine(
                      Math.max(0, Math.min(lineIndex, node.lines.length - 2)),
                    );
                  }}
                >
                  ×
                </button>
              </div>
            </div>
          ))}
        </div>
        {line && (
          <div className="st-line-detail">
            <div className="st-inline">
              <span className="st-kicker">
                LINE {lineIndex + 1} / {line.id}
              </span>
              <div>
                <button
                  disabled={lineIndex === 0}
                  onClick={() => {
                    const lines = [...node.lines];
                    [lines[lineIndex - 1], lines[lineIndex]] = [
                      lines[lineIndex],
                      lines[lineIndex - 1],
                    ];
                    onChange({
                      ...node,
                      lines,
                    });
                    setLine(lineIndex - 1);
                  }}
                >
                  上移
                </button>
                <button
                  disabled={lineIndex === node.lines.length - 1}
                  onClick={() => {
                    const lines = [...node.lines];
                    [lines[lineIndex + 1], lines[lineIndex]] = [
                      lines[lineIndex],
                      lines[lineIndex + 1],
                    ];
                    onChange({
                      ...node,
                      lines,
                    });
                    setLine(lineIndex + 1);
                  }}
                >
                  下移
                </button>
                <button
                  className="danger"
                  onClick={() => {
                    onChange({
                      ...node,
                      lines: node.lines.filter((_, i) => i !== lineIndex),
                    });
                    setLine(Math.max(0, lineIndex - 1));
                  }}
                >
                  删除台词
                </button>
              </div>
            </div>
            <Fold
              title="本句立绘与高级属性"
              summary={`${line.characterId || "无人物"} · ${line.characterLayers?.length || 0} 个图层`}
            >
              <div className="st-fields">
                <Check
                  label="NVL 在本句开始新页"
                  value={!!line.pageBreak}
                  onChange={(pageBreak) => changeLine({ ...line, pageBreak })}
                />
                <Field
                  label="本句演出序列"
                  value={line.sequence ?? ""}
                  options={[
                    { value: "", label: "无" },
                    ...(project.sequences ?? []).map((s) => ({
                      value: s.id,
                      label: s.name,
                    })),
                  ]}
                  onChange={(sequence) => {
                    const next = { ...line };
                    if (sequence) next.sequence = sequence;
                    else delete next.sequence;
                    changeLine(next);
                  }}
                />
                <Field
                  label="题目配图"
                  value={line.image ?? ""}
                  onChange={(image) => {
                    const next = { ...line };
                    if (image) next.image = image;
                    else delete next.image;
                    changeLine(next);
                  }}
                />
                <PickAsset
                  kind="image"
                  label="挑选题目配图"
                  onPick={(image) => changeLine({ ...line, image })}
                />
                <Field
                  label="本句配音"
                  value={line.voice ?? ""}
                  onChange={(voice) => {
                    const next = { ...line };
                    if (voice) next.voice = voice;
                    else delete next.voice;
                    changeLine(next);
                  }}
                />
                <PickAsset
                  kind="audio"
                  label="选择本句配音"
                  onPick={(voice) => changeLine({ ...line, voice })}
                />
                {
                  <Field
                    label="本句说话人"
                    value={line.speaker}
                    placeholder="沿用场景说话人"
                    onChange={(speaker) =>
                      changeLine({
                        ...line,
                        speaker,
                      })
                    }
                  />
                }
                <Field
                  label="本句人物"
                  value={line.characterId || ""}
                  options={[
                    {
                      value: "",
                      label: "无 / 使用多人物层",
                    },
                    ...project.characters.map((c) => ({
                      value: c.id,
                      label: c.name,
                    })),
                  ]}
                  onChange={(characterId) => {
                    const l = {
                      ...line,
                    };
                    if (characterId) l.characterId = characterId;
                    else delete l.characterId;
                    changeLine(l);
                  }}
                />
                <Field
                  label="本句表情"
                  value={line.expression}
                  options={[
                    {
                      value: "",
                      label: "默认表情",
                    },
                    ...Object.keys(
                      project.characters.find((c) => c.id === line.characterId)
                        ?.expressions || {},
                    ).map((e) => ({
                      value: e,
                      label: e,
                    })),
                  ]}
                  onChange={(expression) =>
                    changeLine({
                      ...line,
                      expression,
                    })
                  }
                />
              </div>
              <Fold
                title="人物图层与位置"
                summary={`${line.characterLayers?.length || 0} 层`}
              >
                {(line.characterLayers || []).map((layer, i) => {
                  const update = (patch: Partial<typeof layer>) =>
                    changeLine({
                      ...line,
                      characterLayers: line.characterLayers!.map((l, j) =>
                        j === i
                          ? {
                              ...l,
                              ...patch,
                            }
                          : l,
                      ),
                    });
                  return (
                    <div className="st-rule" key={i} data-layer-index={i}>
                      <div className="st-fields">
                        <Field
                          label={`图层 ${i + 1} 人物`}
                          value={layer.characterId}
                          options={project.characters.map((c) => ({
                            value: c.id,
                            label: c.name,
                          }))}
                          onChange={(characterId) =>
                            update({
                              characterId,
                            })
                          }
                        />
                        <Field
                          label="图层表情"
                          value={layer.expression || ""}
                          options={[
                            {
                              value: "",
                              label: "默认",
                            },
                            ...Object.keys(
                              project.characters.find(
                                (c) => c.id === layer.characterId,
                              )?.expressions || {},
                            ).map((e) => ({
                              value: e,
                              label: e,
                            })),
                          ]}
                          onChange={(expression) =>
                            update({
                              expression,
                            })
                          }
                        />
                        <Field
                          label="图层位置"
                          value={layer.position || "center"}
                          options={["left", "center", "right", "custom"].map(
                            (v, i) => ({
                              value: v,
                              label: ["左侧", "中央", "右侧", "自定义"][i],
                            }),
                          )}
                          onChange={(position) =>
                            update({
                              position,
                            })
                          }
                        />
                        {(
                          ["x", "y", "scale", "opacity", "zIndex"] as const
                        ).map((key, i) => (
                          <Field
                            key={key}
                            label={
                              [
                                "横坐标 %",
                                "纵坐标 %",
                                "缩放",
                                "透明度",
                                "层级",
                              ][i]
                            }
                            type="number"
                            allowEmpty
                            min={
                              key === "scale"
                                ? 0.01
                                : key === "opacity"
                                  ? 0
                                  : undefined
                            }
                            max={key === "opacity" ? 1 : undefined}
                            step={
                              key === "scale" || key === "opacity" ? 0.1 : 1
                            }
                            value={layer[key]}
                            placeholder="自动（清空以使用运行时默认值）"
                            onChange={(v) =>
                              update({
                                [key]: v === "" ? undefined : Number(v),
                              })
                            }
                          />
                        ))}
                        <Field
                          label="入场方式"
                          value={layer.enter || "fade"}
                          options={[
                            "fade",
                            "slide-left",
                            "slide-right",
                            "none",
                          ].map((v) => ({
                            value: v,
                            label: v,
                          }))}
                          onChange={(enter) =>
                            update({
                              enter,
                            })
                          }
                        />
                      </div>
                      <button
                        className="danger"
                        onClick={() =>
                          changeLine({
                            ...line,
                            characterLayers: line.characterLayers!.filter(
                              (_, j) => j !== i,
                            ),
                          })
                        }
                      >
                        删除图层
                      </button>
                    </div>
                  );
                })}
                <button
                  onClick={() =>
                    changeLine({
                      ...line,
                      characterLayers: [
                        ...(line.characterLayers || []),
                        {
                          characterId: project.characters[0]?.id || "",
                          position: "center",
                          scale: 1,
                          opacity: 1,
                        },
                      ],
                    })
                  }
                >
                  添加人物图层
                </button>
              </Fold>
              {
                <Fold title="本句条件与玩家输入">
                  <ConditionEditor
                    materials={project.materials}
                    nodes={project.nodes}
                    value={line.condition}
                    onChange={(condition) => {
                      const l = {
                        ...line,
                      };
                      if (condition) l.condition = condition;
                      else delete l.condition;
                      changeLine(l);
                    }}
                  />
                  <Check
                    label="要求玩家输入"
                    value={!!line.input}
                    onChange={(v) => {
                      const l = {
                        ...line,
                      };
                      if (v)
                        l.input = {
                          key: "playerText",
                          label: "请输入",
                          maxLength: 80,
                        };
                      else delete l.input;
                      changeLine(l);
                    }}
                  />
                  {line.input && (
                    <div className="st-fields">
                      <Field
                        label="输入变量"
                        value={line.input.key}
                        onChange={(key) =>
                          changeLine({
                            ...line,
                            input: {
                              ...line.input!,
                              key,
                            },
                          })
                        }
                      />
                      <Field
                        label="输入提示"
                        value={line.input.label}
                        onChange={(label) =>
                          changeLine({
                            ...line,
                            input: {
                              ...line.input!,
                              label,
                            },
                          })
                        }
                      />
                      <Field
                        label="输入长度上限"
                        type="number"
                        min={1}
                        step={1}
                        value={line.input.maxLength}
                        onChange={(v) =>
                          changeLine({
                            ...line,
                            input: {
                              ...line.input!,
                              maxLength: Number(v),
                            },
                          })
                        }
                      />
                    </div>
                  )}
                </Fold>
              }
              <Fold title="HERU 心理探测">
                <Check
                  label="本句启用 HERU 探测"
                  value={Boolean(line.heru?.enabled || line.heru?.subtext || line.heru?.error)}
                  onChange={(enabled) => {
                    const next = { ...line };
                    if (enabled) {
                      next.heru = {
                        enabled: true,
                        rationality: line.heru?.rationality ?? 65,
                        noise: line.heru?.noise ?? 25,
                        entropy: line.heru?.entropy ?? 30,
                        targetFreq: line.heru?.targetFreq ?? 68,
                        tolerance: line.heru?.tolerance ?? 4,
                        ...line.heru,
                      };
                    } else {
                      delete next.heru;
                    }
                    changeLine(next);
                  }}
                />
                {line.heru && (
                  <div className="st-fields">
                    <Field
                      label="理性值 (0-100)"
                      type="number"
                      min={0}
                      max={100}
                      value={line.heru.rationality ?? 65}
                      onChange={(v) =>
                        changeLine({
                          ...line,
                          heru: { ...line.heru, rationality: Number(v) },
                        })
                      }
                    />
                    <Field
                      label="噪点 / 伪装度 (0-100)"
                      type="number"
                      min={0}
                      max={100}
                      value={line.heru.noise ?? 25}
                      onChange={(v) =>
                        changeLine({
                          ...line,
                          heru: { ...line.heru, noise: Number(v) },
                        })
                      }
                    />
                    <Field
                      label="熵值 / 异常情绪 (0-100)"
                      type="number"
                      min={0}
                      max={100}
                      value={line.heru.entropy ?? 30}
                      onChange={(v) =>
                        changeLine({
                          ...line,
                          heru: { ...line.heru, entropy: Number(v) },
                        })
                      }
                    />
                    <Field
                      label="调频目标频率 (0-100 MHz)"
                      type="number"
                      min={0}
                      max={100}
                      step={0.5}
                      value={line.heru.targetFreq ?? 68}
                      onChange={(v) =>
                        changeLine({
                          ...line,
                          heru: { ...line.heru, targetFreq: Number(v) },
                        })
                      }
                    />
                    <Field
                      label="调频容差"
                      type="number"
                      min={1}
                      max={30}
                      value={line.heru.tolerance ?? 4}
                      onChange={(v) =>
                        changeLine({
                          ...line,
                          heru: { ...line.heru, tolerance: Number(v) || 4 },
                        })
                      }
                    />
                    <Field
                      label="真实潜台词 / 底层报错（调频后解码）"
                      value={line.heru.subtext ?? ""}
                      onChange={(subtext) => {
                        const heru = { ...line.heru };
                        if (subtext) heru.subtext = subtext;
                        else delete heru.subtext;
                        changeLine({ ...line, heru });
                      }}
                    />
                    <Field
                      label="异常截断 ERROR 关键词（留空则不触发截断）"
                      value={line.heru.error?.keyword ?? ""}
                      onChange={(keyword) => {
                        const heru = { ...line.heru };
                        if (keyword.trim()) {
                          heru.error = {
                            ...heru.error,
                            keyword: keyword.trim(),
                          };
                        } else {
                          delete heru.error;
                        }
                        changeLine({ ...line, heru });
                      }}
                    />
                    {line.heru.error && (
                      <>
                        <Field
                          label="截断倒计时（秒）"
                          type="number"
                          min={1}
                          step={0.5}
                          value={line.heru.error.timeLimit ?? 6}
                          onChange={(v) =>
                            changeLine({
                              ...line,
                              heru: {
                                ...line.heru,
                                error: {
                                  ...line.heru!.error!,
                                  timeLimit: Number(v) || 6,
                                },
                              },
                            })
                          }
                        />
                        <Field
                          label="举证所需线索（留空则点击直接击破）"
                          value={line.heru.error.evidenceId ?? ""}
                          options={[
                            { value: "", label: "无需线索（点击即击破）" },
                            ...project.materials.map((m) => ({
                              value: m.id,
                              label: `${m.title} (${m.id})`,
                            })),
                          ]}
                          onChange={(evidenceId) => {
                            const err = { ...line.heru!.error! };
                            if (evidenceId) err.evidenceId = evidenceId;
                            else delete err.evidenceId;
                            changeLine({
                              ...line,
                              heru: { ...line.heru, error: err },
                            });
                          }}
                        />
                        <TargetPicker
                          nodes={project.nodes}
                          label="击破后跳转场景（可选）"
                          allowEmpty
                          value={line.heru.error.breakTarget ?? ""}
                          onChange={(breakTarget) => {
                            const err = { ...line.heru!.error! };
                            if (breakTarget) err.breakTarget = breakTarget;
                            else delete err.breakTarget;
                            changeLine({
                              ...line,
                              heru: { ...line.heru, error: err },
                            });
                          }}
                        />
                        <TargetPicker
                          nodes={project.nodes}
                          label="举证错误跳转场景（可选）"
                          allowEmpty
                          value={line.heru.error.wrongTarget ?? ""}
                          onChange={(wrongTarget) => {
                            const err = { ...line.heru!.error! };
                            if (wrongTarget) err.wrongTarget = wrongTarget;
                            else delete err.wrongTarget;
                            changeLine({
                              ...line,
                              heru: { ...line.heru, error: err },
                            });
                          }}
                        />
                        <TargetPicker
                          nodes={project.nodes}
                          label="截断超时跳转场景（可选）"
                          allowEmpty
                          value={line.heru.error.timeoutTarget ?? ""}
                          onChange={(timeoutTarget) => {
                            const err = { ...line.heru!.error! };
                            if (timeoutTarget) err.timeoutTarget = timeoutTarget;
                            else delete err.timeoutTarget;
                            changeLine({
                              ...line,
                              heru: { ...line.heru, error: err },
                            });
                          }}
                        />
                      </>
                    )}
                  </div>
                )}
              </Fold>
            </Fold>
            <button className="primary" onClick={onPreview}>
              从本句预览
            </button>
          </div>
        )}
          </>
        )}
      </Card>
      <Card
        title={`分支选择 · ${node.choices?.length || 0}`}
        action={
          <button
            onClick={() =>
              onChange({
                ...node,
                choices: [
                  ...(node.choices || []),
                  {
                    id: uniqueId(
                      `${node.id}-choice`,
                      (node.choices || []).map((c) => c.id),
                    ),
                    label: "新的选择",
                    target: node.next || node.id,
                  },
                ],
              })
            }
          >
            添加分支
          </button>
        }
      >
        {(node.choices || []).map((c, i) => {
          const change = (next: StoryChoice) =>
            onChange({
              ...node,
              choices: node.choices!.map((v, j) => (j === i ? next : v)),
            });
          return (
            <div className="st-rule" key={c.id} data-branch-id={c.id}>
              <div className="st-inline">
                <strong>
                  分支 {i + 1} <small>{c.id}</small>
                </strong>
                <button
                  className="danger"
                  onClick={() =>
                    onChange({
                      ...node,
                      choices: node.choices!.filter((_, j) => j !== i),
                    })
                  }
                >
                  删除分支
                </button>
              </div>
              <div className="st-fields">
                <Field
                  label={`分支 ${i + 1} 文案`}
                  value={c.label}
                  onChange={(label) =>
                    change({
                      ...c,
                      label,
                    })
                  }
                />
                <TargetPicker
                  nodes={project.nodes}
                  label={`分支 ${i + 1} 目标`}
                  value={c.target}
                  onChange={(target) =>
                    change({
                      ...c,
                      target,
                    })
                  }
                />
              </div>
              <Fold
                title="分支条件与效果"
                summary={`${c.condition ? 1 : 0} 个条件 · ${c.effects?.length || 0} 个效果`}
              >
                <Check
                  label="仅可选择一次"
                  value={c.once}
                  onChange={(once) =>
                    change({
                      ...c,
                      once,
                    })
                  }
                />
                <ConditionEditor
                  materials={project.materials}
                  label="可选条件"
                  nodes={project.nodes}
                  value={c.condition}
                  onChange={(condition) => {
                    const next = {
                      ...c,
                    };
                    if (condition) next.condition = condition;
                    else delete next.condition;
                    change(next);
                  }}
                />
                <EffectsEditor
                  audio={project.audio}
                  materials={project.materials}
                  label="选择后效果"
                  value={c.effects}
                  onChange={(effects) =>
                    change({
                      ...c,
                      effects,
                    })
                  }
                />
                <div className="st-rule">
                  <strong>即时答题反馈（可选）</strong>
                  <div className="st-fields">
                    <Field
                      label="判定结果"
                      value={
                        c.feedback?.correct === true
                          ? "correct"
                          : c.feedback?.correct === false
                            ? "wrong"
                            : ""
                      }
                      options={[
                        { value: "", label: "普通提示" },
                        { value: "correct", label: "回答正确" },
                        { value: "wrong", label: "回答错误" },
                      ]}
                      onChange={(v) => {
                        const nextFb = {
                          message: c.feedback?.message ?? "",
                          ...(c.feedback?.retryOnWrong
                            ? { retryOnWrong: true }
                            : {}),
                          ...(v === "correct"
                            ? { correct: true }
                            : v === "wrong"
                              ? { correct: false }
                              : {}),
                        };
                        change({ ...c, feedback: nextFb });
                      }}
                    />
                    <Field
                      label="反馈与解析文案"
                      value={c.feedback?.message ?? ""}
                      onChange={(message) => {
                        if (!message && c.feedback?.correct === undefined && !c.feedback?.retryOnWrong) {
                          const next = { ...c };
                          delete next.feedback;
                          change(next);
                        } else {
                          change({
                            ...c,
                            feedback: { ...c.feedback, message },
                          });
                        }
                      }}
                    />
                  </div>
                  <Check
                    label="答错时留在当前题重选"
                    value={!!c.feedback?.retryOnWrong}
                    onChange={(retryOnWrong) =>
                      change({
                        ...c,
                        feedback: {
                          message: c.feedback?.message ?? "",
                          ...(c.feedback?.correct !== undefined
                            ? { correct: c.feedback.correct }
                            : {}),
                          ...(retryOnWrong ? { retryOnWrong: true } : {}),
                        },
                      })
                    }
                  />
                </div>
              </Fold>
            </div>
          );
        })}
        {!node.choices?.length && (
          <p className="st-muted">没有分支。阅读结束后将进入“下一场景”。</p>
        )}
      </Card>
      <Fold
        title="场景逻辑与条件路由"
        summary={`${node.condition ? 1 : 0} 个进入条件 · ${node.routes?.length || 0} 条条件路由 · ${(node.onEnter?.length || 0) + (node.onComplete?.length || 0)} 个效果`}
      >
        <div className="st-fields">
          <Field
            label="绑定得分评估"
            value={node.evaluationId ?? ""}
            options={[
              { value: "", label: "无评估卡片" },
              ...(project.evaluations ?? []).map((ev) => ({
                value: ev.id,
                label: ev.title || ev.id,
              })),
            ]}
            onChange={(evaluationId) => {
              const n = { ...node };
              if (evaluationId) n.evaluationId = evaluationId;
              else delete n.evaluationId;
              onChange(n);
            }}
          />
          <Field
            label="场景结束触发小游戏"
            value={node.minigame?.minigameId ?? ""}
            options={[
              { value: "", label: "不触发小游戏" },
              ...(project.minigames ?? []).map((m) => ({
                value: m.id,
                label: m.title || m.id,
              })),
            ]}
            onChange={(minigameId) => {
              const n = { ...node };
              if (minigameId) n.minigame = { ...n.minigame, minigameId };
              else delete n.minigame;
              onChange(n);
            }}
          />
          <Check
            label="开启 HERU 审讯视界"
            value={Boolean(node.heruMode)}
            onChange={(heruMode) => {
              const n = { ...node };
              if (heruMode) n.heruMode = true;
              else delete n.heruMode;
              onChange(n);
            }}
          />
          <Field
            label="限时 QTE 选项倒计时（秒，留空不限时）"
            type="number"
            allowEmpty
            min={1}
            step={0.5}
            value={node.choiceTimeLimit ?? ""}
            onChange={(v) => {
              const n = { ...node };
              const num = Number(v);
              if (v !== "" && num > 0) n.choiceTimeLimit = num;
              else delete n.choiceTimeLimit;
              onChange(n);
            }}
          />
          {node.choiceTimeLimit && (
            <TargetPicker
              nodes={project.nodes}
              label="选项超时跳转（留空则自动选第一项）"
              allowEmpty
              value={node.timeoutTarget ?? ""}
              onChange={(timeoutTarget) => {
                const n = { ...node };
                if (timeoutTarget) n.timeoutTarget = timeoutTarget;
                else delete n.timeoutTarget;
                onChange(n);
              }}
            />
          )}
        </div>
        <Fold title="视差背景与交互热点">
          <div className="st-rule">
            <div className="st-inline">
              <strong>多图层视差背景（{node.parallax?.length ?? 0} 层）</strong>
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...node,
                    parallax: [
                      ...(node.parallax ?? []),
                      {
                        id: uniqueId(
                          "layer",
                          (node.parallax ?? []).map((p) => p.id),
                        ),
                        src: "",
                        depth: 0.3,
                        opacity: 1,
                      },
                    ],
                  })
                }
              >
                + 添加视差图层
              </button>
            </div>
            {(node.parallax ?? []).map((layer, idx) => (
              <div key={layer.id} className="st-fields">
                <Field
                  label="图层图片路径"
                  value={layer.src}
                  onChange={(src) =>
                    onChange({
                      ...node,
                      parallax: (node.parallax ?? []).map((p, i) =>
                        i === idx ? { ...p, src } : p,
                      ),
                    })
                  }
                />
                <PickAsset
                  kind="image"
                  label="选择图层图片"
                  onPick={(src) =>
                    onChange({
                      ...node,
                      parallax: (node.parallax ?? []).map((p, i) =>
                        i === idx ? { ...p, src } : p,
                      ),
                    })
                  }
                />
                <Field
                  label="视差深度 (0-2)"
                  type="number"
                  min={0}
                  max={2}
                  step={0.1}
                  value={layer.depth}
                  onChange={(v) =>
                    onChange({
                      ...node,
                      parallax: (node.parallax ?? []).map((p, i) =>
                        i === idx ? { ...p, depth: Number(v) || 0 } : p,
                      ),
                    })
                  }
                />
                <button
                  type="button"
                  className="danger"
                  onClick={() =>
                    onChange({
                      ...node,
                      parallax: (node.parallax ?? []).filter((_, i) => i !== idx),
                    })
                  }
                >
                  删除图层
                </button>
              </div>
            ))}
          </div>
          <div className="st-rule">
            <div className="st-inline">
              <strong>场景交互热点（{node.hotspots?.length ?? 0} 个）</strong>
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...node,
                    hotspots: [
                      ...(node.hotspots ?? []),
                      {
                        id: uniqueId(
                          "spot",
                          (node.hotspots ?? []).map((h) => h.id),
                        ),
                        label: "调查线索",
                        x: 40,
                        y: 40,
                        width: 18,
                        height: 18,
                        once: true,
                      },
                    ],
                  })
                }
              >
                + 添加交互热点
              </button>
            </div>
            {(node.hotspots ?? []).map((spot, idx) => (
              <div key={spot.id} className="st-fields">
                <Field
                  label="热点名称"
                  value={spot.label}
                  onChange={(label) =>
                    onChange({
                      ...node,
                      hotspots: (node.hotspots ?? []).map((h, i) =>
                        i === idx ? { ...h, label } : h,
                      ),
                    })
                  }
                />
                <Field
                  label="X %"
                  type="number"
                  min={0}
                  max={100}
                  value={spot.x}
                  onChange={(v) =>
                    onChange({
                      ...node,
                      hotspots: (node.hotspots ?? []).map((h, i) =>
                        i === idx ? { ...h, x: Number(v) || 0 } : h,
                      ),
                    })
                  }
                />
                <Field
                  label="Y %"
                  type="number"
                  min={0}
                  max={100}
                  value={spot.y}
                  onChange={(v) =>
                    onChange({
                      ...node,
                      hotspots: (node.hotspots ?? []).map((h, i) =>
                        i === idx ? { ...h, y: Number(v) || 0 } : h,
                      ),
                    })
                  }
                />
                <Field
                  label="宽 %"
                  type="number"
                  min={1}
                  max={100}
                  value={spot.width}
                  onChange={(v) =>
                    onChange({
                      ...node,
                      hotspots: (node.hotspots ?? []).map((h, i) =>
                        i === idx ? { ...h, width: Number(v) || 10 } : h,
                      ),
                    })
                  }
                />
                <Field
                  label="高 %"
                  type="number"
                  min={1}
                  max={100}
                  value={spot.height}
                  onChange={(v) =>
                    onChange({
                      ...node,
                      hotspots: (node.hotspots ?? []).map((h, i) =>
                        i === idx ? { ...h, height: Number(v) || 10 } : h,
                      ),
                    })
                  }
                />
                <TargetPicker
                  nodes={project.nodes}
                  label="点击跳转目标（可选）"
                  allowEmpty
                  value={spot.target ?? ""}
                  onChange={(target) =>
                    onChange({
                      ...node,
                      hotspots: (node.hotspots ?? []).map((h, i) => {
                        if (i !== idx) return h;
                        const next = { ...h };
                        if (target) next.target = target;
                        else delete next.target;
                        return next;
                      }),
                    })
                  }
                />
                <button
                  type="button"
                  className="danger"
                  onClick={() =>
                    onChange({
                      ...node,
                      hotspots: (node.hotspots ?? []).filter((_, i) => i !== idx),
                    })
                  }
                >
                  删除热点
                </button>
              </div>
            ))}
          </div>
        </Fold>
        {node.minigame && (
          <div className="st-fields">
            <TargetPicker
              nodes={project.nodes}
              label="小游戏胜利跳转（可选）"
              allowEmpty
              value={node.minigame.winTarget ?? ""}
              onChange={(winTarget) => {
                const next = { ...node.minigame! };
                if (winTarget) next.winTarget = winTarget;
                else delete next.winTarget;
                onChange({ ...node, minigame: next });
              }}
            />
            <TargetPicker
              nodes={project.nodes}
              label="小游戏失败跳转（可选）"
              allowEmpty
              value={node.minigame.loseTarget ?? ""}
              onChange={(loseTarget) => {
                const next = { ...node.minigame! };
                if (loseTarget) next.loseTarget = loseTarget;
                else delete next.loseTarget;
                onChange({ ...node, minigame: next });
              }}
            />
          </div>
        )}
        <div className="st-rule">
          <div className="st-inline">
            <strong>条件自动路由（按顺序匹配，优先于下一场景）</strong>
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...node,
                  routes: [
                    ...(node.routes ?? []),
                    {
                      id: uniqueId(
                        `${node.id}-route`,
                        (node.routes ?? []).map((r) => r.id),
                      ),
                      label: "条件路由",
                      target: node.next || node.id,
                    },
                  ],
                })
              }
            >
              添加条件路由
            </button>
          </div>
          {(node.routes ?? []).map((r, rIdx) => {
            const patchRoute = (nextRoute: typeof r) =>
              onChange({
                ...node,
                routes: node.routes!.map((v, k) => (k === rIdx ? nextRoute : v)),
              });
            return (
              <div className="st-rule" key={r.id}>
                <div className="st-inline">
                  <span>路由 {rIdx + 1}</span>
                  <button
                    type="button"
                    className="danger"
                    onClick={() => {
                      const nextRoutes = node.routes!.filter(
                        (_, k) => k !== rIdx,
                      );
                      const nextNode = { ...node };
                      if (nextRoutes.length) nextNode.routes = nextRoutes;
                      else delete nextNode.routes;
                      onChange(nextNode);
                    }}
                  >
                    删除路由
                  </button>
                </div>
                <div className="st-fields">
                  <Field
                    label="路由名称"
                    value={r.label ?? ""}
                    onChange={(label) => patchRoute({ ...r, label })}
                  />
                  <TargetPicker
                    nodes={project.nodes}
                    label="跳转目标"
                    value={r.target}
                    onChange={(target) => patchRoute({ ...r, target })}
                  />
                </div>
                <ConditionEditor
                  materials={project.materials}
                  label="触发条件"
                  nodes={project.nodes}
                  value={r.condition}
                  onChange={(condition) => {
                    const next = { ...r };
                    if (condition) next.condition = condition;
                    else delete next.condition;
                    patchRoute(next);
                  }}
                />
              </div>
            );
          })}
        </div>
        <ConditionEditor
          materials={project.materials}
          label="进入条件"
          nodes={project.nodes}
          value={node.condition}
          onChange={(condition) => {
            const n = {
              ...node,
            };
            if (condition) n.condition = condition;
            else delete n.condition;
            onChange(n);
          }}
        />
        {
          <>
            <EffectsEditor
              audio={project.audio}
              materials={project.materials}
              label="进入时效果"
              value={node.onEnter}
              onChange={(onEnter) =>
                onChange({
                  ...node,
                  onEnter,
                })
              }
            />
            <EffectsEditor
              audio={project.audio}
              materials={project.materials}
              label="完成时效果"
              value={node.onComplete}
              onChange={(onComplete) =>
                onChange({
                  ...node,
                  onComplete,
                })
              }
            />
          </>
        }
      </Fold>
    </>
  );
}
