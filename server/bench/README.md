# S-01 rerun on the integrated build

Owner: Manideep Pendyala. Covers QR-01, ADR-02, ADR-03 and P2 open question Q5.

P2's `spikes/S-01` compared WebSocket push with 3-second polling against an in-memory prototype. This rerun uses the real order path instead: `POST /api/orders` in `server/src/app.js` commits to disk-backed PGlite, then `server/src/ws.js` broadcasts `ORDER_CREATED`.

```sh
npm ci --prefix server
node server/bench/s01-integrated.mjs              # both profiles, ~70 s
node server/bench/s01-integrated.mjs --nominal    # or --degraded
```

Each profile sends 50 orders from 20 occupied tables over 30 seconds (seed 3354). Each run copies the server to a temporary folder with its own PGlite database and deletes it afterwards. Every network hop gets a simulated 5–80 ms delay. The nominal profile adds a 1 s stall 2% of the time; the degraded profile adds a 2 s stall 20% of the time. The script checks that all 50 orders were saved, then prints JSON results. Recorded output: `docs/p3/evidence/s01-integrated-results.json`.

Limits: the Wi-Fi delays are simulated over local TCP, and React rendering is not timed. External PostgreSQL, real restaurant Wi-Fi and physical devices are still unmeasured (Q4 stays open).
