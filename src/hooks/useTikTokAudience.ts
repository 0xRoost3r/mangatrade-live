import { useCallback, useEffect, useRef, useState } from 'react';
import { Side } from '../types/trading';
import { playGiftReceived, playViewerJoin } from '../utils/sound';

export type AudienceIntent = 'BUY' | 'SELL' | 'CLOSE' | 'GIFT' | 'JOIN' | 'CHAT';

export interface AudienceMessage {
  id: string;
  uniqueId: string;
  nickname: string;
  text: string;
  intent: AudienceIntent;
  giftName?: string;
  giftIcon?: string;
  repeatCount?: number;
  stackCount?: number;
  scaledLots?: number;
  scaledTpUsd?: number;
  giftPoints?: number;
  timestamp: number;
  triggeredAction?: boolean;
}

export interface BotReactionBubble {
  id: string;
  text: string;
  subtext?: string;
  tone: 'buy' | 'sell' | 'gift' | 'close' | 'join' | 'info';
}

export type TikTokConnState = 'idle' | 'connecting' | 'connected' | 'offline' | 'simulating';

export interface TikTokAudienceOptions {
  streamUrl: string;
  autoConnect: boolean;
  reactEnabled: boolean;
  simulateFallback: boolean;
  soundEnabled: boolean;
  onAudienceTrade: (side: Side, reason: string) => void;
  onAudienceGiftStack: (
    count: number,
    preferredSide: Side,
    reason: string,
    scaledLots: number,
    scaledBasketTpUsd: number
  ) => void;
  onAudienceCloseAll: (byUser: string) => void;
}

const DEFAULT_SIM_USERS = [
  'minh_btc99',
  'trader_vn88',
  'linh_scalper',
  'tuan_btcusd',
  'hoang_fxpro',
  'nam_mlbb',
  'vy_crypto',
  'khoa_sniper',
  'an_nhoilenh',
  'huy_vangm5',
];

const GREETING_TEMPLATES: Array<(name: string) => { text: string; subtext: string }> = [
  (name) => ({
    text: `👋 Chào @${name} mới vào live!`,
    subtext: 'Gõ BUY / SELL hoặc tặng quà để bot nhồi lệnh ⚡',
  }),
  (name) => ({
    text: `✨ Welcome @${name} đến phòng BTCUSD!`,
    subtext: 'Tặng 🌹 để Gemini AI nhồi lệnh ngay nhé!',
  }),
  (name) => ({
    text: `🔥 Chào mừng @${name} vào săn BTC M5!`,
    subtext: 'Comment BUY / SELL / CLOSE tương tác trực tiếp!',
  }),
];

const SIM_EVENTS: Array<
  | { kind: 'chat'; text: string }
  | { kind: 'join' }
  | { kind: 'gift'; name: string; count: number; diamonds: number }
> = [
  { kind: 'join' },
  { kind: 'chat', text: 'BUY manh len anh oi 🚀' },
  { kind: 'gift', name: 'Rose 🌹', count: 3, diamonds: 3 },
  { kind: 'chat', text: 'BTC dang dep qua, SELL di bot!' },
  { kind: 'join' },
  { kind: 'chat', text: 'LONG BTCUSD M5 nao!!' },
  { kind: 'gift', name: 'TikTok 🎵', count: 1, diamonds: 1 },
  { kind: 'chat', text: 'Chot loi di bot oi CLOSE!' },
  { kind: 'join' },
  { kind: 'chat', text: 'MUA di len nao 🚀' },
  { kind: 'gift', name: 'GG ⚡', count: 5, diamonds: 5 },
  { kind: 'chat', text: 'SHORT ngay dinh nay luon 📉' },
];

export function parseHandleFromUrl(input: string): string {
  const m = input.trim().match(/tiktok\.com\/@([A-Za-z0-9._]+)/i);
  if (m) return m[1];
  return input.trim().replace(/^@/, '').split(/[/?#]/)[0] || 'mangatrade_live';
}

export function detectIntent(comment: string): AudienceIntent {
  const t = comment.toLowerCase();
  if (/(^|\s)(close|chot|chốt|cat|cắt|tp all|chốt lời)(\s|!|$)/i.test(t)) return 'CLOSE';
  if (/(^|\s)(buy|long|mua|len|lên|bay|up|bull)(\s|!|$)|🚀|🟢|📈/i.test(t)) return 'BUY';
  if (/(^|\s)(sell|short|ban|bán|xuong|xuống|sap|sập|down|bear)(\s|!|$)|📉|🔴/i.test(t)) {
    return 'SELL';
  }
  return 'CHAT';
}

/**
 * Scale lot size, number of stacked orders, and Basket TP ($) based on TikTok gift points (repeatCount * diamondCount)
 */
function calcGiftRewardTier(
  repeatCount: number,
  diamondCount: number
): { points: number; stackCount: number; scaledLots: number; scaledTpUsd: number } {
  const points = Math.max(1, repeatCount * Math.max(1, diamondCount));
  if (points >= 500) {
    return { points, stackCount: 4, scaledLots: 1.5, scaledTpUsd: 75 };
  }
  if (points >= 100) {
    return { points, stackCount: 3, scaledLots: 0.8, scaledTpUsd: 30 };
  }
  if (points >= 20) {
    return { points, stackCount: 3, scaledLots: 0.5, scaledTpUsd: 15 };
  }
  if (points >= 5) {
    return { points, stackCount: 2, scaledLots: 0.3, scaledTpUsd: 8 };
  }
  if (points >= 2) {
    return { points, stackCount: 2, scaledLots: 0.2, scaledTpUsd: 5 };
  }
  return { points, stackCount: 1, scaledLots: 0.15, scaledTpUsd: 4 };
}

export function useTikTokAudience(options: TikTokAudienceOptions) {
  const { streamUrl, autoConnect } = options;

  const [connState, setConnState] = useState<TikTokConnState>('idle');
  const [statusMessage, setStatusMessage] = useState<string>('Ready to connect');
  const [viewerCount, setViewerCount] = useState<number>(0);
  const [likeCount, setLikeCount] = useState<number>(0);
  const [messages, setMessages] = useState<AudienceMessage[]>([]);
  const [buyVotes, setBuyVotes] = useState<number>(12);
  const [sellVotes, setSellVotes] = useState<number>(10);
  const [reactionBubble, setReactionBubble] = useState<BotReactionBubble | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const lastActionAtRef = useRef<number>(0);
  const lastGreetAtRef = useRef<number>(0);
  const lastPriorityBubbleUntilRef = useRef<number>(0);
  const greetSeqRef = useRef<number>(0);
  const bubbleTimerRef = useRef<number | null>(null);
  const simTimerRef = useRef<number | null>(null);
  const buyVotesRef = useRef<number>(buyVotes);
  buyVotesRef.current = buyVotes;
  const sellVotesRef = useRef<number>(sellVotes);
  sellVotesRef.current = sellVotes;

  const optsRef = useRef(options);
  optsRef.current = options;

  const showBubble = useCallback(
    (bubble: Omit<BotReactionBubble, 'id'>, priority = false, durationMs = 3600) => {
      const now = Date.now();
      if (!priority && now < lastPriorityBubbleUntilRef.current) return;
      if (priority) {
        lastPriorityBubbleUntilRef.current = now + durationMs;
      }
      if (bubbleTimerRef.current !== null) window.clearTimeout(bubbleTimerRef.current);
      setReactionBubble({ ...bubble, id: `${now}-${Math.random()}` });
      bubbleTimerRef.current = window.setTimeout(() => {
        setReactionBubble(null);
      }, durationMs);
    },
    []
  );

  // 1. Kịch bản chào người mới vào phòng live
  const handleIncomingMember = useCallback(
    (uniqueId: string, nickname: string, bypassCooldown = false) => {
      const now = Date.now();
      const display = nickname || uniqueId || 'bạn mới';
      const canGreet =
        optsRef.current.reactEnabled &&
        (bypassCooldown || now - lastGreetAtRef.current > 4500);

      if (canGreet) {
        lastGreetAtRef.current = now;
        const tpl = GREETING_TEMPLATES[greetSeqRef.current % GREETING_TEMPLATES.length];
        greetSeqRef.current += 1;
        const msg = tpl(display);
        showBubble({ text: msg.text, subtext: msg.subtext, tone: 'join' }, bypassCooldown, 3200);
        if (optsRef.current.soundEnabled) playViewerJoin();
      }

      const item: AudienceMessage = {
        id: `join-${now}-${Math.random().toString(36).slice(2, 6)}`,
        uniqueId,
        nickname: display,
        text: 'vừa vào phòng live 👋',
        intent: 'JOIN',
        timestamp: now,
        triggeredAction: canGreet,
      };
      setMessages((prev) => [item, ...prev.slice(0, 49)]);
    },
    [showBubble]
  );

  // 2. Kịch bản tương tác chat BUY / SELL / CLOSE
  const handleIncomingChat = useCallback(
    (uniqueId: string, nickname: string, comment: string, bypassCooldown = false) => {
      if (!comment.trim()) return;
      const intent = detectIntent(comment);
      const now = Date.now();
      let triggeredAction = false;

      if (intent === 'BUY') setBuyVotes((v) => v + 1);
      if (intent === 'SELL') setSellVotes((v) => v + 1);

      const canAct =
        optsRef.current.reactEnabled &&
        (bypassCooldown || now - lastActionAtRef.current > 6500);
      const display = nickname || uniqueId || 'Viewer';

      if (canAct && intent === 'BUY') {
        lastActionAtRef.current = now;
        triggeredAction = true;
        showBubble(
          {
            text: `⚡ BUY theo ${display}!`,
            subtext: `"${comment.slice(0, 32)}"`,
            tone: 'buy',
          },
          true
        );
        optsRef.current.onAudienceTrade('BUY', `TikTok ${display}: BUY`);
      } else if (canAct && intent === 'SELL') {
        lastActionAtRef.current = now;
        triggeredAction = true;
        showBubble(
          {
            text: `⚡ SELL theo ${display}!`,
            subtext: `"${comment.slice(0, 32)}"`,
            tone: 'sell',
          },
          true
        );
        optsRef.current.onAudienceTrade('SELL', `TikTok ${display}: SELL`);
      } else if (canAct && intent === 'CLOSE') {
        lastActionAtRef.current = now;
        triggeredAction = true;
        showBubble(
          {
            text: `🎯 CLOSE ALL theo ${display}!`,
            subtext: `"${comment.slice(0, 32)}"`,
            tone: 'close',
          },
          true
        );
        optsRef.current.onAudienceCloseAll(display);
      }

      const item: AudienceMessage = {
        id: `${now}-${Math.random().toString(36).slice(2, 6)}`,
        uniqueId,
        nickname,
        text: comment,
        intent,
        timestamp: now,
        triggeredAction,
      };
      setMessages((prev) => [item, ...prev.slice(0, 49)]);
    },
    [showBubble]
  );

  // 3. Kịch bản cảm ơn khi tặng quà + NHỒI LỆNH + TĂNG LOT & TĂNG TP ($) THEO ĐIỂM QUÀ
  const handleIncomingGift = useCallback(
    (
      uniqueId: string,
      nickname: string,
      giftName: string,
      repeatCount = 1,
      diamondCount = 1,
      giftIcon = ''
    ) => {
      const now = Date.now();
      const display = nickname || uniqueId || 'VIP';
      const preferredSide: Side = buyVotesRef.current >= sellVotesRef.current ? 'BUY' : 'SELL';
      const tier = calcGiftRewardTier(repeatCount, diamondCount);
      let triggeredAction = false;

      if (optsRef.current.reactEnabled) {
        lastActionAtRef.current = now;
        triggeredAction = true;
        showBubble(
          {
            text: `💖 Cảm ơn ${display} (${giftName} ×${repeatCount} • ${tier.points}đ)!`,
            subtext: `⚡ NHỒI ${tier.stackCount}×${tier.scaledLots.toFixed(2)} LOT • TP > $${tier.scaledTpUsd}!`,
            tone: 'gift',
          },
          true,
          4400
        );
        if (optsRef.current.soundEnabled) playGiftReceived(tier.points);
        optsRef.current.onAudienceGiftStack(
          tier.stackCount,
          preferredSide,
          `Quà ${giftName} (${tier.points}đ) từ ${display}`,
          tier.scaledLots,
          tier.scaledTpUsd
        );
      }

      const item: AudienceMessage = {
        id: `gift-${now}-${Math.random().toString(36).slice(2, 6)}`,
        uniqueId,
        nickname: display,
        text: `tặng ${giftName} ×${repeatCount} (${tier.points}đ) → ${tier.stackCount}×${tier.scaledLots.toFixed(2)}L | TP $${tier.scaledTpUsd}`,
        intent: 'GIFT',
        giftName,
        giftIcon,
        repeatCount,
        stackCount: tier.stackCount,
        scaledLots: tier.scaledLots,
        scaledTpUsd: tier.scaledTpUsd,
        giftPoints: tier.points,
        timestamp: now,
        triggeredAction,
      };
      setMessages((prev) => [item, ...prev.slice(0, 49)]);
    },
    [showBubble]
  );

  const connect = useCallback(
    (urlOverride?: string) => {
      const targetUrl = urlOverride ?? optsRef.current.streamUrl;
      const handle = parseHandleFromUrl(targetUrl);

      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
          // ignore
        }
        wsRef.current = null;
      }

      setConnState('connecting');
      setStatusMessage(`Connecting @${handle}...`);

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws/tiktok`;

      try {
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onopen = () => {
          ws.send(JSON.stringify({ type: 'connect', input: targetUrl }));
        };

        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(String(event.data));
            if (msg.type === 'status') {
              if (msg.viewerCount > 0) setViewerCount(msg.viewerCount);
              if (msg.likeCount > 0) setLikeCount(msg.likeCount);
              if (msg.state === 'connected') {
                setConnState('connected');
                setStatusMessage(msg.message || `LIVE @${handle}`);
              } else if (msg.state === 'connecting') {
                setConnState('connecting');
                setStatusMessage(msg.message || `Connecting @${handle}...`);
              } else if (msg.state === 'offline' || msg.state === 'error') {
                setConnState(optsRef.current.simulateFallback ? 'simulating' : 'offline');
                setStatusMessage(
                  optsRef.current.simulateFallback
                    ? `Sim Audience (@${handle} offline)`
                    : msg.message || `@${handle} offline`
                );
              }
            } else if (msg.type === 'chat') {
              handleIncomingChat(msg.uniqueId, msg.nickname, msg.comment);
            } else if (msg.type === 'gift') {
              handleIncomingGift(
                msg.uniqueId,
                msg.nickname,
                msg.giftName,
                msg.repeatCount,
                msg.diamondCount,
                msg.giftIcon
              );
            } else if (msg.type === 'member') {
              handleIncomingMember(msg.uniqueId, msg.nickname);
            } else if (msg.type === 'like') {
              if (msg.totalLikeCount > 0) setLikeCount(msg.totalLikeCount);
              else setLikeCount((c) => c + (msg.likeCount || 1));
            } else if (msg.type === 'viewerCount') {
              setViewerCount(msg.viewerCount || 0);
            }
          } catch {
            // ignore malformed messages
          }
        };

        ws.onerror = () => {
          setConnState(optsRef.current.simulateFallback ? 'simulating' : 'offline');
          setStatusMessage(
            optsRef.current.simulateFallback
              ? `Sim Audience (@${handle})`
              : 'Bridge offline (run npm run bridge)'
          );
        };

        ws.onclose = () => {
          if (wsRef.current === ws) {
            wsRef.current = null;
          }
        };
      } catch {
        setConnState(optsRef.current.simulateFallback ? 'simulating' : 'offline');
        setStatusMessage('Sim Audience Mode');
      }
    },
    [handleIncomingChat, handleIncomingGift, handleIncomingMember]
  );

  // Auto-connect on mount or when streamUrl changes
  useEffect(() => {
    if (!autoConnect) return;
    connect(streamUrl);
    return () => {
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
          // ignore
        }
        wsRef.current = null;
      }
    };
  }, [autoConnect, streamUrl, connect]);

  // Auto-reconnect to stream ID every 20 seconds whenever not live-connected
  useEffect(() => {
    if (!autoConnect || connState === 'connected' || connState === 'connecting') return;
    const timer = window.setInterval(() => {
      connect(optsRef.current.streamUrl);
    }, 20_000);
    return () => window.clearInterval(timer);
  }, [autoConnect, connState, connect]);

  // Fallback Audience Simulator when TikTok room is offline & simulateFallback is enabled
  useEffect(() => {
    if (simTimerRef.current !== null) {
      window.clearInterval(simTimerRef.current);
      simTimerRef.current = null;
    }
    if (connState !== 'simulating') return;

    setViewerCount((v) => (v > 0 ? v : 428 + Math.floor(Math.random() * 220)));
    setLikeCount((l) => (l > 0 ? l : 6840));

    let idx = 0;
    simTimerRef.current = window.setInterval(() => {
      const user = DEFAULT_SIM_USERS[Math.floor(Math.random() * DEFAULT_SIM_USERS.length)];
      const sample = SIM_EVENTS[idx % SIM_EVENTS.length];
      idx += 1;

      setViewerCount((v) => Math.max(120, v + Math.floor((Math.random() - 0.45) * 14)));
      setLikeCount((l) => l + Math.floor(Math.random() * 35));

      if (sample.kind === 'join') {
        handleIncomingMember(user, user);
      } else if (sample.kind === 'gift') {
        handleIncomingGift(user, user, sample.name, sample.count, sample.diamonds);
      } else {
        handleIncomingChat(user, user, sample.text);
      }
    }, 4800);

    return () => {
      if (simTimerRef.current !== null) {
        window.clearInterval(simTimerRef.current);
        simTimerRef.current = null;
      }
    };
  }, [connState, handleIncomingChat, handleIncomingGift, handleIncomingMember]);

  useEffect(() => {
    return () => {
      if (bubbleTimerRef.current !== null) window.clearTimeout(bubbleTimerRef.current);
    };
  }, []);

  const totalVotes = Math.max(1, buyVotes + sellVotes);
  const buyPct = Math.round((buyVotes / totalVotes) * 100);
  const sellPct = 100 - buyPct;

  return {
    handle: parseHandleFromUrl(streamUrl),
    connState,
    statusMessage,
    viewerCount,
    likeCount,
    messages,
    buyPct,
    sellPct,
    reactionBubble,
    reconnect: () => connect(streamUrl),
    simulateJoin: (user = 'khach_moi_vip') => handleIncomingMember(user, user, true),
    simulateChat: (text: string, user = 'vip_viewer') =>
      handleIncomingChat(user, user, text, true),
    simulateGift: (giftName = 'Rose 🌹', count = 3, user = 'vip_fan') =>
      handleIncomingGift(user, user, giftName, count, count),
  };
}
