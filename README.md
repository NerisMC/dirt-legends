# JIMOTHY VR (WebXR, no Unity)

Monster-tag VR game that runs in the Meta Quest Browser (and desktop Chrome). One Node server hosts the page and the
online lobbies.

Features: hub with PLAY / SHOP / MODS panels, 3 game modes (Tag, Infection, Casual), 5 levels, 5 monster tiers,
hats + face items, cosmetic stand (try on), mirror, quick match / private / modded rooms with 4-digit codes,
coins for rounds. Mods (arm length 0.75-2.5x, speed, jump, fly) are free; they work in the hub and in MODDED
private rooms, and the server rejects long-arm tags in every other room.

**Offline (no server):** PLAY VS BOTS runs a full round against 4 bots entirely in the page. The Pages workflow publishes it as a
static site (Settings > Pages > Source: GitHub Actions), so no Render is needed. Online lobbies need the Node server.

Run: `npm install && npm start` (port 8080, or `PORT`). Test: `npm test` (lobby/round/tag/physics, 9 checks).
Deploy: Render (free) from a GitHub repo, `render.yaml` included. Open the Render URL in the Quest Browser.

Not verified: real headset use (no Quest here; only headless desktop Chrome), more than 2 players at once, and
coins are stored on the device, so they are not cheat-proof.
