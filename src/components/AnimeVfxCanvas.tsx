import React, { useEffect, useRef } from 'react';
import type { PixelZapTarget, ResolvedFlashSkill } from './GrokBotZapOverlay';

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  decay: number;
  color: string;
  isShard: boolean;
  rot: number;
  vrot: number;
}

interface ShockRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  color: string;
  lineWidth: number;
  elliptical?: boolean;
}

interface SpeedLine {
  angle: number;
  innerR: number;
  length: number;
  speed: number;
  width: number;
  alpha: number;
  color: string;
}

interface ActiveStrike {
  skill: ResolvedFlashSkill;
  botX: number;
  botY: number;
  targets: PixelZapTarget[];
  startTime: number;
  durationMs: number;
  color: string;
  secondaryColor: string;
}

interface AnimeVfxCanvasProps {
  strikeId: string | null;
  active: boolean;
  skill: ResolvedFlashSkill;
  botX: number;
  botY: number;
  targets: PixelZapTarget[];
  width: number;
  height: number;
  isCloseAll: boolean;
}

const SKILL_PALETTE: Record<
  ResolvedFlashSkill,
  { primary: string; secondary: string; flash: string }
> = {
  kirin: { primary: '#38BDF8', secondary: '#E0F2FE', flash: 'rgba(125, 211, 252, 0.55)' },
  zenitsu: { primary: '#FACC15', secondary: '#FEF08A', flash: 'rgba(250, 204, 21, 0.55)' },
  godspeed: { primary: '#22D3EE', secondary: '#CFFAFE', flash: 'rgba(103, 232, 249, 0.50)' },
  elthor: { primary: '#60A5FA', secondary: '#FACC15', flash: 'rgba(147, 197, 253, 0.65)' },
  railgun: { primary: '#F97316', secondary: '#FDE047', flash: 'rgba(251, 146, 60, 0.58)' },
};

/**
 * Recursive Midpoint Displacement Fractal Lightning Generator
 * Creates organic, jagged, branching anime lightning bolts.
 */
function generateFractalBolt(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  displace: number,
  depth = 5
): Array<{ x: number; y: number }> {
  let pts: Array<{ x: number; y: number }> = [
    { x: x1, y: y1 },
    { x: x2, y: y2 },
  ];
  let currDisp = displace;

  for (let d = 0; d < depth; d++) {
    const next: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const offset = (Math.random() - 0.5) * 2 * currDisp;
      next.push(a, { x: mx + nx * offset, y: my + ny * offset });
    }
    next.push(pts[pts.length - 1]);
    pts = next;
    currDisp *= 0.55;
  }
  return pts;
}

function drawFractalBolt(
  ctx: CanvasRenderingContext2D,
  pts: Array<{ x: number; y: number }>,
  color: string,
  coreWidth: number,
  auraWidth: number,
  alpha: number
) {
  if (pts.length < 2 || alpha <= 0.01) return;

  const trace = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
  };

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Wide outer bloom aura
  ctx.globalAlpha = alpha * 0.45;
  ctx.strokeStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 28;
  ctx.lineWidth = auraWidth;
  trace();
  ctx.stroke();

  // Mid electric glow
  ctx.globalAlpha = alpha * 0.85;
  ctx.shadowBlur = 14;
  ctx.lineWidth = auraWidth * 0.48;
  trace();
  ctx.stroke();

  // Blinding white-hot core
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = '#FFFFFF';
  ctx.shadowColor = '#FFFFFF';
  ctx.shadowBlur = 8;
  ctx.lineWidth = coreWidth;
  trace();
  ctx.stroke();
  ctx.restore();
}

export const AnimeVfxCanvas: React.FC<AnimeVfxCanvasProps> = ({
  strikeId,
  active,
  skill,
  botX,
  botY,
  targets,
  width,
  height,
  isCloseAll,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strikesRef = useRef<ActiveStrike[]>([]);
  const sparksRef = useRef<Spark[]>([]);
  const ringsRef = useRef<ShockRing[]>([]);
  const speedLinesRef = useRef<SpeedLine[]>([]);
  const flashRef = useRef<{ alpha: number; color: string }>({ alpha: 0, color: '#ffffff' });
  const rafRef = useRef<number | null>(null);
  const lastStrikeIdRef = useRef<string | null>(null);

  // Hard cleanup guarantee: when skill phase returns to idle (active === false),
  // purge all remaining strikes/flash/particles so nothing can EVER remain stuck on chart
  useEffect(() => {
    if (!active) {
      strikesRef.current = [];
      sparksRef.current = [];
      ringsRef.current = [];
      speedLinesRef.current = [];
      flashRef.current = { alpha: 0, color: '#ffffff' };
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        ctx.clearRect(0, 0, width, height);
      }
    }
  }, [active, width, height]);

  const latestPropsRef = useRef({ skill, botX, botY, targets, isCloseAll });
  latestPropsRef.current = { skill, botX, botY, targets, isCloseAll };

  // Trigger a massive x5-x7 Sakuga VFX burst ONCE per unique strikeId
  useEffect(() => {
    if (!strikeId || strikeId === lastStrikeIdRef.current) return;
    const {
      skill: curSkill,
      botX: curBotX,
      botY: curBotY,
      targets: curTargets,
      isCloseAll: curCloseAll,
    } = latestPropsRef.current;

    if (curTargets.length === 0) return;
    lastStrikeIdRef.current = strikeId;

    const pal = SKILL_PALETTE[curSkill];
    const now = performance.now();

    // Keep at most 2 overlapping strikes during rapid gift stacking so canvas stays crisp & fast
    if (strikesRef.current.length >= 2) {
      strikesRef.current.shift();
    }
    strikesRef.current.push({
      skill: curSkill,
      botX: curBotX,
      botY: curBotY,
      targets: [...curTargets],
      startTime: now,
      durationMs: curSkill === 'kirin' || curSkill === 'elthor' ? 1050 : 920,
      color: pal.primary,
      secondaryColor: pal.secondary,
    });

    // Screen flash bloom
    flashRef.current = { alpha: 0.68, color: pal.flash };

    // Cap total sparks to avoid particle pileup during rapid gift stacks
    if (sparksRef.current.length > 180) {
      sparksRef.current.splice(0, sparksRef.current.length - 120);
    }

    // Spawn 80+ physics sparks & Yutapon energy shards per target
    const perTargetSparks = Math.min(95, Math.floor((curCloseAll ? 120 : 90) / curTargets.length));
    for (const pt of curTargets) {
      for (let i = 0; i < perTargetSparks; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 3 + Math.random() * 14;
        const isShard = Math.random() < 0.28;
        sparksRef.current.push({
          x: pt.x + (Math.random() - 0.5) * 14,
          y: pt.y + (Math.random() - 0.5) * 14,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - (curSkill === 'elthor' || curSkill === 'kirin' ? 3.5 : 0),
          size: isShard ? 3.5 + Math.random() * 5.5 : 1.5 + Math.random() * 3.2,
          alpha: 1,
          decay: 0.032 + Math.random() * 0.028,
          color: Math.random() < 0.35 ? '#FFFFFF' : Math.random() < 0.65 ? pal.primary : pal.secondary,
          isShard,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.35,
        });
      }

      // Multi-layered shockwave rings
      for (let r = 0; r < 3; r++) {
        ringsRef.current.push({
          x: pt.x,
          y: pt.y,
          radius: 8 + r * 10,
          maxRadius: (curSkill === 'elthor' || curSkill === 'kirin' ? 155 : 120) + r * 35,
          alpha: 0.95 - r * 0.15,
          color: r === 1 ? '#FFFFFF' : pal.primary,
          lineWidth: 5 - r * 1.2,
          elliptical: curSkill === 'elthor' || curSkill === 'kirin',
        });
      }
    }

    // Spawn 65 radial anime speed lines centered on primary target
    speedLinesRef.current = [];
    for (let i = 0; i < 65; i++) {
      speedLinesRef.current.push({
        angle: (Math.PI * 2 * i) / 65 + (Math.random() - 0.5) * 0.08,
        innerR: 28 + Math.random() * 55,
        length: 90 + Math.random() * 200,
        speed: 14 + Math.random() * 18,
        width: Math.random() < 0.25 ? 3 : 1.3,
        alpha: 0.85,
        color: Math.random() < 0.4 ? '#FFFFFF' : pal.primary,
      });
    }

    // Extra bot-launch burst sparks
    for (let i = 0; i < 28; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 2 + Math.random() * 9;
      sparksRef.current.push({
        x: curBotX,
        y: curBotY,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 1.5 + Math.random() * 2.5,
        alpha: 1,
        decay: 0.025 + Math.random() * 0.03,
        color: Math.random() < 0.5 ? '#FFFFFF' : pal.primary,
        isShard: false,
        rot: 0,
        vrot: 0,
      });
    }
  }, [strikeId]);

  // 60fps Canvas Render Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.max(1, Math.floor(width * dpr));
    canvas.height = Math.max(1, Math.floor(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const render = (now: number) => {
      try {
        ctx.clearRect(0, 0, width, height);

      const hasWork =
        strikesRef.current.length > 0 ||
        sparksRef.current.length > 0 ||
        ringsRef.current.length > 0 ||
        speedLinesRef.current.length > 0 ||
        flashRef.current.alpha > 0.01;

      if (hasWork) {
        // 1. Environmental Flash Bloom
        if (flashRef.current.alpha > 0.01) {
          ctx.save();
          ctx.globalAlpha = flashRef.current.alpha;
          ctx.fillStyle = flashRef.current.color;
          ctx.fillRect(0, 0, width, height);
          ctx.restore();
          flashRef.current.alpha *= 0.82;
          if (flashRef.current.alpha <= 0.015) {
            flashRef.current.alpha = 0;
          }
        }

        // 2. Radial Anime Speed Lines (decay even after strike finishes!)
        if (speedLinesRef.current.length > 0) {
          const focal =
            strikesRef.current[strikesRef.current.length - 1]?.targets[0] ?? {
              x: width * 0.72,
              y: height * 0.5,
            };
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          for (let i = speedLinesRef.current.length - 1; i >= 0; i--) {
            const sl = speedLinesRef.current[i];
            sl.innerR += sl.speed;
            sl.alpha -= 0.055;
            if (sl.alpha <= 0) {
              speedLinesRef.current.splice(i, 1);
              continue;
            }
            const x1 = focal.x + Math.cos(sl.angle) * sl.innerR;
            const y1 = focal.y + Math.sin(sl.angle) * sl.innerR;
            const x2 = focal.x + Math.cos(sl.angle) * (sl.innerR + sl.length);
            const y2 = focal.y + Math.sin(sl.angle) * (sl.innerR + sl.length);
            ctx.globalAlpha = sl.alpha;
            ctx.strokeStyle = sl.color;
            ctx.lineWidth = sl.width;
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
          }
          ctx.restore();
        }

        // 3. Render Active x5-x7 Anime Skill Techniques
        for (let i = strikesRef.current.length - 1; i >= 0; i--) {
          const st = strikesRef.current[i];
          const progress = (now - st.startTime) / st.durationMs;
          if (progress >= 1) {
            strikesRef.current.splice(i, 1);
            continue;
          }

          // Envelope: explosive attack, crackling sustain, crisp fade
          const alpha =
            progress < 0.12
              ? progress / 0.12
              : progress < 0.65
                ? 0.85 + Math.random() * 0.15
                : Math.max(0, 1 - (progress - 0.65) / 0.35);

          for (const pt of st.targets) {
            // === SKILL 1: KIRIN (Sasuke) — Thunderclouds + Giant Roaring Lightning Dragon ===
            if (st.skill === 'kirin') {
              // Dark storm ceiling + sky web lightning
              ctx.save();
              const skyGrad = ctx.createLinearGradient(0, 0, 0, height * 0.32);
              skyGrad.addColorStop(0, `rgba(2, 10, 28, ${alpha * 0.88})`);
              skyGrad.addColorStop(1, 'rgba(2, 10, 28, 0)');
              ctx.fillStyle = skyGrad;
              ctx.fillRect(0, 0, width, height * 0.32);
              ctx.restore();

              // 3 sky-web bolts across storm clouds
              for (let s = 0; s < 3; s++) {
                const web = generateFractalBolt(
                  Math.random() * width,
                  6,
                  pt.x + (Math.random() - 0.5) * 90,
                  32,
                  18,
                  4
                );
                drawFractalBolt(ctx, web, '#38BDF8', 1.8, 7, alpha * 0.75);
              }

              // Colossal Dragon Body descending from sky
              const mainDragon = generateFractalBolt(pt.x - 16, 0, pt.x, pt.y, 44, 5);
              drawFractalBolt(ctx, mainDragon, '#38BDF8', 10, 34, alpha);
              const subDragon1 = generateFractalBolt(pt.x + 28, 0, pt.x, pt.y, 38, 5);
              drawFractalBolt(ctx, subDragon1, '#7DD3FC', 4.5, 18, alpha * 0.85);
              const subDragon2 = generateFractalBolt(st.botX, st.botY, pt.x - 10, 24, 24, 4);
              drawFractalBolt(ctx, subDragon2, '#38BDF8', 2.5, 10, alpha * 0.7);

              // Glowing Stylized Dragon Head Jaws & Horns right above impact
              ctx.save();
              ctx.globalCompositeOperation = 'lighter';
              ctx.globalAlpha = alpha;
              ctx.translate(pt.x, pt.y - 12);
              ctx.fillStyle = '#E0F2FE';
              ctx.shadowColor = '#38BDF8';
              ctx.shadowBlur = 30;
              ctx.beginPath();
              ctx.moveTo(0, 20);
              ctx.lineTo(-28, -28);
              ctx.lineTo(-10, -14);
              ctx.lineTo(-20, -44);
              ctx.lineTo(0, -18);
              ctx.lineTo(20, -44);
              ctx.lineTo(10, -14);
              ctx.lineTo(28, -28);
              ctx.closePath();
              ctx.fill();
              ctx.restore();
            }

            // === SKILL 2: ZENITSU — Tích Lịch Nhất Thiểm (Ufotable Golden Thunder Slash) ===
            else if (st.skill === 'zenitsu') {
              // Massive full-width golden plasma crescent blade slash
              const dx = pt.x - st.botX;
              const dy = pt.y - st.botY;
              const extX1 = st.botX - dx * 0.55;
              const extY1 = st.botY - dy * 0.55;
              const extX2 = pt.x + dx * 0.95;
              const extY2 = pt.y + dy * 0.95;
              const ctrlX = (st.botX + pt.x) * 0.5;
              const ctrlY = Math.min(st.botY, pt.y) - 48;

              ctx.save();
              ctx.globalCompositeOperation = 'lighter';
              ctx.lineCap = 'round';

              // Huge golden blade aura
              ctx.globalAlpha = alpha * 0.55;
              ctx.strokeStyle = '#FACC15';
              ctx.shadowColor = '#FACC15';
              ctx.shadowBlur = 38;
              ctx.lineWidth = 34;
              ctx.beginPath();
              ctx.moveTo(extX1, extY1);
              ctx.quadraticCurveTo(ctrlX, ctrlY, extX2, extY2);
              ctx.stroke();

              // Razor white-hot blade core
              ctx.globalAlpha = alpha;
              ctx.strokeStyle = '#FFFFFF';
              ctx.shadowColor = '#FEF08A';
              ctx.shadowBlur = 16;
              ctx.lineWidth = 8.5;
              ctx.beginPath();
              ctx.moveTo(extX1, extY1);
              ctx.quadraticCurveTo(ctrlX, ctrlY, extX2, extY2);
              ctx.stroke();
              ctx.restore();

              // 4 coiling golden fractal thunder snakes wrapping the slash
              for (let k = 0; k < 4; k++) {
                const snake = generateFractalBolt(
                  st.botX - 20,
                  st.botY + (k - 1.5) * 16,
                  pt.x + 24,
                  pt.y + (k - 1.5) * 12,
                  36,
                  5
                );
                drawFractalBolt(ctx, snake, '#FACC15', 3.2, 14, alpha * 0.9);
              }
            }

            // === SKILL 3: GODSPEED · KANMURU (Killua) — Hyper-Speed Icy Cocoon + 7 Fractal Arcs ===
            else if (st.skill === 'godspeed') {
              // 4 electric afterimage ghosts streaking from bot to target
              ctx.save();
              ctx.globalCompositeOperation = 'lighter';
              for (let g = 1; g <= 4; g++) {
                const t = g / 5;
                const gx = st.botX + (pt.x - st.botX) * t;
                const gy = st.botY + (pt.y - st.botY) * t;
                ctx.globalAlpha = alpha * (0.18 + t * 0.25);
                ctx.strokeStyle = '#67E8F9';
                ctx.shadowColor = '#22D3EE';
                ctx.shadowBlur = 16;
                ctx.lineWidth = 2.5;
                ctx.beginPath();
                ctx.arc(gx, gy, 16 - g * 1.5, 0, Math.PI * 2);
                ctx.stroke();
              }
              ctx.restore();

              // 6 simultaneous razor-sharp icy cyan/white fractal lightning arcs
              for (let k = 0; k < 6; k++) {
                const arc = generateFractalBolt(
                  st.botX + (Math.random() - 0.5) * 26,
                  st.botY + (Math.random() - 0.5) * 26,
                  pt.x + (Math.random() - 0.5) * 10,
                  pt.y + (Math.random() - 0.5) * 10,
                  42,
                  5
                );
                drawFractalBolt(
                  ctx,
                  arc,
                  k % 2 === 0 ? '#22D3EE' : '#A5F3FC',
                  k === 0 ? 5.5 : 2.2,
                  k === 0 ? 22 : 10,
                  alpha
                );
              }
            }

            // === SKILL 4: EL THOR (Enel) — Colossal Sky-to-Ground Divine Judgment Pillar ===
            else if (st.skill === 'elthor') {
              const pillarW = (62 + Math.sin(progress * 24) * 10) * (1 - progress * 0.35);

              ctx.save();
              ctx.globalCompositeOperation = 'lighter';

              // Outer sky judgment pillar
              const pGrad = ctx.createLinearGradient(pt.x - pillarW, 0, pt.x + pillarW, 0);
              pGrad.addColorStop(0, 'rgba(56, 189, 248, 0)');
              pGrad.addColorStop(0.25, `rgba(56, 189, 248, ${alpha * 0.65})`);
              pGrad.addColorStop(0.5, `rgba(255, 255, 255, ${alpha})`);
              pGrad.addColorStop(0.75, `rgba(56, 189, 248, ${alpha * 0.65})`);
              pGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
              ctx.fillStyle = pGrad;
              ctx.fillRect(pt.x - pillarW, 0, pillarW * 2, pt.y + 18);

              // Blinding white inner core column
              ctx.globalAlpha = alpha;
              ctx.fillStyle = '#FFFFFF';
              ctx.shadowColor = '#60A5FA';
              ctx.shadowBlur = 35;
              ctx.fillRect(pt.x - pillarW * 0.22, 0, pillarW * 0.44, pt.y + 10);
              ctx.restore();

              // 4 fractal bolts spiraling down the pillar
              for (let k = 0; k < 4; k++) {
                const colBolt = generateFractalBolt(
                  pt.x + (Math.random() - 0.5) * 44,
                  0,
                  pt.x + (Math.random() - 0.5) * 24,
                  pt.y + 8,
                  32,
                  5
                );
                drawFractalBolt(ctx, colBolt, k % 2 === 0 ? '#60A5FA' : '#FACC15', 3.5, 16, alpha);
              }
            }

            // === SKILL 5: RAILGUN (Misaka Mikoto) — Mach-7 Straight Orange EM Plasma Cannon ===
            else if (st.skill === 'railgun') {
              const angle = Math.atan2(pt.y - st.botY, pt.x - st.botX);
              const farX = st.botX + Math.cos(angle) * (width * 1.4);
              const farY = st.botY + Math.sin(angle) * (width * 1.4);

              ctx.save();
              ctx.globalCompositeOperation = 'lighter';
              ctx.lineCap = 'round';

              // Massive outer orange EM plasma sheath
              ctx.globalAlpha = alpha * 0.55;
              ctx.strokeStyle = '#F97316';
              ctx.shadowColor = '#F97316';
              ctx.shadowBlur = 40;
              ctx.lineWidth = 42 * (1 - progress * 0.35);
              ctx.beginPath();
              ctx.moveTo(st.botX, st.botY);
              ctx.lineTo(farX, farY);
              ctx.stroke();

              // Golden-amber inner beam
              ctx.globalAlpha = alpha * 0.88;
              ctx.strokeStyle = '#FACC15';
              ctx.shadowColor = '#FACC15';
              ctx.shadowBlur = 22;
              ctx.lineWidth = 18 * (1 - progress * 0.35);
              ctx.beginPath();
              ctx.moveTo(st.botX, st.botY);
              ctx.lineTo(farX, farY);
              ctx.stroke();

              // Blinding white Mach-7 laser core
              ctx.globalAlpha = alpha;
              ctx.strokeStyle = '#FFFFFF';
              ctx.shadowColor = '#FFFFFF';
              ctx.shadowBlur = 12;
              ctx.lineWidth = 7 * (1 - progress * 0.3);
              ctx.beginPath();
              ctx.moveTo(st.botX, st.botY);
              ctx.lineTo(farX, farY);
              ctx.stroke();

              // Electromagnetic shock rings along the beam
              for (let r = 1; r <= 4; r++) {
                const dist = r * 42 + progress * 60;
                const rx = st.botX + Math.cos(angle) * dist;
                const ry = st.botY + Math.sin(angle) * dist;
                ctx.save();
                ctx.translate(rx, ry);
                ctx.rotate(angle);
                ctx.globalAlpha = alpha * 0.7;
                ctx.strokeStyle = '#FDBA74';
                ctx.lineWidth = 2.5;
                ctx.beginPath();
                ctx.ellipse(0, 0, 7, 22 + r * 3, 0, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();
              }
              ctx.restore();

              // 3 helical EM lightning arcs coiling around the beam
              for (let k = 0; k < 3; k++) {
                const emArc = generateFractalBolt(st.botX, st.botY, pt.x + 40, pt.y, 28, 5);
                drawFractalBolt(ctx, emArc, '#FB923C', 2.5, 12, alpha * 0.9);
              }
            }

            // Blinding Impact Core Flare at exact price level (pt.x, pt.y)
            if (alpha > 0.02) {
              ctx.save();
              ctx.globalCompositeOperation = 'lighter';
              const flareR = Math.max(4, (42 + Math.random() * 14) * alpha);
              const flareGrad = ctx.createRadialGradient(pt.x, pt.y, 1, pt.x, pt.y, flareR);
              flareGrad.addColorStop(0, '#FFFFFF');
              flareGrad.addColorStop(0.35, st.color);
              flareGrad.addColorStop(1, 'rgba(0,0,0,0)');
              ctx.fillStyle = flareGrad;
              ctx.beginPath();
              ctx.arc(pt.x, pt.y, flareR, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            }
          }
        }

        // 4. Expanding Shockwave Rings
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = ringsRef.current.length - 1; i >= 0; i--) {
          const ring = ringsRef.current[i];
          ring.radius += (ring.maxRadius - ring.radius) * 0.18;
          ring.alpha -= 0.045;
          if (ring.alpha <= 0.02) {
            ringsRef.current.splice(i, 1);
            continue;
          }
          ctx.globalAlpha = ring.alpha;
          ctx.strokeStyle = ring.color;
          ctx.shadowColor = ring.color;
          ctx.shadowBlur = 16;
          ctx.lineWidth = ring.lineWidth;
          ctx.beginPath();
          if (ring.elliptical) {
            ctx.ellipse(ring.x, ring.y, ring.radius, ring.radius * 0.36, 0, 0, Math.PI * 2);
          } else {
            ctx.arc(ring.x, ring.y, ring.radius, 0, Math.PI * 2);
          }
          ctx.stroke();
        }
        ctx.restore();

        // 5. Physics Sparks & Yutapon Energy Shards
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = sparksRef.current.length - 1; i >= 0; i--) {
          const sp = sparksRef.current[i];
          const prevX = sp.x;
          const prevY = sp.y;
          sp.vx *= 0.94;
          sp.vy *= 0.94;
          sp.vy += 0.18;
          sp.x += sp.vx;
          sp.y += sp.vy;
          sp.rot += sp.vrot;
          sp.alpha -= sp.decay;

          if (sp.alpha <= 0.01) {
            sparksRef.current.splice(i, 1);
            continue;
          }

          ctx.globalAlpha = sp.alpha;
          ctx.fillStyle = sp.color;
          ctx.strokeStyle = sp.color;
          ctx.shadowColor = sp.color;
          ctx.shadowBlur = 10;

          if (sp.isShard) {
            ctx.save();
            ctx.translate(sp.x, sp.y);
            ctx.rotate(sp.rot);
            ctx.fillRect(-sp.size * 0.5, -sp.size * 0.5, sp.size, sp.size);
            ctx.restore();
          } else {
            // Motion-stretched spark trail
            ctx.lineWidth = sp.size;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(prevX, prevY);
            ctx.lineTo(sp.x, sp.y);
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      } catch (err) {
        console.error('[AnimeVfxCanvas] render error:', err);
      } finally {
        rafRef.current = window.requestAnimationFrame(render);
      }
    };

    rafRef.current = window.requestAnimationFrame(render);
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, [width, height]);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
};
