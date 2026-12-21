# mangatrade-live

A Manga-Book–styled **9:16 portrait live-streaming demo trading terminal** for TikTok Live streamers and indie developers. It pairs a 24/7 live **BTCUSD M5** candlestick chart (Binance `BTCUSDT`), an automated demo trading robot, 5 Sakuga anime lightning skills, and an optional local **TikTok Live** chat and gift bridge.

<p align="center">
  <img src="./docs/demo.gif" alt="mangatrade-live executing Zenitsu, Godspeed, Railgun, Kirin, and El Thor lightning skills on a live Manga-styled BTCUSD M5 chart" width="320" />
</p>

<p align="center">
  <sub>Live capture of the 9:16 Manga Book terminal firing Sakuga lightning skills with Floating P/L cut-in banners. Also available as <a href="./docs/demo.mp4">HD MP4 (<code>docs/demo.mp4</code>)</a>.</sub>
</p>

<p align="center">
  <a href="https://t.me/buildtruocdattensaunews">
    <img src="https://img.shields.io/badge/Telegram-@buildtruocdattensaunews-26A5E4?style=for-the-badge&logo=telegram&logoColor=white" alt="Join Telegram @buildtruocdattensaunews" />
  </a>
</p>

> **Note:** This project is a **demo and entertainment simulator** (`$10,000` virtual balance). It does not connect to real brokerage accounts or place real financial orders.

## Features

- **Manga Book 9:16 UI**: High-contrast warm paper (`#FBF7EE`), ink borders, screentone halftones, hollow-white / solid-black candlesticks, and non-overlapping banners aligned over the Floating P/L strip.
- **24/7 Live Market Feed**: Streams live **BTCUSDT M5** klines and book ticker data directly from Binance's public API (no API key required), with an automatic simulated M5 fallback when offline.
- **Automated Demo Robot**: Runs EMA(9/21) + RSI(14) entries, live on-chart Entry/PnL/TP/SL overlays, auto-breakeven trailing stops, and gift-boosted Basket Take Profit.
- **Anime Lightning Skills, `redthread` Finisher & Audio**: Includes `kirin`, `zenitsu`, `godspeed`, `elthor`, and `railgun`, plus a **Close All molten-thread finisher (`redthread`)** where the bot flies to the top-left corner, fans out one thin wire per open position (`BUY` emerald green / `SELL` forge red), shocks them, and detonates them simultaneously. During drawdowns (`Floating P/L < 0`), the bot enters a try-hard **`GỒNG LỖ!`** straining aura. Supports custom `.mp3`/`.wav`/`.ogg` samples with multi-layer Web Audio synthesis fallback.
- **TikTok Live Interaction**: Connects to a live TikTok room through a local Node WebSocket bridge so viewer comments (`BUY`, `SELL`, `CLOSE`) and gifts trigger bot actions in real time.

## Before you begin

Make sure you have the following installed:

- **Node.js 20 or later** (`node -v`) and **npm** (`npm -v`)
- **Git**
- *Optional (Windows native cast window only)*: **Rust / Cargo** and PowerShell

## Quick start

To run the web terminal locally, run the following commands:

1. Clone the repository and move into the project directory:

   ```bash
   git clone https://github.com/0xRoost3r/mangatrade-live.git
   cd mangatrade-live
   ```

2. Install dependencies:

   ```bash
   npm install
   ```

3. Start the Vite development server:

   ```bash
   npm run dev
   ```

   Vite prints the local and LAN URLs:

   ```text
   ➜  Local:   http://localhost:5188/
   ➜  Network: http://<YOUR_LAN_IP>:5188/
   ```

4. **Verify your setup**: Open `http://localhost:5188/` in your browser. Confirm that live **BTCUSD** 5m candles load, the top-left badge shows **LIVE**, and pressing **`Z`** triggers a Manga skill cut-in banner and lightning animation.

## Connect live TikTok chat and gifts (optional)

By default, the terminal runs with a simulated audience fallback so you can test or stream immediately. To connect to a real TikTok Live room:

1. Open a second terminal in the repository root and start the local WebSocket bridge:

   ```bash
   npm run bridge
   ```

   Confirm the bridge prints:

   ```text
   [tiktok-bridge] Listening on ws://127.0.0.1:5174/ws/tiktok
   ```

2. In the browser at `http://localhost:5188/`, press **`H`** (or click the gear icon) to open **Streamer Studio Controls**.
3. Enter your TikTok Live URL or `@HANDLE`, then click **Reconnect**.
4. *(Optional)* To verify the bridge health endpoint, open `http://127.0.0.1:5174/health`.

To override the bridge port, copy `.env.example` to `.env` and set `TIKTOK_BRIDGE_PORT`.

## Stream in TikTok Live Studio or OBS (9:16 mobile)

1. Set your streaming canvas to **Portrait (`1080 × 1920`)**.
2. Add a **Browser Source** (or Link Source) pointing to `http://localhost:5188/` at `1080 × 1920`.
3. Press **`H`** to open **Streamer Studio Controls** and toggle **Show TikTok Overlay Guide** to verify the chart and panels sit inside the mobile safe zone.
4. Close the settings drawer (`H`) before going live.

## Keyboard shortcuts

The following shortcuts work whenever focus is outside text inputs:

| Key | Action |
| :--- | :--- |
| `H` | Open or close **Streamer Studio Controls** |
| `Z` | Trigger a test Gemini Bot lightning skill and sound FX |

## Add custom skill sound FX (optional)

The terminal synthesizes distinct Web Audio sound effects for every skill out of the box. To use your own `.mp3`, `.wav`, or `.ogg` audio clips instead, place them in `public/sfx/` with these exact filenames:

- `public/sfx/kirin.mp3`
- `public/sfx/zenitsu.mp3`
- `public/sfx/godspeed.mp3`
- `public/sfx/elthor.mp3`
- `public/sfx/railgun.mp3`

Missing files fall back automatically to the built-in Web Audio synthesizer. See [public/sfx/README.md](./public/sfx/README.md) for details.

## Scripts reference

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Start the Vite dev server on port `5188` (`--host`) |
| `npm run bridge` | Start the local TikTok Live WebSocket bridge on port `5174` |
| `npm run typecheck` | Run TypeScript type-checking (`tsc --noEmit`) |
| `npm run check` | Run TypeScript type-checking and bridge syntax check |
| `npm run build` | Type-check and build the production bundle into `dist/` |
| `npm run preview` | Preview the production bundle locally |
| `npm run cast` | *(Windows only)* Launch the native 9:16 cast window via PowerShell |

## Repository layout

```text
mangatrade-live/
├── src/
│   ├── App.tsx                  # 9:16 Manga Book layout & Floating P/L banner slot
│   ├── components/
│   │   ├── BtcChart.tsx         # klinecharts canvas, Manga ink theme, TP/SL overlays
│   │   ├── GrokBotZapOverlay.tsx# Gemini medallion, portaled cut-ins, reaction dock
│   │   ├── AnimeVfxCanvas.tsx   # 60fps HTML5 canvas VFX for all 5 skills
│   │   └── ControlDrawer.tsx    # Streamer Studio settings drawer (H)
│   ├── hooks/
│   │   ├── useDemoRobot.ts      # Demo account, auto-entry, TP/SL & basket TP engine
│   │   └── useTikTokAudience.ts # TikTok WS client, intent parser & audience simulator
│   ├── services/
│   │   ├── btcFeed.ts           # Binance BTCUSDT M5 public feed & simulated fallback
│   │   └── indicators.ts        # EMA and RSI calculations
│   ├── utils/sound.ts           # Custom sample loader + Web Audio synth fallback
│   └── types/trading.ts         # Shared TypeScript interfaces
├── server/tiktok-bridge.mjs     # Standalone TikTok Live WebSocket bridge (:5174)
├── public/sfx/                  # Optional drop-in skill audio files
├── desktop-cast/                # Optional Rust native Windows 9:16 cast wrapper
├── docs/ARCHITECTURE.md         # Dataflow diagram and extension guide
├── AGENTS.md                    # Operational guide for AI coding agents
└── CONTRIBUTING.md              # Local workflow and pull request checklist
```

## Community & updates

- **Telegram**: Join [@buildtruocdattensaunews](https://t.me/buildtruocdattensaunews) for updates, ideas, and live trading dev notes.

## Documentation & contributing

- **For AI coding agents**: Read [AGENTS.md](./AGENTS.md) before editing code.
- **Architecture & extension guide**: See [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md).
- **Contributing**: See [CONTRIBUTING.md](./CONTRIBUTING.md).
- **License**: Released under the [MIT License](./LICENSE).
