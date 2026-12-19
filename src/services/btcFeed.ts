import type { KLineData } from 'klinecharts';
import { Candle, FeedMode, MarketTick, RawRow } from '../types/trading';

const DEFAULT_BTC_PRICE = 96500.0;
const STITCH_GAP_LIMIT = 50;

const BINANCE_KLINES_URL =
  'https://api.binance.com/api/v3/klines?symbol=BTCUSDT&interval=5m&limit=200';
const BINANCE_WS_URL =
  'wss://stream.binance.com:9443/stream?streams=btcusdt@kline_5m/btcusdt@bookTicker';

export const M5_STEP_SEC = 300;

function alignM5(unixSec: number): number {
  return Math.floor(unixSec / M5_STEP_SEC) * M5_STEP_SEC;
}

export function candleToKLine(c: Candle): KLineData {
  return {
    timestamp: c.time * 1000,
    open: c.open,
    low: c.low,
    high: c.high,
    close: c.close,
    volume: c.volume ?? 0,
  };
}

export function rawToCandle([seconds, open, low, high, close, volume]: RawRow): Candle {
  return { time: seconds, open, low, high, close, volume };
}

/**
 * Stitches incoming live M5 ticks into the active bar cache so consecutive
 * candle opens align cleanly without micro-gaps.
 */
export function placeTick(list: RawRow[], incoming: RawRow, stepSec = M5_STEP_SEC): RawRow | null {
  const row: RawRow = [...incoming];
  const last = list[list.length - 1];
  if (last && row[0] === last[0]) {
    const prev = list[list.length - 2];
    row[1] = last[1];
    if (prev && row[0] - prev[0] === stepSec && Math.abs(row[1] - prev[4]) < STITCH_GAP_LIMIT) {
      row[1] = prev[4];
    }
    if (row[2] > last[2]) row[2] = last[2];
    if (row[3] < last[3]) row[3] = last[3];
    if (row[1] < row[2]) row[2] = row[1];
    if (row[1] > row[3]) row[3] = row[1];
    list[list.length - 1] = row;
    return row;
  }
  if (!last || row[0] > last[0]) {
    if (last && row[0] - last[0] === stepSec && Math.abs(row[1] - last[4]) < STITCH_GAP_LIMIT) {
      const close = last[4];
      row[1] = close;
      if (close < row[2]) row[2] = close;
      if (close > row[3]) row[3] = close;
    }
    list.push(row);
    if (list.length > 9000) list.shift();
    return row;
  }
  return null;
}

export function generateSimulatedHistory(anchorPrice = DEFAULT_BTC_PRICE, count = 180): RawRow[] {
  const nowSec = Math.floor(Date.now() / 1000);
  const currentBar = alignM5(nowSec);
  const rows: RawRow[] = [];

  let price = anchorPrice - (Math.random() - 0.5) * 480;
  let drift = 0;

  for (let i = count - 1; i >= 0; i--) {
    const time = currentBar - i * M5_STEP_SEC;
    drift = drift * 0.82 + (Math.random() - 0.5) * 32;
    const open = Number(price.toFixed(2));
    const step1 = (Math.random() - 0.5) * 110 + drift;
    const step2 = (Math.random() - 0.5) * 85 + drift * 0.5;
    const close = Number((open + step1 + step2).toFixed(2));
    const wickUp = Math.abs(Math.random() * 65);
    const wickDown = Math.abs(Math.random() * 65);
    const high = Number((Math.max(open, close) + wickUp).toFixed(2));
    const low = Number((Math.min(open, close) - wickDown).toFixed(2));
    const vol = Number((12 + Math.random() * 140).toFixed(2));

    rows.push([time, open, low, high, close, vol]);
    price = close;
  }

  return rows;
}

export interface FeedCallbacks {
  onHistory: (candles: Candle[], source: 'binance' | 'simulated') => void;
  onTick: (tick: MarketTick) => void;
  onStatus: (status: 'connecting' | 'connected' | 'fallback', message?: string) => void;
}

export class BtcFeed {
  private mode: FeedMode;
  private callbacks: FeedCallbacks;
  private ws: WebSocket | null = null;
  private simTimer: number | null = null;
  private watchdogTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private destroyed = false;
  private barsCache: RawRow[] = [];
  private lastBid = 0;
  private lastAsk = 0;
  private lastMsgAt = Date.now();
  private simTrend = 0;
  private simRegimeCounter = 0;

  constructor(mode: FeedMode, callbacks: FeedCallbacks) {
    this.mode = mode;
    this.callbacks = callbacks;
  }

  async start() {
    this.destroyed = false;
    this.callbacks.onStatus('connecting');

    if (this.mode === 'simulated') {
      this.startSimulated(DEFAULT_BTC_PRICE, false);
      return;
    }

    // Live 24/7 Binance BTCUSDT public market data (no API key required)
    try {
      const res = await fetch(BINANCE_KLINES_URL, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const raw = (await res.json()) as Array<Array<string | number>>;
      if (this.destroyed) return;

      const rows: RawRow[] = raw.map((k) => [
        Math.floor(Number(k[0]) / 1000),
        Number(Number(k[1]).toFixed(2)),
        Number(Number(k[3]).toFixed(2)),
        Number(Number(k[2]).toFixed(2)),
        Number(Number(k[4]).toFixed(2)),
        Number(Number(k[5]).toFixed(2)),
      ]);
      rows.sort((a, b) => a[0] - b[0]);

      if (rows.length === 0) throw new Error('Empty klines');

      this.barsCache = rows;
      const candles = rows.map(rawToCandle);
      const latest = candles[candles.length - 1];
      this.lastBid = Number((latest.close - 0.01).toFixed(2));
      this.lastAsk = Number((latest.close + 0.01).toFixed(2));

      this.callbacks.onHistory(candles, 'binance');
      this.callbacks.onTick({
        price: latest.close,
        bid: this.lastBid,
        ask: this.lastAsk,
        spread: Number((this.lastAsk - this.lastBid).toFixed(2)),
        candle: latest,
        source: 'binance',
      });

      this.connectBinanceWs();
    } catch (err) {
      if (this.destroyed) return;
      const msg = err instanceof Error ? err.message : 'Feed unavailable';
      this.startSimulated(DEFAULT_BTC_PRICE, true, msg);
    }
  }

  private connectBinanceWs() {
    if (this.destroyed) return;
    if (this.ws) {
      try {
        this.ws.onclose = null;
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }

    try {
      const ws = new WebSocket(BINANCE_WS_URL);
      this.ws = ws;

      ws.onopen = () => {
        this.lastMsgAt = Date.now();
        if (!this.destroyed) {
          this.callbacks.onStatus('connected', 'Binance BTC/USD Live');
        }
      };

      ws.onmessage = (event) => {
        if (this.destroyed) return;
        this.lastMsgAt = Date.now();
        try {
          const payload = JSON.parse(event.data as string) as {
            stream?: string;
            data?: Record<string, unknown>;
          };
          const stream = payload.stream ?? '';
          const data = payload.data;
          if (!data) return;

          if (stream.includes('kline_5m') && data.k) {
            const k = data.k as Record<string, string | number>;
            const row: RawRow = [
              Math.floor(Number(k.t) / 1000),
              Number(Number(k.o).toFixed(2)),
              Number(Number(k.l).toFixed(2)),
              Number(Number(k.h).toFixed(2)),
              Number(Number(k.c).toFixed(2)),
              Number(Number(k.v).toFixed(2)),
            ];
            const placed = placeTick(this.barsCache, row, M5_STEP_SEC);
            if (!placed) return;
            const candle = rawToCandle(placed);
            const spread = this.lastAsk > this.lastBid ? this.lastAsk - this.lastBid : 0.02;
            const bid = this.lastBid || Number((candle.close - spread / 2).toFixed(2));
            const ask = this.lastAsk || Number((candle.close + spread / 2).toFixed(2));

            this.callbacks.onTick({
              price: candle.close,
              bid,
              ask,
              spread: Number(Math.max(0.01, ask - bid).toFixed(2)),
              candle,
              source: 'binance',
            });
          } else if (stream.includes('bookTicker') && this.barsCache.length > 0) {
            const bid = Number(Number(data.b).toFixed(2));
            const ask = Number(Number(data.a).toFixed(2));
            if (bid > 0 && ask > 0) {
              this.lastBid = bid;
              this.lastAsk = ask;
              const mid = Number(((bid + ask) / 2).toFixed(2));
              const last = this.barsCache[this.barsCache.length - 1];
              const nowBar = alignM5(Math.floor(Date.now() / 1000));
              const row: RawRow =
                nowBar > last[0]
                  ? [nowBar, last[4], Math.min(last[4], mid), Math.max(last[4], mid), mid, 1]
                  : [last[0], last[1], Math.min(last[2], mid), Math.max(last[3], mid), mid, last[5]];
              const placed = placeTick(this.barsCache, row, M5_STEP_SEC);
              if (!placed) return;

              this.callbacks.onTick({
                price: mid,
                bid,
                ask,
                spread: Number(Math.max(0.01, ask - bid).toFixed(2)),
                candle: rawToCandle(placed),
                source: 'binance',
              });
            }
          }
        } catch {
          // ignore malformed frames
        }
      };

      ws.onerror = () => {
        if (!this.destroyed && !this.simTimer) {
          const anchor = this.barsCache[this.barsCache.length - 1]?.[4] ?? DEFAULT_BTC_PRICE;
          this.startSimulated(anchor, true, 'WebSocket fallback');
        }
      };

      ws.onclose = () => {
        if (!this.destroyed && this.mode === 'live' && !this.simTimer) {
          this.callbacks.onStatus('connecting', 'Reconnecting...');
          this.reconnectTimer = window.setTimeout(() => {
            if (!this.destroyed && this.mode === 'live' && !this.simTimer) {
              this.connectBinanceWs();
            }
          }, 1500);
        }
      };

      if (this.watchdogTimer !== null) window.clearInterval(this.watchdogTimer);
      this.watchdogTimer = window.setInterval(() => {
        if (
          !this.destroyed &&
          this.mode === 'live' &&
          !this.simTimer &&
          document.visibilityState !== 'hidden' &&
          Date.now() - this.lastMsgAt > 15000
        ) {
          this.connectBinanceWs();
        }
      }, 5000);
    } catch {
      const anchor = this.barsCache[this.barsCache.length - 1]?.[4] ?? DEFAULT_BTC_PRICE;
      this.startSimulated(anchor, true, 'WebSocket unavailable');
    }
  }

  private startSimulated(anchorPrice: number, isFallback: boolean, reason?: string) {
    if (this.destroyed) return;
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.close();
      this.ws = null;
    }

    const rows = generateSimulatedHistory(anchorPrice, 180);
    this.barsCache = rows;
    const candles = rows.map(rawToCandle);
    this.callbacks.onHistory(candles, 'simulated');
    this.callbacks.onStatus(
      isFallback ? 'fallback' : 'connected',
      isFallback ? `Simulated (${reason ?? 'offline'})` : 'Simulated BTCUSD M5'
    );

    this.simTimer = window.setInterval(() => {
      if (this.destroyed || this.barsCache.length === 0) return;

      this.simRegimeCounter += 1;
      if (this.simRegimeCounter % 20 === 0) {
        this.simTrend = (Math.random() - 0.5) * 18;
      }

      const last = this.barsCache[this.barsCache.length - 1];
      const nowBar = alignM5(Math.floor(Date.now() / 1000));
      const impulse = Math.random() < 0.09 ? (Math.random() - 0.5) * 48 : 0;
      const delta = (Math.random() - 0.5) * 24 + this.simTrend * 0.3 + impulse;
      const nextClose = Number((last[4] + delta).toFixed(2));

      const incoming: RawRow =
        nowBar > last[0]
          ? [nowBar, last[4], Math.min(last[4], nextClose), Math.max(last[4], nextClose), nextClose, 1]
          : [
              last[0],
              last[1],
              Math.min(last[2], nextClose),
              Math.max(last[3], nextClose),
              nextClose,
              last[5] + Math.ceil(Math.random() * 4),
            ];

      const placed = placeTick(this.barsCache, incoming, M5_STEP_SEC);
      if (!placed) return;

      const spread = Number((0.5 + Math.random() * 1.5).toFixed(2));
      const bid = Number((nextClose - spread / 2).toFixed(2));
      const ask = Number((nextClose + spread / 2).toFixed(2));

      this.callbacks.onTick({
        price: nextClose,
        bid,
        ask,
        spread,
        candle: rawToCandle(placed),
        source: 'simulated',
      });
    }, 650);
  }

  stop() {
    this.destroyed = true;
    if (this.simTimer !== null) {
      window.clearInterval(this.simTimer);
      this.simTimer = null;
    }
    if (this.watchdogTimer !== null) {
      window.clearInterval(this.watchdogTimer);
      this.watchdogTimer = null;
    }
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.onclose = null;
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }
}
