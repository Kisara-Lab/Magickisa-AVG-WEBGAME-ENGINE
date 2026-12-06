import { useEffect, useState } from "react";
import type { ParallaxLayer } from "../engine/types";

export interface ParallaxStageProps {
  layers: ParallaxLayer[] | undefined;
  resolveSrc: (src: string) => string;
}

export function ParallaxStage({ layers, resolveSrc }: ParallaxStageProps) {
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  useEffect(() => {
    if (!layers?.length) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const onMove = (e: PointerEvent) => {
      const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      const ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
      setOffset({ x: nx, y: ny });
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [layers?.length]);

  if (!layers?.length) return null;

  return (
    <div className="parallax-stage" aria-hidden="true">
      {layers.map((layer) => {
        const shiftX = -offset.x * 28 * layer.depth;
        const shiftY = -offset.y * 16 * layer.depth;
        return (
          <img
            key={layer.id}
            src={resolveSrc(layer.src)}
            alt=""
            className="parallax-layer"
            style={{
              opacity: layer.opacity ?? 1,
              transform: `translate3d(${shiftX.toFixed(1)}px, ${shiftY.toFixed(1)}px, 0) scale(1.06)`,
            }}
          />
        );
      })}
    </div>
  );
}
