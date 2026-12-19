# Custom Skill Sound FX

Drop real `.mp3`, `.wav`, or `.ogg` sound effect files into this folder using the exact names below:

- `kirin.mp3` — Sasuke Raiton: Kirin (thunder dragon / heavy storm strike)
- `zenitsu.mp3` — Zenitsu Thunderclap & Flash (katana unsheathe + thunder dash)
- `godspeed.mp3` — Killua Godspeed / Kanmuru (rapid electric zap / dash)
- `elthor.mp3` — Enel El Thor (sky pillar thunder slam)
- `railgun.mp3` — Misaka Railgun (coin flip ping + electromagnetic cannon blast)

The terminal (`src/utils/sound.ts`) automatically preloads and plays these files respecting the Volume slider. If a file is missing, it falls back seamlessly to the built-in multi-layer Web Audio synthesis.
