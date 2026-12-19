import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Candle,
  ClosedTrade,
  MarketTick,
  Position,
  RobotConfig,
  RobotLog,
  Side,
} from '../types/trading';
import { calculateEMA, calculateRSI } from '../services/indicators';
import { playElectricZap, playStopLoss, playTakeProfit } from '../utils/sound';
import { ZapEvent } from '../components/GrokBotZapOverlay';

const STARTING_BALANCE = 10000;
const BTC_CONTRACT_SIZE = 1; // 1.00 lot = 1 BTC => $1 move = $1
const PIP_SIZE = 10; // 1 pip on BTCUSD = $10.00

export interface TradeToast {
  id: string;
  kind: 'open' | 'tp' | 'sl';
  title: string;
  subtitle: string;
}

export interface WinEvent {
  id: string;
  pnl: number;
  count: number;
}

function calcPnlAndPips(side: Side, openPrice: number, markPrice: number, lots: number) {
  const dir = side === 'BUY' ? 1 : -1;
  const diff = (markPrice - openPrice) * dir;
  const pips = Number((diff / PIP_SIZE).toFixed(1));
  const pnl = Number((diff * lots * BTC_CONTRACT_SIZE).toFixed(2));
  return { pnl, pips };
}

function getCooldownMs(freq: RobotConfig['frequency']): number {
  if (freq === 'turbo') return 7500;
  if (freq === 'active') return 16000;
  return 34000;
}

export function useDemoRobot(config: RobotConfig) {
  const [balance, setBalance] = useState<number>(STARTING_BALANCE);
  const [positions, setPositions] = useState<Position[]>([]);
  const [closedTrades, setClosedTrades] = useState<ClosedTrade[]>([]);
  const [logs, setLogs] = useState<RobotLog[]>([
    {
      id: 'init-1',
      time: Date.now(),
      level: 'info',
      message: 'Demo Robot initialized on BTCUSD M5 • Waiting for live ticks...',
    },
  ]);
  const [robotStatus, setRobotStatus] = useState<string>('SCANNING M5 STRUCTURE');
  const [toast, setToast] = useState<TradeToast | null>(null);
  const [zapEvent, setZapEvent] = useState<ZapEvent | null>(null);
  const [winEvent, setWinEvent] = useState<WinEvent | null>(null);
  const [giftBoostTpUsd, setGiftBoostTpUsd] = useState<number | null>(null);

  const giftBoostTpRef = useRef<number | null>(null);
  giftBoostTpRef.current = giftBoostTpUsd;

  const configRef = useRef(config);
  configRef.current = config;

  const positionsRef = useRef<Position[]>(positions);
  positionsRef.current = positions;

  const ticketSeqRef = useRef<number>(842010);
  const lastEntryAtRef = useRef<number>(Date.now() - 8000);
  const latestTickRef = useRef<MarketTick | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const pushLog = useCallback((level: RobotLog['level'], message: string) => {
    setLogs((prev) => [
      { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, time: Date.now(), level, message },
      ...prev.slice(0, 49),
    ]);
  }, []);

  const showToast = useCallback((next: Omit<TradeToast, 'id'>) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ ...next, id: `${Date.now()}-${Math.random()}` });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const openPosition = useCallback(
    (side: Side, reason: string, tickOverride?: MarketTick, lotsOverride?: number) => {
      const tick = tickOverride ?? latestTickRef.current;
      if (!tick) return;

      const cfg = configRef.current;
      const orderLots = lotsOverride && lotsOverride > 0 ? lotsOverride : cfg.lots;
      const entryPrice = side === 'BUY' ? tick.ask : tick.bid;
      const tpDist = cfg.tpPips * PIP_SIZE;
      const slDist = cfg.slPips * PIP_SIZE;
      const tp = Number((side === 'BUY' ? entryPrice + tpDist : entryPrice - tpDist).toFixed(2));
      const sl = Number((side === 'BUY' ? entryPrice - slDist : entryPrice + slDist).toFixed(2));

      const ticket = ++ticketSeqRef.current;
      const mark = side === 'BUY' ? tick.bid : tick.ask;
      const { pnl, pips } = calcPnlAndPips(side, entryPrice, mark, orderLots);

      const pos: Position = {
        id: `pos-${ticket}`,
        ticket,
        symbol: 'BTCUSD',
        side,
        lots: orderLots,
        openPrice: entryPrice,
        currentPrice: mark,
        sl,
        tp,
        openTime: Date.now(),
        candleTime: tick.candle.time,
        pnl,
        pips,
        trailingActive: false,
        reason,
      };

      lastEntryAtRef.current = Date.now();
      setPositions((prev) => [pos, ...prev]);
      setRobotStatus(`IN ${side} #${ticket} • MONITORING TP/SL`);
      pushLog(
        'signal',
        `EXEC ${side} ${orderLots.toFixed(2)} BTCUSD @ ${entryPrice.toFixed(2)} | TP ${tp.toFixed(2)} | SL ${sl.toFixed(2)} (${reason})`
      );

      showToast({
        kind: 'open',
        title: `⚡ ROBOT ${side} ${orderLots.toFixed(2)} LOT`,
        subtitle: `BTCUSD @ ${entryPrice.toFixed(2)} • ${reason}`,
      });

      setZapEvent({
        id: `zap-${ticket}-${Date.now()}`,
        side,
        lots: orderLots,
        price: entryPrice,
        reason,
      });
    },
    [pushLog, showToast]
  );

  const finalizeClose = useCallback(
    (pos: Position, closePrice: number, outcome: ClosedTrade['outcome']) => {
      const { pnl, pips } = calcPnlAndPips(pos.side, pos.openPrice, closePrice, pos.lots);
      const closed: ClosedTrade = {
        id: `cl-${pos.ticket}-${Date.now()}`,
        ticket: pos.ticket,
        symbol: 'BTCUSD',
        side: pos.side,
        lots: pos.lots,
        openPrice: pos.openPrice,
        closePrice,
        openTime: pos.openTime,
        closeTime: Date.now(),
        candleTime: pos.candleTime,
        pnl,
        pips,
        outcome,
        reason: pos.reason,
      };

      setBalance((b) => Number((b + pnl).toFixed(2)));
      setClosedTrades((prev) => [closed, ...prev.slice(0, 59)]);

      const signed = `${pnl >= 0 ? '+' : '-'}$${Math.abs(pnl).toFixed(2)}`;
      const pipText = `${pips >= 0 ? '+' : ''}${pips.toFixed(1)} pips`;

      if (pnl >= 0) {
        pushLog('profit', `${outcome} HIT #${pos.ticket} ${pos.side} ${signed} (${pipText})`);
        showToast({
          kind: 'tp',
          title: `🎯 ${outcome} HIT ${signed}`,
          subtitle: `${pos.side} ${pos.lots.toFixed(2)} lot • ${pipText}`,
        });
        if (pnl > 0) {
          setWinEvent({ id: `win-${pos.ticket}-${Date.now()}`, pnl, count: 1 });
        }
        if (configRef.current.soundEnabled) playTakeProfit();
      } else {
        pushLog('loss', `${outcome} HIT #${pos.ticket} ${pos.side} ${signed} (${pipText})`);
        showToast({
          kind: 'sl',
          title: `🛡️ ${outcome} CLOSED ${signed}`,
          subtitle: `${pos.side} ${pos.lots.toFixed(2)} lot • Risk Controlled`,
        });
        if (configRef.current.soundEnabled) playStopLoss();
      }
    },
    [pushLog, showToast]
  );

  const closePosition = useCallback(
    (id: string) => {
      const target = positionsRef.current.find((p) => p.id === id);
      if (!target) return;
      const tick = latestTickRef.current;
      const closePrice = tick
        ? target.side === 'BUY'
          ? tick.bid
          : tick.ask
        : target.currentPrice;

      setPositions((prev) => prev.filter((p) => p.id !== id));
      finalizeClose(target, closePrice, 'MANUAL');
    },
    [finalizeClose]
  );

  const closeAll = useCallback(() => {
    const current = positionsRef.current;
    if (current.length === 0) return;
    const tick = latestTickRef.current;

    const zapTargets = current.map((pos) => {
      const closePrice = tick ? (pos.side === 'BUY' ? tick.bid : tick.ask) : pos.currentPrice;
      const { pnl } = calcPnlAndPips(pos.side, pos.openPrice, closePrice, pos.lots);
      return { price: pos.openPrice, side: pos.side, pnl };
    });
    const totalPnl = Number(zapTargets.reduce((s, t) => s + (t.pnl ?? 0), 0).toFixed(2));
    const totalLots = Number(current.reduce((s, p) => s + p.lots, 0).toFixed(2));

    setZapEvent({
      id: `closeall-zap-${Date.now()}`,
      mode: 'closeAll',
      side: current[0].side,
      lots: totalLots,
      price: tick?.price ?? current[0].currentPrice,
      totalPnl,
      targets: zapTargets,
      reason: 'Close All Positions',
    });
    if (configRef.current.soundEnabled) playElectricZap();

    setPositions([]);
    for (const pos of current) {
      const closePrice = tick ? (pos.side === 'BUY' ? tick.bid : tick.ask) : pos.currentPrice;
      finalizeClose(pos, closePrice, 'MANUAL');
    }
    setRobotStatus('ALL POSITIONS CLOSED • SCANNING');
  }, [finalizeClose]);

  const resetAccount = useCallback(() => {
    setPositions([]);
    setClosedTrades([]);
    setBalance(STARTING_BALANCE);
    lastEntryAtRef.current = Date.now() - 4000;
    setRobotStatus('DEMO RESET • SCANNING M5');
    pushLog('warn', 'Demo account reset to $10,000.00');
  }, [pushLog]);

  // Process every live market tick
  const onMarketTick = useCallback(
    (tick: MarketTick, history: Candle[]) => {
      latestTickRef.current = tick;
      const cfg = configRef.current;

      // 1. Update open positions, check trailing stop & TP/SL hits
      if (positionsRef.current.length > 0) {
        const toClose: Array<{ pos: Position; price: number; outcome: ClosedTrade['outcome'] }> = [];
        const nextPositions: Position[] = [];

        for (const pos of positionsRef.current) {
          const mark = pos.side === 'BUY' ? tick.bid : tick.ask;
          const { pnl, pips } = calcPnlAndPips(pos.side, pos.openPrice, mark, pos.lots);

          // Check TP hit
          const hitTp = pos.side === 'BUY' ? mark >= pos.tp : mark <= pos.tp;
          if (hitTp) {
            toClose.push({ pos, price: pos.tp, outcome: 'TP' });
            continue;
          }

          // Check SL / Trailing hit
          const hitSl = pos.side === 'BUY' ? mark <= pos.sl : mark >= pos.sl;
          if (hitSl) {
            toClose.push({
              pos,
              price: pos.sl,
              outcome: pos.trailingActive && pnl >= 0 ? 'TRAIL' : 'SL',
            });
            continue;
          }

          // Trailing stop / Breakeven activation at +55% of TP
          let sl = pos.sl;
          let trailingActive = pos.trailingActive;
          const tpTargetPips = Math.abs(pos.tp - pos.openPrice) / PIP_SIZE;
          if (cfg.trailingStop && !trailingActive && pips >= tpTargetPips * 0.55) {
            trailingActive = true;
            const lockDist = 2.0 * PIP_SIZE;
            sl = Number(
              (pos.side === 'BUY' ? pos.openPrice + lockDist : pos.openPrice - lockDist).toFixed(2)
            );
            pushLog('info', `TRAIL #${pos.ticket} SL moved to ${sl.toFixed(2)} (+2.0 pips locked)`);
          }

          nextPositions.push({
            ...pos,
            currentPrice: mark,
            pnl,
            pips,
            sl,
            trailingActive,
          });
        }

        // Basket Take Profit: uses gift-boosted TP target if active, otherwise config.basketTpUsd ($3)
        const effectiveBasketTp = Math.max(cfg.basketTpUsd, giftBoostTpRef.current ?? 0);
        const totalFloating = Number(
          nextPositions.reduce((sum, p) => sum + p.pnl, 0).toFixed(2)
        );
        if (
          cfg.enabled &&
          effectiveBasketTp > 0 &&
          nextPositions.length > 0 &&
          totalFloating > effectiveBasketTp
        ) {
          const closedCount = nextPositions.length;
          const closedBatch: ClosedTrade[] = nextPositions.map((p) => ({
            id: `cl-${p.ticket}-${Date.now()}`,
            ticket: p.ticket,
            symbol: 'BTCUSD',
            side: p.side,
            lots: p.lots,
            openPrice: p.openPrice,
            closePrice: p.currentPrice,
            openTime: p.openTime,
            closeTime: Date.now(),
            candleTime: p.candleTime,
            pnl: p.pnl,
            pips: p.pips,
            outcome: 'TP',
            reason: `Basket TP > $${effectiveBasketTp.toFixed(0)}`,
          }));

          const totalLots = Number(nextPositions.reduce((s, p) => s + p.lots, 0).toFixed(2));
          setZapEvent({
            id: `basket-tp-zap-${Date.now()}`,
            mode: 'closeAll',
            side: nextPositions[0].side,
            lots: totalLots,
            price: tick.price,
            totalPnl: totalFloating,
            targets: nextPositions.map((p) => ({
              price: p.openPrice,
              side: p.side,
              pnl: p.pnl,
            })),
            reason: `Basket TP > $${effectiveBasketTp.toFixed(0)}`,
          });

          setPositions([]);
          setGiftBoostTpUsd(null);
          setBalance((b) => Number((b + totalFloating).toFixed(2)));
          setClosedTrades((prev) => [...closedBatch, ...prev].slice(0, 60));
          setRobotStatus(`BASKET TP HIT +$${totalFloating.toFixed(2)} • SCANNING`);
          pushLog(
            'profit',
            `BASKET TP HIT! Closed ${closedCount} position${closedCount > 1 ? 's' : ''} • Total +$${totalFloating.toFixed(2)} (> $${effectiveBasketTp.toFixed(2)})`
          );
          showToast({
            kind: 'tp',
            title: `🎯 BASKET TP +$${totalFloating.toFixed(2)}`,
            subtitle: `Closed all ${closedCount} open position${closedCount > 1 ? 's' : ''} (> $${effectiveBasketTp.toFixed(0)})`,
          });
          setWinEvent({
            id: `win-basket-${Date.now()}`,
            pnl: totalFloating,
            count: closedCount,
          });
          if (cfg.soundEnabled) {
            playElectricZap();
            playTakeProfit();
          }

          for (const item of toClose) {
            finalizeClose(item.pos, item.price, item.outcome);
          }
          return;
        }

        setPositions(nextPositions);
        for (const item of toClose) {
          finalizeClose(item.pos, item.price, item.outcome);
        }
      }

      // 2. Evaluate auto-entry signal when Robot is enabled
      if (!cfg.enabled) {
        setRobotStatus('ROBOT PAUSED • MANUAL MODE');
        return;
      }

      const openCount = positionsRef.current.length;
      if (openCount >= cfg.maxOpenTrades) {
        setRobotStatus(`MANAGING ${openCount} OPEN ORDER${openCount > 1 ? 'S' : ''}`);
        return;
      }

      const elapsed = Date.now() - lastEntryAtRef.current;
      const cooldown = getCooldownMs(cfg.frequency);
      if (elapsed < cooldown) {
        const remainSec = Math.ceil((cooldown - elapsed) / 1000);
        setRobotStatus(`SCANNING BTCUSD M5 • NEXT SIGNAL ~${remainSec}s`);
        return;
      }

      if (history.length < 25) return;

      const ema9 = calculateEMA(history, 9);
      const ema21 = calculateEMA(history, 21);
      const rsi = calculateRSI(history, 14);
      const lastEma9 = ema9[ema9.length - 1]?.value ?? tick.price;
      const lastEma21 = ema21[ema21.length - 1]?.value ?? tick.price;
      const prevBar = history[history.length - 2];
      const currBar = tick.candle;

      const bullishTrend = lastEma9 >= lastEma21;
      const bullishMomentum = currBar.close >= currBar.open;

      let side: Side;
      let reason: string;

      if (rsi < 34) {
        side = 'BUY';
        reason = `RSI Oversold (${rsi}) + M5 Support`;
      } else if (rsi > 66) {
        side = 'SELL';
        reason = `RSI Overbought (${rsi}) + M5 Supply`;
      } else if (bullishTrend && bullishMomentum) {
        side = 'BUY';
        reason = `MA9 > MA21 Bullish Scalp`;
      } else if (!bullishTrend && !bullishMomentum) {
        side = 'SELL';
        reason = `MA9 < MA21 Bearish Scalp`;
      } else if (prevBar && currBar.close > prevBar.high) {
        side = 'BUY';
        reason = `M5 High Breakout`;
      } else if (prevBar && currBar.close < prevBar.low) {
        side = 'SELL';
        reason = `M5 Low Breakdown`;
      } else {
        side = bullishTrend ? 'BUY' : 'SELL';
        reason = bullishTrend ? 'AI Momentum Long' : 'AI Momentum Short';
      }

      openPosition(side, reason, tick);
    },
    [finalizeClose, openPosition, pushLog]
  );

  const floatingPnl = Number(positions.reduce((acc, p) => acc + p.pnl, 0).toFixed(2));
  const equity = Number((balance + floatingPnl).toFixed(2));
  const todayProfit = Number((balance - STARTING_BALANCE).toFixed(2));
  const wins = closedTrades.filter((t) => t.pnl > 0).length;
  const winRate = closedTrades.length > 0 ? Math.round((wins / closedTrades.length) * 100) : 0;

  const triggerTestZap = useCallback(() => {
    const tick = latestTickRef.current;
    const side: Side = Math.random() >= 0.5 ? 'BUY' : 'SELL';
    const price = tick ? tick.price : 96500.0;
    setZapEvent({
      id: `test-zap-${Date.now()}`,
      side,
      lots: configRef.current.lots,
      price,
      reason: 'Preview Zap',
    });
    if (configRef.current.soundEnabled) playElectricZap();
  }, []);

  const stackOrders = useCallback(
    (
      count: number,
      preferredSide: Side,
      reason: string,
      scaledLots?: number,
      scaledBasketTpUsd?: number
    ) => {
      const existing = positionsRef.current;
      const side: Side = existing.length > 0 ? existing[0].side : preferredSide;
      const maxTotalPositions = 6;
      const allowed = Math.max(1, Math.min(count, maxTotalPositions - existing.length));

      // Boost Basket TP ($) target proportionally to gift points (stacks upward if bigger gift arrives)
      if (scaledBasketTpUsd && scaledBasketTpUsd > 0) {
        setGiftBoostTpUsd((prev) => Math.max(prev ?? configRef.current.basketTpUsd, scaledBasketTpUsd));
      }

      for (let i = 0; i < allowed; i++) {
        const label = allowed > 1 ? `${reason} (#${i + 1}/${allowed})` : reason;
        if (i === 0) {
          openPosition(side, label, undefined, scaledLots);
        } else {
          window.setTimeout(() => {
            openPosition(side, label, undefined, scaledLots);
          }, i * 420);
        }
      }
    },
    [openPosition]
  );

  const effectiveBasketTpUsd = Math.max(config.basketTpUsd, giftBoostTpUsd ?? 0);

  return {
    balance,
    equity,
    floatingPnl,
    todayProfit,
    winRate,
    positions,
    closedTrades,
    logs,
    robotStatus,
    toast,
    zapEvent,
    winEvent,
    effectiveBasketTpUsd,
    isGiftTpBoosted: giftBoostTpUsd !== null && giftBoostTpUsd > config.basketTpUsd,
    onMarketTick,
    forceOrder: (side: Side, reason = 'Manual Demo Trigger') => openPosition(side, reason),
    stackOrders,
    triggerTestZap,
    closePosition,
    closeAll,
    resetAccount,
  };
}
