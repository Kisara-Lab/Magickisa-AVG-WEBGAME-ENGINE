import { useEffect, useRef, useState } from "react";
import { minigameRegistry, type MinigameComponentProps } from "../minigame";

export function SpaceShooterMinigame({
  definition,
  config,
  onProgress,
  onFinish,
}: MinigameComponentProps) {
  const targetScore = Math.max(10, Number(config.targetScore ?? 100) || 100);
  const duration = Math.max(5, Number(config.duration ?? 30) || 30);
  const initialLives = Math.max(1, Number(config.lives ?? 3) || 3);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hud, setHud] = useState({
    score: 0,
    lives: initialLives,
    timeLeft: duration,
  });
  const finishedRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const W = 420;
    const H = 520;
    let playerX = W / 2;
    let playerY = H - 56;
    let score = 0;
    let lives = initialLives;
    let elapsed = 0;
    let fireCooldown = 0;
    let spawnCooldown = 0;
    const keys = new Set<string>();
    const bullets: { x: number; y: number }[] = [];
    const enemies: { x: number; y: number; speed: number; r: number }[] = [];

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " "].includes(e.key)
      ) {
        e.preventDefault();
      }
      keys.add(e.key.toLowerCase());
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.key.toLowerCase());
    };
    const onPointerMove = (e: PointerEvent) => {
      if (e.buttons === 0 && e.pointerType === "mouse") return;
      const rect = canvas.getBoundingClientRect();
      playerX = Math.max(
        20,
        Math.min(W - 20, ((e.clientX - rect.left) / rect.width) * W),
      );
      playerY = Math.max(
        40,
        Math.min(H - 20, ((e.clientY - rect.top) / rect.height) * H),
      );
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerdown", onPointerMove);

    let last = performance.now();
    let rafId = 0;
    let hudTick = 0;

    const finish = (outcome: "win" | "lose") => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      cancelAnimationFrame(rafId);
      onFinish({ outcome, score });
    };

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      elapsed += dt;

      const speed = 260;
      if (keys.has("arrowleft") || keys.has("a")) playerX -= speed * dt;
      if (keys.has("arrowright") || keys.has("d")) playerX += speed * dt;
      if (keys.has("arrowup") || keys.has("w")) playerY -= speed * dt;
      if (keys.has("arrowdown") || keys.has("s")) playerY += speed * dt;
      playerX = Math.max(20, Math.min(W - 20, playerX));
      playerY = Math.max(40, Math.min(H - 20, playerY));

      fireCooldown -= dt;
      if (fireCooldown <= 0) {
        bullets.push({ x: playerX, y: playerY - 18 });
        fireCooldown = 0.16;
      }

      spawnCooldown -= dt;
      if (spawnCooldown <= 0) {
        enemies.push({
          x: 24 + Math.random() * (W - 48),
          y: -20,
          speed: 95 + Math.random() * 90,
          r: 14,
        });
        spawnCooldown = 0.55;
      }

      for (let i = bullets.length - 1; i >= 0; i--) {
        bullets[i].y -= 420 * dt;
        if (bullets[i].y < -10) bullets.splice(i, 1);
      }

      for (let i = enemies.length - 1; i >= 0; i--) {
        const en = enemies[i];
        en.y += en.speed * dt;
        let hit = false;
        for (let b = bullets.length - 1; b >= 0; b--) {
          const dx = bullets[b].x - en.x;
          const dy = bullets[b].y - en.y;
          if (dx * dx + dy * dy < (en.r + 6) * (en.r + 6)) {
            bullets.splice(b, 1);
            enemies.splice(i, 1);
            score += 10;
            hit = true;
            break;
          }
        }
        if (hit) continue;

        const pdx = playerX - en.x;
        const pdy = playerY - en.y;
        if (pdx * pdx + pdy * pdy < (en.r + 14) * (en.r + 14)) {
          enemies.splice(i, 1);
          lives -= 1;
          continue;
        }
        if (en.y > H + 20) enemies.splice(i, 1);
      }

      // Draw
      ctx.fillStyle = "#0b101b";
      ctx.fillRect(0, 0, W, H);

      // Player ship
      ctx.fillStyle = "#f3c86e";
      ctx.beginPath();
      ctx.moveTo(playerX, playerY - 16);
      ctx.lineTo(playerX - 13, playerY + 14);
      ctx.lineTo(playerX + 13, playerY + 14);
      ctx.closePath();
      ctx.fill();

      // Bullets
      ctx.fillStyle = "#7ee2a8";
      for (const b of bullets) {
        ctx.fillRect(b.x - 2, b.y - 8, 4, 12);
      }

      // Enemies
      ctx.fillStyle = "#ff7b7b";
      for (const en of enemies) {
        ctx.beginPath();
        ctx.arc(en.x, en.y, en.r, 0, Math.PI * 2);
        ctx.fill();
      }

      const timeLeft = Math.max(0, Math.ceil(duration - elapsed));
      hudTick += dt;
      if (hudTick >= 0.15) {
        hudTick = 0;
        setHud({ score, lives, timeLeft });
        onProgress?.({ score });
      }

      if (lives <= 0) {
        finish("lose");
        return;
      }
      if (score >= targetScore || elapsed >= duration) {
        finish("win");
        return;
      }
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerdown", onPointerMove);
    };
  }, [targetScore, duration, initialLives, onFinish, onProgress]);

  return (
    <div className="minigame-shooter">
      <div className="minigame-shooter-hud">
        <span>
          {definition.title} · 目标 {targetScore} 分
        </span>
        <span>得分：{hud.score}</span>
        <span>生命：{hud.lives}</span>
        <span>剩余：{hud.timeLeft}s</span>
      </div>
      <canvas
        ref={canvasRef}
        width={420}
        height={520}
        className="minigame-shooter-canvas"
      />
      <p className="minigame-shooter-hint">
        使用方向键 / WASD 或鼠标/触屏拖拽移动战机（自动射击）
      </p>
    </div>
  );
}

minigameRegistry.set("space-shooter", SpaceShooterMinigame);
