import { useEffect, useMemo, useRef, useState } from "react";
import type {
  HeruErrorConfig,
  HeruLineConfig,
  MaterialEntry,
  StoryLine,
  StoryNode,
} from "../engine/types";
import {
  computeFreqMatch,
  decodeHeruSubtext,
  sampleHeruMetrics,
} from "../engine/heru";

export interface HeruOverlayProps {
  node: StoryNode | undefined;
  line: StoryLine | undefined;
  materials: MaterialEntry[];
  unlockedMaterials: string[];
  onAction: (
    action: "break" | "wrong" | "timeout",
    error: HeruErrorConfig,
  ) => void;
}

export function HeruOverlay({
  node,
  line,
  materials,
  unlockedMaterials,
  onAction,
}: HeruOverlayProps) {
  const heru: HeruLineConfig | undefined = line?.heru;
  const available = Boolean(
    node?.heruMode || heru?.enabled || heru?.subtext || heru?.error,
  );
  const [visionOn, setVisionOn] = useState<boolean>(Boolean(node?.heruMode));
  const [freq, setFreq] = useState<number>(50);
  const [presenting, setPresenting] = useState(false);
  const [feedback, setFeedback] = useState<string>("");
  const [timeLeft, setTimeLeft] = useState<number>(0);
  const [metrics, setMetrics] = useState(() => sampleHeruMetrics(heru, 0));
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const timeoutFiredRef = useRef<string | null>(null);

  // Sync vision default when entering a heruMode node
  useEffect(() => {
    if (node?.heruMode) {
      setVisionOn(true);
    }
  }, [node?.id, node?.heruMode]);

  // Reset per-line transient state
  useEffect(() => {
    setPresenting(false);
    setFeedback("");
    timeoutFiredRef.current = null;
    if (heru?.error) {
      setTimeLeft(heru.error.timeLimit ?? 6);
    } else {
      setTimeLeft(0);
    }
  }, [line?.id, heru?.error]);

  // Countdown timer when ERROR is active and not paused for evidence selection
  useEffect(() => {
    if (!visionOn || !heru?.error || presenting || timeLeft <= 0) return;
    const id = window.setInterval(() => {
      setTimeLeft((prev) => {
        const next = Math.max(0, +(prev - 0.1).toFixed(1));
        if (next === 0 && timeoutFiredRef.current !== line?.id) {
          timeoutFiredRef.current = line?.id ?? "line";
          queueMicrotask(() => onAction("timeout", heru.error!));
        }
        return next;
      });
    }, 100);
    return () => window.clearInterval(id);
  }, [visionOn, heru?.error, presenting, timeLeft, line?.id, onAction]);

  // Real-time 3-channel waveform canvas & telemetry sampling
  useEffect(() => {
    if (!visionOn) return;
    let raf = 0;
    const start = performance.now();
    const historyR: number[] = [];
    const historyN: number[] = [];
    const historyE: number[] = [];

    const draw = (now: number) => {
      const t = (now - start) / 1000;
      const sample = sampleHeruMetrics(heru, t);
      setMetrics(sample);

      historyR.push(sample.rationality);
      historyN.push(sample.noise);
      historyE.push(sample.entropy);
      if (historyR.length > 64) historyR.shift();
      if (historyN.length > 64) historyN.shift();
      if (historyE.length > 64) historyE.shift();

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);

          // Subtle grid
          ctx.strokeStyle = "rgba(0, 240, 255, 0.14)";
          ctx.lineWidth = 1;
          for (let y = 16; y < h; y += 16) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(w, y);
            ctx.stroke();
          }

          const drawSeries = (arr: number[], color: string) => {
            if (arr.length < 2) return;
            ctx.strokeStyle = color;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            for (let i = 0; i < arr.length; i++) {
              const x = (i / 63) * w;
              const y = h - (arr[i] / 100) * (h - 8) - 4;
              if (i === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.stroke();
          };
          drawSeries(historyR, "#2ef2ff");
          drawSeries(historyN, "#ffb84d");
          drawSeries(historyE, "#ff4d6d");
        }
      }
      raf = window.requestAnimationFrame(draw);
    };
    raf = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(raf);
  }, [visionOn, heru]);

  const matchRatio = useMemo(() => {
    if (heru?.targetFreq === undefined) return 1;
    return computeFreqMatch(freq, heru.targetFreq, heru.tolerance ?? 4);
  }, [freq, heru?.targetFreq, heru?.tolerance]);

  const decodedSubtext = useMemo(() => {
    if (!heru?.subtext) return "";
    return decodeHeruSubtext(
      heru.subtext,
      matchRatio,
      (line?.id.length ?? 1) + 7,
    );
  }, [heru?.subtext, matchRatio, line?.id]);

  const unlockedList = useMemo(
    () => materials.filter((m) => unlockedMaterials.includes(m.id)),
    [materials, unlockedMaterials],
  );

  if (!available) return null;

  const handleInterceptClick = () => {
    if (!heru?.error) return;
    if (!heru.error.evidenceId) {
      onAction("break", heru.error);
      return;
    }
    setFeedback("");
    setPresenting(true);
  };

  const handlePresentMaterial = (materialId: string) => {
    if (!heru?.error) return;
    if (materialId === heru.error.evidenceId) {
      setPresenting(false);
      onAction("break", heru.error);
    } else {
      setFeedback("该线索无法指证此异常，请重新比对或继续。");
      onAction("wrong", heru.error);
    }
  };

  return (
    <div
      className={`heru-root ${visionOn ? "is-active" : ""} ${heru?.error ? "has-error" : ""}`}
      aria-label="H.E.R.U. 探测器"
    >
      {visionOn && <div className="heru-scanline-layer" aria-hidden="true" />}

      <div className="heru-top-bar">
        <button
          type="button"
          className={`heru-toggle-btn ${visionOn ? "is-on" : ""}`}
          onClick={() => setVisionOn((v) => !v)}
          aria-pressed={visionOn}
        >
          <span className="heru-dot" />
          H.E.R.U. 视界 {visionOn ? "ON" : "OFF"}
          {!visionOn && heru?.error && (
            <span className="heru-alert-badge">异常波动</span>
          )}
        </button>
      </div>

      {visionOn && (
        <>
          <aside className="heru-telemetry-panel" aria-label="心智算法波形">
            <div className="heru-telemetry-head">
              <span>H.E.R.U. OUTPUT</span>
              <span className="heru-freq-tag">{freq.toFixed(1)} MHz</span>
            </div>
            <canvas
              ref={canvasRef}
              width={210}
              height={76}
              className="heru-wave-canvas"
            />
            <div className="heru-metrics-grid">
              <div className="heru-metric is-rat">
                <span>理性值</span>
                <strong>{metrics.rationality}%</strong>
              </div>
              <div className="heru-metric is-noise">
                <span>噪点</span>
                <strong>{metrics.noise}%</strong>
              </div>
              <div className="heru-metric is-entropy">
                <span>熵值</span>
                <strong>{metrics.entropy}%</strong>
              </div>
            </div>
          </aside>

          {(heru?.subtext || heru?.error) && (
            <div className="heru-console" role="region" aria-label="HERU 解包控制台">
              {heru?.subtext && (
                <div className="heru-tuner-row">
                  <label className="heru-tuner-label" htmlFor="heru-freq-slider">
                    调频监听
                    <span>{freq.toFixed(1)} MHz</span>
                  </label>
                  <input
                    id="heru-freq-slider"
                    type="range"
                    min={0}
                    max={100}
                    step={0.5}
                    value={freq}
                    onChange={(e) => setFreq(Number(e.target.value))}
                    className="heru-freq-slider"
                  />
                  <div className="heru-resonance-bar" title="信号共振度">
                    <div
                      className="heru-resonance-fill"
                      style={{ width: `${Math.round(matchRatio * 100)}%` }}
                    />
                  </div>
                </div>
              )}

              {heru?.subtext && (
                <p
                  className={`heru-subtext ${matchRatio >= 0.96 ? "is-clear" : ""}`}
                >
                  <span className="heru-subtext-tag">
                    {matchRatio >= 0.96 ? "DECODED" : "HEX-STREAM"}
                  </span>
                  {decodedSubtext}
                </p>
              )}

              {heru?.error && (
                <div className="heru-error-row">
                  <button
                    type="button"
                    className="heru-error-btn"
                    onClick={handleInterceptClick}
                  >
                    ERROR: {heru.error.keyword} · 点击截断
                  </button>
                  <div className="heru-timer-wrap">
                    <div
                      className="heru-timer-fill"
                      style={{
                        width: `${Math.max(
                          0,
                          Math.min(
                            100,
                            (timeLeft / (heru.error.timeLimit ?? 6)) * 100,
                          ),
                        )}%`,
                      }}
                    />
                    <span>{timeLeft.toFixed(1)}s</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {presenting && heru?.error && (
            <div
              className="heru-evidence-backdrop"
              role="dialog"
              aria-modal="true"
              aria-label="选择举证线索"
            >
              <div className="heru-evidence-modal">
                <header>
                  <strong>异常截断：{heru.error.keyword}</strong>
                  <button
                    type="button"
                    onClick={() => setPresenting(false)}
                  >
                    返回监听
                  </button>
                </header>
                <p>从已搜集的线索中选择矛盾证据进行「举证击破」：</p>
                {feedback && <p className="heru-evidence-feedback">{feedback}</p>}
                <div className="heru-evidence-list">
                  {unlockedList.map((mat) => (
                    <button
                      key={mat.id}
                      type="button"
                      className="heru-evidence-item"
                      onClick={() => handlePresentMaterial(mat.id)}
                    >
                      <span className="heru-evidence-cat">{mat.category}</span>
                      <strong>{mat.title}</strong>
                      <small>{mat.body.slice(0, 64)}</small>
                    </button>
                  ))}
                  {!unlockedList.length && (
                    <p className="heru-evidence-empty">
                      当前尚未搜集到任何可用线索。
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
