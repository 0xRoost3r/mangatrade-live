# Architecture

This document explains how data flows through `mangatrade-live`, what each module owns, and where to make changes when adding symbols, skills, or integrations.

## High-Level Data Flow

```mermaid
flowchart LR
  Binance["Binance BTCUSDT (Public REST + WS)"] --> Feed["btcFeed.ts"]
  SimFeed["Simulated M5 Generator"] -. fallback .-> Feed
  Feed --> App["App.tsx (9:16 Manga Frame)"]

  TikTok["TikTok Live Room"] --> Bridge["server/tiktok-bridge.mjs (:5174)"]
  Bridge -- "/ws/tiktok" --> Audience["useTikTokAudience.ts"]
  SimAud["Simulated Audience"] -. fallback .-> Audience
  Audience --> App

  App --> Chart["BtcChart.tsx (klinecharts)"]
  App --> Robot["useDemoRobot.ts"]
  Robot --> Overlay["GrokBotZapOverlay.tsx"]
  Audience --> Overlay
  Overlay --> Canvas["AnimeVfxCanvas.tsx (60fps)"]
  Overlay --> Sound["sound.ts (MP3 / Web Audio)"]
  Overlay -- "createPortal" --> BannerSlot["Floating P/L Banner Slot"]
```

## Core Modules

### 1. Market Data (`src/services/btcFeed.ts`)

- Fetches 200 historical 5-minute (`M5`) candles from Binance's public `BTCUSDT` endpoint (no API key required) and subscribes to `btcusdt@kline_5m` and `btcusdt@bookTicker`.
- Stitches consecutive bars (`placeTick`) so open prices align cleanly across live ticks.
- Falls back to a regime-switching random-walk M5 simulator (`generateSimulatedHistory`) when offline or when **Simulated** mode is enabled in settings.

### 2. Demo Trading Robot (`src/hooks/useDemoRobot.ts`)

- Evaluates every incoming `MarketTick` against open positions:
  - Checks `TP`, `SL`, and auto-breakeven trailing stop (activates at `+55%` of TP distance and locks `+2.0 pips`).
  - Checks Basket Take Profit (`effectiveBasketTpUsd`, which scales up when TikTok gifts arrive).
- Evaluates new entries on a cooldown (`calm` / `active` / `turbo`) using EMA(9), EMA(21), and RSI(14) from `src/services/indicators.ts`.
- Uses `BTC_CONTRACT_SIZE = 1` (`1.00 lot = 1 BTC`) and `PIP_SIZE = 10` (`1 pip = $10.00`).

### 3. Chart & Pixel Anchor (`src/components/BtcChart.tsx`)

- Wraps `klinecharts` with two themes:
  - `classic` (default): Manga paper `#FBF7EE`, crisp `#111111` ink outlines, hollow white bullish candles, solid black bearish candles.
  - `dark`: TradingView-style dark palette.
- Registers a custom `tradeLevel` overlay to draw Entry, live PnL, TP, SL, and BE lines directly on the candle pane.
- Computes pixel coordinates (`onBotAnchor`) for the live price candle and active strike targets so the Gemini bot and lightning VFX aim accurately at the exact price level.

### 4. VFX, Banners & Audio

- **`src/components/GrokBotZapOverlay.tsx`**: Renders the white-backed Gemini medallion (with try-hard `GỒNG LỖ!` straining vein/flame aura when `floatingPnl < 0`, top-left launch swoop on `Close All`), bottom-left audience speech dock, exact-level impact tags, and portals the Skill Cut-In / Victory Hype banners into the `Floating P/L` strip (`bannerSlot`) so chart positions remain unobstructed.
- **`src/components/AnimeVfxCanvas.tsx`**: Draws 60fps procedural lightning, speed lines, shockwaves, and spark shards for `kirin`, `zenitsu`, `godspeed`, `elthor`, `railgun`, and the zero-lag `redthread` Close All finisher (one thin molten thread fanned out per open position: emerald green for `BUY`, forge red for `SELL` → electric shock → simultaneous detonation).
- **`src/utils/sound.ts`**: Preloads optional custom samples from `public/sfx/<skill>.(mp3|wav|ogg)` and falls back to multi-layer Web Audio synthesis (sub-bass impact, distortion, stereo panning, filtered noise).

### 5. TikTok Live Bridge (`server/tiktok-bridge.mjs` + `src/hooks/useTikTokAudience.ts`)

- Standalone Node HTTP + WebSocket server on `127.0.0.1:5174` (proxied by Vite at `/ws/tiktok`).
- Exposes `GET /health` for quick status checks and automatically retries disconnected streams every 20 seconds.
- Broadcasts `chat`, `gift`, `like`, `member`, `viewerCount`, and `status` events to the browser.
- `useTikTokAudience.ts` maps viewer chat intents (`BUY`, `SELL`, `CLOSE`) and gift tiers directly to robot actions, with an optional simulated audience fallback when offline.

## Extending the Codebase

- **Add a new skill**: Follow the 5-step checklist in [AGENTS.md](../AGENTS.md#common-extension-tasks).
- **Add custom sound effects**: Drop `.mp3`, `.wav`, or `.ogg` files into `public/sfx/` following [public/sfx/README.md](../public/sfx/README.md).
- **Change ports**: Update `server.port` in `vite.config.ts` and `TIKTOK_BRIDGE_PORT` in `.env` (see `.env.example`).
