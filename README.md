# Hyperdrive Infinite

A Three.js solar flight game. Steer between obstacles, collect Tris and fly through the center of low tunnels for a precision streak. Consecutive passes within 320 m award up to 1,250 points each.

## Run

Use Node 24 and npm. No AI key is required.

```sh
npm ci
npm run lint
npm test
npm run build
npm start
```

Open http://127.0.0.1:3000. For development, run `PORT=3030 npm start` and `npm run dev` in separate shells. Vite forwards API requests to port 3030. Static hosting supports local play only. The archive in `reference-assets` is excluded from the game build.

## Controls

- A/D or arrow keys steer. Shift boosts. C changes camera, Q uses an emergency portal, P or Escape pauses.
- On touch screens, steer on either side of the screen or select a different steering method in Settings. Hold Boost to spend battery. Release to recharge in sunlight.
- A gem revives the craft once per flight. One research grant is available per profile. The supply pod, crate and three free Quads reset each UTC day.

## Pilot Vault

The Daily Best button opens optional backups. Each upload stores a separate SQLite snapshot and returns a private key. Keep it to restore or delete that specific backup. Keys are not recoverable. Local reset leaves remote copies intact. Publishing a snapshot's Daily result is opt-in. The public board shows an alias and score for the current UTC day.

The server listens on loopback by default. Set HOST, PORT and SAVE_DB for a persistent single-instance host. Use HTTPS before allowing remote access. Keep SQLite outside the web root. Configure proxy limits and retention before public deployment. The server accepts up to 10,000 snapshots. Unused keys cannot be recovered for deletion by players.

## Release limits

- This is a web build. Device performance, native packaging and long-session thermal behavior still require testing.
- Paid offers are disabled. There is no billing or rewarded-ad provider. Existing local unlocks carry over.
- Saves and scores originate on the client. The board is casual and accepts multiple snapshots. Do not use it for prizes or paid entitlements.
- Development-only autostart views support testing the lobby, flight, store and revive screen.
