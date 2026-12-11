# Toulene — Integrated Restaurant Reservation and Kitchen Order Management System

**Course:** CE/CS/SE 3354 · Software Engineering · Fall 2026  
**Team:** Team 07, Section 005  
**Milestone:** P3 — Final System, Testing, Report, and Demo (Version 2.0, tagged `p3`)

## Team Members
| Name | NetID | GitHub Username | Role |
| :--- | :--- | :--- | :--- |
| Sandip Nepal | SXN230108 | `sandip10nepal` | Project Lead & Integrator |
| Arpita Lamichane | DAL081920 | `aarpitaalamichhane-svg` | Requirements & Traceability Analyst |
| Mehak Jay | MXJ230030 | `mehakjay` | Customer Portal Analyst |
| Vasudha Silawat | VXS240036 | `vsilawat` | Host Station Analyst |
| Gabriel Suarez | GXS220049 | `Suarez04` | KDS & Notifications Analyst |
| Jarir Ali | JMA240001 | `Jarir-al` | Software Architect & Modeler |
| Manideep Pendyala | mcp230000 | `Manideep728` | Usability & Prototype Evidence Lead |

## Repository Structure
* `/client/` — React + Vite + Tailwind CSS presentation tier (`/pos` Server POS and `/kds` Kitchen Display System).
* `/server/` — Express REST API, `ws` WebSocket broker (`/ws`), PostgreSQL/PGlite pool adapter, and Vitest integration/restart tests (`/server/tests/`).
* `/db/` — PostgreSQL DDL schema and idempotent seed script (`init.sql`).
* `/docs/p1/` — Milestone P1 baseline artifacts (`v0.8`).
* `/docs/p2/` — Milestone P2 final report PDF (tagged `p2`), section drafts (`/docs/p2/sections/`), and editable diagrams (`/docs/p2/diagrams/`).
* `/docs/p3/` — Milestone P3 final report (`CS3354_F2026_P3_Team#7.docx`, tagged `p3`) and P3 section drafts (`/docs/p3/sections/`).
* `/docs/elicitation/interviews.md` — Stakeholder elicitation notes and operational workflow transcripts (`[R3]`).
* `/spikes/` — Milestone P2 Section 8 architecture prototype spike (`S-01`), setup instructions, and measured benchmark results.

## Workflow & Communication Rules
* **Branching & PRs:** Every team member works on a dedicated feature branch (`feature/<name>-<section>`) from their own GitHub account and merges to `main` via a Pull Request reviewed by at least one teammate.
* **Communication Cadence:** The team holds twice-weekly synchronous check-ins via Microsoft Teams/Discord and daily asynchronous status updates in the group chat.
# Toulene — Live Table Order-to-Kitchen Vertical Slice

Production-grade vertical slice for the **Toulene** restaurant front-of-house (Server POS) to back-of-house (Kitchen Display System) live order loop (`FR-07`, `FR-09`, `FR-10`, `FR-11`, `FR-12`, `QR-01`, `QR-04`, `QR-05`).

Runs out-of-the-box with **only Node.js (>= 22.0.0)**—no Docker or external PostgreSQL installation required.

## Quick Start

1. **Install dependencies:**
   ```bash
   npm install && npm run setup
   ```

2. **Start the backend and frontend:**
   ```bash
   npm start
   ```
   - **Server POS:** http://localhost:5173/pos
   - **Kitchen Display (KDS):** http://localhost:5173/kds
   - **Backend API & WebSocket:** http://localhost:3001 (`/api/*`, `/ws`)

   On startup, the backend automatically initializes embedded PostgreSQL ([`@electric-sql/pglite`](https://pglite.dev/)) persisted to `./pgdata` and executes `db/init.sql` idempotently.

## Automated Tests

```bash
npm test
```

Runs the Vitest + Supertest + `ws` test suites in `server/tests/orders.integration.test.js` (T1–T4) and `server/tests/persistence.restart.test.js` (T5) sequentially against PGlite (`./pgdata-test`), verifying `FR-07`, `FR-09`, `FR-10`, `FR-11`, `FR-12`, `QR-01`, and `QR-05`.

## Architecture
- **ADR-01 (3-Tier + Event-Driven):** React + Vite + Tailwind CSS (`/client`), Node.js + Express + `ws` (`/server`), PostgreSQL (`@electric-sql/pglite` by default, or external PostgreSQL 16 via `DATABASE_URL`).
- **ADR-03 (Commit-Before-Notify):** `POST /api/orders` and `PATCH /api/orders/:id/status` execute inside a PostgreSQL transaction and `COMMIT` before broadcasting `ORDER_CREATED` / `ORDER_STATUS_UPDATED` over `/ws`.
- **ADR-02 (WebSocket Push + Reconnect Catch-Up):** Clients receive live `/ws` events and re-fetch `GET /api/orders` on every connect/reconnect to recover missed updates.
- **QR-04 & CON-02 (Touch-First KDS):** All KDS action buttons enforce `min-h-[48px]` / `min-w-[48px]` with high-contrast status badges (`queued`, `preparing`, `ready`).

## Optional: External PostgreSQL / Docker

To run against an external PostgreSQL 16 instance instead of embedded PGlite:
1. Start PostgreSQL:
   ```bash
   docker compose up -d
   ```
2. Set `DATABASE_URL` in `.env` (see `.env.example`) and start with `npm start` (or run `npm run db:init` separately when the server is not running).
