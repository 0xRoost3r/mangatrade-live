import http from 'node:http';
import { WebSocketServer } from 'ws';
import { TikTokLiveConnection, WebcastEvent, ControlEvent } from 'tiktok-live-connector';

const PORT = Number(process.env.TIKTOK_BRIDGE_PORT || 5174);

export function parseTikTokUsername(input) {
  if (!input || typeof input !== 'string') return '';
  const trimmed = input.trim();
  const urlMatch = trimmed.match(/tiktok\.com\/@([A-Za-z0-9._]+)/i);
  if (urlMatch) return urlMatch[1];
  return trimmed.replace(/^@/, '').split(/[/?#]/)[0].trim();
}

function extractUser(data) {
  const u = data?.user || {};
  const uniqueId = String(u.displayId || u.uniqueId || data?.uniqueId || u.idStr || 'viewer').trim();
  const nickname = String(u.nickname || data?.nickname || uniqueId || 'Viewer').trim();
  return { uniqueId, nickname };
}

const server = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        ok: true,
        activeUsername,
        state: currentState,
        viewerCount: lastViewerCount,
        likeCount: lastLikeCount,
      })
    );
    return;
  }
  res.writeHead(404);
  res.end('Not Found');
});

const wss = new WebSocketServer({ server, path: '/ws/tiktok' });

let activeConnection = null;
let activeUsername = '';
let currentState = 'idle';
let lastStatusMessage = '';
let lastViewerCount = 0;
let lastLikeCount = 0;
let reconnectTimer = null;
let manualDisconnect = false;
const AUTO_RECONNECT_MS = 20_000;

function clearReconnectTimer() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

function scheduleAutoReconnect() {
  clearReconnectTimer();
  if (manualDisconnect || !activeUsername) return;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    if (!manualDisconnect && activeUsername && currentState !== 'connected') {
      console.log(`[tiktok-bridge] Auto-reconnecting to @${activeUsername} (20s interval)...`);
      void connectToRoom(activeUsername, true);
    }
  }, AUTO_RECONNECT_MS);
}

function broadcast(payload) {
  const text = JSON.stringify(payload);
  for (const client of wss.clients) {
    if (client.readyState === 1) {
      client.send(text);
    }
  }
}

function setStatus(state, message = '') {
  currentState = state;
  lastStatusMessage = message;
  broadcast({
    type: 'status',
    state,
    username: activeUsername,
    message,
    viewerCount: lastViewerCount,
    likeCount: lastLikeCount,
    timestamp: Date.now(),
  });
}

function disconnectCurrent() {
  if (activeConnection) {
    try {
      activeConnection.disconnect();
    } catch {
      // ignore
    }
    activeConnection = null;
  }
}

async function connectToRoom(rawInput, isAutoRetry = false) {
  const username = parseTikTokUsername(rawInput);
  if (!username) {
    setStatus('error', 'Invalid TikTok username or URL');
    return;
  }

  manualDisconnect = false;
  clearReconnectTimer();

  // If already connected to this exact room, just send current snapshot
  if (activeConnection && activeUsername === username && currentState === 'connected') {
    setStatus('connected', lastStatusMessage);
    return;
  }

  disconnectCurrent();
  activeUsername = username;
  if (!isAutoRetry) {
    lastViewerCount = 0;
    lastLikeCount = 0;
  }
  setStatus('connecting', `${isAutoRetry ? 'Auto-reconnecting' : 'Connecting'} to @${username}...`);

  const conn = new TikTokLiveConnection(username, {
    processInitialData: true,
    enableExtendedGiftInfo: true,
    requestPollingIntervalMs: 1000,
  });
  activeConnection = conn;

  // v2 WebcastChatMessage: text is in `data.content`, user in `data.user.{nickname, displayId}`
  conn.on(WebcastEvent.CHAT, (data) => {
    const comment = String(data?.content ?? data?.comment ?? '').trim();
    if (!comment) return;
    const { uniqueId, nickname } = extractUser(data);
    broadcast({
      type: 'chat',
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      uniqueId,
      nickname,
      comment,
      timestamp: Date.now(),
    });
  });

  // v2 WebcastGiftMessage: gift metadata in `data.gift` / `data.extendedGiftInfo`
  conn.on(WebcastEvent.GIFT, (data) => {
    const giftObj = data?.gift || data?.extendedGiftInfo || data?.giftDetails || {};
    const giftType = Number(giftObj.type ?? data?.giftType ?? 0);
    const repeatEnd = Boolean(data?.repeatEnd);
    const repeatCount = Number(data?.repeatCount || data?.comboCount || 1);

    // For streakable gifts (type === 1), emit on first send (repeatCount === 1) OR final repeatEnd
    if (giftType === 1 && !repeatEnd && repeatCount > 1) return;

    const { uniqueId, nickname } = extractUser(data);
    const giftName = String(
      giftObj.name || giftObj.giftName || data?.giftName || `Gift #${data?.giftId || ''}`
    ).trim();
    const diamondCount = Number(
      giftObj.diamondCount ?? giftObj.diamond_count ?? data?.diamondCount ?? 1
    );
    const giftIcon =
      giftObj?.icon?.urlList?.[0] ||
      giftObj?.image?.urlList?.[0] ||
      giftObj?.icon?.url_list?.[0] ||
      giftObj?.image?.url_list?.[0] ||
      '';

    broadcast({
      type: 'gift',
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      uniqueId,
      nickname,
      giftName,
      giftIcon,
      repeatCount,
      diamondCount,
      timestamp: Date.now(),
    });
  });

  // v2 WebcastLikeMessage: `data.count` and `data.total`
  conn.on(WebcastEvent.LIKE, (data) => {
    const { uniqueId, nickname } = extractUser(data);
    const likeCount = Number(data?.count ?? data?.likeCount ?? 1);
    const totalLikeCount = Number(data?.total ?? data?.totalLikeCount ?? 0);
    if (totalLikeCount > lastLikeCount) lastLikeCount = totalLikeCount;
    else lastLikeCount += likeCount;

    broadcast({
      type: 'like',
      uniqueId,
      nickname,
      likeCount,
      totalLikeCount: lastLikeCount,
      timestamp: Date.now(),
    });
  });

  // v2 WebcastRoomUserSeqMessage: `data.total` is live concurrent viewers
  conn.on(WebcastEvent.ROOM_USER, (data) => {
    const count = Number(data?.total ?? data?.viewerCount ?? 0);
    if (count > 0) {
      lastViewerCount = count;
      broadcast({
        type: 'viewerCount',
        viewerCount: count,
        timestamp: Date.now(),
      });
    }
  });

  // v2 WebcastMemberMessage: viewer joined room
  conn.on(WebcastEvent.MEMBER, (data) => {
    const { uniqueId, nickname } = extractUser(data);
    const memberCount = Number(data?.memberCount ?? 0);
    if (memberCount > 0 && lastViewerCount === 0) {
      lastViewerCount = memberCount;
      broadcast({
        type: 'viewerCount',
        viewerCount: memberCount,
        timestamp: Date.now(),
      });
    }
    broadcast({
      type: 'member',
      uniqueId,
      nickname,
      timestamp: Date.now(),
    });
  });

  conn.on(WebcastEvent.STREAM_END, () => {
    if (activeConnection === conn) {
      setStatus('offline', `@${username} stream ended · retry in 20s`);
      scheduleAutoReconnect();
    }
  });

  conn.on(ControlEvent.DISCONNECTED, () => {
    if (activeConnection === conn) {
      setStatus('offline', `Disconnected @${username} · retry in 20s`);
      scheduleAutoReconnect();
    }
  });

  conn.on(ControlEvent.ERROR, (err) => {
    if (activeConnection === conn) {
      const msg = err?.info || err?.message || 'TikTok connection error';
      console.warn(`[tiktok-bridge] error for @${username}:`, msg);
    }
  });

  try {
    const state = await conn.connect();
    if (activeConnection !== conn) {
      conn.disconnect();
      return;
    }
    const roomId = state?.roomId ? String(state.roomId) : '';
    const initialViewers = Number(state?.roomInfo?.data?.user_count ?? 0);
    const initialLikes = Number(state?.roomInfo?.data?.like_count ?? 0);
    if (initialViewers > 0) lastViewerCount = initialViewers;
    if (initialLikes > 0) lastLikeCount = initialLikes;

    console.log(
      `[tiktok-bridge] Connected to @${username} (roomId=${roomId}, viewers=${lastViewerCount}, likes=${lastLikeCount})`
    );
    setStatus('connected', `LIVE @${username}${roomId ? ` (#${roomId.slice(-6)})` : ''}`);
  } catch (err) {
    if (activeConnection !== conn) return;
    const rawMsg = err?.message || String(err);
    const shortMsg = rawMsg.length > 90 ? rawMsg.slice(0, 90) + '...' : rawMsg;
    console.warn(`[tiktok-bridge] Failed to connect to @${username}:`, shortMsg);
    setStatus('offline', `Retry @${username} in 20s (${shortMsg})`);
    scheduleAutoReconnect();
  }
}

wss.on('connection', (ws) => {
  ws.send(
    JSON.stringify({
      type: 'status',
      state: currentState,
      username: activeUsername,
      message: lastStatusMessage,
      viewerCount: lastViewerCount,
      likeCount: lastLikeCount,
      timestamp: Date.now(),
    })
  );

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(String(raw));
      if (msg.type === 'connect' && msg.input) {
        void connectToRoom(msg.input);
      } else if (msg.type === 'disconnect') {
        manualDisconnect = true;
        clearReconnectTimer();
        disconnectCurrent();
        setStatus('idle', 'Disconnected');
      }
    } catch {
      // ignore invalid messages
    }
  });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[tiktok-bridge] Listening on ws://127.0.0.1:${PORT}/ws/tiktok`);
});
