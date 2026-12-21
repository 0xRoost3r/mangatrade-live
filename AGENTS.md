# AGENTS.md

Operational guide for AI coding agents working in `mangatrade-live`.

## Project Overview

`mangatrade-live` is a 9:16 portrait live-streaming demo trading terminal styled like a **Manga Book**, built with **React 18 + TypeScript + Vite 6 + Tailwind CSS v4 + klinecharts**. It pairs a live 24/7 **BTCUSD M5** chart (Binance `BTCUSDT` with simulated fallback), an automated demo trading robot, 5 Sakuga anime lightning skills, and an optional local **TikTok Live** WebSocket bridge (`server/tiktok-bridge.mjs`).

This is a **demo/entertainment simulator**. Never add real brokerage keys, real money execution, or live order routing.

## Commands

Run all commands from the repository root:

- `npm install` — install Node dependencies.
- `npm run dev` — start the Vite dev server on `http://localhost:5188` (`strictPort: true`, `--host`).
- `npm run bridge` — start the local TikTok Live WebSocket bridge on `ws://127.0.0.1:5174/ws/tiktok` (proxied by Vite at `/ws/tiktok`).
- `npm run typecheck` — run `tsc --noEmit`.
- `npm run check` — run TypeScript type-checking and Node syntax validation on `server/tiktok-bridge.mjs`.
- `npm run build` — run `tsc -b && vite build` into `dist/`.

Always run `npm run check && npm run build` before finishing a code change.

## Repository Map

- `src/App.tsx` — root 9:16 Manga Book terminal layout, `DEFAULT_CONFIG`, `bannerSlot` portal host, top/bottom panels.
- `src/components/BtcChart.tsx` — `klinecharts` wrapper, Manga ink (`classic`) and dark themes, live `tradeLevel` Entry/TP/SL overlays, bot pixel anchor calculation.
- `src/components/GrokBotZapOverlay.tsx` — Gemini bot medallion, skill cut-in & victory banners (portaled to `bannerHost`), TikTok reaction bubble dock, impact tags.
- `src/components/AnimeVfxCanvas.tsx` — 60fps HTML5 canvas Sakuga VFX renderer for all 5 entry skills (`kirin`, `zenitsu`, `godspeed`, `elthor`, `railgun`) plus the `redthread` Close All multi-thread finisher.
- `src/components/ControlDrawer.tsx` — Streamer Studio settings drawer (toggled with `H`).
- `src/services/btcFeed.ts` — live Binance `BTCUSDT` public M5 REST + WebSocket feed (no API key), candle stitching (`placeTick`), and simulated fallback.
- `src/services/indicators.ts` — `calculateEMA` and `calculateRSI`.
- `src/hooks/useDemoRobot.ts` — demo account state, auto-entry loop, TP/SL/breakeven/basket-TP engine.
- `src/hooks/useTikTokAudience.ts` — WebSocket client for `/ws/tiktok`, intent parser (`BUY` / `SELL` / `CLOSE`), gift tier scaling, and simulated audience fallback.
- `src/utils/sound.ts` — custom sample loader (`/sfx/<skill>.(mp3|wav|ogg)`) with multi-layer Web Audio API synthesis fallback.
- `src/types/trading.ts` — shared TypeScript interfaces (`Candle`, `Position`, `ClosedTrade`, `RobotConfig`, `MarketTick`, `FlashSkill`).
- `server/tiktok-bridge.mjs` — standalone Node WebSocket bridge wrapping `tiktok-live-connector` with `/health` endpoint and 20s auto-reconnect.
- `desktop-cast/` — optional Rust (`tao`/`wry`) native Windows 9:16 cast wrapper (`launch-tiktok-cast.ps1`).
- `public/sfx/` — drop-in folder for custom skill `.mp3`/`.wav`/`.ogg` audio files.

## Key Invariants (Do Not Break)

1. **9:16 Layout Discipline**: Preserve the vertical stack inside `src/App.tsx` (Safe-zone spacer → Header → 3-column Stat Strip → Flex-1 Chart Golden Zone → Robot Status Strip → Audience Sentiment Strip → Bottom Tabbed Panel). Never let banners or toasts obscure the chart candles or open positions.
2. **Banner Portal & Z-Index Stack**:
   - Skill Cut-In, Victory Hype, and Execution Toasts render inside the `bannerSlot` overlay centered over the 3-column `Floating P/L` strip (`z-40`/`z-50`), keeping the chart unobstructed.
   - Inside `GrokBotZapOverlay.tsx`: bottom-left dock = `z-40`, impact SFX tags = `z-30`, Gemini bot medallion = `z-20`. The bot icon must never cover readable text.
3. **Manga Book Visual System**:
   - Paper `#FBF7EE` / `#FFFDF7`, ink `#111111` (`2px`–`3px` borders), hard offset shadows (`manga-frame-shadow`, `manga-badge-shadow`, `manga-btn`), halftone utilities (`.manga-paper`, `.manga-halftone`, `.manga-halftone-dark`), display font `font-manga` (`Bangers`), tabular numbers `font-mono` (`JetBrains Mono`).
   - Default `chartTheme` is `'classic'` (Manga ink candles). Keep `'dark'` working in `ControlDrawer.tsx`.
   - Keep the Gemini medallion inner circle white (`bg-white`).
4. **BTCUSD Math (`src/hooks/useDemoRobot.ts`)**:
   - `BTC_CONTRACT_SIZE = 1` (`1.00 lot = 1 BTC`, `$1` price move = `$1` PnL per lot).
   - `PIP_SIZE = 10` (`1 pip = $10.00`). Slider ranges in `ControlDrawer.tsx` (`TP 6..45`, `SL 6..40`) map to `$60..$450` and `$60..$400`.
5. **Audio Safety (`src/utils/sound.ts`)**:
   - Always unlock `AudioContext` on user gesture and honor `masterVolume`.
   - Missing files in `public/sfx/` must silently fall back to Web Audio synthesis (never throw uncaught errors or decode HTML 404 pages).
6. **Ports**: Vite runs on `5188` (`vite.config.ts`); TikTok bridge runs on `5174` (`TIKTOK_BRIDGE_PORT`). Keep Vite's `/ws/tiktok` proxy aligned with `server/tiktok-bridge.mjs`.

## Common Extension Tasks

- **Add a new anime skill**:
  1. Add the skill key to `FlashSkill` in `src/types/trading.ts`.
  2. Add metadata (`name`, `jp`, `anime`, `color`) in `FLASH_SKILL_META` (`src/components/GrokBotZapOverlay.tsx`).
  3. Add palette + canvas renderer branch in `src/components/AnimeVfxCanvas.tsx`.
  4. Add Web Audio synth branch + `SKILL_LIST` entry in `src/utils/sound.ts`.
  5. Add selector option in `src/components/ControlDrawer.tsx`.
- **Port the Close All `redthread` finisher**: See [docs/RED_THREAD_SKILL.md](./docs/RED_THREAD_SKILL.md).
- **Switch trading symbol**: Update feed URLs & anchor price in `src/services/btcFeed.ts`, contract/pip constants in `src/hooks/useDemoRobot.ts`, ticker/precision in `src/components/BtcChart.tsx`, and symbol union in `src/types/trading.ts`.
