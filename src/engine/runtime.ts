import { describeError } from "./errors";
import type {
  EngineSave,
  HeruErrorConfig,
  MinigameDefinition,
  MinigameResult,
  MinigameTrigger,
  StoryProject,
  StoryChoice,
  Value,
  Variables,
} from "./types";
import { evaluateCondition } from "./condition";
import { applyEffects } from "./effects";
import { snapshot, importSave } from "./save";
import { randomId } from "./id";
import { SequenceClock } from "./sequence";
import { valueSchema } from "./schema";
import { resolveEvaluation, type ResolvedEvaluation } from "./evaluation";
import { formatStoryText } from "./interpolation";
export interface PendingChoiceFeedback {
  choiceId: string;
  correct?: boolean;
  message: string;
  retryOnWrong: boolean;
  target?: string;
}
export interface PendingMinigame {
  trigger: MinigameTrigger;
  definition: MinigameDefinition;
  source: "line" | "node";
  token: string;
}
export class StoryRuntime {
  availabilityError = "";
  pendingFeedback: PendingChoiceFeedback | null = null;
  pendingMinigame: PendingMinigame | null = null;
  private completedMinigameTokens = new Set<string>();
  private indexedNodes?: StoryProject["nodes"];
  private nodeIndex = new Map<string, number>();
  private nodeCount = -1;
  private findNode(id: string) {
    if (
      this.indexedNodes !== this.project.nodes ||
      this.nodeCount !== this.project.nodes.length ||
      this.project.nodes[this.nodeIndex.get(id) ?? -1]?.id !== id
    ) {
      this.indexedNodes = this.project.nodes;
      this.nodeCount = this.project.nodes.length;
      this.nodeIndex = new Map(
        this.project.nodes.map((node, index) => [node.id, index]),
      );
    }
    return this.project.nodes[this.nodeIndex.get(id) ?? -1];
  }
  constructor(
    public project: StoryProject,
    public save: EngineSave,
    private observeCondition?: Parameters<typeof evaluateCondition>[4],
    private onSkipLine?: (nodeId: string, lineId: string) => void,
  ) {
    this.enter();
    this.skipHidden();
    this.scheduleMinigame();
    this.syncPosition();
  }
  get node() {
    return this.findNode(this.save.nodeId);
  }
  get line() {
    return this.node?.lines[this.save.lineIndex];
  }
  get done() {
    return !this.node || this.save.lineIndex >= this.node.lines.length;
  }
  get currentEvaluation(): ResolvedEvaluation | null {
    if (!this.done || !this.node?.evaluationId) return null;
    const profile = this.project.evaluations?.find(
      (e) => e.id === this.node!.evaluationId,
    );
    return profile ? resolveEvaluation(profile, this.save.variables) : null;
  }
  get choices(): StoryChoice[] {
    this.availabilityError = "";
    if (
      !this.done ||
      this.save.presentation ||
      this.save.sequence ||
      this.pendingFeedback ||
      this.pendingMinigame
    )
      return [];
    try {
      const basis = this.save.completed
        ? this.save
        : applyEffects(this.save, this.node?.onComplete);
      return (this.node?.choices || []).filter(
        (c) =>
          (!c.once || !basis.usedChoices.includes(c.id)) &&
          evaluateCondition(
            c.condition,
            basis.variables,
            basis.visitedNodes,
            basis,
            this.observeCondition,
          ) &&
          this.targetAllowed(c, basis),
      );
    } catch (error) {
      this.availabilityError = `无法检查出口：${describeError(error)}`;
      return [];
    }
  }
  private targetAllowed(c: StoryChoice, basis: EngineSave) {
    const simulated = applyEffects(basis, c.effects);
    const target = this.findNode(c.target);
    return (
      !!target &&
      evaluateCondition(
        target.condition,
        simulated.variables,
        simulated.visitedNodes,
        simulated,
        this.observeCondition,
      )
    );
  }
  checkpoint(metadata: { speaker?: string; text?: string } = {}) {
    this.syncPosition();
    this.save.history.push({
      ...snapshot(this.save),
      id: randomId(),
      createdAt: new Date().toISOString(),
      section: this.node?.title,
      ...metadata,
    });
    this.save.history = this.save.history.slice(-500);
  }
  private enter() {
    if (!this.save.entered) {
      this.save = applyEffects(this.save, this.node?.onEnter);
      this.save.entered = true;
    }
    this.unlock();
  }
  private unlock() {
    for (const m of this.project.materials)
      if (
        (!m.unlockNode || this.save.visitedNodes.includes(m.unlockNode)) &&
        evaluateCondition(
          m.unlock,
          this.save.variables,
          this.save.visitedNodes,
          this.save,
          this.observeCondition,
        ) &&
        !this.save.unlockedMaterials.includes(m.id)
      )
        this.save.unlockedMaterials.push(m.id);
  }
  private skipHidden() {
    while (
      this.line &&
      !evaluateCondition(
        this.line.condition,
        this.save.variables,
        this.save.visitedNodes,
        this.save,
        this.observeCondition,
      )
    ) {
      this.onSkipLine?.(this.save.nodeId, this.line!.id);
      this.save.lineIndex++;
    }
  }
  private syncPosition() {
    this.save.lineId = this.line?.id ?? null;
    this.save.phase = this.line ? "line" : "exits";
    this.scheduleSequence();
    return this.save;
  }
  private scheduleSequence() {
    if (this.save.sequence || this.save.presentation) return;
    const candidates: [string | undefined, string][] = [
      [this.node?.enterSequence, "enter"],
      [this.line?.sequence, `line:${this.line?.id}`],
      [this.done ? this.node?.exitSequence : undefined, "exit"],
    ];
    for (const [id, trigger] of candidates) {
      if (!id || this.save.sequenceTokens?.includes(trigger)) continue;
      const sequence = this.project.sequences?.find((s) => s.id === id);
      if (!sequence) throw new Error(`演出不存在：${id}`);
      this.save.sequence = {
        id,
        trigger,
        ...new SequenceClock(sequence).cursor,
      };
      return;
    }
  }
  tickSequence(seconds: number) {
    const current = this.save.sequence;
    if (!current) return this.save;
    const sequence = this.project.sequences?.find((s) => s.id === current.id);
    if (!sequence) throw new Error("当前演出已不存在");
    const clock = new SequenceClock(sequence, current);
    const finished = clock.tick(seconds);
    this.save.sequence = { ...current, ...clock.cursor };
    if (finished) this.completeSequence();
    return this.save;
  }
  resumeSequence() {
    if (this.save.sequence) this.save.sequence.waiting = null;
    return this.save;
  }
  skipSequence() {
    const sequence = this.project.sequences?.find(
      (s) => s.id === this.save.sequence?.id,
    );
    if (sequence?.skippable) this.completeSequence();
    return this.save;
  }
  private completeSequence() {
    if (!this.save.sequence) return;
    this.save.terminalSequence = this.save.sequence.id;
    this.save.sequenceTokens = [
      ...new Set([
        ...(this.save.sequenceTokens ?? []),
        this.save.sequence.trigger,
      ]),
    ];
    this.save.sequence = null;
    this.scheduleSequence();
  }
  private complete(checkpoint = false) {
    if (this.save.completed) return;
    const next = applyEffects(this.save, this.node?.onComplete);
    // Failed effects must not append history or mutate progress.
    if (checkpoint) {
      this.checkpoint();
      next.history = [...this.save.history];
    }
    this.save = next;
    this.save.completed = true;
    if (
      this.node?.ending &&
      !this.save.completedEndings.includes(this.node.ending)
    )
      this.save.completedEndings.push(this.node.ending);
    this.unlock();
  }
  private scheduleMinigame() {
    if (
      this.save.presentation ||
      this.save.sequence ||
      this.pendingFeedback ||
      this.pendingMinigame ||
      !this.node
    )
      return;
    const trigger = !this.done ? this.line?.minigame : this.node.minigame;
    if (!trigger) return;
    const source = !this.done ? ("line" as const) : ("node" as const);
    const token =
      source === "line" ? `line:${this.line!.id}` : `node:${this.node.id}`;
    if (this.completedMinigameTokens.has(token)) return;
    const definition = this.project.minigames?.find(
      (m) => m.id === trigger.minigameId,
    );
    if (!definition) return;
    this.pendingMinigame = { trigger, definition, source, token };
  }
  updateMinigameProgress(
    patch: { score?: number; variables?: Variables },
    definitionOverride?: MinigameDefinition,
  ) {
    const def = definitionOverride ?? this.pendingMinigame?.definition;
    if (
      def?.scoreVariable &&
      patch.score !== undefined &&
      Number.isFinite(patch.score)
    ) {
      this.save.variables[def.scoreVariable] = patch.score;
    }
    if (patch.variables) {
      for (const [k, v] of Object.entries(patch.variables)) {
        valueSchema.parse(v);
        this.save.variables[k] = structuredClone(v);
      }
    }
    this.unlock();
    return this.syncPosition();
  }
  completeMinigame(
    result: MinigameResult,
    definitionOverride?: MinigameDefinition,
  ) {
    const active = this.pendingMinigame;
    const def = definitionOverride ?? active?.definition;
    if (!def) return this.syncPosition();
    if (
      def.scoreVariable &&
      result.score !== undefined &&
      Number.isFinite(result.score)
    ) {
      this.save.variables[def.scoreVariable] = result.score;
    }
    if (def.outcomeVariable) {
      this.save.variables[def.outcomeVariable] = result.outcome;
    }
    if (result.variables) {
      for (const [k, v] of Object.entries(result.variables)) {
        valueSchema.parse(v);
        this.save.variables[k] = structuredClone(v);
      }
    }
    if (result.outcome === "win" && def.onWin?.length) {
      this.save = applyEffects(this.save, def.onWin);
    } else if (result.outcome === "lose" && def.onLose?.length) {
      this.save = applyEffects(this.save, def.onLose);
    }
    if (def.onComplete?.length) {
      this.save = applyEffects(this.save, def.onComplete);
    }
    this.unlock();
    if (active && !definitionOverride) {
      const { trigger, source, token } = active;
      this.completedMinigameTokens.add(token);
      this.pendingMinigame = null;
      this.checkpoint({
        speaker: "小游戏",
        text: `${def.title} · ${result.outcome}`,
      });
      if (result.outcome === "win" && trigger.winTarget) {
        this.move(trigger.winTarget);
        return this.syncPosition();
      }
      if (result.outcome === "lose" && trigger.loseTarget) {
        this.move(trigger.loseTarget);
        return this.syncPosition();
      }
      if (source === "line" && result.outcome !== "quit") {
        if (this.line && !this.save.readLineIds.includes(this.line.id))
          this.save.readLineIds.push(this.line.id);
        this.save.lineIndex++;
        this.skipHidden();
        this.scheduleMinigame();
      }
    }
    return this.syncPosition();
  }
  resolveHeruAction(
    action: "break" | "wrong" | "timeout",
    errorConfig: HeruErrorConfig,
  ) {
    const effects =
      action === "break"
        ? errorConfig.onBreak
        : action === "wrong"
          ? errorConfig.onWrong
          : errorConfig.onTimeout;
    if (effects?.length) {
      this.save = applyEffects(this.save, effects);
    }
    this.unlock();
    const target =
      action === "break"
        ? errorConfig.breakTarget
        : action === "wrong"
          ? errorConfig.wrongTarget
          : errorConfig.timeoutTarget;
    if (target) {
      this.checkpoint({
        speaker: "H.E.R.U.",
        text: `${errorConfig.keyword} · ${action}`,
      });
      this.move(target);
      return this.syncPosition();
    }
    if (action === "break" || action === "timeout") {
      if (this.line && !this.save.readLineIds.includes(this.line.id)) {
        this.save.readLineIds.push(this.line.id);
      }
      this.save.lineIndex++;
      this.skipHidden();
      this.scheduleMinigame();
    }
    return this.syncPosition();
  }
  triggerHotspot(hotspotId: string) {
    const hotspot = this.node.hotspots?.find((h) => h.id === hotspotId);
    if (!hotspot) return this.syncPosition();
    const usedKey = `__hotspot_${this.node.id}_${hotspot.id}`;
    if (hotspot.once && this.save.variables[usedKey]) {
      return this.syncPosition();
    }
    if (
      hotspot.condition &&
      !evaluateCondition(hotspot.condition, this.save.variables)
    ) {
      return this.syncPosition();
    }
    if (hotspot.once) {
      this.save.variables[usedKey] = true;
    }
    if (hotspot.effects?.length) {
      this.save = applyEffects(this.save, hotspot.effects);
    }
    this.unlock();
    if (hotspot.target) {
      this.checkpoint({
        speaker: "调查",
        text: hotspot.label,
      });
      this.move(hotspot.target);
    }
    return this.syncPosition();
  }
  synthesizeClues(
    materialA: string,
    materialB: string,
  ): { ok: boolean; message: string; resultMaterialId?: string } {
    const unlocked = new Set(this.save.unlockedMaterials);
    if (!unlocked.has(materialA) || !unlocked.has(materialB)) {
      return { ok: false, message: "所选线索尚未全部解锁。" };
    }
    const pair = [materialA, materialB].sort();
    const syn = (this.project.syntheses ?? []).find((s) => {
      const targetPair = [...s.ingredients].sort();
      return targetPair[0] === pair[0] && targetPair[1] === pair[1];
    });
    if (!syn) {
      return { ok: false, message: "这两条线索无法合成新的推论。" };
    }
    if (unlocked.has(syn.resultMaterialId)) {
      return { ok: false, message: "该合成推论已解锁。" };
    }
    if (syn.effects?.length) {
      this.save = applyEffects(this.save, syn.effects);
    }
    if (!this.save.unlockedMaterials.includes(syn.resultMaterialId)) {
      this.save.unlockedMaterials = [
        ...this.save.unlockedMaterials,
        syn.resultMaterialId,
      ];
    }
    this.unlock();
    this.syncPosition();
    return {
      ok: true,
      message: `合成成功：${syn.title}`,
      resultMaterialId: syn.resultMaterialId,
    };
  }
  timeoutChoice() {
    if (this.node.timeoutTarget) {
      this.checkpoint({
        speaker: "限时抉择",
        text: "超时未作答",
      });
      this.move(this.node.timeoutTarget);
      return this.syncPosition();
    }
    const first = this.choices[0];
    if (first) {
      return this.choose(first.id);
    }
    return this.syncPosition();
  }
  private move(id: string, same = false) {
    this.pendingFeedback = null;
    this.pendingMinigame = null;
    if (!same) this.completedMinigameTokens.clear();
    this.save.sequence = null;
    this.save.terminalSequence = null;
    this.save.sequenceTokens = same ? ["enter", "exit"] : [];
    this.save.nodeId = id;
    this.save.lineIndex = same ? (this.node?.lines.length ?? 0) : 0;
    this.save.entered = same;
    this.save.completed = same;
    this.save.visitedNodes = [...new Set([...this.save.visitedNodes, id])];
    if (!same) this.enter();
    this.skipHidden();
    this.scheduleMinigame();
  }
  advance() {
    if (this.pendingMinigame) return this.syncPosition();
    if (this.pendingFeedback) return this.dismissFeedback();
    if (this.save.presentation || this.save.sequence || !this.node)
      return this.syncPosition();
    if (this.line?.input) {
      const v = this.save.variables[this.line.input.key];
      if (
        typeof v !== "string" ||
        !v.trim() ||
        v.length > this.line.input.maxLength
      )
        return this.syncPosition();
    }
    if (!this.done) {
      if (this.line && !this.save.readLineIds.includes(this.line.id))
        this.save.readLineIds.push(this.line.id);
      this.checkpoint({
        speaker: this.line?.speaker || this.node.speaker,
        text: this.line?.text,
      });
      this.save.lineIndex++;
      this.skipHidden();
      this.scheduleMinigame();
      return this.syncPosition();
    }
    if (!this.save.completed) {
      this.complete(true);
      const kind =
        this.node.presentation === "dedication"
          ? "opening"
          : this.node.presentation === "ending"
            ? "ending"
            : null;
      const token = kind === "opening" ? "opening" : `ending:${this.node.id}`;
      if (kind && !this.save.seenPresentations.includes(token)) {
        this.save.presentation = { id: kind, nodeId: this.node.id };
        return this.syncPosition();
      }
    }
    if (this.choices.length) return this.syncPosition();
    for (const r of this.node.routes ?? []) {
      if (
        !evaluateCondition(
          r.condition,
          this.save.variables,
          this.save.visitedNodes,
          this.save,
          this.observeCondition,
        )
      )
        continue;
      const target = this.findNode(r.target);
      if (
        target &&
        evaluateCondition(
          target.condition,
          this.save.variables,
          this.save.visitedNodes,
          this.save,
          this.observeCondition,
        )
      ) {
        this.checkpoint();
        this.move(r.target);
        return this.syncPosition();
      }
    }
    const next = this.node.next || this.currentEvaluation?.target;
    if (next) {
      const target = this.findNode(next);
      if (
        target &&
        evaluateCondition(
          target.condition,
          this.save.variables,
          this.save.visitedNodes,
          this.save,
          this.observeCondition,
        )
      ) {
        this.checkpoint();
        this.move(next);
      }
    }
    return this.syncPosition();
  }
  choose(id: string) {
    const c = this.choices.find((c) => c.id === id);
    if (!c) return this.syncPosition();
    if (c.feedback) {
      if (c.feedback.retryOnWrong && c.feedback.correct === false) {
        this.save = applyEffects(this.save, c.effects);
        if (c.once) this.save.usedChoices.push(c.id);
        this.pendingFeedback = {
          choiceId: c.id,
          correct: c.feedback.correct,
          message: formatStoryText(c.feedback.message, this.save.variables),
          retryOnWrong: true,
        };
        return this.syncPosition();
      }
      this.checkpoint({ speaker: "选择", text: c.label });
      this.complete();
      this.save = applyEffects(this.save, c.effects);
      if (c.once) this.save.usedChoices.push(c.id);
      this.pendingFeedback = {
        choiceId: c.id,
        correct: c.feedback.correct,
        message: formatStoryText(c.feedback.message, this.save.variables),
        retryOnWrong: false,
        target: c.target,
      };
      return this.syncPosition();
    }
    this.checkpoint({ speaker: "选择", text: c.label });
    this.complete();
    this.save = applyEffects(this.save, c.effects);
    if (c.once) this.save.usedChoices.push(c.id);
    this.move(c.target, c.target === this.save.nodeId);
    return this.syncPosition();
  }
  dismissFeedback() {
    const fb = this.pendingFeedback;
    if (!fb) return this.syncPosition();
    this.pendingFeedback = null;
    if (!fb.retryOnWrong && fb.target) {
      this.move(fb.target, fb.target === this.save.nodeId);
    }
    return this.syncPosition();
  }
  finishPresentation() {
    const p = this.save.presentation;
    if (!p) return this.syncPosition();
    this.save.seenPresentations.push(
      p.id === "opening" ? "opening" : `ending:${p.nodeId}`,
    );
    this.save.presentation = null;
    return this.syncPosition();
  }
  rollback(index = this.save.history.length - 1) {
    this.pendingFeedback = null;
    const point = this.save.history[index];
    if (!point) return this.syncPosition();
    const { id, createdAt, speaker, text, section, ...state } = point;
    this.save = {
      ...this.save,
      ...structuredClone(state),
      playerNotes: this.save.playerNotes,
      unlockedMaterials: [
        ...new Set([
          ...this.save.unlockedMaterials,
          ...state.unlockedMaterials,
        ]),
      ],
      readMaterials: [
        ...new Set([...this.save.readMaterials, ...state.readMaterials]),
      ],
      completedEndings: [
        ...new Set([...this.save.completedEndings, ...state.completedEndings]),
      ],
      seenPresentations: [
        ...new Set([
          ...this.save.seenPresentations,
          ...state.seenPresentations,
        ]),
      ],
      history: this.save.history.slice(0, index),
    };
    return this.syncPosition();
  }
  jump(nodeId: string, lineIndex = 0) {
    if (!this.project.nodes.some((n) => n.id === nodeId))
      throw new Error("节点不存在。");
    const target = this.findNode(nodeId)!;
    if (
      !evaluateCondition(
        target.condition,
        this.save.variables,
        this.save.visitedNodes,
        this.save,
        this.observeCondition,
      )
    )
      throw new Error("当前条件不允许进入此场景。");
    const revisiting = this.save.visitedNodes.includes(nodeId);
    this.checkpoint();
    this.save.presentation = null;
    this.move(nodeId, revisiting);
    this.save.lineIndex = 0;
    // Chapter review replays text, not the already-applied completion effects.
    // Normal story transitions still create a fresh visit through move().
    this.save.completed = revisiting;
    this.save.lineIndex = Math.max(
      0,
      Math.min(lineIndex, this.node?.lines.length ?? 0),
    );
    this.skipHidden();
    return this.syncPosition();
  }
  setVariable(key: string, value: Value) {
    valueSchema.parse(value);
    if (
      this.line?.input?.key === key &&
      this.project.variables?.[key] &&
      this.project.variables[key].type !== "string"
    )
      throw new Error("玩家文字输入不能覆盖非字符串变量。");
    this.save.variables[key] = structuredClone(value);
    this.unlock();
    this.skipHidden();
    return this.syncPosition();
  }
  setPlayerNotes(text: string) {
    this.save.playerNotes = text;
    return this.syncPosition();
  }
  markRead(id: string) {
    if (
      this.save.unlockedMaterials.includes(id) &&
      !this.save.readMaterials.includes(id)
    )
      this.save.readMaterials.push(id);
    return this.syncPosition();
  }
  restore(input: unknown) {
    this.pendingFeedback = null;
    this.save = importSave(input, this.project, this.save.slotId);
    this.enter();
    this.skipHidden();
    return this.syncPosition();
  }
}
