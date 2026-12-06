import { useMemo } from "react";
import { analyzeGraph } from "../engine/graph";
import type { SaveState, StoryProject } from "../engine/types";

export interface PlayerFlowchartProps {
  project: StoryProject;
  save: SaveState;
  onJump: (nodeId: string) => void;
}

export function PlayerFlowchart({
  project,
  save,
  onJump,
}: PlayerFlowchartProps) {
  const visited = useMemo(
    () => new Set(save.visitedNodes),
    [save.visitedNodes],
  );
  const endings = useMemo(
    () => new Set(save.completedEndings),
    [save.completedEndings],
  );
  const graph = useMemo(() => analyzeGraph(project), [project]);

  const chapters = useMemo(() => {
    const map = new Map<string, typeof project.nodes>();
    for (const n of project.nodes) {
      if (n.presentation) continue;
      const ch = n.chapter?.trim() || "主线流程";
      const list = map.get(ch) ?? [];
      list.push(n);
      map.set(ch, list);
    }
    return [...map.entries()];
  }, [project.nodes]);

  const exploredCount = project.nodes.filter(
    (n) => !n.presentation && visited.has(n.id),
  ).length;
  const totalCount = project.nodes.filter((n) => !n.presentation).length;

  return (
    <div className="player-flowchart">
      <p className="player-flowchart-summary">
        已探索节点：{exploredCount} / {totalCount} · 点击已探索节点可回溯跳转
      </p>
      {chapters.map(([chapterName, nodes]) => (
        <section key={chapterName} className="player-flowchart-chapter">
          <h4>{chapterName}</h4>
          <div className="player-flowchart-nodes">
            {nodes.map((n) => {
              const isVisited = visited.has(n.id);
              const isCurrent = save.nodeId === n.id;
              const outgoing = graph.outgoing.get(n.id) ?? [];
              const endingUnlocked = n.ending && endings.has(n.ending);
              return (
                <button
                  key={n.id}
                  type="button"
                  disabled={!isVisited}
                  className={`player-flow-node ${isVisited ? "is-visited" : "is-locked"} ${isCurrent ? "is-current" : ""} ${n.ending ? "is-ending" : ""}`}
                  onClick={() => onJump(n.id)}
                >
                  <div className="player-flow-node-head">
                    <strong>{isVisited ? n.title : "???（未探索）"}</strong>
                    {isCurrent && <span className="player-flow-badge">当前</span>}
                    {n.ending && (
                      <span className="player-flow-badge is-end">
                        {endingUnlocked ? `结局: ${n.ending}` : "未解锁结局"}
                      </span>
                    )}
                  </div>
                  {isVisited && outgoing.length > 0 && (
                    <small className="player-flow-edges">
                      分支：{outgoing.map((e) => e.label || e.to).join(" / ")}
                    </small>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
