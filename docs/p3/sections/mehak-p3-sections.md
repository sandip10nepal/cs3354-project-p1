# Mehak Jay P3 Sections

## 2.2 Dropped or deferred, and why

| Req ID | What we dropped or deferred | Why, and what we did instead |
| --- | --- | --- |
| FR-01, FR-02, FR-04, FR-05 | Customer reservation search, booking, changes, and cancellation were not built. | We focused on one working order flow for P3. The delivered system starts with seeded occupied tables instead of customer reservations. |
| FR-03, FR-06, FR-13 | Overlap prevention, seating a reservation, and releasing a table were not built. | These depend on the reservation flow. Table status is seeded in the database, and the POS only lets servers order for occupied tables. |
| FR-14 | Staff cannot mark a menu item available or unavailable in the app. | FR-14 was the only COULD requirement. One seeded item is unavailable, is hidden from the menu, and is rejected by the server if submitted. |
| Waitlist | The waitlist and ready texts were deferred. | The waitlist was a stretch goal, not part of the P2 baseline. Hosts would keep using their current waitlist process. |
| Payments and delivery apps | Payment processing and third-party delivery were not built. | Both were out of scope in P1 and P2. The restaurant would keep using its current payment and delivery systems. |

## 2.3 Interview sources

The nine interviews in `/docs/elicitation/interviews.md` support the P2 requirements below. Participant 5 asked for manager reports, but no P2 requirement covers reporting, so that need is still a gap.

| Participant | Role | Requirements supported |
| --- | --- | --- |
| Participant 1 | Customer | FR-01, FR-02, FR-04, FR-05 |
| Participant 6 | Customer | FR-01, FR-02, FR-04, FR-05 |
| Participant 2 | Host | FR-03, FR-06, FR-13 |
| Participant 7 | Host | FR-06, FR-13 |
| Participant 8 | Host | FR-06, FR-13 |
| Participant 3 | Server | FR-07, FR-09, FR-11, FR-12 |
| Participant 4 | Kitchen staff | FR-09, FR-10 |
| Participant 9 | Kitchen staff | FR-08, FR-09, FR-10, FR-14 |
| Participant 5 | Manager | No FR covers reporting |

## 4.1 What we chose to test, and why

| What could go wrong | How bad would it be | What we did about it |
| --- | --- | --- |
| A valid order does not reach the kitchen, or its table, items, quantities, or notes are wrong. | The kitchen cannot make the right food, and the table waits. | An integration test submits a two-item order for Table 1, checks the saved order, and checks that the kitchen receives an ORDER_CREATED update. (FR-07, FR-09) |
| The system accepts an empty order or an order for a table that is not occupied. | The kitchen gets work that should not exist, and staff lose trust in the queue. | An integration test checks that an empty order and an order for available Table 3 are both rejected. Unavailable menu items are rejected in code, but that case has no automated test yet. (FR-07, FR-08) |
| An order skips a status, moves backward, or stays active after it is served. | Servers and kitchen staff see the wrong state and may miss or repeat work. | An integration test checks queued to preparing to ready to served, rejects queued straight to ready, and checks that served orders leave the active list. (FR-10, FR-11, FR-12) |
| A submitted order is lost when the app instance changes. | The kitchen loses a real order and the table is forgotten. | An integration test creates an order, reads it through a new app instance using the same database, and checks the table, quantity, and note. This does not prove recovery from a full database restart. (QR-05) |

## 4.2 Partitions and boundaries

| Input | Classes the specification distinguishes | Boundary values | Test ID, or NONE |
| --- | --- | --- | --- |
| Party size and reservation time | Fits an available table; too large; invalid party size; available time; overlapping time; past or closed time | Party sizes 0, 1, 4, 5; opening and closing edges; exact end of an existing seating and buffer | NONE. Reservations were not built. |
| Table number | Occupied table; available or reserved table; table does not exist; invalid table number | Tables 0, 1, 3, 5, 6 in the seeded data | Valid order test uses Table 1. Invalid order test uses available Table 3. Missing and invalid table numbers are NONE. |
| Order items | No items; one item; more than one item | 0, 1, and 2 items | Empty order is rejected. Valid order test submits 2 items. |
| Item quantity | Positive whole number; zero; negative; not a whole number | 0, 1, 2, 3 | Valid tests use quantities 1, 2, and 3. Invalid quantities are NONE. |
| Menu item availability | Available item; unavailable item; item does not exist | Seeded available items 1 to 5; unavailable item 6; missing item 7 | NONE. The code hides and rejects unavailable items, but no automated test covers this yet. |
| Preparation notes | Note present; empty note; allergy note | Empty text and a short note | Tests preserve notes such as No onions and Extra lemon. A separate allergy flag is NONE because notes are shown as general notes. |
| Order status change | Next valid status; skipped status; backward status; change after served | Queued, preparing, ready, and served | Status flow test covers each valid step and rejects queued straight to ready. Backward and after-served changes are NONE. |
