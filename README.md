<img src="assets/icon.svg" width="64" height="64" alt="">

# Emberfall — Mobile WoW-Like RPG

A one-handed, Classic WoW-inspired mobile RPG built for stealthy desk and commute sessions.

## Features

- **4 Classic Classes**: Warrior (Rage + Sudden Death Execute), Mage (Mana + Hot Streak instant Pyroblast), Rogue (Energy + 5-Combo-Point Eviscerate), and Priest (Mana + Shadow Word: Pain & Surge of Light).
- **Authentic Combat Loop**: Global Cooldown (GCD), spell cast bars, auto-attack swing timer, DoTs, shields, procs, floating crit combat text, and **interruptible enemy/boss spellcasts**.
- **5 Azeroth-Inspired Zones & Bosses**: Elwynn Vale (*Hogger*), Westfall Barrens (*Captain VanCleef*), Duskwood Hollow (*Stitches*), Stranglethorn Wilds (*King Bangalash*), and Molten Core Depths (*Ragnaros the Emberlord*).
- **Quests, Paperdoll Loot & Talents**: Yellow `!` / `?` quests, 6 WoW item rarities (Poor to Legendary) with green upgrade arrows (`▲`) and one-tap Quick Equip, 3-tier class talent trees, and a Goldshire Innkeeper.
- **Work-Ready Features**:
  - **Boss Key (Spreadsheet Stealth Mode)**: Tap the Briefcase icon (or press `Esc` / `B`) to instantly disguise the screen as `Q4_Ops_Forecast_2026_Final.xlsx`.
  - **Auto-Battle Toggle**: Let smart combat AI grind (even silently behind Stealth Mode).
  - **Offline Patrol & Rested XP**: Auto-saves to `localStorage` and rewards Rested XP (2x blue XP bar) plus patrol loot when you come back.
  - **Muted by Default**: Procedural Web Audio SFX starts muted so it never gives you away at work.

## Play Locally or on Your Phone

```bash
npm install
npm run dev
```

Open the local URL in your browser (frames cleanly in mobile portrait mode on desktop) or open the **Network** URL shown by Vite on your phone to play full-screen and **Add to Home Screen**.

## Scripts

- `npm run dev` — Start Vite dev server (`--host` enabled for mobile LAN play)
- `npm test` — Run unit tests (`vitest`)
- `npm run build` — Type-check and build production bundle
