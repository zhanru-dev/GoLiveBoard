# Poll load test, 30 November 2026: development laptop

**Result: 500 attendees answering one poll are all counted, exactly, on one API instance.** The first run lost 39 of 500 votes to a lock; two changes fixed that and the queue behind it. Spread over 10 seconds, votes take a few hundred milliseconds and every page has the final count within a second of the last vote. All 500 in the same instant are counted too, but wait several seconds for the API's CPU.

## What ran

`npm run load:polls` (`load/k6/polls.js`), against the production-like stack (`npm run stack:up`), one API instance, telemetry on.

1. **Seed:** `load/seed.mjs --poll` writes one live public event, 500 verified attendees with sessions, and an open poll with three options, straight to the database.
2. **Attendees:** 500 virtual attendees connect over the real-time protocol over 30 seconds and join the event.
3. **Votes:** then each answers once, over HTTP, as the watch page does: spread over 10 seconds by default (`VOTE_SPREAD_MS=10000`, an audience answering once it has read the question), or all at the same instant (`VOTE_SPREAD_MS=0`).
4. **What is checked:**
   - every join and every vote succeed;
   - the count the API holds afterwards is exactly 500, and so is the sum of the options;
   - every page receives the final count, and how long after the last vote;
   - how many announcements each page receives (they are coalesced, one per poll every 500 ms);
   - vote time, at p95.

**Machine:** the same as the [NFR-4 test](2026-11-18-nfr4-local.md): Intel Core i9-9880H laptop, Docker Desktop with 16 CPUs and 8 GB; k6, the stack and Grafana share it.

## Results

| Run                                            | Votes                   | Votes failed | Final count | Vote p95                    | Final count on every page           | Announcements per page |
| ---------------------------------------------- | ----------------------- | ------------ | ----------- | --------------------------- | ----------------------------------- | ---------------------- |
| Before: votes lock the event's row             | 500 in the same instant | **39**       | 461         | 8.29 s                      | never: the count stopped at 461     | 17                     |
| Votes share the event's row                    | 500 in the same instant | 0            | 500         | 7.2–9.9 s                   | 8–10 s after the votes started      | 16–21                  |
| Votes share the event's row                    | 500 over 10 s           | 0            | 500         | 0.25–2.8 s, from run to run | about 1 s after the last vote       | 21–24                  |
| **And a vote no longer writes the poll's row** | **500 over 10 s**       | **0**        | **500**     | **0.41–0.70 s**             | **0.06–0.74 s after the last vote** | 21–22                  |
| And a vote no longer writes the poll's row     | 500 in the same instant | 0            | 500         | 9.4 s                       | 9.8 s after the votes started       | 20                     |

## What the first run found, and the fixes

1. **Votes were lost.** A vote locked the event's row `FOR NO KEY UPDATE`, so votes ran one at a time, each holding a database connection while it waited. The pool (10 connections) ran dry and requests waiting more than 2 seconds for one failed: `P2028 Unable to start a transaction in the given time`. **Fix:** a vote takes the row `FOR SHARE`. Votes no longer wait for each other; closing the poll, a transition or a revocation still takes `FOR NO KEY UPDATE`, which waits for votes in progress and holds new ones off, so a vote still counts before the close or not at all. Two integration tests force both overlaps (a close in progress; another vote in progress).
2. **Votes then queued on the poll's row.** Each vote bumped the poll's `version`, so every vote waited for the one before to commit. At 50 votes a second that row ran near saturation, and vote time swung from 39 ms to 2.7 s between identical runs. **Fix:** a vote writes only its option's count; the version clients compare is the row's plus the votes, which still only increases, since votes only add while a poll is open and closing waits for them.
3. **The rate limit check** moved before the transaction, so waiting on Valkey holds no database connection.

## Limits

- **Laptop numbers.** k6 with 500 virtual users, Grafana and the whole stack share one machine; the NFR-4 test showed that pinning them apart helps. A run against AWS would give the production figure.
- **The instant burst waits for the API's CPU.** Each vote runs about a dozen queries, two admission checks among them, so one instance takes 50 to 70 votes a second here. Fewer queries per vote, or a second API instance, would raise that.
- **The vote time threshold** (p95 under a second) is a guard from this run, not a product target; the counts and the final count reaching every page are the guarantees.
