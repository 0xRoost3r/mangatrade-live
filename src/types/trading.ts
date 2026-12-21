export interface Candle {
  /** Unix timestamp in seconds (start of 5m bar) */
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}

/** Compact OHLCV bar tuple: [seconds, open, low, high, close, volume] */
export type RawRow = [
  seconds: number,
  open: number,
  low: number,
  high: number,
  close: number,
  volume: number,
];

export type Side = 'BUY' | 'SELL';

export type FeedMode = 'live' | 'simulated';

export type LayoutMode = 'tiktok' | 'desktop';

export type ChartTheme = 'dark' | 'classic';

export type TradeFrequency = 'calm' | 'active' | 'turbo';

export type FlashSkill = 'auto' | 'kirin' | 'zenitsu' | 'godspeed' | 'elthor' | 'railgun' | 'redthread';

export interface Position {
  id: string;
  ticket: number;
  symbol: 'BTCUSD';
  side: Side;
  lots: number;
  openPrice: number;
  currentPrice: number;
  sl: number;
  tp: number;
  openTime: number; // ms
  candleTime: number; // unix sec of entry M5 candle
  pnl: number;
  pips: number;
  trailingActive: boolean;
  reason: string;
}

export interface ClosedTrade {
  id: string;
  ticket: number;
  symbol: 'BTCUSD';
  side: Side;
  lots: number;
  openPrice: number;
  closePrice: number;
  openTime: number;
  closeTime: number;
  candleTime: number;
  pnl: number;
  pips: number;
  outcome: 'TP' | 'SL' | 'TRAIL' | 'MANUAL';
  reason: string;
}

export interface RobotLog {
  id: string;
  time: number;
  level: 'info' | 'signal' | 'profit' | 'loss' | 'warn';
  message: string;
}

export interface RobotConfig {
  enabled: boolean;
  botName: string;
  accountLabel: string;
  lots: number;
  tpPips: number;
  slPips: number;
  basketTpUsd: number;
  maxOpenTrades: number;
  frequency: TradeFrequency;
  trailingStop: boolean;
  soundEnabled: boolean;
  soundVolume: number;
  showMa: boolean;
  showVol: boolean;
  feedMode: FeedMode;
  chartTheme: ChartTheme;
  showSafeZone: boolean;
  tiktokSafePadding: boolean;
  showGrokBot: boolean;
  flashSkill: FlashSkill;
  tiktokStreamUrl: string;
  audienceReactEnabled: boolean;
  simulateAudienceFallback: boolean;
}

export interface MarketTick {
  price: number;
  bid: number;
  ask: number;
  spread: number;
  candle: Candle;
  source: 'binance' | 'simulated';
}
