import { Candle } from '../types/trading';

export interface LinePoint {
  time: number;
  value: number;
}

export function calculateEMA(candles: Candle[], period: number): LinePoint[] {
  if (candles.length === 0) return [];
  const k = 2 / (period + 1);
  const result: LinePoint[] = [];
  let ema = candles[0].close;

  for (let i = 0; i < candles.length; i++) {
    const close = candles[i].close;
    ema = i === 0 ? close : close * k + ema * (1 - k);
    result.push({
      time: candles[i].time,
      value: Number(ema.toFixed(2)),
    });
  }
  return result;
}

export function calculateRSI(candles: Candle[], period = 14): number {
  if (candles.length < period + 1) return 50;

  let gains = 0;
  let losses = 0;

  const start = Math.max(1, candles.length - period * 2);
  for (let i = start; i < candles.length; i++) {
    const diff = candles[i].close - candles[i - 1].close;
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }

  const avgGain = gains / period;
  const avgLoss = losses / period;
  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return Number((100 - 100 / (1 + rs)).toFixed(1));
}
