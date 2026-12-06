import { evaluateCondition } from "../engine/condition";
import type { SaveState, SceneHotspot } from "../engine/types";

export interface HotspotLayerProps {
  nodeId: string;
  hotspots: SceneHotspot[] | undefined;
  save: SaveState;
  onTrigger: (hotspotId: string) => void;
}

export function HotspotLayer({
  nodeId,
  hotspots,
  save,
  onTrigger,
}: HotspotLayerProps) {
  if (!hotspots?.length) return null;

  const visible = hotspots.filter((h) => {
    const usedKey = `__hotspot_${nodeId}_${h.id}`;
    if (h.once && save.variables[usedKey]) return false;
    if (h.condition && !evaluateCondition(h.condition, save.variables)) return false;
    return true;
  });

  if (!visible.length) return null;

  return (
    <div className="hotspot-layer" role="region" aria-label="场景交互热点">
      {visible.map((h) => (
        <button
          key={h.id}
          type="button"
          className="hotspot-btn"
          style={{
            left: `${h.x}%`,
            top: `${h.y}%`,
            width: `${h.width}%`,
            height: `${h.height}%`,
          }}
          onClick={() => onTrigger(h.id)}
        >
          <span className="hotspot-label">{h.label}</span>
        </button>
      ))}
    </div>
  );
}
