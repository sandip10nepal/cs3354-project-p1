# Sandip Nepal (SXN230108) — P3 Integration & Team Lead Sections

## Cover Table Metadata
- **Project title:** Toulene
- **Team number and section:** Team 07 (Section 005)
- **Team members (name · net ID):** Sandip Nepal · SXN230108, Arpita Lamichane · DAL081920, Mehak Jay · MXJ230030, Vasudha Silawat · VXS240036, Gabriel Suarez · GXS220049, Jarir Ali · JMA240001, Manideep Pendyala · mcp230000
- **Repository URL:** https://github.com/sandip10nepal/cs3354-project-p1
- **Release tag:** `p3` (on `main`)
- **Document version:** 2.0
- **Date:** Dec 11, 2026

## §0.1 Revision History
- `1.0` | Nov 8, 2026 | Sandip Nepal (Integrator) & Team 07 | P2 baseline (tagged `p2`)
- `1.1` | Dec 5, 2026 | Jarir Ali | Implemented POS-to-KDS vertical slice (`client/`, `server/`, `db/`, T1–T4; PR #16, `c1a1c91`)
- `1.2` | Dec 9–11, 2026 | Mehak Jay, Arpita Lamichane, Vasudha Silawat | Added P3 scope/testing sections, traceability matrix, gap analysis, limitations, and T5 full-restart persistence test (PRs #17, #18, #19)
- `2.0` | Dec 11, 2026 | Sandip Nepal (Integrator) & Team 07 | Integrated all P3 branches, verified clean-clone build/tests/coverage, completed §0–§2.1, §4.4–§4.6, §7–§9, Appendix B–C, assembled final `CS3354_F2026_P3_Team#7.docx`, tagged `p3`

## §0.3 Where Your Evidence Lives
- **Repository URL (code, tests, diagram sources):** `https://github.com/sandip10nepal/cs3354-project-p1`
- **Access:** Public repository (open read access for instructor and graders)
- **Document collaboration platform, if not Git:** Primary code, tests, and section drafts live in GitHub feature branches and Pull Requests (#16–#19 and Sandip's integration branch); final Word assembly and review screenshots are recorded in Appendix A.
- **Appendix A supplied?:** Yes (see Appendix A).

## §0.4 Changes Since P2
1. **PostgreSQL Deployment Deviation (P2 §6.4, §11 Q3, ADR-03):** Switched default database runtime from external Dockerized PostgreSQL to embedded `@electric-sql/pglite` persisted to `./pgdata` (while keeping `DATABASE_URL` external PostgreSQL support and `docker-compose.yml`), removing Docker setup friction on teammate machines (`server/src/db/pool.js`, §3.3).
2. **In-Process Event Broker (P2 §6.3, ADR-01, ADR-02):** Co-hosted the `ws` WebSocket broker inside the Express Node.js process (`/ws` in `server/src/ws.js`) instead of deploying a separate broker container (§3.3).
3. **Scope Reduction to POS-to-KDS Vertical Slice (P2 §3.1, §10.2):** Deferred Customer Web App, Reservations (`FR-01`–`FR-05`), Host Table Seating/Release (`FR-06`, `FR-13`), and Menu Availability Toggle (`FR-14`) to focus P3 on a working, tested Server POS to Kitchen Display vertical slice (`FR-07`–`FR-12`, `QR-01`, `QR-04`, `QR-05`) (§2.1, §2.2).
4. **Full-Restart Persistence Verification (P2 §3.2 QR-05, §6.1 QAS-03):** Added `T5` (`server/tests/persistence.restart.test.js`) to test 20 submitted orders across 5 full database close/reopen restarts, replacing the weaker same-pool check (`T4`) as primary QR-05 order evidence (§4.3, §4.4).
5. **Open Questions Q4 & Q5 Status (P2 §11):** `Q4` (real restaurant Wi-Fi) and `Q5` (integrated PGlite/PostgreSQL latency under 20 tables / 50 orders) remain open because Spike S-01 was not re-run against the integrated Express + PGlite server (§4.6, §6).

## §1 Executive Summary
- **What we built, in two sentences:** We built the live table-order-to-kitchen vertical slice of Toulene using a React + Vite + Tailwind frontend (`/pos` Server POS and `/kds` Kitchen Display System), an Express + WebSocket (`ws`) Node.js backend, and an embedded PGlite/PostgreSQL persistence layer (`db/init.sql`). Orders submitted for seeded occupied tables commit inside a PostgreSQL transaction before broadcasting `ORDER_CREATED` and `ORDER_STATUS_UPDATED` events to connected screens (ADR-01, ADR-02, ADR-03).
- **What works end to end today:** Servers can select seeded occupied tables, add available menu items with quantities and preparation notes, submit orders to `/api/orders`, observe live status updates, and mark ready orders as served; kitchen staff receive live tickets on `/kds` and advance orders through `queued -> preparing -> ready` in one tap with `>= 48x48 px` touch targets. All 5 automated Vitest tests (T1–T4 integration/WebSocket tests and T5 5-restart persistence test) and all 7 Spike S-01 unit tests pass from a clean clone, with `72.29%` server statement coverage and `66.21%` branch coverage.
- **What does not work, or was not built:** Customer reservation search/booking/modification/cancellation (`FR-01`–`FR-05`, `QR-02`), host seating and table release (`FR-06`, `FR-13`), and runtime menu availability toggling (`FR-14`) were deferred so table occupancy and menu availability remain seeded in `db/init.sql`. In addition, unavailable-item rejection (`FR-08`) lacks an automated test, the React frontend has 0% automated test coverage (including `useLiveOrders.js` WebSocket reconnect catch-up), and Spike S-01 was not re-run on the integrated database-backed server (leaving `Q4`/`Q5` and 20-table load latency unverified).
- **The single most important thing we learned:** Delivering one complete, transactionally sound vertical slice with honest, requirement-sourced tests—especially catching that same-pool test `T4` hid potential startup data loss until `T5` closed and reopened the disk database 5 times—is far more valuable than spreading unfinished code across every planned feature.

## §7 Demonstration Plan
- **The end-to-end scenario we will show:** (1) Launch Toulene cleanly via `npm start` with Server POS (`/pos`) and Kitchen Display (`/kds`) side by side; (2) Submit a multi-item table order with preparation notes for seeded occupied Table 1 on `/pos` and show instant WebSocket `ORDER_CREATED` arrival on `/kds` (`FR-07`, `FR-09`, `QR-01`); (3) Advance the ticket on `/kds` via single-tap `Start Preparing` and `Mark Ready` buttons (`FR-10`, `QR-04`, `CON-02`), showing live badge updates on `/pos` (`FR-11`); (4) Mark the order `Served` on `/pos` (`FR-12`) to remove it from the active queue; (5) Restart the server/run `npm test` (`T1`–`T5`) to prove database persistence across restarts (`QR-05`, `ADR-03`).
- **Who presents which part:** Sandip Nepal (Team Lead): intro, scope summary (§1–§2), and demo orchestration; Jarir Ali: architecture, clean-clone setup, and POS-to-KDS implementation walkthrough (§3); Gabriel Suarez: live `/pos` order submission and `/kds` ticket lifecycle demo + limitations (§4.3, §4.7); Mehak Jay: dropped/deferred reservation scope and clean-clone verification (§2.2, Appendix B); Vasudha Silawat: risk-based testing and `T5` restart-persistence demo (`npm test`, §4.1–§4.3); Manideep Pendyala: test results, coverage, and Spike S-01 / suite gaps (§4.4–§4.6); Arpita Lamichane: end-to-end traceability matrix, gap analysis, and next-step roadmap (§5–§6).
- **What we will show live vs. from a recording:** Live: running `npm start` locally, live `/pos` -> `/kds` order creation and status transitions across two browser windows, and `npm test` executing `T1`–`T5` in the terminal. Recording/screenshots (backup): pre-recorded 90-second screen capture of the full flow and terminal output.
- **Fallback if the live run fails:** Switch immediately to the pre-recorded 90-second walkthrough video and walk through the exact code paths (`server/src/app.js`, `server/src/ws.js`, `client/src/hooks/useLiveOrders.js`) and saved clean-clone test logs (Appendix B).
- **Data we will use:** Synthetic seeded restaurant data from `db/init.sql` only (Tables 1–5 and 6 sample menu items such as `Truffle Smash Burger` and `Seasonal Lobster Risotto (86d)`). Zero real customer PII, phone numbers, emails, payment data, or credentials.

## §8 Individual Evidence — Sandip Nepal (SXN230108)
I served as Team Lead and Integrator for P3: I reviewed and merged team PRs #17 (`feature/mehak-p3-sections`), #18 (`feature/arpita/end-to-end-traceability`), and #19 (`feature/vasudha-p3-sections`) into `main`, updated `README.md` and `docs/p3/sections/sandip-p3-sections.md` on branch `feature/sandip-p3-integration`, ran the clean-clone build/test verification on macOS (`5/5` tests passing, `72.29%` server statement coverage), and completed §0, §1, §2.1, §4.4–§4.6, §7, Appendix B, and Appendix C in the final `CS3354_F2026_P3_Team#7.docx` tagged `p3`. One thing I caught and fixed during integration: §5.2 Gap Analysis in the P3 draft had skipped `FR-05`, causing every requirement/decision ID from `FR-05` through `ADR-03` to be shifted off by one, and §5.1 marked `FR-07`, `FR-09`, `FR-10`, and `FR-12` as `NO EVIDENCE` while citing a template-deletion commit (`09d32ea`) instead of `orders.integration.test.js` (`e871df7`); I realigned all §5.2 IDs and corrected §5.1 statuses, line references, and §3.2 file paths against the repository.

## §9 AI-Use Log — Sandip Nepal (SXN230108)
- **Tool and version:** Google Antigravity (Gemini 4 Hydrogen), December 2026
- **What it was used for:** Audited P2/P3 discrepancies against the codebase, executed clean-clone build/Vitest coverage checks, drafted §0.3–§0.4, §1, §2.1, §4.4–§4.6, §7, and compiled the final `.docx` report and Git integration.
- **How the output was verified:** Verified every code path, line number, test result (`5/5` Vitest, `7/7` S-01), coverage percentage (`72.29%` stmts / `66.21%` branch via `@vitest/coverage-v8`), and PR/commit hash directly against the cloned repository and GitHub API.
