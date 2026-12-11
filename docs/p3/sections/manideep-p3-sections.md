# Manideep Pendyala — P3 sections (§4.4–§4.6, §6 performance row, Appendix D)

All numbers below were produced on Node v24.13.0 on Dec 11, 2026, against `p3` (1e73ed4) plus this branch, using normal TCP networking.

## §4.4 Results

| | |
|---|---|
| Tests written / passing / failing | 5 written, 5 passing, 0 failing (T1–T4 `orders.integration.test.js`, T5 `persistence.restart.test.js`). The 7 S-01 unit tests in `spikes/S-01/stats.test.js` also pass 7/7. |
| How the suite is run | `npm test` from the repository root. `npm --prefix server run coverage` reproduces the §4.5 coverage figures. `node --test spikes/S-01/stats.test.js` runs the spike unit tests. |
| Any test that is flaky, and why | None observed. Sandip ran the suite 3 times on macOS (Node v20.11.1) and Manideep ran it 3 more times (Node v24.13.0): 5/5 every run. All test files share `./pgdata-test`, so they run one at a time (`fileParallelism: false`); running two `npm test` processes at once, or `npm test` while `npm start` is running, could make them interfere. |
| Defects these tests actually found | (1) T5 failed, while T4 still passed, when `initSchema` was made to clear the orders table on startup. This showed that T4 (same pool) could not detect restart data loss. (2) The clean-clone run on Node v20.11.1 surfaced EBADENGINE warnings. |

## §4.5 Two numbers

Statement coverage 72.29% and branch coverage 66.21% for `server/src/**`, reproduced by `npm --prefix server run coverage` (`@vitest/coverage-v8` is now a dev dependency). Assertion review: 0 of 5 tests have no assertion, and 0 of 5 only check that nothing throws. Mutation analysis was not run.

## §4.6 What this suite cannot catch

The suite would miss a kitchen screen that loses or duplicates a ticket after reconnecting. The tests check server responses and WebSocket events with a connected client. They never run the React reconnect path in `client/src/hooks/useLiveOrders.js`, which re-fetches `GET /api/orders` and merges the result into screen state. A test that would catch it: disconnect the KDS, submit and advance an order, reconnect, and assert that exactly one ticket shows the current status.

## §6 Performance row

| Limitation | Risk it creates | First thing we would do next |
|---|---|---|
| Push latency is measured on the integrated build with PGlite writes, but over simulated Wi-Fi delays on local TCP. External PostgreSQL, real Wi-Fi and browser rendering are unmeasured (Q4 open). | Real restaurant Wi-Fi or a slower database could push p95 past 5 s; the degraded profile's push p95 was already 4.06 s. | Rerun `server/bench/s01-integrated.mjs` against external PostgreSQL (`DATABASE_URL`) with two physical devices on restaurant Wi-Fi and several seeds. |

## Appendix D — Integrated S-01 follow-up

Source: `server/bench/s01-integrated.mjs`; raw output: `docs/p3/evidence/s01-integrated-results.json`. Each profile sends 50 orders from 20 occupied tables over 30 s through the real Express API, disk-backed PGlite and the `ws` broker over local TCP. Simulated delays: 5–80 ms per hop; nominal adds a 1 s stall with 2% probability, degraded adds a 2 s stall with 20% probability. Polling waits 3 s after each response. Seed 3354, one run per profile. All 50 orders were saved in each run. React rendering is not timed.

| Profile | Method | Within 5 s | p50 | p95 | Max |
|---|---|---:|---:|---:|---:|
| Nominal | Push | 50/50 | 96 ms | 168 ms | 1,077 ms |
| Nominal | Polling | 50/50 | 1,720 ms | 3,560 ms | 4,000 ms |
| Degraded | Push | 50/50 | 167 ms | 4,058 ms | 4,124 ms |
| Degraded | Polling | 33/50 | 4,236 ms | 8,406 ms | 8,722 ms |

Q5 (does commit-before-notify still meet QR-01?) has provisional evidence: push met 95% within 5 s in both profiles with database writes in the path. Q4 (real restaurant Wi-Fi) remains open.
