import React, { useEffect, useRef, useState } from 'react';
import {
  init,
  dispose,
  registerOverlay,
  utils,
  type Chart,
  type KLineData,
  type DeepPartial,
  type Styles,
} from 'klinecharts';
import { Candle, ChartTheme, Position } from '../types/trading';
import { candleToKLine } from '../services/btcFeed';
import type { ChartBotAnchor, PixelZapTarget, ZapTarget } from './GrokBotZapOverlay';

let tradeLevelRegistered = false;

/**
 * Custom live trade-level overlay (Entry + live PnL + TP + SL),
 * tuned for crisp legibility on mobile screens in TikTok Live Studio.
 */
function ensureTradeLevelOverlay() {
  if (tradeLevelRegistered) return;
  tradeLevelRegistered = true;

  registerOverlay({
    name: 'tradeLevel',
    totalStep: 2,
    needDefaultPointFigure: false,
    needDefaultXAxisFigure: false,
    needDefaultYAxisFigure: false,
    createPointFigures: ({ coordinates, bounding, overlay }) => {
      const y = coordinates[0]?.y;
      if (y == null) return [];
      const data = (overlay.extendData || {}) as {
        color?: string;
        dashed?: boolean;
        text?: string;
        pnl?: string;
        pnlColor?: string;
        badgeBg?: string;
        badgeBorder?: string;
      };
      const color = data.color || '#38bdf8';
      const head = String(data.text || '');
      const badgeBg = data.badgeBg || 'rgba(8, 13, 24, 0.92)';
      const badgeBorder = data.badgeBorder || color;

      const figures: Array<Record<string, unknown>> = [
        {
          type: 'line',
          attrs: { coordinates: [{ x: 0, y }, { x: bounding.width, y }] },
          styles: {
            style: data.dashed ? 'dashed' : 'solid',
            dashedValue: [4, 3],
            color,
            size: 1.2,
          },
          ignoreEvent: true,
        },
        {
          type: 'text',
          attrs: { x: 6, y: y - 2, text: head, align: 'left', baseline: 'bottom' },
          styles: {
            style: 'fill',
            color,
            size: 10,
            weight: 'bold',
            family: "'JetBrains Mono', Consolas, monospace",
            backgroundColor: badgeBg,
            borderColor: badgeBorder,
            borderSize: 1,
            borderRadius: 3,
            paddingLeft: 4,
            paddingRight: 4,
            paddingTop: 1,
            paddingBottom: 1,
          },
          ignoreEvent: true,
        },
      ];

      if (data.pnl) {
        const width = Math.ceil(utils.calcTextWidth(head, 10)) + 14;
        figures.push({
          type: 'text',
          attrs: {
            x: 6 + width,
            y: y - 2,
            text: String(data.pnl),
            align: 'left',
            baseline: 'bottom',
          },
          styles: {
            style: 'fill',
            color: data.pnlColor || color,
            size: 10,
            weight: 'bold',
            family: "'JetBrains Mono', Consolas, monospace",
            backgroundColor: badgeBg,
            borderColor: data.pnlColor || badgeBorder,
            borderSize: 1,
            borderRadius: 3,
            paddingLeft: 4,
            paddingRight: 4,
            paddingTop: 1,
            paddingBottom: 1,
          },
          ignoreEvent: true,
        });
      }

      return figures as never;
    },
    createYAxisFigures: ({ coordinates, bounding, overlay, yAxis }) => {
      const data = (overlay.extendData || {}) as {
        tag?: boolean;
        color?: string;
        price?: string;
      };
      if (!data.tag || !coordinates[0]) return [];
      const fromZero = Boolean(yAxis?.isFromZero?.());
      return [
        {
          type: 'text',
          attrs: {
            x: fromZero ? 0 : bounding.width,
            y: coordinates[0].y,
            text: String(data.price || ''),
            align: fromZero ? 'left' : 'right',
            baseline: 'middle',
          },
          styles: {
            style: 'fill',
            color: '#ffffff',
            size: 10,
            weight: 'bold',
            family: "'JetBrains Mono', Consolas, monospace",
            backgroundColor: data.color || '#0a246a',
            borderRadius: 2,
            paddingLeft: 4,
            paddingRight: 4,
            paddingTop: 2,
            paddingBottom: 2,
          },
          ignoreEvent: true,
        },
      ] as never;
    },
  });
}

function getThemeStyles(theme: ChartTheme): DeepPartial<Styles> {
  if (theme === 'classic') {
    return {
      grid: {
        show: true,
        horizontal: { show: true, size: 1, color: '#e2dac7', style: 'dashed', dashedValue: [2, 3] },
        vertical: { show: true, size: 1, color: '#e2dac7', style: 'dashed', dashedValue: [2, 3] },
      },
      candle: {
        type: 'candle_solid',
        bar: {
          upColor: '#fffdf7',
          downColor: '#111111',
          noChangeColor: '#78716c',
          upBorderColor: '#111111',
          downBorderColor: '#111111',
          noChangeBorderColor: '#111111',
          upWickColor: '#111111',
          downWickColor: '#111111',
          noChangeWickColor: '#111111',
        },
        priceMark: {
          show: true,
          high: { show: true, color: '#111111', textSize: 10 },
          low: { show: true, color: '#111111', textSize: 10 },
          last: {
            show: true,
            upColor: '#059669',
            downColor: '#e11d48',
            noChangeColor: '#111111',
            line: { show: true, style: 'dashed', dashedValue: [3, 3], size: 1.2 },
            text: { show: true, style: 'fill', color: '#fffdf7', size: 11, weight: 'bold' },
          },
        },
        tooltip: { showRule: 'none' },
      },
      indicator: {
        tooltip: { showRule: 'none' },
        bars: [
          {
            style: 'fill',
            borderStyle: 'solid',
            borderSize: 1,
            upColor: '#e5dcc6',
            downColor: '#111111',
            noChangeColor: '#78716c',
          },
        ],
        lines: [
          { size: 1.8, color: '#1d4ed8', style: 'solid', dashedValue: [2, 2], smooth: false },
          { size: 1.4, color: '#d97706', style: 'dashed', dashedValue: [4, 2], smooth: false },
          { size: 1, color: '#111111', style: 'solid', dashedValue: [2, 2], smooth: false },
        ],
      },
      xAxis: {
        axisLine: { show: true, color: '#111111', size: 1.5 },
        tickLine: { show: true, color: '#111111', size: 1.5, length: 4 },
        tickText: { color: '#111111', size: 10, weight: 'bold', family: "'JetBrains Mono', monospace" },
      },
      yAxis: {
        axisLine: { show: true, color: '#111111', size: 1.5 },
        tickLine: { show: true, color: '#111111', size: 1.5, length: 4 },
        tickText: { color: '#111111', size: 10, weight: 'bold', family: "'JetBrains Mono', monospace" },
      },
      separator: { size: 2, color: '#111111', fill: true },
      crosshair: {
        show: true,
        horizontal: {
          show: true,
          line: { show: true, style: 'dashed', dashedValue: [3, 3], size: 1, color: '#111111' },
          text: { show: true, style: 'fill', color: '#fffdf7', backgroundColor: '#111111', size: 10 },
        },
        vertical: {
          show: true,
          line: { show: true, style: 'dashed', dashedValue: [3, 3], size: 1, color: '#111111' },
          text: { show: true, style: 'fill', color: '#fffdf7', backgroundColor: '#111111', size: 10 },
        },
      },
    };
  }

  // Authentic TradingView Supercharts Dark Palette (#131722 / #1E222D / #089981 / #F23645)
  return {
    grid: {
      show: true,
      horizontal: { show: true, size: 1, color: '#1E222D', style: 'solid', dashedValue: [2, 2] },
      vertical: { show: true, size: 1, color: '#1E222D', style: 'solid', dashedValue: [2, 2] },
    },
    candle: {
      type: 'candle_solid',
      bar: {
        upColor: '#089981',
        downColor: '#F23645',
        noChangeColor: '#787B86',
        upBorderColor: '#089981',
        downBorderColor: '#F23645',
        noChangeBorderColor: '#787B86',
        upWickColor: '#089981',
        downWickColor: '#F23645',
        noChangeWickColor: '#787B86',
      },
      priceMark: {
        show: true,
        high: { show: true, color: '#787B86', textSize: 10 },
        low: { show: true, color: '#787B86', textSize: 10 },
        last: {
          show: true,
          upColor: '#089981',
          downColor: '#F23645',
          noChangeColor: '#787B86',
          line: { show: true, style: 'dashed', dashedValue: [3, 3], size: 1 },
          text: { show: true, style: 'fill', color: '#FFFFFF', size: 11, weight: 'bold' },
        },
      },
      tooltip: { showRule: 'none' },
    },
    indicator: {
      tooltip: { showRule: 'none' },
      bars: [
        {
          style: 'fill',
          borderStyle: 'solid',
          borderSize: 1,
          upColor: 'rgba(8, 153, 129, 0.35)',
          downColor: 'rgba(242, 54, 69, 0.35)',
          noChangeColor: 'rgba(120, 123, 134, 0.35)',
        },
      ],
      lines: [
        { size: 1.5, color: '#2962FF', style: 'solid', dashedValue: [2, 2], smooth: false },
        { size: 1.5, color: '#F7931A', style: 'solid', dashedValue: [3, 3], smooth: false },
        { size: 1, color: '#787B86', style: 'dashed', dashedValue: [2, 2], smooth: false },
      ],
    },
    xAxis: {
      axisLine: { show: true, color: '#2A2E39', size: 1 },
      tickLine: { show: true, color: '#2A2E39', size: 1, length: 4 },
      tickText: { color: '#787B86', size: 10, family: "'JetBrains Mono', monospace" },
    },
    yAxis: {
      axisLine: { show: true, color: '#2A2E39', size: 1 },
      tickLine: { show: true, color: '#2A2E39', size: 1, length: 4 },
      tickText: { color: '#B2B5BE', size: 10, family: "'JetBrains Mono', monospace" },
    },
    separator: { size: 1, color: '#2A2E39', fill: true },
    crosshair: {
      show: true,
      horizontal: {
        show: true,
        line: { show: true, style: 'dashed', dashedValue: [3, 3], size: 1, color: '#787B86' },
        text: { show: true, style: 'fill', color: '#FFFFFF', backgroundColor: '#2A2E39', size: 10 },
      },
      vertical: {
        show: true,
        line: { show: true, style: 'dashed', dashedValue: [3, 3], size: 1, color: '#787B86' },
        text: { show: true, style: 'fill', color: '#FFFFFF', backgroundColor: '#2A2E39', size: 10 },
      },
    },
  };
}

function fmtSignedUsd(val: number): string {
  const abs = Math.abs(val).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return (val >= 0 ? '+$' : '-$') + abs;
}

function formatCountdown(): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const rem = 300 - (nowSec % 300);
  const m = Math.floor(rem / 60);
  const s = rem % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export interface ChartStreamBus {
  getHistory: () => Candle[];
  subscribeTick: (listener: (candle: Candle) => void) => () => void;
}

interface BtcChartProps {
  bus: ChartStreamBus;
  historyVersion: number;
  positions: Position[];
  showMa: boolean;
  showVol: boolean;
  theme: ChartTheme;
  bid: number;
  ask: number;
  spread: number;
  rsi: number;
  feedSource: 'binance' | 'simulated';
  feedStatus: 'connecting' | 'connected' | 'fallback';
  /** Exact price level to aim the lightning strike at (e.g. entry price or live price) */
  targetPrice?: number;
  /** Optional list of position levels to zap simultaneously on Close All */
  zapTargets?: ZapTarget[];
  onBotAnchor?: (anchor: ChartBotAnchor) => void;
}

export const BtcChart: React.FC<BtcChartProps> = ({
  bus,
  historyVersion,
  positions,
  showMa,
  showVol,
  theme,
  bid,
  ask,
  spread,
  rsi,
  feedSource,
  feedStatus,
  targetPrice,
  zapTargets,
  onBotAnchor,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<Chart | null>(null);
  const busRef = useRef<ChartStreamBus>(bus);
  busRef.current = bus;
  const onBotAnchorRef = useRef(onBotAnchor);
  onBotAnchorRef.current = onBotAnchor;
  const targetPriceRef = useRef<number | undefined>(targetPrice);
  targetPriceRef.current = targetPrice;
  const zapTargetsRef = useRef<ZapTarget[] | undefined>(zapTargets);
  zapTargetsRef.current = zapTargets;
  const computeAnchorRef = useRef<(() => void) | null>(null);

  const [countdown, setCountdown] = useState<string>(formatCountdown);
  const prevBidRef = useRef<number>(bid);
  const [priceDir, setPriceDir] = useState<'up' | 'down' | 'flat'>('flat');

  useEffect(() => {
    const t = window.setInterval(() => setCountdown(formatCountdown()), 1000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (bid > prevBidRef.current) setPriceDir('up');
    else if (bid < prevBidRef.current) setPriceDir('down');
    prevBidRef.current = bid;
  }, [bid]);

  // Initialize klinecharts once
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    ensureTradeLevelOverlay();
    const chart = init(el, {
      locale: 'en-US',
      timezone: 'Asia/Bangkok',
    });
    if (!chart) return;
    chartRef.current = chart;

    chart.setStyles(getThemeStyles(theme));
    chart.setSymbol({ ticker: 'BTCUSD', pricePrecision: 2, volumePrecision: 2 });
    chart.setPeriod({ span: 5, type: 'minute' });

    const computeBotAnchor = () => {
      const cb = onBotAnchorRef.current;
      if (!cb || !containerRef.current) return;
      const width = containerRef.current.clientWidth;
      const height = containerRef.current.clientHeight;
      if (width <= 0 || height <= 0) return;

      const dataList = chart.getDataList();
      if (dataList.length === 0) return;

      const lastIdx = dataList.length - 1;
      const left5Idx = Math.max(0, lastIdx - 5);
      const lastBar = dataList[lastIdx];
      const left5Bar = dataList[left5Idx];

      // Always aim lightning at the exact current / entry price level
      const strikePrice =
        targetPriceRef.current && targetPriceRef.current > 0
          ? targetPriceRef.current
          : lastBar.close;

      const coords = chart.convertToPixel(
        [
          { dataIndex: lastIdx, value: strikePrice },
          { dataIndex: left5Idx, value: left5Bar.high },
        ],
        { paneId: 'candle_pane' }
      );

      if (!Array.isArray(coords) || coords.length < 2) return;
      const targetPt = coords[0];
      const left5Pt = coords[1];
      if (targetPt?.x == null || targetPt?.y == null || left5Pt?.x == null) return;

      // Keep exact Y of current price level (minimal bounds clamp only at canvas edges)
      const clampedTargetX = Math.max(40, Math.min(width - 12, targetPt.x));
      const clampedTargetY = Math.max(12, Math.min(height - 12, targetPt.y));

      // Place bot on the left, exactly 5 candles away from the live candle
      const rawBotX = left5Pt.x;
      const clampedBotX = Math.max(38, Math.min(clampedTargetX - 28, rawBotX));
      const refY = left5Pt.y != null ? Math.min(left5Pt.y, clampedTargetY) : clampedTargetY;
      const clampedBotY = Math.max(76, Math.min(height - 54, refY - 46));

      // Convert any Close All multi-zap position levels to exact pixel coordinates
      const extraTargets = zapTargetsRef.current;
      let multiTargets: PixelZapTarget[] | undefined;
      if (extraTargets && extraTargets.length > 0) {
        const extraCoords = chart.convertToPixel(
          extraTargets.map((t) => ({ dataIndex: lastIdx, value: t.price })),
          { paneId: 'candle_pane' }
        );
        if (Array.isArray(extraCoords)) {
          multiTargets = extraTargets
            .map((t, i) => {
              const pt = extraCoords[i];
              if (pt?.y == null) return null;
              // Fan X slightly for stacked positions so every bolt & label stays readable
              const xOffset = (i - (extraTargets.length - 1) / 2) * 14;
              const px = Math.max(40, Math.min(width - 14, clampedTargetX + xOffset));
              const py = Math.max(12, Math.min(height - 12, pt.y));
              return { ...t, x: Math.round(px), y: Math.round(py) };
            })
            .filter((item): item is PixelZapTarget => item !== null);
        }
      }

      cb({
        botX: Math.round(clampedBotX),
        botY: Math.round(clampedBotY),
        targetX: Math.round(clampedTargetX),
        targetY: Math.round(clampedTargetY),
        multiTargets,
        width,
        height,
      });
    };
    computeAnchorRef.current = computeBotAnchor;

    let unsubTick: (() => void) | null = null;
    chart.setDataLoader({
      getBars: ({ type, callback }) => {
        if (type !== 'init') {
          callback([], false);
          return;
        }
        const history = busRef.current.getHistory();
        callback(history.map(candleToKLine), false);
        window.requestAnimationFrame(computeBotAnchor);
      },
      subscribeBar: ({ callback }) => {
        if (unsubTick) unsubTick();
        unsubTick = busRef.current.subscribeTick((candle) => {
          callback(candleToKLine(candle));
          window.requestAnimationFrame(computeBotAnchor);
        });
      },
      unsubscribeBar: () => {
        if (unsubTick) {
          unsubTick();
          unsubTick = null;
        }
      },
    });

    chart.subscribeAction('onVisibleRangeChange', computeBotAnchor);
    chart.subscribeAction('onZoom', computeBotAnchor);
    chart.subscribeAction('onScroll', computeBotAnchor);

    const ro = new ResizeObserver(() => {
      chart.resize();
      window.requestAnimationFrame(computeBotAnchor);
    });
    ro.observe(el);

    return () => {
      if (unsubTick) unsubTick();
      chart.unsubscribeAction('onVisibleRangeChange', computeBotAnchor);
      chart.unsubscribeAction('onZoom', computeBotAnchor);
      chart.unsubscribeAction('onScroll', computeBotAnchor);
      ro.disconnect();
      dispose(el);
      chartRef.current = null;
    };
  }, []);

  // Reload chart data when history arrives or feed mode switches
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || historyVersion === 0) return;
    chart.setPeriod({ span: 5, type: 'minute' });
  }, [historyVersion]);

  // Recompute exact strike pixel immediately when targetPrice or Close All targets change
  useEffect(() => {
    if (computeAnchorRef.current) {
      window.requestAnimationFrame(computeAnchorRef.current);
    }
  }, [targetPrice, zapTargets, bid, historyVersion]);

  // Apply theme dynamically
  useEffect(() => {
    chartRef.current?.setStyles(getThemeStyles(theme));
  }, [theme]);

  // Toggle MA(9, 21) indicator
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    chart.removeIndicator({ paneId: 'candle_pane', name: 'MA' });
    if (showMa) {
      chart.createIndicator({ name: 'MA', paneId: 'candle_pane', calcParams: [9, 21] }, true);
    }
  }, [showMa]);

  // Toggle Volume pane
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    chart.removeIndicator({ paneId: 'volume_pane', name: 'VOL' });
    if (showVol) {
      chart.createIndicator({ name: 'VOL', paneId: 'volume_pane', calcParams: [] });
    }
  }, [showVol]);

  // Render live tradeLevel overlays (Entry + live PnL + TP + SL)
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    chart.removeOverlay({ groupId: 'demo-robot-positions' });
    const dataList: KLineData[] = chart.getDataList();
    if (!dataList.length) return;
    const t0 = dataList[0].timestamp;

    const isClassic = theme === 'classic';
    const badgeBg = isClassic ? '#fffdf7' : '#1E222D';

    for (const pos of positions) {
      const isBuy = pos.side === 'BUY';
      const entryColor = isBuy ? (isClassic ? '#059669' : '#089981') : isClassic ? '#e11d48' : '#F23645';
      const pnlColor = pos.pnl >= 0 ? (isClassic ? '#059669' : '#089981') : isClassic ? '#e11d48' : '#F23645';

      chart.createOverlay({
        name: 'tradeLevel',
        groupId: 'demo-robot-positions',
        lock: true,
        points: [{ timestamp: t0, value: pos.openPrice }],
        extendData: {
          color: entryColor,
          dashed: false,
          tag: true,
          text: `${isBuy ? 'BUY' : 'SELL'} ${pos.lots.toFixed(2)}`,
          pnl: fmtSignedUsd(pos.pnl),
          pnlColor,
          price: pos.openPrice.toFixed(2),
          badgeBg,
          badgeBorder: entryColor,
        },
      });

      if (pos.tp > 0) {
        chart.createOverlay({
          name: 'tradeLevel',
          groupId: 'demo-robot-positions',
          lock: true,
          points: [{ timestamp: t0, value: pos.tp }],
          extendData: {
            color: isClassic ? '#0a246a' : '#2962FF',
            dashed: true,
            tag: true,
            text: `TP ${pos.tp.toFixed(2)}`,
            price: pos.tp.toFixed(2),
            badgeBg,
            badgeBorder: isClassic ? '#0a246a' : '#2962FF',
          },
        });
      }

      if (pos.sl > 0) {
        chart.createOverlay({
          name: 'tradeLevel',
          groupId: 'demo-robot-positions',
          lock: true,
          points: [{ timestamp: t0, value: pos.sl }],
          extendData: {
            color: pos.trailingActive ? '#F7931A' : isClassic ? '#6b7280' : '#F23645',
            dashed: true,
            tag: true,
            text: pos.trailingActive ? `BE ${pos.sl.toFixed(2)}` : `SL ${pos.sl.toFixed(2)}`,
            price: pos.sl.toFixed(2),
            badgeBg,
            badgeBorder: pos.trailingActive ? '#F7931A' : '#F23645',
          },
        });
      }
    }
  }, [positions, theme, historyVersion]);

  const isClassic = theme === 'classic';
  const priceColor =
    priceDir === 'up'
      ? isClassic
        ? 'text-emerald-700'
        : 'text-[#089981]'
      : priceDir === 'down'
        ? isClassic
          ? 'text-rose-700'
          : 'text-[#F23645]'
        : isClassic
          ? 'text-slate-900'
          : 'text-[#D1D4DC]';

  return (
    <div
      className={`relative h-full w-full overflow-hidden ${
        isClassic ? 'manga-paper' : 'bg-[#131722]'
      }`}
    >
      {/* Manga Caption Box / TradingView Top-Left Legend Strip */}
      <div
        className={`pointer-events-none absolute top-2 left-2.5 z-10 flex flex-col gap-0.5 ${
          isClassic
            ? 'manga-badge-shadow border-[1.5px] border-[#111111] bg-[#FFFDF7]/95 px-2 py-1'
            : ''
        }`}
      >
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span
            className={
              isClassic
                ? 'font-manga text-[15px] leading-none text-[#111111]'
                : 'font-semibold tracking-tight text-[#D1D4DC]'
            }
          >
            BTCUSD
          </span>
          <span className={isClassic ? 'font-bold text-[#111111]' : 'text-[#787B86]'}>·</span>
          <span className={`font-mono text-[11px] font-bold ${isClassic ? 'text-[#524B3F]' : 'text-[#787B86]'}`}>
            5m
          </span>
          <span className={isClassic ? 'font-bold text-[#111111]' : 'text-[#787B86]'}>·</span>
          <span
            className={`flex items-center gap-1 font-mono text-[10px] font-bold ${
              feedSource === 'binance' && feedStatus === 'connected'
                ? isClassic
                  ? 'text-[#059669]'
                  : 'text-[#089981]'
                : isClassic
                  ? 'text-[#1D4ED8]'
                  : 'text-[#2962FF]'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 ${isClassic ? 'border border-[#111111]' : 'rounded-full'} ${
                feedSource === 'binance' && feedStatus === 'connected'
                  ? isClassic
                    ? 'bg-[#059669]'
                    : 'bg-[#089981]'
                  : isClassic
                    ? 'bg-[#1D4ED8]'
                    : 'bg-[#2962FF]'
              }`}
            />
            {feedSource === 'binance' ? 'LIVE' : 'SIM'}
          </span>
          <span className={`font-mono text-[10px] font-semibold ${isClassic ? 'text-[#524B3F]' : 'text-[#787B86]'}`}>
            {countdown}
          </span>
        </div>

        {/* Clean Bid / Ask / Spread / Indicators */}
        <div className="flex flex-wrap items-baseline gap-2 font-mono">
          <span className={`text-[15px] font-extrabold tracking-tight ${priceColor}`}>
            {bid > 0 ? bid.toFixed(2) : '-----.--'}
          </span>
          <span className={`text-[10px] font-semibold ${isClassic ? 'text-[#524B3F]' : 'text-[#787B86]'}`}>
            ASK <span className={isClassic ? 'text-[#111111]' : 'text-[#B2B5BE]'}>{ask > 0 ? ask.toFixed(2) : '---'}</span>
          </span>
          <span className={`text-[10px] font-semibold ${isClassic ? 'text-[#524B3F]' : 'text-[#787B86]'}`}>
            SP <span className={isClassic ? 'text-[#111111]' : 'text-[#B2B5BE]'}>{spread.toFixed(2)}</span>
          </span>
          {showMa && (
            <span className="hidden items-center gap-2 text-[10px] font-bold sm:inline-flex">
              <span className={isClassic ? 'text-[#1D4ED8]' : 'text-[#2962FF]'}>MA9</span>
              <span className={isClassic ? 'text-[#D97706]' : 'text-[#F7931A]'}>MA21</span>
              <span className={isClassic ? 'text-[#524B3F]' : 'text-[#787B86]'}>RSI {rsi.toFixed(0)}</span>
            </span>
          )}
        </div>
      </div>

      {/* klinecharts Canvas */}
      <div ref={containerRef} className="h-full w-full" />
    </div>
  );
};
