import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { FlashSkill, Side } from '../types/trading';
import type { BotReactionBubble } from '../hooks/useTikTokAudience';
import { AnimeVfxCanvas } from './AnimeVfxCanvas';
import { playSkillFx } from '../utils/sound';

export type ResolvedFlashSkill = Exclude<FlashSkill, 'auto'>;

export const FLASH_SKILL_META: Record<
  ResolvedFlashSkill,
  { name: string; jp: string; anime: string; color: string }
> = {
  kirin: { name: 'KIRIN', jp: '雷遁・麒麟', anime: 'Sasuke', color: '#38BDF8' },
  zenitsu: { name: 'TÍCH LỊCH NHẤT THIỂM', jp: '雷の呼吸・霹靂一閃', anime: 'Zenitsu', color: '#FACC15' },
  godspeed: { name: 'GODSPEED · KANMURU', jp: '神速・カンムル', anime: 'Killua', color: '#22D3EE' },
  elthor: { name: 'EL THOR', jp: '神の裁き・エル・トール', anime: 'Enel', color: '#60A5FA' },
  railgun: { name: 'RAILGUN', jp: '超電磁砲・レールガン', anime: 'Misaka', color: '#F97316' },
  redthread: { name: 'HUYẾT TI NÓNG CHẢY', jp: '熔鉄の赤糸・爆雷', anime: 'Close All Finisher', color: '#FF3B30' },
};

const SKILL_CYCLE: ResolvedFlashSkill[] = ['zenitsu', 'godspeed', 'railgun', 'kirin', 'elthor'];

export interface ZapTarget {
  price: number;
  side: Side;
  pnl?: number;
}

export interface ZapEvent {
  id: string;
  mode?: 'entry' | 'closeAll';
  skill?: ResolvedFlashSkill;
  side: Side;
  lots: number;
  price: number;
  totalPnl?: number;
  targets?: ZapTarget[];
  reason?: string;
}

export interface PixelZapTarget extends ZapTarget {
  x: number;
  y: number;
}

export interface ChartBotAnchor {
  botX: number;
  botY: number;
  targetX: number;
  targetY: number;
  multiTargets?: PixelZapTarget[];
  width: number;
  height: number;
}

interface GrokBotZapOverlayProps {
  zapEvent: ZapEvent | null;
  winEvent?: { id: string; pnl: number; count: number } | null;
  anchor: ChartBotAnchor | null;
  bannerHost?: HTMLElement | null;
  reactionBubble?: BotReactionBubble | null;
  flashSkill?: FlashSkill;
  floatingPnl?: number;
  hasOpenPositions?: boolean;
  soundEnabled?: boolean;
  onImpact?: (strikeId: string) => void;
  enabled: boolean;
  robotActive: boolean;
}

type BotPhase = 'idle' | 'flying' | 'zapping' | 'returning';

function fmtSignedUsd(val: number): string {
  const abs = Math.abs(val).toFixed(2);
  return `${val >= 0 ? '+$' : '-$'}${abs}`;
}

export const GrokBotZapOverlay: React.FC<GrokBotZapOverlayProps> = ({
  zapEvent,
  winEvent,
  anchor,
  bannerHost,
  reactionBubble,
  flashSkill = 'auto',
  floatingPnl = 0,
  hasOpenPositions = false,
  soundEnabled = true,
  onImpact,
  enabled,
  robotActive,
}) => {
  const [phase, setPhase] = useState<BotPhase>('idle');
  const [activeZap, setActiveZap] = useState<ZapEvent | null>(null);
  const [resolvedSkill, setResolvedSkill] = useState<ResolvedFlashSkill>('zenitsu');
  const [canvasStrikeId, setCanvasStrikeId] = useState<string | null>(null);
  const [panicOffset, setPanicOffset] = useState<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const [celebratingWin, setCelebratingWin] = useState<{
    id: string;
    pnl: number;
    count: number;
  } | null>(null);
  const cycleIdxRef = React.useRef<number>(0);
  const lastZapIdRef = React.useRef<string | null>(null);
  const timersRef = React.useRef<number[]>([]);
  const onImpactRef = React.useRef(onImpact);
  onImpactRef.current = onImpact;
  const soundEnabledRef = React.useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  const clearZapTimers = React.useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  // Clear all timers on unmount only (never orphan timers on StrictMode / prop re-renders)
  useEffect(() => {
    return () => clearZapTimers();
  }, [clearZapTimers]);

  // If overlay is disabled mid-skill, immediately reset to clean idle state
  useEffect(() => {
    if (!enabled) {
      clearZapTimers();
      setPhase('idle');
      setActiveZap(null);
      setCanvasStrikeId(null);
    }
  }, [enabled, clearZapTimers]);

  // Celebrate with hyped energy whenever a trade or basket takes profit
  useEffect(() => {
    if (!winEvent || !enabled) return;
    setCelebratingWin(winEvent);
    const t = window.setTimeout(() => {
      setCelebratingWin(null);
    }, 3200);
    return () => window.clearTimeout(t);
  }, [winEvent, enabled]);

  const isCelebrating = celebratingWin !== null && phase === 'idle';
  const isPanicking = phase === 'idle' && !isCelebrating && hasOpenPositions && floatingPnl < 0;

  // When floating PnL < 0, Gemini Bot plants its feet and braces hard ("gồng lỗ" try-hard mode)
  useEffect(() => {
    if (!isPanicking || !enabled) {
      setPanicOffset({ dx: 0, dy: 0 });
      return;
    }

    const waypoints = [
      { dx: -6, dy: 2 },
      { dx: 5, dy: -4 },
      { dx: -4, dy: -3 },
      { dx: 6, dy: 3 },
    ];
    let step = 0;
    const move = () => {
      const pt = waypoints[step % waypoints.length];
      step += 1;
      setPanicOffset(pt);
    };
    move();
    const timer = window.setInterval(move, 480);
    return () => window.clearInterval(timer);
  }, [isPanicking, enabled]);

  useEffect(() => {
    if (!zapEvent || !enabled || zapEvent.id === lastZapIdRef.current) return;
    lastZapIdRef.current = zapEvent.id;

    // Cancel any previous in-flight skill timers before starting the new one
    clearZapTimers();

    let chosen: ResolvedFlashSkill;
    if (flashSkill !== 'auto') {
      chosen = flashSkill;
    } else if (zapEvent.skill) {
      chosen = zapEvent.skill;
    } else if (zapEvent.mode === 'closeAll') {
      chosen = 'redthread';
    } else {
      chosen = SKILL_CYCLE[cycleIdxRef.current % SKILL_CYCLE.length];
      cycleIdxRef.current += 1;
    }

    setResolvedSkill(chosen);
    setActiveZap(zapEvent);
    setPhase('flying');

    const isThreadFinisher = chosen === 'redthread' || zapEvent.mode === 'closeAll';
    const flyDelayMs = isThreadFinisher ? 340 : 160;
    const zapEndMs = isThreadFinisher ? 1860 : 1250;
    const idleEndMs = isThreadFinisher ? 2260 : 1650;

    const t1 = window.setTimeout(() => {
      setPhase('zapping');
      setCanvasStrikeId(zapEvent.id);
      if (soundEnabledRef.current) {
        playSkillFx(chosen);
      }
      onImpactRef.current?.(zapEvent.id);
    }, flyDelayMs);

    const t2 = window.setTimeout(() => {
      setPhase('returning');
      setCanvasStrikeId(null);
    }, zapEndMs);

    const t3 = window.setTimeout(() => {
      setPhase('idle');
      setActiveZap(null);
      setCanvasStrikeId(null);
    }, idleEndMs);

    timersRef.current = [t1, t2, t3];
  }, [zapEvent, enabled, flashSkill, clearZapTimers]);

  if (!enabled) return null;

  const isCloseAll = activeZap?.mode === 'closeAll';
  const isCloseProfit = (activeZap?.totalPnl ?? 0) >= 0;
  const isBuy = activeZap?.side !== 'SELL';
  const isZapping = phase === 'zapping';
  const isAttacking = phase === 'flying' || phase === 'zapping';

  const baseSkillMeta = FLASH_SKILL_META[resolvedSkill];
  const isThreadSkill = resolvedSkill === 'redthread';
  const skillMeta = isThreadSkill
    ? isBuy
      ? {
          name: 'THANH TI NÓNG CHẢY',
          jp: '熔鉄の青糸・爆雷',
          anime: 'Close All BUY',
          color: '#00E676',
        }
      : {
          name: 'HUYẾT TI NÓNG CHẢY',
          jp: '熔鉄の赤糸・爆雷',
          anime: 'Close All SELL',
          color: '#FF3B30',
        }
    : baseSkillMeta;

  const accentHex =
    !activeZap || phase === 'idle'
      ? isCelebrating
        ? '#089981'
        : isPanicking
          ? '#F23645'
          : '#2962FF'
      : isZapping
        ? skillMeta.color
        : isCloseAll
          ? isCloseProfit
            ? '#F7931A'
            : '#F23645'
          : isBuy
            ? '#089981'
            : '#F23645';

  const glowShadow =
    !activeZap || phase === 'idle'
      ? isCelebrating
        ? '0 0 28px rgba(8, 153, 129, 0.85), 0 0 44px rgba(250, 204, 21, 0.45)'
        : isPanicking
          ? '0 0 18px rgba(242, 54, 69, 0.55)'
          : '0 0 14px rgba(41, 98, 255, 0.4)'
      : `0 0 34px ${accentHex}, 0 0 60px ${accentHex}88`;

  const w = anchor?.width || 400;
  const h = anchor?.height || 400;
  const targetX = anchor ? anchor.targetX : w * 0.74;
  const targetY = anchor ? anchor.targetY : h * 0.5;

  const idleX = anchor ? anchor.botX : w * 0.52;
  const idleY = anchor ? anchor.botY : h * 0.42;

  const flyToTopLeft = isAttacking && (isCloseAll || resolvedSkill === 'redthread');
  const botX = flyToTopLeft
    ? 52
    : isAttacking
      ? resolvedSkill === 'zenitsu'
        ? Math.min(w - 50, idleX + 20)
        : idleX
      : Math.max(40, Math.min(w - 64, idleX + panicOffset.dx));
  const botY = flyToTopLeft
    ? 96
    : isAttacking
      ? Math.max(66, idleY - 24)
      : Math.max(64, Math.min(h - 46, idleY + panicOffset.dy));

  const strikePoints: PixelZapTarget[] =
    isCloseAll && anchor?.multiTargets && anchor.multiTargets.length > 0
      ? anchor.multiTargets
      : [
          {
            x: targetX,
            y: targetY,
            price: activeZap?.price ?? 0,
            side: activeZap?.side ?? 'BUY',
            pnl: activeZap?.totalPnl,
          },
        ];

  const bannerStack = (isZapping && activeZap) || (isCelebrating && celebratingWin) ? (
    <div className="pointer-events-none flex w-full flex-col items-center gap-1">
      {/* Slot A: Manga Action Skill Cut-In Panel */}
      {isZapping && activeZap && (
        <div
          key={`cutin-${activeZap.id}`}
          className="animate-skill-cutin manga-halftone-dark flex w-full max-w-[360px] items-center justify-between gap-2 border-[2.5px] border-[#111111] px-3 py-1"
          style={{
            borderLeftWidth: '6px',
            borderLeftColor: skillMeta.color,
            boxShadow: `4px 4px 0 #111111`,
          }}
        >
          <div className="min-w-0">
            <div className="truncate font-mono text-[8px] font-bold tracking-[0.16em] text-[#E5DCC6] uppercase">
              {skillMeta.jp} · {skillMeta.anime}
            </div>
            <div
              className="font-manga truncate text-[17px] leading-tight tracking-wide uppercase"
              style={{ color: skillMeta.color }}
            >
              ⚡ {skillMeta.name}
            </div>
          </div>
          <div
            className="font-manga shrink-0 border-2 border-[#111111] px-2 py-0.5 text-[11px] leading-none text-[#111111]"
            style={{
              backgroundColor: skillMeta.color,
              boxShadow: '2px 2px 0 #FFFDF7',
            }}
          >
            {isCloseAll ? 'CLOSE ALL' : `${activeZap.side} ${activeZap.lots.toFixed(2)}`}
          </div>
        </div>
      )}

      {/* Slot B: Manga Take-Profit Victory Caption Panel (hidden while Cut-In plays inside the compact Floating P/L strip) */}
      {isCelebrating && celebratingWin && !(bannerHost && isZapping) && (
        <div
          key={`win-banner-${celebratingWin.id}`}
          className="flex w-full max-w-[340px] items-center justify-between gap-2 border-2 border-[#111111] border-l-[6px] border-l-[#059669] bg-[#FFFDF7] px-3 py-1"
          style={{ boxShadow: '4px 4px 0 #111111' }}
        >
          <div className="min-w-0">
            <div className="font-manga truncate text-[15px] leading-tight text-[#059669]">
              🔥 LỤM LÚA +${celebratingWin.pnl.toFixed(2)}!!
            </div>
            <div className="truncate font-mono text-[8px] font-bold text-[#524B3F]">
              ⚡ XUNG SỨC • CHỐT {celebratingWin.count} LỆNH THÀNH CÔNG
            </div>
          </div>
          <span className="font-manga manga-badge-shadow shrink-0 border-[1.5px] border-[#111111] bg-[#059669] px-1.5 py-0.5 text-[10px] leading-none text-[#FFFDF7]">
            HYPED!
          </span>
        </div>
      )}
    </div>
  ) : null;

  return (
    <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
      {/* 1. High-Impact 60fps HTML5 Canvas Sakuga VFX Layer (x5-x7 Fractal Lightning, Sparks, Shards, Speed Lines) */}
      <AnimeVfxCanvas
        strikeId={canvasStrikeId}
        active={phase !== 'idle'}
        skill={resolvedSkill}
        botX={botX}
        botY={botY}
        targets={strikePoints}
        width={w}
        height={h}
        isCloseAll={isCloseAll}
      />

      {/* 2. Authentic 2-Frame Sakuga Impact Frame (Invert/Contrast Flash for 110ms) */}
      {isZapping && activeZap && (
        <div
          key={`impact-frame-${activeZap.id}`}
          className="animate-impact-frame absolute inset-0 z-30"
        />
      )}

      {/* 3. TOP MANGA BANNER STACK — portaled cleanly over the Floating P/L strip so chart positions stay 100% clear */}
      {bannerStack &&
        (bannerHost ? (
          createPortal(bannerStack, bannerHost)
        ) : (
          <div className="pointer-events-none absolute top-14 inset-x-0 z-40 flex flex-col items-center gap-2 px-3">
            {bannerStack}
          </div>
        ))}

      {/* 3B. NON-OVERLAPPING BOTTOM-LEFT MANGA DOCK (Speech Caption / Gift Thanks / Nervous Stamp) */}
      <div className="pointer-events-none absolute bottom-8 left-2.5 z-40 flex max-w-[calc(100%-84px)] flex-col-reverse items-start gap-1.5">
        {/* TikTok Audience Welcome / Gift Thanks / Chat Command Speech Box */}
        {reactionBubble && (
          <div
            key={reactionBubble.id}
            className="w-fit max-w-full border-2 border-[#111111] border-l-[5px] bg-[#FFFDF7] px-2.5 py-1 text-left"
            style={{
              boxShadow: '3px 3px 0 #111111',
              borderLeftColor:
                reactionBubble.tone === 'buy'
                  ? '#059669'
                  : reactionBubble.tone === 'sell'
                    ? '#E11D48'
                    : reactionBubble.tone === 'gift' || reactionBubble.tone === 'close'
                      ? '#D97706'
                      : '#1D4ED8',
            }}
          >
            <div className="truncate font-mono text-[10px] font-extrabold text-[#111111]">
              {reactionBubble.text}
            </div>
            {reactionBubble.subtext && (
              <div className="truncate text-[9px] font-semibold text-[#524B3F]">
                {reactionBubble.subtext}
              </div>
            )}
          </div>
        )}

        {/* Try-Hard "Gồng Lỗ" Drawdown Manga Stamp */}
        {isPanicking && (
          <div
            className="w-fit border-2 border-[#111111] border-l-[5px] border-l-[#EA580C] bg-[#FFF7ED] px-2.5 py-0.5 font-mono text-[9px] font-extrabold text-[#C2410C]"
            style={{ boxShadow: '3px 3px 0 #111111' }}
          >
            🔥 GỒNG LỖ {fmtSignedUsd(floatingPnl)}! TRY HARD!!
          </div>
        )}
      </div>

      {/* 4. Exact-Level Manga Impact SFX Tag at Every Struck Position */}
      {isZapping &&
        activeZap &&
        strikePoints.map((pt, idx) => {
          const ptColor = isCloseAll
            ? (pt.pnl ?? 0) >= 0
              ? '#059669'
              : '#E11D48'
            : skillMeta.color;

          return (
            <div
              key={`impact-${activeZap.id}-${idx}`}
              className="absolute z-30"
              style={{ left: `${pt.x}px`, top: `${pt.y}px` }}
            >
              <div
                className="animate-spark-pop absolute whitespace-nowrap border-2 border-[#111111] bg-[#FFFDF7] px-2 py-0.5 font-mono text-[10px] font-extrabold tracking-tight text-[#111111]"
                style={{
                  borderLeftWidth: '4px',
                  borderLeftColor: ptColor,
                  boxShadow: '3px 3px 0 #111111',
                }}
              >
                {isCloseAll ? (
                  <>
                    <span style={{ color: '#D97706' }}>⚡</span>{' '}
                    <span style={{ color: ptColor }}>
                      {pt.pnl != null ? fmtSignedUsd(pt.pnl) : pt.side}
                    </span>{' '}
                    <span className="text-[#524B3F]">@ {pt.price.toFixed(2)}</span>
                  </>
                ) : (
                  <>
                    <span style={{ color: isBuy ? '#059669' : '#E11D48' }}>
                      {activeZap.side} {activeZap.lots.toFixed(2)}
                    </span>{' '}
                    <span className="text-[#524B3F]">@ {activeZap.price.toFixed(2)}</span>
                  </>
                )}
              </div>
            </div>
          );
        })}

      {/* 5. Official Google Gemini Luxury Medallion Bot Positioned 5 Candles to the Left */}
      <div
        className={`absolute z-20 -translate-x-1/2 -translate-y-1/2 transition-[left,top] ease-out ${
          flyToTopLeft ? 'duration-300' : isPanicking ? 'duration-500' : 'duration-200'
        }`}
        style={{
          left: `${botX}px`,
          top: `${botY}px`,
        }}
      >
        <div
          className={`relative flex flex-col items-center ${
            isZapping
              ? 'animate-anime-charge'
              : isCelebrating
                ? 'animate-victory-pump'
                : isPanicking
                  ? 'animate-panic-scurry'
                  : 'animate-grok-float'
          }`}
        >
          {/* Rising Golden-Emerald Victory Sparkles when Taking Profit */}
          {isCelebrating && (
            <div className="pointer-events-none absolute -top-4 inset-x-0 flex justify-between">
              <span className="animate-victory-rise text-xs text-[#FACC15]">✦</span>
              <span
                className="animate-victory-rise text-xs text-[#089981]"
                style={{ animationDelay: '200ms' }}
              >
                ★
              </span>
              <span
                className="animate-victory-rise text-xs text-[#FACC15]"
                style={{ animationDelay: '400ms' }}
              >
                ✦
              </span>
            </div>
          )}

          {/* Try-Hard "Gồng Lỗ" Manga Vein Mark + Rising Flame Aura when PnL < 0 */}
          {isPanicking && (
            <>
              <div className="pointer-events-none absolute -top-5 inset-x-0 flex justify-between px-0.5">
                <span className="animate-aura-rise text-[11px] font-bold text-[#F97316]">▲</span>
                <span
                  className="animate-aura-rise text-[12px] font-bold text-[#EF4444]"
                  style={{ animationDelay: '180ms' }}
                >
                  🔥
                </span>
                <span
                  className="animate-aura-rise text-[10px] font-bold text-[#FACC15]"
                  style={{ animationDelay: '360ms' }}
                >
                  ▲
                </span>
              </div>
              <svg
                viewBox="0 0 24 24"
                className="animate-vein-pulse pointer-events-none absolute -top-2 -right-3 z-30 h-5 w-5"
              >
                <path
                  d="M4 9 Q10 10 9 4 M15 4 Q14 10 20 9 M20 15 Q14 14 15 20 M9 20 Q10 14 4 15"
                  fill="none"
                  stroke="#EF4444"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
                <path
                  d="M4 9 Q10 10 9 4 M15 4 Q14 10 20 9 M20 15 Q14 14 15 20 M9 20 Q10 14 4 15"
                  fill="none"
                  stroke="#FEF08A"
                  strokeWidth="0.9"
                  strokeLinecap="round"
                />
              </svg>
            </>
          )}

          {/* Exaggerated Anime Power-Up Energy Halo */}
          {isAttacking && (
            <svg
              viewBox="0 0 100 100"
              className="animate-anime-halo pointer-events-none absolute top-1/2 left-1/2 h-[92px] w-[92px] overflow-visible"
            >
              <circle
                cx="50"
                cy="50"
                r="44"
                fill="none"
                stroke={accentHex}
                strokeWidth="2.4"
                strokeDasharray="12 6 4 6"
                opacity="0.95"
              />
              <circle
                cx="50"
                cy="50"
                r="34"
                fill="none"
                stroke="#ffffff"
                strokeWidth="1.2"
                strokeDasharray="6 8"
                opacity="0.85"
              />
              <polygon points="50,2 56,14 44,14" fill="#ffffff" />
              <polygon points="50,98 56,86 44,86" fill={accentHex} />
              <polygon points="2,50 14,44 14,56" fill={accentHex} />
              <polygon points="98,50 86,44 86,56" fill="#ffffff" />
            </svg>
          )}

          {/* Luxury Obsidian-Platinum Medallion Housing the Official Google Gemini Asset */}
          <div
            className="relative flex h-12 w-12 items-center justify-center rounded-full p-[2px]"
            style={{ boxShadow: glowShadow }}
          >
            <div
              className="animate-luxury-bezel absolute inset-0 rounded-full"
              style={{
                background: isCelebrating
                  ? 'conic-gradient(from 0deg, #089981, #FACC15, #FFFFFF, #089981, #FACC15)'
                  : isPanicking
                    ? 'conic-gradient(from 0deg, #EA580C, #FACC15, #DC2626, #FFF7ED, #EA580C)'
                    : isZapping
                      ? `conic-gradient(from 0deg, #ffffff, ${accentHex}, #131722, #ffffff, ${accentHex})`
                      : 'conic-gradient(from 0deg, #E2E8F0, #5684D1, #1E222D, #9168C0, #1BA1E3, #E2E8F0)',
              }}
            />

            <div className="relative flex h-full w-full items-center justify-center rounded-full bg-white ring-1 ring-inset ring-[#111111]/15">
              <img
                src="/gemini-sparkle.svg"
                alt="Google Gemini"
                className={`h-7 w-7 select-none transition-transform duration-200 ${
                  isZapping ? 'scale-125 brightness-110' : 'scale-100'
                }`}
                style={{
                  filter: isZapping
                    ? `drop-shadow(0 0 10px ${accentHex}) drop-shadow(0 0 4px rgba(17, 17, 17, 0.25))`
                    : 'drop-shadow(0 1px 2px rgba(86, 132, 209, 0.45))',
                }}
              />
            </div>

            <div
              className="absolute -bottom-2 h-2.5 w-6 rounded-full blur-[3px] transition-opacity duration-200"
              style={{
                backgroundColor: accentHex,
                opacity: isAttacking ? 0.95 : robotActive ? 0.4 : 0.12,
              }}
            />
          </div>

          <span
            className="manga-badge-shadow mt-1 border-[1.5px] border-[#111111] bg-[#FFFDF7] px-1.5 py-0.5 font-mono text-[8px] font-extrabold tracking-wider uppercase"
            style={{
              color:
                isZapping || isPanicking || isCelebrating
                  ? isCelebrating
                    ? '#059669'
                    : isPanicking
                      ? '#E11D48'
                      : '#111111'
                  : '#111111',
            }}
          >
            {isZapping
              ? skillMeta.name
              : isAttacking
                ? 'CHARGING'
                : isCelebrating
                  ? '🔥 HYPED'
                  : isPanicking
                    ? 'GỒNG LỖ!'
                    : robotActive
                      ? 'GEMINI'
                      : 'PAUSED'}
          </span>
        </div>
      </div>
    </div>
  );
};
