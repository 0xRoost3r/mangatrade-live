# MangaTrade Live — DoraHacks Build Submission

## Quick Fields
- **Name of your Build:** `MangaTrade Live`
- **Brief description of this Build:** `A Manga-styled 9:16 live-streaming BTCUSD M5 trading terminal powered by an automated demo bot, 60fps anime lightning VFX, and real-time TikTok Live chat & gift triggers.`
- **Tags:** `Crypto`, `Trading`, `Live Streaming`, `Interactive`, `React`, `WebSocket`, `Rust`, `TikTok Live`
- **GitHub Repo:** https://github.com/0xRoost3r/mangatrade-live
- **Other (Community / Telegram):** https://t.me/buildtruocdattensaunews
- **Demo Video / GIF in repo:** `docs/demo.mp4` / `docs/demo.gif`

---

## Describe your Build (Markdown Body)

## Overview
**MangaTrade Live** turns dry, monochrome trading charts into an interactive, high-energy **9:16 Manga Book live-streaming terminal** built for TikTok Live streamers and indie developers. It combines a 24/7 live **BTCUSD M5** chart, an automated demo trading robot, **5 Sakuga anime lightning skills**, and a real-time **TikTok Live chat & gift bridge**—turning passive viewers into active co-pilots.

> **Disclaimer:** Entertainment & demo simulator only (`$10,000` virtual balance). It does not connect to real brokerage accounts or execute live financial orders.

---

## The Problem
- **Standard trading streams are visually flat:** Desktop 16:9 candlestick charts look cramped and unreadable on vertical mobile feeds like TikTok Live.
- **Viewers are passive spectators:** Most trading livestreams offer zero real-time interactivity between chat/gifts and what happens on the chart.
- **High friction to set up:** Combining live market feeds, automated strategy visualization, sound FX, and audience triggers usually requires complex OBS plugins, paid APIs, or heavy setups.

---

## How It Works
1. **24/7 Live Market Feed (`src/services/btcFeed.ts`):** Pulls 200 historical 5-minute (`M5`) candles and live klines/book tickers directly from Binance's public `BTCUSDT` REST + WebSocket API (zero API keys required). Automatically falls back to a regime-switching simulated M5 generator when offline.
2. **Automated Demo Robot (`src/hooks/useDemoRobot.ts`):** Evaluates incoming ticks using **EMA(9/21)** and **RSI(14)**, places demo orders with live Entry/TP/SL overlays, manages auto-breakeven trailing stops (`+55%` of TP distance locking `+2.0 pips`), and tracks a dynamic **Basket Take Profit**.
3. **Real-Time TikTok Live Bridge (`server/tiktok-bridge.mjs`):** A lightweight local Node.js HTTP + WebSocket bridge (`:5174`, `GET /health`, auto-reconnect every 20s) connects to any TikTok Live room via `tiktok-live-connector` and broadcasts chat, gift, like, member join, and viewer count events to the browser (with a built-in simulated audience fallback).
4. **Tiered Audience Triggers (`src/hooks/useTikTokAudience.ts`):**
   - **Chat Commands:** Detects English & Vietnamese keywords + emojis (`BUY`/`LONG`/`MUA`, `SELL`/`SHORT`/`BÁN`, `CLOSE`/`CHỐT`) to trigger live bot actions and update the real-time vote split.
   - **Gift Power-Ups:** Scales stacked orders (`1–4`, up to 6 open positions), lot size (`0.15` → `1.50`), and Basket TP target (`$4` → `$75`) proportionally to gift points (`repeatCount × diamondCount`).
5. **Manga VFX & Sound Engine:** Uses React portals to fire **Skill Cut-In / Victory Hype** banners inside the `Floating P/L` strip (never covering candles), draws 60fps procedural lightning on HTML5 Canvas aimed at the exact live price pixel coordinate, and pairs custom `.mp3`/`.wav`/`.ogg` clips with a multi-layer Web Audio synthesizer fallback.

---

## Key Features
- **Manga Book 9:16 Portrait UI (`1080 × 1920`):** High-contrast warm paper (`#FBF7EE`), `#111111` ink borders, screentone halftones, hollow-white / solid-black candles, plus a toggleable dark theme.
- **5 Anime Sakuga Lightning Skills:** `kirin`, `zenitsu`, `godspeed`, `elthor`, and `railgun` rendered at 60fps with shockwaves, speed lines, and spark shards.
- **Streamer Studio Controls (`H`) & Quick Test (`Z`):** Built-in settings drawer with a **TikTok Overlay Safe-Zone Guide** for OBS / TikTok Live Studio, plus one-key skill testing.
- **Optional Native Windows Cast Window:** Ultra-lightweight **Rust (`tao` + `wry`)** wrapper in `desktop-cast/` with PowerShell presets (`fit`, `1080p`, `2k`) for crisp portrait capture.
- **Zero-Key Setup:** Runs locally in minutes with `npm install && npm run dev` (and `npm run bridge` for live TikTok rooms).

---

## Tech Stack
- **Frontend:** React 18, TypeScript, Vite 6, Tailwind CSS v4, `klinecharts`, Lucide Icons
- **Graphics & Audio:** 60fps HTML5 Canvas (`AnimeVfxCanvas`), Web Audio API + custom sample loader
- **Live Data & Bridge:** Binance Public REST/WS (`BTCUSDT`), Node.js 20+, `ws`, `tiktok-live-connector`
- **Desktop Capture (Optional):** Rust (`tao`, `wry`), PowerShell
- **License:** MIT

---

## Links & Quick Start
- **GitHub:** https://github.com/0xRoost3r/mangatrade-live
- **Community / Updates:** https://t.me/buildtruocdattensaunews
- **Run locally:**
  ```bash
  git clone https://github.com/0xRoost3r/mangatrade-live.git
  cd mangatrade-live
  npm install
  npm run dev      # Web terminal at http://localhost:5188
  npm run bridge   # Optional TikTok Live WS bridge at ws://127.0.0.1:5174/ws/tiktok
  ```
