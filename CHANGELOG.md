# Changelog

Version labels below distinguish **released public builds** from experiments. Dates are approximate where not verified from Git history.

## 0.1.8 — Performance Alpha (current public baseline)
- Built on 0.1.7 without gameplay/networking changes.
- Added offscreen cached terrain chunks and bounded chunk cache.
- Added FPS, draw-time, zoom, and chunk-count overlay.
- Local test reported 60 FPS at both zoom extremes; deployment reported successful.

## 0.1.7 — Online Alpha
- Render deployment and multiplayer using Socket.IO.
- Persistent JSON world and character data under configurable data directory.
- Public online PvP and dummy contesting tested by two players.

## 0.1.6 — Combat Feedback
- Floating damage, hit/death effects, and combat readability improvements.

## 0.1.5 — Gold Progression
- Dummy-kill gold and permanent shop upgrades for damage, HP, cooldown.

## 0.1.4 — Continuous Fire
- Hold left click to fire repeatedly subject to cooldown.

## 0.1.3 — Fluid Combat
- Straight-line ranged projectile with cooldown and movement while firing.

## Experimental builds — **not part of stable 0.1.8**
- 0.1.8 Responsiveness Alpha, 0.1.8 Collision Fix, 0.1.9 Movement Stability explored prediction/collision changes; user chose to return to 0.1.7 movement and build Performance Alpha from that baseline.

## Next
Documentation-only release preparation; no gameplay changes planned during Stage 1.
