import React from 'react';
import {
  X,
  Play,
  Pause,
  TrendingUp,
  TrendingDown,
  RotateCcw,
  Trash2,
  Smartphone,
  Monitor,
  Zap,
  Radio,
  Gift,
  UserPlus,
} from 'lucide-react';
import { FlashSkill, LayoutMode, RobotConfig, Side, TradeFrequency } from '../types/trading';
import type { TikTokConnState } from '../hooks/useTikTokAudience';

interface ControlDrawerProps {
  open: boolean;
  onClose: () => void;
  config: RobotConfig;
  onChange: (patch: Partial<RobotConfig>) => void;
  layout: LayoutMode;
  onLayoutChange: (mode: LayoutMode) => void;
  onForceOrder: (side: Side) => void;
  onTestZap: () => void;
  onCloseAll: () => void;
  onReset: () => void;
  tiktokState: TikTokConnState;
  tiktokStatusMsg: string;
  onReconnectTikTok: () => void;
  onSimulateJoin: () => void;
  onSimulateChat: (text: string) => void;
  onSimulateGift: () => void;
}

const LOT_PRESETS = [0.05, 0.1, 0.2, 0.5, 1.0];
const FREQ_OPTIONS: Array<{ id: TradeFrequency; label: string }> = [
  { id: 'calm', label: 'Calm' },
  { id: 'active', label: 'Active' },
  { id: 'turbo', label: 'Turbo' },
];
const FLASH_SKILL_OPTIONS: Array<{ id: FlashSkill; label: string }> = [
  { id: 'auto', label: 'Auto (All + Finisher)' },
  { id: 'kirin', label: 'Kirin (Sasuke)' },
  { id: 'zenitsu', label: 'Nhất Thiểm (Zenitsu)' },
  { id: 'godspeed', label: 'Godspeed (Killua)' },
  { id: 'elthor', label: 'El Thor (Enel)' },
  { id: 'railgun', label: 'Railgun (Misaka)' },
  { id: 'redthread', label: 'Chỉ Đỏ (Close All)' },
];

export const ControlDrawer: React.FC<ControlDrawerProps> = ({
  open,
  onClose,
  config,
  onChange,
  layout,
  onLayoutChange,
  onForceOrder,
  onTestZap,
  onCloseAll,
  onReset,
  tiktokState,
  tiktokStatusMsg,
  onReconnectTikTok,
  onSimulateJoin,
  onSimulateChat,
  onSimulateGift,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#111111]/65"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="manga-paper flex h-full w-full max-w-[344px] flex-col border-l-[3px] border-[#111111] text-[#111111]"
        style={{ boxShadow: '-6px 0 0 #000000' }}
      >
        {/* Manga Chapter Header */}
        <div className="manga-halftone flex items-center justify-between border-b-2 border-[#111111] px-4 py-3">
          <div>
            <h2 className="font-manga text-[20px] leading-none tracking-wide text-[#111111] uppercase">
              Terminal Settings
            </h2>
            <p className="mt-1 font-mono text-[10px] font-semibold text-[#524B3F]">
              Press{' '}
              <kbd className="manga-badge-shadow border-[1.5px] border-[#111111] bg-[#FFFDF7] px-1 font-mono text-[10px] font-bold text-[#111111]">
                H
              </kbd>{' '}
              to toggle panel
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="manga-btn bg-[#FFFDF7] p-1.5 text-[#111111] hover:bg-[#E11D48] hover:text-[#FFFDF7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-3.5 text-xs">
          {/* Demo Notice */}
          <div className="manga-badge-shadow border-2 border-[#111111] border-l-[5px] border-l-[#F59E0B] bg-[#FFFDF7] px-3 py-2 font-mono text-[10px] font-medium text-[#524B3F]">
            <span className="font-extrabold text-[#111111]">DEMO ACCOUNT:</span> Simulated order
            execution for live chart broadcast.
          </div>

          {/* Robot Execution */}
          <div className="space-y-2">
            <div className="font-manga text-[14px] leading-none tracking-wide text-[#111111] uppercase">
              Execution
            </div>
            <button
              type="button"
              onClick={() => onChange({ enabled: !config.enabled })}
              className={`manga-btn flex w-full items-center justify-center gap-2 py-2 text-xs font-extrabold uppercase ${
                config.enabled
                  ? 'bg-[#1D4ED8] text-[#FFFDF7]'
                  : 'bg-[#FFFDF7] text-[#111111]'
              }`}
            >
              {config.enabled ? (
                <>
                  <Pause className="h-3.5 w-3.5" /> Auto Execution On
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" /> Auto Execution Paused
                </>
              )}
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onForceOrder('BUY')}
                className="manga-btn flex items-center justify-center gap-1.5 bg-[#059669] py-1.5 font-mono text-[11px] font-extrabold text-[#FFFDF7]"
              >
                <TrendingUp className="h-3.5 w-3.5" /> BUY {config.lots.toFixed(2)}
              </button>
              <button
                type="button"
                onClick={() => onForceOrder('SELL')}
                className="manga-btn flex items-center justify-center gap-1.5 bg-[#E11D48] py-1.5 font-mono text-[11px] font-extrabold text-[#FFFDF7]"
              >
                <TrendingDown className="h-3.5 w-3.5" /> SELL {config.lots.toFixed(2)}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onCloseAll}
                className="manga-btn flex items-center justify-center gap-1.5 bg-[#FFFDF7] py-1.5 text-[11px] font-bold text-[#111111]"
              >
                <Trash2 className="h-3.5 w-3.5 text-[#E11D48]" /> Close All
              </button>
              <button
                type="button"
                onClick={onReset}
                className="manga-btn flex items-center justify-center gap-1.5 bg-[#FFFDF7] py-1.5 text-[11px] font-bold text-[#111111]"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#524B3F]" /> Reset $10K
              </button>
            </div>
          </div>

          {/* TikTok Live Audience */}
          <div className="space-y-2 border-t-2 border-[#111111] pt-3">
            <div className="flex items-center justify-between">
              <span className="font-manga text-[14px] leading-none tracking-wide text-[#111111] uppercase">
                TikTok Live Stream
              </span>
              <span
                className={`border-[1.5px] border-[#111111] px-1.5 py-0.5 font-mono text-[9px] font-extrabold ${
                  tiktokState === 'connected'
                    ? 'bg-[#059669] text-[#FFFDF7]'
                    : tiktokState === 'simulating'
                      ? 'bg-[#1D4ED8] text-[#FFFDF7]'
                      : 'bg-[#E5DCC6] text-[#524B3F]'
                }`}
              >
                {tiktokState === 'connected'
                  ? 'CONNECTED'
                  : tiktokState === 'simulating'
                    ? 'SIMULATED'
                    : tiktokState.toUpperCase()}
              </span>
            </div>

            <div className="flex gap-1.5">
              <input
                type="text"
                value={config.tiktokStreamUrl}
                onChange={(e) => onChange({ tiktokStreamUrl: e.target.value })}
                placeholder="https://www.tiktok.com/@username/live"
                className="min-w-0 flex-1 border-[1.5px] border-[#111111] bg-[#FFFDF7] px-2 py-1.5 font-mono text-[10px] font-semibold text-[#111111] placeholder:text-[#78716C] focus:border-[#1D4ED8] focus:outline-none"
              />
              <button
                type="button"
                onClick={onReconnectTikTok}
                className="manga-btn flex shrink-0 items-center gap-1 bg-[#1D4ED8] px-2.5 py-1.5 text-[10px] font-extrabold text-[#FFFDF7]"
              >
                <Radio className="h-3 w-3" /> Connect
              </button>
            </div>
            <div className="truncate font-mono text-[10px] font-medium text-[#524B3F]">
              {tiktokStatusMsg}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <label className="flex cursor-pointer items-center justify-between border-[1.5px] border-[#111111] bg-[#FFFDF7] px-2.5 py-1.5 font-semibold">
                <span className="text-[11px]">React to Chat</span>
                <input
                  type="checkbox"
                  checked={config.audienceReactEnabled}
                  onChange={(e) => onChange({ audienceReactEnabled: e.target.checked })}
                  className="accent-[#1D4ED8]"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between border-[1.5px] border-[#111111] bg-[#FFFDF7] px-2.5 py-1.5 font-semibold">
                <span className="text-[11px]">Sim Fallback</span>
                <input
                  type="checkbox"
                  checked={config.simulateAudienceFallback}
                  onChange={(e) => onChange({ simulateAudienceFallback: e.target.checked })}
                  className="accent-[#1D4ED8]"
                />
              </label>
            </div>

            <div className="grid grid-cols-5 gap-1">
              <button
                type="button"
                onClick={onSimulateJoin}
                className="manga-btn flex items-center justify-center gap-0.5 bg-[#FFFDF7] py-1 text-[10px] font-bold text-[#111111]"
              >
                <UserPlus className="h-3 w-3 text-[#524B3F]" /> Join
              </button>
              <button
                type="button"
                onClick={() => onSimulateChat('BUY manh len')}
                className="manga-btn bg-[#ECFDF5] py-1 font-mono text-[10px] font-extrabold text-[#059669]"
              >
                BUY
              </button>
              <button
                type="button"
                onClick={() => onSimulateChat('SELL ngay dinh')}
                className="manga-btn bg-[#FFF1F2] py-1 font-mono text-[10px] font-extrabold text-[#E11D48]"
              >
                SELL
              </button>
              <button
                type="button"
                onClick={() => onSimulateChat('CLOSE chot loi')}
                className="manga-btn bg-[#FFFDF7] py-1 font-mono text-[10px] font-extrabold text-[#111111]"
              >
                CLOSE
              </button>
              <button
                type="button"
                onClick={onSimulateGift}
                className="manga-btn flex items-center justify-center gap-0.5 bg-[#FEF3C7] py-1 text-[10px] font-extrabold text-[#B45309]"
              >
                <Gift className="h-3 w-3" /> Gift
              </button>
            </div>
          </div>

          {/* Layout & Theme */}
          <div className="space-y-2 border-t-2 border-[#111111] pt-3">
            <div className="font-manga text-[14px] leading-none tracking-wide text-[#111111] uppercase">
              Display &amp; Layout
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onLayoutChange('tiktok')}
                className={`manga-btn flex items-center justify-center gap-1.5 py-1.5 text-[11px] font-bold ${
                  layout === 'tiktok'
                    ? 'bg-[#111111] text-[#FFFDF7]'
                    : 'bg-[#FFFDF7] text-[#524B3F]'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" /> 9:16 Mobile
              </button>
              <button
                type="button"
                onClick={() => onLayoutChange('desktop')}
                className={`manga-btn flex items-center justify-center gap-1.5 py-1.5 text-[11px] font-bold ${
                  layout === 'desktop'
                    ? 'bg-[#111111] text-[#FFFDF7]'
                    : 'bg-[#FFFDF7] text-[#524B3F]'
                }`}
              >
                <Monitor className="h-3.5 w-3.5" /> Fullscreen
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onChange({ chartTheme: 'dark' })}
                className={`manga-btn py-1.5 text-[11px] font-bold ${
                  config.chartTheme === 'dark'
                    ? 'bg-[#111111] text-[#FFFDF7]'
                    : 'bg-[#FFFDF7] text-[#524B3F]'
                }`}
              >
                TradingView Dark
              </button>
              <button
                type="button"
                onClick={() => onChange({ chartTheme: 'classic' })}
                className={`manga-btn py-1.5 text-[11px] font-bold ${
                  config.chartTheme === 'classic'
                    ? 'bg-[#111111] text-[#FFFDF7]'
                    : 'bg-[#FFFDF7] text-[#524B3F]'
                }`}
              >
                Manga Ink Light
              </button>
            </div>

            <label className="flex cursor-pointer items-center justify-between border-[1.5px] border-[#111111] bg-[#FFFDF7] px-3 py-1.5 font-semibold">
              <span>TikTok Safe-Zone Padding</span>
              <input
                type="checkbox"
                checked={config.tiktokSafePadding}
                onChange={(e) => onChange({ tiktokSafePadding: e.target.checked })}
                className="accent-[#1D4ED8]"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between border-[1.5px] border-[#111111] bg-[#FFFDF7] px-3 py-1.5 font-semibold">
              <span>Show Safe-Zone Guide</span>
              <input
                type="checkbox"
                checked={config.showSafeZone}
                onChange={(e) => onChange({ showSafeZone: e.target.checked })}
                className="accent-[#E11D48]"
              />
            </label>

            <div className="manga-badge-shadow space-y-1.5 border-2 border-[#111111] bg-[#FFFDF7] px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <label className="flex flex-1 cursor-pointer items-center justify-between font-bold">
                  <span>Gemini Anime FX</span>
                  <input
                    type="checkbox"
                    checked={config.showGrokBot}
                    onChange={(e) => onChange({ showGrokBot: e.target.checked })}
                    className="accent-[#1D4ED8]"
                  />
                </label>
                <button
                  type="button"
                  onClick={onTestZap}
                  className="manga-btn flex items-center gap-1 bg-[#F59E0B] px-2 py-0.5 font-mono text-[10px] font-extrabold text-[#111111]"
                >
                  <Zap className="h-3 w-3" /> Test (Z)
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5 pt-1">
                {FLASH_SKILL_OPTIONS.map((sk) => (
                  <button
                    key={sk.id}
                    type="button"
                    onClick={() => onChange({ flashSkill: sk.id })}
                    className={`border-[1.5px] border-[#111111] px-2 py-1 text-left text-[10px] font-bold ${
                      config.flashSkill === sk.id
                        ? 'manga-badge-shadow bg-[#111111] text-[#FACC15]'
                        : 'bg-[#F7F1E3] text-[#524B3F] hover:text-[#111111]'
                    }`}
                  >
                    {sk.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Market Feed & Indicators */}
          <div className="space-y-2 border-t-2 border-[#111111] pt-3">
            <div className="font-manga text-[14px] leading-none tracking-wide text-[#111111] uppercase">
              Feed &amp; Indicators
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onChange({ feedMode: 'live' })}
                className={`manga-btn py-1.5 text-[11px] font-bold ${
                  config.feedMode === 'live'
                    ? 'bg-[#059669] text-[#FFFDF7]'
                    : 'bg-[#FFFDF7] text-[#524B3F]'
                }`}
              >
                Live Binance BTC
              </button>
              <button
                type="button"
                onClick={() => onChange({ feedMode: 'simulated' })}
                className={`manga-btn py-1.5 text-[11px] font-bold ${
                  config.feedMode === 'simulated'
                    ? 'bg-[#1D4ED8] text-[#FFFDF7]'
                    : 'bg-[#FFFDF7] text-[#524B3F]'
                }`}
              >
                Simulated M5
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <label className="flex cursor-pointer items-center justify-between border-[1.5px] border-[#111111] bg-[#FFFDF7] px-2 py-1.5 font-mono text-[10px] font-bold">
                <span>MA 9/21</span>
                <input
                  type="checkbox"
                  checked={config.showMa}
                  onChange={(e) => onChange({ showMa: e.target.checked })}
                  className="accent-[#1D4ED8]"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between border-[1.5px] border-[#111111] bg-[#FFFDF7] px-2 py-1.5 font-mono text-[10px] font-bold">
                <span>VOL</span>
                <input
                  type="checkbox"
                  checked={config.showVol}
                  onChange={(e) => onChange({ showVol: e.target.checked })}
                  className="accent-[#1D4ED8]"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between border-[1.5px] border-[#111111] bg-[#FFFDF7] px-2 py-1.5 font-mono text-[10px] font-bold">
                <span>Audio</span>
                <input
                  type="checkbox"
                  checked={config.soundEnabled}
                  onChange={(e) => onChange({ soundEnabled: e.target.checked })}
                  className="accent-[#1D4ED8]"
                />
              </label>
            </div>

            {config.soundEnabled && (
              <div className="border-[1.5px] border-[#111111] bg-[#FFFDF7] px-2.5 py-2">
                <div className="mb-1 flex justify-between font-mono text-[10px] font-semibold text-[#524B3F]">
                  <span>SFX Master Volume</span>
                  <span className="font-extrabold text-[#111111]">
                    {Math.round(config.soundVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={config.soundVolume}
                  onChange={(e) => onChange({ soundVolume: Number(e.target.value) })}
                  className="w-full accent-[#111111]"
                />
              </div>
            )}
          </div>

          {/* Strategy Parameters */}
          <div className="space-y-3 border-t-2 border-[#111111] pt-3 pb-2">
            <div className="font-manga text-[14px] leading-none tracking-wide text-[#111111] uppercase">
              Strategy Parameters
            </div>

            <div>
              <label className="mb-1 block font-mono text-[10px] font-bold text-[#524B3F] uppercase">
                Bot Label
              </label>
              <input
                type="text"
                value={config.botName}
                onChange={(e) => onChange({ botName: e.target.value })}
                className="w-full border-[1.5px] border-[#111111] bg-[#FFFDF7] px-2.5 py-1.5 font-mono text-xs font-bold text-[#111111] focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between font-mono text-[10px] font-bold text-[#524B3F]">
                <span className="uppercase">Order Size</span>
                <span className="font-extrabold text-[#111111]">{config.lots.toFixed(2)} lot</span>
              </div>
              <div className="grid grid-cols-5 gap-1">
                {LOT_PRESETS.map((lot) => (
                  <button
                    key={lot}
                    type="button"
                    onClick={() => onChange({ lots: lot })}
                    className={`manga-btn py-1 font-mono text-[11px] font-extrabold ${
                      config.lots === lot
                        ? 'bg-[#111111] text-[#FFFDF7]'
                        : 'bg-[#FFFDF7] text-[#111111]'
                    }`}
                  >
                    {lot}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1 font-mono text-[10px] font-bold text-[#524B3F] uppercase">
                Signal Cadence
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {FREQ_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChange({ frequency: opt.id })}
                    className={`manga-btn py-1.5 text-[11px] font-bold ${
                      config.frequency === opt.id
                        ? 'bg-[#111111] text-[#FFFDF7]'
                        : 'bg-[#FFFDF7] text-[#524B3F]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="border-[1.5px] border-[#111111] bg-[#FFFDF7] px-2.5 py-2">
              <div className="mb-1 flex justify-between font-mono text-[10px] font-bold text-[#524B3F]">
                <span>Basket Take Profit</span>
                <span className="font-extrabold text-[#059669]">
                  &gt; ${config.basketTpUsd.toFixed(0)}
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={50}
                step={1}
                value={config.basketTpUsd}
                onChange={(e) => onChange({ basketTpUsd: Number(e.target.value) })}
                className="w-full accent-[#059669]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="border-[1.5px] border-[#111111] bg-[#FFFDF7] px-2.5 py-1.5">
                <label className="mb-1 block font-mono text-[10px] font-bold text-[#059669]">
                  TP ({config.tpPips} pips)
                </label>
                <input
                  type="range"
                  min={6}
                  max={45}
                  step={1}
                  value={config.tpPips}
                  onChange={(e) => onChange({ tpPips: Number(e.target.value) })}
                  className="w-full accent-[#059669]"
                />
              </div>
              <div className="border-[1.5px] border-[#111111] bg-[#FFFDF7] px-2.5 py-1.5">
                <label className="mb-1 block font-mono text-[10px] font-bold text-[#E11D48]">
                  SL ({config.slPips} pips)
                </label>
                <input
                  type="range"
                  min={6}
                  max={40}
                  step={1}
                  value={config.slPips}
                  onChange={(e) => onChange({ slPips: Number(e.target.value) })}
                  className="w-full accent-[#E11D48]"
                />
              </div>
            </div>

            <label className="flex cursor-pointer items-center justify-between border-[1.5px] border-[#111111] bg-[#FFFDF7] px-3 py-1.5 font-semibold">
              <span>Auto Breakeven Stop</span>
              <input
                type="checkbox"
                checked={config.trailingStop}
                onChange={(e) => onChange({ trailingStop: e.target.checked })}
                className="accent-[#1D4ED8]"
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
};
