import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { EngineRendererContext } from "./types";
import { resolveAsset, resolveScene } from "./media";
import { CharacterStage } from "./character";
import { evaluateCondition } from "./condition";
import { SequenceStage } from "./SequenceStage";
import { formatStoryText } from "./interpolation";
import type { ChoiceHint } from "./choiceHints";
import type { PendingChoiceFeedback } from "./runtime";
import type { ResolvedEvaluation } from "./evaluation";
export function EngineViewport({
  context,
  onAdvance,
  onChoose,
  onInput,
  children,
  visibleText,
  statusText,
  choiceHints,
  pendingFeedback,
  onDismissFeedback,
  evaluation,
}: {
  context: EngineRendererContext;
  onAdvance: () => void;
  onChoose: (id: string) => void;
  onInput: (key: string, text: string) => void;
  children?: ReactNode;
  visibleText?: string;
  statusText?: string;
  choiceHints?: ChoiceHint[];
  pendingFeedback?: PendingChoiceFeedback | null;
  onDismissFeedback?: () => void;
  evaluation?: ResolvedEvaluation | null;
}) {
  const { project, node, line, save, choices } = context;
  const input = line?.input;
  const questionImage =
    line?.image ||
    (!line
      ? [...(node?.lines ?? [])].reverse().find((l) => l.image)?.image
      : undefined);
  const [stageError, setStageError] = useState<{
    id: string;
    message: string;
  }>();
  const terminal = project.sequences?.find(
    (s) => s.id === save.terminalSequence,
  );
  const nvl = (node?.readingMode ?? project.theme?.mode) === "nvl";
  const dialogueBox = useRef<HTMLDivElement>(null),
    currentText = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const box = dialogueBox.current,
      text = currentText.current;
    if (nvl && box && text)
      box.scrollTop +=
        text.getBoundingClientRect().top - box.getBoundingClientRect().top - 20;
  }, [nvl, node?.id, line?.id]);
  const previous =
    nvl && node
      ? node.lines.slice(0, line ? context.lineIndex : node.lines.length)
      : [];
  const pageStart = previous.reduce(
    (last, entry, i) => (entry.pageBreak ? i : last),
    0,
  );
  const paragraph = (text: string) => formatStoryText(text, save.variables);
  return (
    <section
      className={`stage ${nvl ? "stage-nvl" : ""} ${node?.presentation === "dedication" && !context.save.presentation && !context.save.completed ? "dedication-stage" : ""}`}
      onClick={onAdvance}
    >
      <img
        key={node?.id}
        className="scene-image"
        src={
          node?.background
            ? resolveAsset(project, node.background)
            : resolveScene(project, node?.title || "")
        }
        alt="场景插图"
        onError={(e) => {
          e.currentTarget.style.visibility = "hidden";
        }}
      />
      <CharacterStage project={project} line={line} />
      {questionImage && (
        <div className="question-media">
          <img
            className="question-image"
            src={resolveAsset(project, questionImage)}
            alt="题目配图"
          />
        </div>
      )}
      {terminal && (
        <div className="sequence-terminal" aria-label="演出保留画面">
          <SequenceStage
            project={project}
            sequence={terminal}
            time={terminal.duration}
            playing={false}
            backdrop={
              node?.background
                ? resolveAsset(project, node.background)
                : resolveScene(project, node?.title ?? "")
            }
            line={line}
            onFailure={(message) => setStageError({ id: terminal.id, message })}
          />
        </div>
      )}
      <div className="scene-vignette" />
      <div className="scene-caption">
        <span>{node?.chapter || project.title}</span>
        <strong>{node?.title.replace(/^【|】$/g, "")}</strong>
      </div>
      <div className="dialogue-box" ref={dialogueBox}>
        {terminal && stageError?.id === terminal.id && (
          <p role="alert">{stageError.message}</p>
        )}
        <div className="speaker">
          {formatStoryText(
            line?.speaker || node?.speaker || "旁白",
            save.variables,
          )}
        </div>
        <div className="dialogue-text">
          {nvl &&
            !line?.pageBreak &&
            previous
              .slice(pageStart)
              .filter(
                (l) =>
                  save.readLineIds.includes(l.id) &&
                  evaluateCondition(
                    l.condition,
                    save.variables,
                    save.visitedNodes,
                    save,
                  ),
              )
              .map((l) => (
                <p className="nvl-previous" key={l.id}>
                  {l.speaker && (
                    <strong>
                      {formatStoryText(l.speaker, save.variables)}：{" "}
                    </strong>
                  )}
                  {paragraph(l.text)}
                </p>
              ))}
          {pendingFeedback ? (
            <div
              className={`choice-feedback ${pendingFeedback.correct === true ? "correct" : pendingFeedback.correct === false ? "wrong" : ""}`}
              role="status"
              onClick={(e) => e.stopPropagation()}
            >
              <strong className="choice-feedback-badge">
                {pendingFeedback.correct === true
                  ? "回答正确"
                  : pendingFeedback.correct === false
                    ? "回答有误"
                    : "作答提示"}
              </strong>
              <p>{pendingFeedback.message}</p>
              {onDismissFeedback && (
                <button
                  type="button"
                  className="choice-feedback-action"
                  onClick={onDismissFeedback}
                >
                  {pendingFeedback.retryOnWrong ? "重新选择" : "继续"}
                </button>
              )}
            </div>
          ) : line ? (
            <>
              <span className="line-in" ref={currentText}>
                {visibleText ?? paragraph(line.text)}
              </span>
              {input && (
                <label
                  className="story-input"
                  onClick={(e) => e.stopPropagation()}
                >
                  {formatStoryText(input.label, save.variables)}
                  <input
                    aria-label={formatStoryText(input.label, save.variables)}
                    maxLength={input.maxLength}
                    value={String(save.variables[input.key] ?? "")}
                    onChange={(e) => onInput(input.key, e.target.value)}
                  />
                </label>
              )}
            </>
          ) : choiceHints?.length || choices.length ? (
            <div className="choice-list">
              {(
                choiceHints ??
                choices.map((choice) => ({ choice, allowed: true, reason: "" }))
              ).map(({ choice: c, allowed, reason }, i) => (
                <button
                  key={c.id}
                  data-choice-id={c.id}
                  disabled={!allowed}
                  onClick={(e) => {
                    e.stopPropagation();
                    onChoose(c.id);
                  }}
                >
                  <b>{String.fromCharCode(65 + i)}</b>
                  <span>{formatStoryText(c.label, save.variables)}</span>
                  {reason && <small>{reason}</small>}
                </button>
              ))}
              {!!choiceHints?.length && !choices.length && (
                <p role="status">
                  当前没有可用选项。可查看资料或返回菜单；下一场景若可用，仍可继续。
                </p>
              )}
            </div>
          ) : evaluation ? (
            <div className="evaluation-card">
              <div className="evaluation-header">
                <span>{evaluation.profileTitle || "评估结果"}</span>
                <strong>
                  {evaluation.score}
                  {evaluation.maxScore !== undefined
                    ? ` / ${evaluation.maxScore}`
                    : " 分"}
                </strong>
              </div>
              {(evaluation.grade || evaluation.title) && (
                <div className="evaluation-tier">
                  {evaluation.grade && (
                    <span className="evaluation-grade">{evaluation.grade}</span>
                  )}
                  {evaluation.title && <strong>{evaluation.title}</strong>}
                </div>
              )}
              {evaluation.summary && <p>{evaluation.summary}</p>}
              {(evaluation.target || node?.next || node?.routes?.length) && (
                <small>点击或按 Space 继续前往后续剧情</small>
              )}
            </div>
          ) : (
            <span className="continue-card">
              {statusText ??
                (node?.next || node?.routes?.length
                  ? "这一节点暂告一段落。"
                  : "本段旅程已结束。")}
              <small>
                {node?.next || node?.routes?.length
                  ? "点击或按 Space 继续"
                  : "可查看历史、复盘或重新开始。"}
              </small>
            </span>
          )}
        </div>
      </div>
      {children}
    </section>
  );
}
