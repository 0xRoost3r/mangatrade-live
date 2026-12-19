# Contributing

Thanks for helping improve `mangatrade-live`! Both human contributors and AI coding agents are welcome.

## Before You Start

1. Read [README.md](./README.md) for local setup.
2. Read [AGENTS.md](./AGENTS.md) and [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) to understand the 9:16 layout invariants, Manga Book design tokens, and module boundaries.

## Development Workflow

1. Fork the repository and create a feature branch:

   ```bash
   git checkout -b feat/your-change
   ```

2. Install dependencies and start the dev server:

   ```bash
   npm install
   npm run dev
   ```

3. If your change touches TikTok Live events, run the local bridge in a second terminal:

   ```bash
   npm run bridge
   ```

4. Verify your changes before opening a pull request:

   ```bash
   npm run check
   npm run build
   ```

## Pull Request Checklist

- Keep changes focused and minimal; avoid unrelated reformatting.
- Confirm `npm run check` and `npm run build` pass with zero errors.
- Confirm the 9:16 TikTok portrait view (`http://localhost:5188`) has no overlapping banners over chart candles or open positions.
- If you add a new visual effect or UI change, include a short screenshot or clip in the PR description.
- Never commit `.env` files, personal tokens, or real trading credentials.
