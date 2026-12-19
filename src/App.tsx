import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Settings,
  Volume2,
  VolumeX,
  Smartphone,
  Monitor,
  Activity,
  History,
  Terminal,
  MessageCircle,
  Eye,
  Heart,
  X,
} from 'lucide-react';
import { Candle, LayoutMode, RobotConfig } from './types/trading';
import { BtcFeed } from './services/btcFeed';
import { calculateRSI } from './services/indicators';
import { useDemoRobot } from './hooks/useDemoRobot';
import { useTikTokAudience } from './hooks/useTikTokAudience';
import { ChartStreamBus, BtcChart } from './components/BtcChart';
import { ControlDrawer } from './components/ControlDrawer';
import { ChartBotAnchor, GrokBotZapOverlay } from './components/GrokBotZapOverlay';
import { setMasterVolume } from './utils/sound';

const DEFAULT_CONFIG: RobotConfig = {
  enabled: true,
  botName: 'BTCUSD M5 BOT',
  accountLabel: 'DEMO #2849105',
  lots: 0.15,
  tpPips: 14,
  slPips: 11,
  basketTpUsd: 3,
  maxOpenTrades: 2,
  frequency: 'active',
  trailingStop: true,
  soundEnabled: true,
  soundVolume: 0.7,
  showMa: true,
  showVol: false,
  feedMode: 'live',
  chartTheme: 'classic',
  showSafeZone: false,
  tiktokSafePadding: true,
  showGrokBot: true,
  flashSkill: 'auto',
  tiktokStreamUrl: 'https://www.tiktok.com/@mangatrade_live/live',
  audienceReactEnabled: true,
  simulateAudienceFallback: true,
};

function fmtUsd(val: number): string {
  return '$' + val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtSignedUsd(val: number): string {
  const abs = Math.abs(val).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return (val >= 0 ? '+$' : '-$') + abs;
}

function fmtTime(ms: number): string {
  return new Date(ms).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function App() {
  const [config, setConfig] = useState<RobotConfig>(DEFAULT_CONFIG);
  const [layout, setLayout] = useState<LayoutMode>('tiktok');
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'positions' | 'chat' | 'history' | 'log'>('positions');

  const [bid, setBid] = useState<number>(0);
  const [ask, setAsk] = useState<number>(0);
  const [spread, setSpread] = useState<number>(0.2);
  const [rsi, setRsi] = useState<number>(50);
  const [feedSource, setFeedSource] = useState<'binance' | 'simulated'>('binance');
  const [feedStatus, setFeedStatus] = useState<'connecting' | 'connected' | 'fallback'>('connecting');
  const [historyVersion, setHistoryVersion] = useState<number>(0);
  const [botAnchor, setBotAnchor] = useState<ChartBotAnchor | null>(null);
  const [bannerSlot, setBannerSlot] = useState<HTMLDivElement | null>(null);
  const [shakeKey, setShakeKey] = useState<string | null>(null);
  const shakeTimerRef = useRef<number | null>(null);

  const historyRef = useRef<Candle[]>([]);
  const tickListenersRef = useRef<Set<(c: Candle) => void>>(new Set());

  const chartBus = useMemo<ChartStreamBus>(
    () => ({
      getHistory: () => historyRef.current,
      subscribeTick: (listener) => {
        tickListenersRef.current.add(listener);
        return () => {
          tickListenersRef.current.delete(listener);
        };
      },
    }),
    []
  );

  const robot = useDemoRobot(config);
  const onMarketTickRef = useRef(robot.onMarketTick);
  onMarketTickRef.current = robot.onMarketTick;

  const audience = useTikTokAudience({
    streamUrl: config.tiktokStreamUrl,
    autoConnect: true,
    reactEnabled: config.audienceReactEnabled,
    simulateFallback: config.simulateAudienceFallback,
    soundEnabled: config.soundEnabled,
    onAudienceTrade: (side, reason) => {
      robot.forceOrder(side, reason);
    },
    onAudienceGiftStack: (count, preferredSide, reason, scaledLots, scaledBasketTpUsd) => {
      robot.stackOrders(count, preferredSide, reason, scaledLots, scaledBasketTpUsd);
    },
    onAudienceCloseAll: () => {
      robot.closeAll();
    },
  });

  useEffect(() => {
    setMasterVolume(config.soundVolume);
  }, [config.soundVolume]);

  // Keyboard shortcuts: H = Controls, Z = Test Gemini Bot Zap
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const key = e.key.toLowerCase();
      if (key === 'h') {
        setDrawerOpen((v) => !v);
      } else if (key === 'z') {
        robot.triggerTestZap();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [robot.triggerTestZap]);

  // Connect BTCUSD M5 market feed
  useEffect(() => {
    const feed = new BtcFeed(config.feedMode, {
      onHistory: (candles, source) => {
        historyRef.current = candles;
        setFeedSource(source);
        setRsi(calculateRSI(candles, 14));
        setHistoryVersion((v) => v + 1);
      },
      onTick: (tick) => {
        const list = historyRef.current;
        const last = list[list.length - 1];
        if (!last || tick.candle.time > last.time) {
          list.push(tick.candle);
          if (list.length > 600) list.shift();
        } else if (tick.candle.time === last.time) {
          list[list.length - 1] = tick.candle;
        }

        setBid(tick.bid);
        setAsk(tick.ask);
        setSpread(tick.spread);
        setFeedSource(tick.source);
        setRsi(calculateRSI(list, 14));

        for (const fn of tickListenersRef.current) {
          fn(tick.candle);
        }
        onMarketTickRef.current(tick, list);
      },
      onStatus: (status) => {
        setFeedStatus(status);
      },
    });

    void feed.start();
    return () => feed.stop();
  }, [config.feedMode]);

  const updateConfig = (patch: Partial<RobotConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  };

  const isTikTok = layout === 'tiktok';

  return (
    <div className="manga-outer-bg relative flex h-dvh w-screen items-center justify-center overflow-hidden p-0 text-[#111111] sm:p-2">
      {/* Main Manga Book Page Frame: 9:16 Portrait OR 100% Fullscreen */}
      <div
        className={`manga-paper relative flex h-full flex-col overflow-hidden ${
          isTikTok
            ? 'manga-frame-shadow aspect-[9/16] max-w-full border-[3px] border-[#111111]'
            : 'w-full border-[3px] border-[#111111]'
        }`}
      >
        {/* Optional TikTok Live Studio Safe-Zone Guide Overlay */}
        {isTikTok && config.showSafeZone && (
          <div className="pointer-events-none absolute inset-0 z-40">
            <div className="flex h-[10%] items-center justify-center border-b-2 border-dashed border-[#E11D48] bg-[#E11D48]/10 text-[10px] font-bold tracking-wider text-[#E11D48] uppercase">
              TikTok Top Bar Safe Zone
            </div>
            <div className="absolute right-0 bottom-[24%] flex h-[34%] w-[14%] items-center justify-center border-l-2 border-dashed border-[#E11D48] bg-[#E11D48]/10 text-[9px] font-bold text-[#E11D48] [writing-mode:vertical-rl]">
              TikTok Icons
            </div>
            <div className="absolute inset-x-0 bottom-0 flex h-[22%] items-center justify-center border-t-2 border-dashed border-[#E11D48] bg-[#E11D48]/10 text-[10px] font-bold tracking-wider text-[#E11D48] uppercase">
              TikTok Live Chat Safe Zone
            </div>
          </div>
        )}

        {/* Top Safe-Zone Spacer for TikTok Mobile Host Bar */}
        {isTikTok && config.tiktokSafePadding && (
          <div className="manga-halftone flex h-10 shrink-0 items-end justify-center border-b-2 border-[#111111] pb-1">
            <span className="font-mono text-[9px] font-bold tracking-[0.2em] text-[#524B3F] uppercase">
              VOL. 01 · BTCUSD M5 · DEMO
            </span>
          </div>
        )}

        {/* Manga Chapter Header / Toolbar */}
        <header className="flex h-11 shrink-0 items-center justify-between border-b-2 border-[#111111] bg-[#FFFDF7] px-3">
          <div className="flex min-w-0 items-center gap-2">
            <span className="font-manga manga-badge-shadow flex items-center gap-1 border-[1.5px] border-[#111111] bg-[#E11D48] px-2 py-0.5 text-[11px] leading-none text-[#FFFDF7]">
              LIVE
            </span>
            <span className="font-manga truncate text-[17px] leading-none text-[#111111]">
              {config.botName}
            </span>
            <span className="shrink-0 border-[1.5px] border-[#111111] bg-[#F1EAD8] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#111111]">
              {config.accountLabel}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => updateConfig({ soundEnabled: !config.soundEnabled })}
              title="Toggle Trade Audio"
              className="manga-btn bg-[#FFFDF7] p-1 text-[#111111]"
            >
              {config.soundEnabled ? (
                <Volume2 className="h-3.5 w-3.5" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-[#78716C]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setLayout(isTikTok ? 'desktop' : 'tiktok')}
              title="Switch 9:16 / Fullscreen"
              className="manga-btn bg-[#FFFDF7] p-1 text-[#111111]"
            >
              {isTikTok ? <Monitor className="h-3.5 w-3.5" /> : <Smartphone className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              title="Terminal Settings (H)"
              className="manga-btn bg-[#F59E0B] p-1 text-[#111111]"
            >
              <Settings className="h-3.5 w-3.5" />
            </button>
          </div>
        </header>

        {/* Manga 3-Panel Stat Strip (Equal Edges, Crisp Ink Gutters) */}
        <section className="relative grid shrink-0 grid-cols-3 divide-x-2 divide-[#111111] border-b-2 border-[#111111] bg-[#F7F1E3]">
          {/* Portal Slot: Skill Cut-In / Victory / Trade Toasts sit cleanly over Floating P/L (never covering chart positions) */}
          <div
            ref={setBannerSlot}
            className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center px-2"
          />

          {/* Manga Speech-Caption Execution Toast (aligned with Floating P/L strip) */}
          {robot.toast && (!config.showGrokBot || robot.toast.kind === 'sl') && (
            <div
              key={robot.toast.id}
              className="manga-frame-shadow pointer-events-none absolute top-1/2 left-1/2 z-50 w-[92%] max-w-[340px] -translate-x-1/2 -translate-y-1/2 border-2 border-[#111111] border-l-[6px] bg-[#FFFDF7] px-3 py-1 text-center"
              style={{
                borderLeftColor:
                  robot.toast.kind === 'tp'
                    ? '#059669'
                    : robot.toast.kind === 'sl'
                      ? '#E11D48'
                      : '#1D4ED8',
              }}
            >
              <div
                className={`font-manga truncate text-[14px] leading-tight tracking-wide ${
                  robot.toast.kind === 'tp'
                    ? 'text-[#059669]'
                    : robot.toast.kind === 'sl'
                      ? 'text-[#E11D48]'
                      : 'text-[#1D4ED8]'
                }`}
              >
                {robot.toast.title}
              </div>
              <div className="truncate font-mono text-[9px] font-bold text-[#524B3F]">
                {robot.toast.subtitle}
              </div>
            </div>
          )}

          <div className="px-3 py-1.5">
            <div className="font-mono text-[9px] font-extrabold tracking-widest text-[#524B3F] uppercase">
              Equity
            </div>
            <div className="font-mono text-[13px] font-extrabold text-[#111111]">
              {fmtUsd(robot.equity)}
            </div>
            <div className="font-mono text-[10px] font-medium text-[#524B3F]">
              Bal {fmtUsd(robot.balance)}
            </div>
          </div>

          <div className="bg-[#FFFDF7] px-3 py-1.5">
            <div className="font-mono text-[9px] font-extrabold tracking-widest text-[#524B3F] uppercase">
              Floating P/L
            </div>
            <div
              className={`font-mono text-[13px] font-extrabold ${
                robot.floatingPnl > 0
                  ? 'text-[#059669]'
                  : robot.floatingPnl < 0
                    ? 'text-[#E11D48]'
                    : 'text-[#111111]'
              }`}
            >
              {fmtSignedUsd(robot.floatingPnl)}
            </div>
            <div className="font-mono text-[10px] font-medium text-[#524B3F]">
              {robot.positions.length} open ·{' '}
              <span
                className={
                  robot.isGiftTpBoosted ? 'bg-[#FEF3C7] px-0.5 font-extrabold text-[#B45309]' : undefined
                }
              >
                TP &gt; ${robot.effectiveBasketTpUsd}
              </span>
            </div>
          </div>

          <div className="px-3 py-1.5">
            <div className="font-mono text-[9px] font-extrabold tracking-widest text-[#524B3F] uppercase">
              Session P/L
            </div>
            <div
              className={`font-mono text-[13px] font-extrabold ${
                robot.todayProfit >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'
              }`}
            >
              {fmtSignedUsd(robot.todayProfit)}
            </div>
            <div className="font-mono text-[10px] font-medium text-[#524B3F]">
              WR {robot.winRate}% ({robot.closedTrades.length})
            </div>
          </div>
        </section>

        {/* Main Golden Zone: Manga Ink Chart Panel + Sakuga Screen Shake */}
        <main
          className={`relative min-h-[260px] flex-1 ${
            config.chartTheme === 'classic' ? 'bg-[#FBF7EE]' : 'bg-[#131722]'
          } ${shakeKey ? 'animate-sakuga-shake' : ''}`}
        >
          <BtcChart
            bus={chartBus}
            historyVersion={historyVersion}
            positions={robot.positions}
            showMa={config.showMa}
            showVol={config.showVol}
            theme={config.chartTheme}
            bid={bid}
            ask={ask}
            spread={spread}
            rsi={rsi}
            feedSource={feedSource}
            feedStatus={feedStatus}
            targetPrice={bid > 0 ? Number(((bid + ask) / 2).toFixed(2)) : undefined}
            zapTargets={robot.zapEvent?.mode === 'closeAll' ? robot.zapEvent.targets : undefined}
            onBotAnchor={setBotAnchor}
          />

          {/* Gemini Sparkle Bot Flying & Zapping Lightning into Positions */}
          <GrokBotZapOverlay
            zapEvent={robot.zapEvent}
            winEvent={robot.winEvent}
            anchor={botAnchor}
            bannerHost={bannerSlot}
            reactionBubble={audience.reactionBubble}
            flashSkill={config.flashSkill}
            floatingPnl={robot.floatingPnl}
            hasOpenPositions={robot.positions.length > 0}
            soundEnabled={config.soundEnabled}
            onImpact={(id) => {
              if (shakeTimerRef.current !== null) window.clearTimeout(shakeTimerRef.current);
              setShakeKey(id);
              shakeTimerRef.current = window.setTimeout(() => {
                setShakeKey(null);
                shakeTimerRef.current = null;
              }, 440);
            }}
            enabled={config.showGrokBot}
            robotActive={config.enabled}
          />
        </main>

        {/* Manga Narrator Caption Box: Robot Status Strip */}
        <div className="manga-halftone-dark flex shrink-0 items-center justify-between border-t-2 border-[#111111] px-3 py-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <Bot className={`h-3.5 w-3.5 shrink-0 ${config.enabled ? 'text-[#F59E0B]' : 'text-[#A8A29E]'}`} />
            <span className="truncate font-mono text-[10px] font-bold tracking-wide text-[#FFFDF7]">
              {robot.robotStatus}
            </span>
          </div>
          <span
            className={`font-manga shrink-0 border border-[#FFFDF7]/60 px-1.5 py-0.5 text-[10px] leading-none ${
              config.enabled ? 'bg-[#059669] text-[#FFFDF7]' : 'bg-[#57534E] text-[#FFFDF7]'
            }`}
          >
            {config.enabled ? 'AUTO' : 'PAUSED'}
          </span>
        </div>

        {/* TikTok Live Audience & Sentiment Strip */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-y-2 border-[#111111] bg-[#FFFDF7] px-3 py-1 text-[10px]">
          <div className="flex min-w-0 items-center gap-2 font-mono">
            <span
              className={`h-2 w-2 shrink-0 border border-[#111111] ${
                audience.connState === 'connected'
                  ? 'bg-[#059669]'
                  : audience.connState === 'simulating'
                    ? 'bg-[#1D4ED8]'
                    : 'bg-[#A8A29E]'
              }`}
            />
            <span className="truncate font-bold text-[#111111]">@{audience.handle}</span>
            <span className="flex items-center gap-1 font-semibold text-[#524B3F]">
              <Eye className="h-3 w-3" />
              {audience.viewerCount.toLocaleString()}
            </span>
            <span className="hidden items-center gap-1 font-semibold text-[#524B3F] sm:flex">
              <Heart className="h-3 w-3 text-[#E11D48]" />
              {audience.likeCount.toLocaleString()}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 font-mono text-[9px] font-extrabold">
            <span className="text-[#059669]">{audience.buyPct}%</span>
            <div className="flex h-2 w-14 overflow-hidden border-[1.5px] border-[#111111] bg-[#EDE6D6]">
              <div className="bg-[#059669] transition-all duration-300" style={{ width: `${audience.buyPct}%` }} />
              <div className="bg-[#E11D48] transition-all duration-300" style={{ width: `${audience.sellPct}%` }} />
            </div>
            <span className="text-[#E11D48]">{audience.sellPct}%</span>
          </div>
        </div>

        {/* Manga Bottom Terminal Panel (Ink Tabbed Chapters) */}
        <section
          className={`flex shrink-0 flex-col bg-[#FBF7EE] ${
            isTikTok && config.tiktokSafePadding ? 'h-[27%] pb-4' : 'h-[25%]'
          }`}
        >
          {/* Inked Chapter Tabs */}
          <div className="manga-halftone flex shrink-0 items-center gap-1 border-b-2 border-[#111111] px-2 text-[11px]">
            {(
              [
                { id: 'positions', label: `Positions (${robot.positions.length})`, Icon: Activity },
                { id: 'chat', label: `Chat (${audience.messages.length})`, Icon: MessageCircle },
                { id: 'history', label: `Closed (${robot.closedTrades.length})`, Icon: History },
                { id: 'log', label: 'Log', Icon: Terminal },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`flex items-center gap-1 border-b-[3px] px-2 py-1.5 font-bold ${
                    active
                      ? 'border-[#111111] bg-[#FFFDF7] text-[#111111]'
                      : 'border-transparent text-[#524B3F] hover:text-[#111111]'
                  }`}
                >
                  <Icon className="h-3 w-3" /> {label}
                </button>
              );
            })}
          </div>

          {/* Tab Body */}
          <div className="flex-1 overflow-y-auto bg-[#FFFDF7]">
            {activeTab === 'positions' && (
              <div className="divide-y-[1.5px] divide-[#111111]/15">
                {robot.positions.length === 0 ? (
                  <div className="flex h-20 flex-col items-center justify-center text-center">
                    <span className="font-manga text-sm text-[#524B3F]">NO OPEN POSITIONS</span>
                    <span className="font-mono text-[10px] font-medium text-[#78716C]">
                      Waiting for BTCUSD M5 signal or audience command
                    </span>
                  </div>
                ) : (
                  robot.positions.map((pos) => (
                    <div
                      key={pos.id}
                      className="flex items-center justify-between px-3 py-1.5 hover:bg-[#F7F1E3]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-mono">
                          <span
                            className={`manga-badge-shadow border-[1.5px] border-[#111111] px-1.5 py-0.5 text-[9px] font-extrabold text-[#FFFDF7] ${
                              pos.side === 'BUY' ? 'bg-[#059669]' : 'bg-[#E11D48]'
                            }`}
                          >
                            {pos.side}
                          </span>
                          <span className="text-[11px] font-extrabold text-[#111111]">
                            {pos.lots.toFixed(2)}
                          </span>
                          <span className="text-[11px] font-semibold text-[#524B3F]">
                            @ {pos.openPrice.toFixed(2)}
                          </span>
                          {pos.trailingActive && (
                            <span className="border border-[#111111] bg-[#FEF3C7] px-1 py-0.5 text-[9px] font-extrabold text-[#B45309]">
                              BE
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 font-mono text-[10px] font-medium text-[#524B3F]">
                          <span>TP {pos.tp.toFixed(2)}</span>
                          <span>SL {pos.sl.toFixed(2)}</span>
                          <span className="truncate">{pos.reason}</span>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <div className="text-right font-mono">
                          <div
                            className={`text-xs font-extrabold ${
                              pos.pnl >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'
                            }`}
                          >
                            {fmtSignedUsd(pos.pnl)}
                          </div>
                          <div className="text-[10px] font-medium text-[#524B3F]">
                            {pos.pips >= 0 ? '+' : ''}
                            {pos.pips.toFixed(1)}p
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => robot.closePosition(pos.id)}
                          title="Close position"
                          className="manga-btn bg-[#FFFDF7] p-1 text-[#111111] hover:bg-[#E11D48] hover:text-[#FFFDF7]"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === 'chat' && (
              <div className="divide-y-[1.5px] divide-[#111111]/15">
                {audience.messages.length === 0 ? (
                  <div className="flex h-20 flex-col items-center justify-center text-center">
                    <span className="font-mono text-xs font-bold text-[#524B3F]">
                      Listening to @{audience.handle}
                    </span>
                    <span className="text-[10px] font-medium text-[#78716C]">
                      BUY / SELL / CLOSE comments and gifts react live
                    </span>
                  </div>
                ) : (
                  audience.messages.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-2 px-3 py-1.5 text-[11px] hover:bg-[#F7F1E3]"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-1.5">
                        {m.giftIcon && (
                          <img
                            src={m.giftIcon}
                            alt={m.giftName || 'gift'}
                            className="h-4 w-4 shrink-0 border border-[#111111] bg-[#FFFDF7] object-contain"
                          />
                        )}
                        <div className="min-w-0 flex-1 truncate">
                          <span className="font-bold text-[#111111]">{m.nickname}</span>
                          {m.uniqueId && m.uniqueId !== m.nickname && (
                            <span className="ml-1 font-mono text-[9px] font-medium text-[#78716C]">
                              @{m.uniqueId}
                            </span>
                          )}{' '}
                          <span className="font-medium text-[#524B3F]">{m.text}</span>
                        </div>
                      </div>
                      {m.intent !== 'CHAT' && (
                        <span
                          className={`shrink-0 border border-[#111111] px-1.5 py-0.5 font-mono text-[9px] font-extrabold text-[#FFFDF7] ${
                            m.intent === 'BUY'
                              ? 'bg-[#059669]'
                              : m.intent === 'SELL'
                                ? 'bg-[#E11D48]'
                                : m.intent === 'GIFT' || m.intent === 'CLOSE'
                                  ? 'bg-[#D97706]'
                                  : 'bg-[#1D4ED8]'
                          }`}
                        >
                          {m.intent === 'GIFT'
                            ? `${m.scaledLots?.toFixed(2) ?? '0.15'}L · $${m.scaledTpUsd ?? 4}`
                            : m.intent}
                        </span>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === 'history' && (
              <div className="divide-y-[1.5px] divide-[#111111]/15">
                {robot.closedTrades.length === 0 ? (
                  <div className="font-manga flex h-20 items-center justify-center text-sm text-[#524B3F]">
                    NO CLOSED TRADES YET
                  </div>
                ) : (
                  robot.closedTrades.map((tr) => (
                    <div
                      key={tr.id}
                      className="flex items-center justify-between px-3 py-1.5 hover:bg-[#F7F1E3]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-mono">
                          <span
                            className={`border border-[#111111] px-1.5 py-0.5 text-[9px] font-extrabold text-[#FFFDF7] ${
                              tr.side === 'BUY' ? 'bg-[#059669]' : 'bg-[#E11D48]'
                            }`}
                          >
                            {tr.side}
                          </span>
                          <span className="text-[11px] font-bold text-[#111111]">
                            {tr.lots.toFixed(2)} · {tr.openPrice.toFixed(2)} →{' '}
                            {tr.closePrice.toFixed(2)}
                          </span>
                          <span className="border border-[#111111] bg-[#F1EAD8] px-1 py-0.5 text-[9px] font-bold text-[#111111]">
                            {tr.outcome}
                          </span>
                        </div>
                        <div className="font-mono text-[10px] font-medium text-[#524B3F]">
                          {fmtTime(tr.closeTime)} · {tr.reason}
                        </div>
                      </div>
                      <div className="shrink-0 text-right font-mono">
                        <div
                          className={`text-xs font-extrabold ${
                            tr.pnl >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'
                          }`}
                        >
                          {fmtSignedUsd(tr.pnl)}
                        </div>
                        <div className="text-[10px] font-medium text-[#524B3F]">
                          {tr.pips >= 0 ? '+' : ''}
                          {tr.pips.toFixed(1)}p
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === 'log' && (
              <div className="divide-y-[1.5px] divide-[#111111]/10 font-mono text-[10px]">
                {robot.logs.map((log) => (
                  <div key={log.id} className="flex gap-2 px-3 py-1">
                    <span className="shrink-0 font-bold text-[#78716C]">{fmtTime(log.time)}</span>
                    <span
                      className={
                        log.level === 'profit'
                          ? 'font-bold text-[#059669]'
                          : log.level === 'loss'
                            ? 'font-bold text-[#E11D48]'
                            : log.level === 'signal'
                              ? 'font-bold text-[#111111]'
                              : 'font-medium text-[#524B3F]'
                      }
                    >
                      {log.message}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* TradingView-Style Terminal Settings Drawer */}
      <ControlDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        config={config}
        onChange={updateConfig}
        layout={layout}
        onLayoutChange={setLayout}
        onForceOrder={robot.forceOrder}
        onTestZap={robot.triggerTestZap}
        onCloseAll={robot.closeAll}
        onReset={robot.resetAccount}
        tiktokState={audience.connState}
        tiktokStatusMsg={audience.statusMessage}
        onReconnectTikTok={audience.reconnect}
        onSimulateJoin={audience.simulateJoin}
        onSimulateChat={audience.simulateChat}
        onSimulateGift={audience.simulateGift}
      />
    </div>
  );
}

export default App;
