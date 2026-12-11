# P3 Sections: Vasudha Silawat

Owner per the P3 task division: §4.1, and §4.2–§4.3 for Seating (UC-04 / FR-06, FR-13) and persistence and availability (QR-03, QR-05). Also my own §0.2 row, §8 entry and §9 row.

Mehak wrote most of §4.1 after her reservation scope was dropped. I changed only row 4 (QR-05), whose third column had been copied from row 2.

## 4.1 What we chose to test, and why (row 4 only)

| What could go wrong | How bad would it be | What we did about it |
| --- | --- | --- |
| A submitted order is lost when the server restarts. | The kitchen loses a real order and the table is forgotten. | T4 reads a saved order from a new app instance on the same database connection. T5 closes the database completely, reopens it from disk five times, and checks all 20 orders after each restart. Reservations were not built, so their half of QAS-03 is untested. (QR-05, QAS-03) |

## 4.2 Partitions and boundaries (Seating, QR-03, QR-05 rows)

| Input | Classes the specification distinguishes | Boundary values | Test ID, or NONE |
| --- | --- | --- | --- |
| Seating a party (FR-06, UC-04 steps 0–6) | Confirmed reservation and a free table that fits; no reservation or no-show (2a); allocated table not free (4a); no suitable table (4b); assignment cannot be saved (6a) | Party size equal to table capacity and one over it; end of a 90-minute seating plus the 15-minute cleaning buffer | NONE. Seating was not built. Table status is seeded in db/init.sql. |
| Releasing a table (FR-13, UC-04 steps 7–10) | Occupied table; table that is not occupied (8a); table with future reservations; release cannot be saved (10a) | Seeded tables 1, 2, 4 occupied; 3, 5 available; table 6 does not exist | NONE. Table release was not built. |
| Restart scope (QR-05, QAS-03) | New app instance on the same connection; database fully closed and reopened; repeated restarts; reservations across a restart; process killed mid-write | 1 and 5 restarts; 20 orders; statuses queued and preparing | T4 (same connection). T5 (full close and reopen, 5 restarts, 20 orders). Reservations NONE (not built). Killed process NONE. |
| System availability (QR-03) | Server up during operating hours; server down; database down | 99% of operating hours | NONE. Only the /api/health endpoint exists (server/src/app.js:23-25). Nothing measures uptime. |

## 4.3 Test inventory (new row)

| ID | What it exercises | Oracle: the expected result | Source of that oracle | Result |
| --- | --- | --- | --- | --- |
| T5 | Full restart: 20 orders, five of them moved to preparing; the database is closed and reopened from disk 5 times (server/tests/persistence.restart.test.js) | After every restart all 20 orders come back with the same ID, table, item, quantity, note and status. Expected values are built from the inputs the test sends. | P2 QAS-03 response measure: "100% of … 20 submitted orders are intact after each of 5 restarts"; QR-05 | Pass (3 of 3 runs) |

Check that T5 can fail: I temporarily changed `initSchema` to clear the orders table on startup. T5 failed ("expected 20 orders, got 0") and T4 still passed, so T5 catches a defect that T4 cannot. I then restored the code.

Limits of T5: each restart is a clean shutdown inside one Node process with the embedded PGlite database. It does not kill the process mid-write and does not test external PostgreSQL.

## 0.2 Contribution record row

| Team member | What this person produced for P3 | Evidence | Verifiable at |
| --- | --- | --- | --- |
| Vasudha Silawat | §4.1 row 4 (QR-05); §4.2 rows for seating, release, restart scope and availability; §4.3 T5; test file server/tests/persistence.restart.test.js; server/vitest.config.js | Commit (hash after push) on branch feature/vasudha-p3-sections; PR # (after opening) | github.com/sandip10nepal/cs3354-project-p1 |

## 8 Individual evidence

I wrote the seating, persistence and availability rows of §4.2, test T5 in §4.3, and the fix to row 4 of §4.1. I also wrote test T5 itself, in server/tests/persistence.restart.test.js, and server/vitest.config.js, on branch feature/vasudha-p3-sections. T5 follows my P2 QAS-03: it saves 20 orders, then closes and reopens the database five times and checks every order each time. To make sure T5 can fail, I made the startup code clear the orders table on purpose. T5 failed and the older T4 still passed, which showed our QR-05 evidence had been weaker than we thought. One thing I got wrong: in P2 I planned to build seating (FR-06, FR-13) by November 24, but it was never built. In P3 I marked those rows NONE instead of claiming tests for them.

## 9 AI-use log row

| Member | Tool and version | What it was used for | How the output was verified |
| --- | --- | --- | --- |
| Vasudha Silawat | Claude Code (Claude Opus 5.5), December 2026 | Drafted test T5, the vitest config, and my §4.1–§4.3 rows from my P2 UC-04, QAS-03 and the code | Ran the full suite 3 times (5 of 5 passed each time). Broke persistence on purpose and confirmed T5 failed, then restored the code. Checked every oracle against the P2 QAS-03 and UC-04 text. |
