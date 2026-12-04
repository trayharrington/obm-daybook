# ACC-02 Saved per-visitor demo data — spec v0.4 (2026-12-04)

> Depth: `md_html` · Triage: `fallback` (suggested `md`; owner chose `md_html` on 2026-12-04 because the spec carries a data migration and a per-visitor data flow) · Status: `approved` (owner accepted v0.3 on 2026-12-04 after review round 2; F15-F20 fixed, not re-scored; v0.4 Q8 amendment approved by the owner without a review round; Q3 answered by a test; Q1 and Q12 answered from Neon's docs; nothing blocks implementation)
> v0.4 (2026-12-04): Q8 answered from the Next.js 16.4.6 docs. Pages cannot set cookies, and the request step before rendering (`proxy`) is documented as not meant for data fetching, so sandboxes are now created by a route handler that the first page visit is redirected through (R1, R2, R3, R21, D12).
> Owner: Tray · Seams: `3` · Builds on: ACC-01 v0.4 · Next: ACC-03 (accounts board, timeline, marking touchpoints sent, add-account form)
> v0.3 (2026-12-04): revised after review round 2 (F15-F20). Ceiling of 2,000 live sandboxes added as a backstop (owner); the visitor address must come from the host; malformed API cookies, deleted-sandbox writes, unset salt, and the clock for time-based tests now specified. Not re-scored: round 2 was the last review round; F16-F20 are wording fixes for the owner to check.
> v0.2 (2026-12-04): revised after review round 1 (F1-F14). Only page visits create sandboxes; API calls without a live sandbox get 401; per-address creation cap replaces the global cap (owner); account limit is 403 (owner); malformed ids, cleanup secret, seed fixtures, ticket keys, contact order, environments and deploy order now specified.

## Problem

The live demo cannot remember anything. Accounts live in server memory, so an account a visitor adds can vanish on the next page load (the host runs several short-lived server copies), and every visitor would share one set of data. A reviewer who tries the app sees nothing stick, and two reviewers clicking at once would see each other's changes. The next slice adds editing (ACC-03), and editing is pointless until changes are saved and kept apart per visitor.

## Solution

Accounts move from server memory into a hosted Postgres database, read and written with plain SQL. Each visitor gets a private sandbox: when they first open a page, the server creates a random sandbox id, stores it in a cookie, and copies the seed accounts into that sandbox with every date shifted so the demo looks the same whatever day they arrive. Every database read and write is scoped to the caller's sandbox, so one visitor can never see or change another's accounts. A daily cleanup deletes sandboxes nobody has visited for 7 days. The API contract from ACC-01 (R1-R5, R17) is unchanged apart from requiring a live sandbox; it answers from the caller's sandbox.

## How we prove it

Three seams, all below the UI:

| Seam | What it pins | Kind |
|---|---|---|
| Seed module (pure, no I/O): `shiftSeed(seed, referenceDate, today)` | every date moves by the same number of days; the fixed fixtures stay fixed | test |
| Data access module: every query function takes `sandboxId` as its required first argument, and every time-based function (caps, cleanup) takes the current time as an argument instead of reading the clock (F17); tests run against a real Postgres engine, not mocks (Q3), with each test starting from empty tables | isolation, saving, limits, cleanup, all-or-nothing writes, migrations | test, command |
| Route handlers (including the sandbox start route) and the cookie check, called directly with a `Request` whose `Cookie` header carries (or lacks) the sandbox id; cookies are read from the request and set on the returned `Response` (D12) | cookie issue and renewal, redirects, 401 without a sandbox, 404 for other sandboxes and malformed ids, 503 when the database is down | test |

Environment (F13): `DATABASE_URL` (hosted database), `CLEANUP_SECRET`, `ADDRESS_HASH_SALT`. Tests need none of them: they use an in-process database (Q3). Local development points `DATABASE_URL` at a separate development database, never production. Migrations are additive only and run with `npm run db:migrate` against production before the deploy that needs them, so the previous deploy keeps working if a release is rolled back.

Existing tests (F1): `src/lib/schedule.test.ts` imports the fixed seed fixtures directly instead of calling the data access module. ACC-01's API tests keep their names and expectations but first create a sandbox, send its cookie, and read ids from that sandbox's list instead of using `a1b2c3`.

| R-ID | Check | Evidence target |
|---|---|---|
| R1 | test | `src/app/sandbox/start/route.test.ts` · "R1 start route creates a sandbox, sets the cookie and redirects back"; `src/proxy.test.ts` · "R1 page visit without a cookie redirects to the start route" |
| R2 | test | `src/proxy.test.ts` · "R2 page visit with a cookie renews it"; `src/lib/sandbox.test.ts` · "R2 resolving a sandbox updates its last visit" |
| R3 | test | `src/lib/sandbox.test.ts` · "R3 unknown sandbox sends the page to the start route" |
| R4 | test | `src/app/api/accounts/route.test.ts` · "R4 API call without a live sandbox is 401" (no cookie, malformed cookie, unknown id); "R4 create in a sandbox deleted mid-request is 401" (delete the sandbox between resolving it and inserting) |
| R5 | test | `src/lib/seed.test.ts` · "R5 shiftSeed moves every date by the same offset" |
| R6 | test | `src/lib/db/sandboxes.test.ts` · "R6 seed copy is all or nothing" (the copy function takes the seed list as an argument; the test passes a list whose last account violates a column rule) |
| R7 | test | `src/app/api/accounts/route.test.ts` · "R7 list shows only the caller's sandbox" |
| R8 | test | `src/app/api/accounts/[id]/route.test.ts` · "R8 another sandbox's account is 404" |
| R9 | test | `src/app/api/accounts/[id]/route.test.ts` · "R9 malformed id is 404 without a query" |
| R10 | test | `src/app/api/accounts/route.test.ts` · "R10 create lands in the caller's sandbox only" |
| R11 | test | `src/lib/db/accounts.test.ts` · "R11 saved account reads back identically" |
| R12 | walkthrough | `specs/acc-02-saved-demo-data/evidence/two-browsers.png` (two browsers, two sandboxes; one adds an account and only its Due today list changes) |
| R13 | test | `src/app/api/accounts/route.test.ts` · "R13 account limit returns 403" |
| R14 | test | `src/lib/sandbox.test.ts` · "R14 one address is capped at 20 new sandboxes an hour" |
| R15 | test | `src/lib/db/cleanup.test.ts` · "R15 cleanup deletes only sandboxes idle over 7 days" |
| R16 | test + review | `src/app/api/cleanup/route.test.ts` · "R16 cleanup rejects a missing or wrong secret" (secret unset, empty, wrong, missing header); review: the comparison uses `crypto.timingSafeEqual` (F18) |
| R17 | test + walkthrough | `src/app/api/accounts/route.test.ts` · "R17 database down returns 503" (a connection to an unreachable address with a short timeout); page message: `specs/acc-02-saved-demo-data/evidence/db-down.png` |
| R18 | command | `npm run db:migrate` run twice against an empty database: the first run creates every table, the second applies nothing |
| R19 | test | `src/lib/sandbox.test.ts` · "R19 no new sandbox at 2,000 live sandboxes" |
| R20 | test | `src/lib/sandbox.test.ts` · "R20 unset address salt refuses new sandboxes" |
| R21 | test | `src/proxy.test.ts` · "R21 returning from the start route without a cookie shows the cookies message" |

## Requirements (when/if/then)

```
R1 [must] — First page visit creates a sandbox
  When a browser requests a page (not an /api route)
  If   it carries no daybook_sandbox cookie
  Then the browser is redirected to the sandbox start route, which creates a
       sandbox, copies the seed accounts into it (R5, R6), sets a
       daybook_sandbox cookie holding the sandbox id (HttpOnly, SameSite=Lax,
       Path=/, Max-Age 7 days, and Secure whenever the request arrived over
       https), and redirects back to the page first requested, which then
       renders from that sandbox

R2 [must] — Return visit reuses the sandbox
  When a request carries a daybook_sandbox cookie for a sandbox that exists
  Then the response uses that sandbox, the sandbox's last-visit time is set to
       now, and every page response renews the cookie's Max-Age to 7 days

R3 [must] — Page visit with an unknown sandbox starts fresh
  When a browser requests a page with a daybook_sandbox cookie
  If   the value is not the id of an existing sandbox (cleaned up, malformed,
       or not a UUID)
  Then the browser is redirected to the sandbox start route as in R1, and the
       new sandbox replaces the old cookie, with no error shown

R4 [must] — API calls need a live sandbox
  When a client calls any /api/accounts route
  If   it carries no daybook_sandbox cookie, the value is not a UUID, or the
       sandbox does not exist, including one deleted by cleanup while the
       request was in flight
  Then the response is 401 with JSON { "error": "No demo session. Open the app first." },
       no sandbox is created, nothing is stored, and a value that is not a UUID
       is rejected without querying the database

R5 [must] — Seed copies look the same any day
  When a sandbox is created on day D (today in America/Chicago)
  Then each seed account is copied with every stored date moved forward by the
       number of days between the seed's reference date (2026-11-25) and D, each
       copy gets a new server-generated id, and each copy records which seed
       account it came from

R6 [must] — Seed copy is all or nothing
  When a sandbox is being created
  If   any part of creating it or copying the seed fails
  Then no sandbox and no partial accounts remain, and the visitor sees the R17 message

R7 [must] — List shows only your sandbox
  When a client sends GET /api/accounts with a live sandbox cookie
  Then the response lists exactly the accounts in that sandbox

R8 [must] — Other sandboxes' accounts are not found
  When a client sends GET /api/accounts/{id} with a live sandbox cookie
  If   the account exists but belongs to a different sandbox
  Then the response is 404 with the same body as an unknown id (ACC-01 R3)

R9 [must] — Malformed account ids are not found
  When a client sends GET /api/accounts/{id}
  If   the id is not a UUID
  Then the response is 404 with the same body as an unknown id, and the
       database is not queried

R10 [must] — Create stays in your sandbox
  When a client sends a valid POST /api/accounts with a live sandbox cookie
  Then the account is stored in that sandbox, with no seed origin, and no
       other sandbox's list shows it

R11 [must] — Saved accounts read back exactly
  When the data access module has saved an account (as POST /api/accounts does)
  Then a later read through a new database connection returns the same values,
       with dates as YYYY-MM-DD strings and authorizedContacts in the order sent

R12 [must] — Due today reads your sandbox
  When a visitor opens the Due today page at /
  Then the rows come only from that visitor's sandbox

R13 [should] — Account limit per sandbox
  When a client sends a valid POST /api/accounts
  If   the caller's sandbox already holds 50 accounts
  Then the response is 403 with JSON { "error": "This demo holds up to 50 accounts." }
       and nothing is stored

R14 [should] — New sandboxes per address
  When a page request would create a sandbox (R1 or R3)
  If   20 sandboxes have already been created from the same visitor address in
       the past hour
  Then no sandbox is created and the response is 429 with the page message
       "Too many new demo sessions from your network. Try again in an hour."

R15 [must] — Idle sandboxes are cleaned up
  When the daily cleanup runs
  Then every sandbox whose last visit is more than 7 days ago is deleted together
       with its accounts and contacts, and every other sandbox is left unchanged

R16 [must] — Only the scheduler can run cleanup
  When a request reaches GET /api/cleanup
  If   CLEANUP_SECRET is unset or empty on the server, or the request's
       Authorization header is not exactly "Bearer <CLEANUP_SECRET>"
  Then the response is 401 and nothing is deleted; the secret is compared in
       constant time (checked by review)

R17 [must] — Database unavailable
  When a page or API route needs the database
  If   the database cannot be reached or does not answer within 5 seconds
  Then an API route responds 503 with JSON { "error": "The demo can't load right now. Try again in a minute." },
       and a page responds 503 showing that same sentence in place of its content

R18 [must] — Repeatable schema setup
  When npm run db:migrate runs
  Then every migration not yet applied is applied in order, and running it
       again applies nothing and changes nothing

R19 [must] — Ceiling on live sandboxes
  When a page request would create a sandbox (R1 or R3)
  If   2,000 sandboxes already exist
  Then no sandbox is created and the response is 503 with the page message
       "The demo is busy right now. Try again later."; visitors who already
       have a sandbox are unaffected

R20 [must] — Address salt missing
  When a page request would create a sandbox (R1 or R3)
  If   ADDRESS_HASH_SALT is unset or empty on the server
  Then no sandbox is created and the page responds 503 with the R17 message;
       an address is never stored or hashed without the salt

R21 [must] — Browser refuses cookies
  When a browser arrives back from the sandbox start route
  If   the request still carries no daybook_sandbox cookie
  Then the page shows "This demo needs cookies to keep your sample accounts.
       Turn on cookies for this site and reload." and is not redirected again
```

## Data examples

Illustrative values. The seed's reference date is 2026-11-25, the day ACC-01's tests treat as "today".

```
First visit (R1, R5)
  1 Request   GET /                     (no cookie) on 2026-12-04, Chicago time
    Response  redirect to /sandbox/start?next=/        (cookie check only; no database)
  2 Request   GET /sandbox/start?next=/
    Server    offset = 2026-12-04 minus 2026-11-25 = 9 days
              creates sandbox 7f3c…e21 and copies the seed in one transaction, each date + 9 days
    Response  redirect to /?started=1
              Set-Cookie: daybook_sandbox=7f3c…e21; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800; Secure
  3 Request   GET /?started=1           Cookie: daybook_sandbox=7f3c…e21
    Response  200, the Due today page for sandbox 7f3c…e21 (cookie renewed)
              Without the cookie on this request (cookies blocked): the R21 message, no further redirect

Seed record (fixed; unit tests use it)       Copy in sandbox 7f3c…e21
  accountName     Prairie Oak Bakery           Prairie Oak Bakery
  id              a1b2c3                       5d0e…9b4 (new)
  seed origin     —                            a1b2c3
  startDate       2026-11-02                   2026-11-11
  welcomeSentOn   2026-11-02                   2026-11-11
  kickoffBookedOn 2026-11-04                   2026-11-13
  kickoffCallOn   2026-11-10                   2026-11-19
  planSharedOn    null                         null

Derived on 2026-11-25 for the seed:  T4 due 2026-11-11, 14 days overdue, red
Derived on 2026-12-04 for the copy:  T4 due 2026-11-20, 14 days overdue, red   (same picture)
```

Fixed seed dates (F11). The three demo accounts that use relative dates today get these fixed values, which reproduce today's demo on the reference date:

```
Alamo Construction   start 2026-11-25 · nothing sent                     → T1 Welcome due today
Riverbend Dental     start 2026-11-05 · welcome 11-05 · booked 11-07 ·
                     call 11-15 · plan 11-16                             → T5 due 11-23, 2 days overdue
Starlight Financial  start 2026-10-31 · welcome 10-31 · booked 11-02 ·
                     call 11-08 · plan 11-09 · tools 11-18               → T6 due today
```

```
Isolation and malformed ids (R4, R8, R9)
  Sandbox A holds account 5d0e…9b4.
  GET /api/accounts/5d0e…9b4   Cookie: daybook_sandbox=<sandbox B>  → 404 { "error": "Account 5d0e…9b4 not found" }
  GET /api/accounts/aabbcc     Cookie: daybook_sandbox=<sandbox B>  → 404 { "error": "Account aabbcc not found" }  (no query)
  GET /api/accounts            (no cookie)                          → 401 { "error": "No demo session. Open the app first." }
```

Proposed tables (decision-rich lines only; Q4 and Q5 settle the open shapes):

```
sandboxes  id uuid primary key · created_at, last_seen_at timestamptz · address_hash text
accounts   id uuid primary key · sandbox_id uuid not null → sandboxes(id) on delete cascade
           · seed_key text null · account_name, plan_size, customer_type text
           · start_date and every *_on column date · reminders_sent_on, check_ins_sent_on date[]
contacts   id uuid primary key · account_id uuid not null → accounts(id) on delete cascade
           · role 'owner' | 'authorized' · position int · name text · email text
indexes    accounts(sandbox_id) · sandboxes(address_hash, created_at) · sandboxes(last_seen_at)
```

## Decisions

1. **Postgres with plain SQL.** Chose hand-written SQL over an ORM (Prisma, Drizzle). Because the owner wants to read and write SQL directly (it matches the Data Management course and is what interviews probe), and the query count is small. Consequence: types are mapped by hand, and a query that forgets the sandbox filter would leak data, which D11 and R7-R10 guard against.
2. **A private sandbox per visitor.** Chose per-visitor copies over one shared data set with a reset button (owner, 2026-12-04). Because reviewers must not see or undo each other's edits, and isolating one tenant's data from another's is a real product concern worth demonstrating. Consequence: every table that holds demo data hangs off a sandbox.
3. **A random id in a cookie, not a login.** Chose an HttpOnly cookie holding a random sandbox id over user accounts, because the demo must open with no sign-up. Consequence: clearing cookies or switching browsers starts a new sandbox; whoever holds the id can see that sandbox, which is acceptable because it only ever holds sample data.
4. **Idle for 7 days means deleted.** Chose 7 days since the last visit over 24 hours or 30 days (owner, 2026-12-04), so a reviewer who returns later in the week still finds their edits. Consequence: a daily cleanup job and a last-visit time that every request updates.
5. **Shift the seed, keep fixtures fixed.** Chose copying the seed with every date moved by one offset over seed dates written relative to today. Because ACC-01's tests rely on fixed dates, while the live demo should look the same whichever day a visitor arrives. Consequence: the seed has one reference date and fixed dates for every account (F11); the relative-date helper in the current seed file goes away; a sandbox ages normally after it is created.
6. **New ids for every copy.** Chose a new server-generated id per copied account over reusing seed ids, so ids stay unique across the whole table (ACC-01 D8). Consequence: an id from one sandbox means nothing in another (R8); tests read ids from the sandbox they created (F1).
7. **Unknown, malformed, and someone else's ids look the same.** Chose 404 with one body for all three over 403 for "exists but not yours" or 400 for a bad format, so a response never confirms that an account exists elsewhere. Consequence: the id format is checked before any query (R9), which also keeps a database error from surfacing as a 500 (F3).
8. **Limits sized for a portfolio demo.** Chose 50 accounts per sandbox (403, owner) and at most 20 new sandboxes per visitor address per hour (owner) over a single global cap, so one abuser blocks only themselves and a recruiter clicking the link is never locked out (F6). Consequence: each sandbox stores a salted one-way hash of the creating address, never the address itself, and cleanup deletes it with the sandbox. *(amended 2026-12-04: review F15; owner added a ceiling of 2,000 live sandboxes (R19) as a backstop, because rotating addresses could otherwise fill the database and take the demo down for everyone. The ceiling is high enough that only a deliberate attack reaches it, and existing visitors keep working.)*
9. **Database replaces ACC-01's in-memory store.** This supersedes ACC-01 D5 and its "A database — slice 3" out-of-scope line. Consequence: ACC-01 D5 gets an amendment note when this ships; schedule tests use the fixed fixtures directly, and the API tests run inside a sandbox (F1).
10. **Migrations as numbered SQL files.** Chose plain numbered `.sql` files and a small runner that records which have been applied over a migration library, because the owner writes the SQL and the runner is a few dozen lines. Consequence: migrations are additive and run before the deploy that needs them (F13).
11. **Every query names its sandbox.** Chose data access functions that require the sandbox id as their first argument over a hidden "current sandbox" setting, so a forgotten filter is impossible to write by accident, not just caught by review. Consequence: each request resolves its sandbox once, through one helper, and passes it down.
12. **Only page visits create sandboxes; cookies travel on the Request and Response.** Chose to create sandboxes only on page requests, in the step that runs before a page renders, over creating them from any route (F4, F5). Because a page cannot set a cookie while it renders, and one page load can fire several API calls at once that would each create a sandbox. The browser's first page request is a single request; every later call carries the cookie. Consequence: API routes never create sandboxes (R4), and the first-visit step and handlers read the cookie from the request and set it on the response, which tests can do with a plain `Request`. *(amended 2026-12-04: Q8 answered from the Next.js 16.4.6 docs. Pages cannot set cookies during rendering, and the step before rendering (`proxy`) can set cookies but is documented as "not intended for slow data fetching". So `proxy` only checks for the cookie, renews it, and redirects a cookie-less page visit to a sandbox start route handler; that route creates the sandbox, sets the cookie and redirects back. Chose this over database work in `proxy` because it follows the docs and puts sandbox creation in a route handler that tests can call directly. Cost: one extra redirect on a visitor's first page load, and a guard for browsers that refuse cookies (R21).)*
13. **Copies remember their seed origin.** Chose storing each copy's seed key over keying fake tickets to account ids, so the fake ticket source (ACC-01 R12, not built yet) can count tickets for copied accounts (F2). Consequence: ACC-01 R12 gets an amendment: fake tickets are keyed by seed key; accounts created by POST have none and show zero tickets.

## Out of scope

- The accounts board, account timeline, marking touchpoints sent (with Undo), and the add-account form: ACC-03, which builds on this. ACC-03 inputs already decided by the owner (2026-12-04): the board becomes the home page with a Due today filter; marking sent records today's date and can be undone.
- Logins, passwords, or sharing one sandbox between people or devices.
- A "start over" button: ACC-03 (the UI slice); a visitor can clear cookies meanwhile.
- Bot detection beyond the per-address cap (R14).
- Backups or restores: the data is sample data that cleanup deletes anyway.
- Moving accounts created under the in-memory store: none are kept today, so there is nothing to move.
- Recording kickoff outcomes and R7 reminders: v1.1, after ACC-03.
- Real WP Engine or customer data of any kind.

## Open questions

- [x] Q1 Which hosted Postgres? — resolved: `Neon Free plan through the Vercel Marketplace integration` (Vercel Postgres itself is discontinued; Vercel's docs point to Neon). Neon's free-plan FAQ (updated 2026-12-03): 1 GB storage per project, 100 compute-hours (CU-hours) per project per month, scales to zero after 5 minutes idle (cannot be disabled); when compute runs out the database is suspended until the next month, and when storage is full, writes that grow it fail; no overage billing (2026-12-04)
- [ ] Q2 Which database driver? — proposed default: `the one the chosen host recommends for Vercel serverless functions`, configured to return dates as strings · blocks: `no`
- [x] Q3 What runs the tests' database? — resolved: `PGlite 0.6.1 (PostgreSQL 19.0) under Vitest 5.1.1`: a scratch test outside the repo passed date[] round trip, two-level on delete cascade, transaction rollback on a failed row, foreign-key error 23503 for an insert into a deleted sandbox (R4), and error 22P02 for a malformed UUID (R9); a fresh database with the schema takes about 0.55 s, so tests share one database per file and empty the tables between tests. It returns `date` values as JavaScript Dates at midnight UTC unless cast to text (see Risks) (2026-12-04)
- [ ] Q4 Contacts in their own table, or stored as JSON on the account row? — proposed default: `own table with a position column` (SQL practice; later ticket lookup by email, ACC-01 Q15) · blocks: `no`
- [ ] Q5 Reminder and check-in dates as Postgres date arrays, or a child table? — proposed default: `date[]` (never queried one by one) · blocks: `no`
- [x] Q6 Limits and the account-limit status? — resolved: `50 accounts per sandbox with 403; 20 new sandboxes per address per hour` (owner, 2026-12-04)
- [ ] Q7 How does the daily cleanup get triggered? — proposed default: `a Vercel cron job calling GET /api/cleanup with the secret` [unverified: confirm the free plan allows a daily cron and that it sends the secret as a Bearer header]; fallback: a scheduled GitHub Action · blocks: `no`
- [x] Q8 Confirm the page-visit step. — resolved: `pages cannot set cookies during render (cookies.md); proxy can set cookies and pass request headers on, but is "not intended for slow data fetching" (16-proxy.md); so the fallback becomes the design: proxy redirects a cookie-less page visit to a start route handler (D12 amended, R1-R3, R21)` (owner, 2026-12-04, from the Next.js 16.4.6 docs bundled in node_modules)
- [ ] Q9 Link previews and crawlers (for example LinkedIn fetching the link) will each create a sandbox. Accept that? — proposed default: `yes; the per-address cap and cleanup bound it` · blocks: `no`
- [ ] Q10 Which header gives the visitor address on the host? It must be one the host sets or overwrites, never a value a client can supply (F15). — proposed default: `the host's documented client-address header` [verify] · blocks: `no`
- [x] Q12 Is 2,000 live sandboxes the right ceiling? — resolved: `keep 2,000`. Estimate, not measured: a sandbox with the 5 seed accounts is a few kilobytes and a full one (50 accounts with contacts) roughly 50-100 KB, so 2,000 full sandboxes is about 100-200 MB, well under the 1 GB limit (Q1). Measure real row sizes after the first deploy (2026-12-04)
- [ ] Q11 Do preview deploys get their own database? — proposed default: `yes, one separate preview branch shared by all previews; never production`. Neon's Vercel integration can instead create a branch per Git branch (opt-in, docs updated 2026-12-04), but the free plan allows 10 branches per project and whether that feature is on the free plan is unverified · blocks: `no`

## Review

Round 1 (fresh-context reviewer, 2026-12-04), on v0.1:

| Dimension | Score | Evidence |
|---|---|---|
| Context completeness | 4/5 | Missing environment variables, local and preview databases, test database |
| Requirement testability | 3/5 | Page half of the outage requirement, "new connection", cookie renewal and "Secure in production" lacked a defined check |
| Readiness | 2/5 | Q1, Q3, Q8 blocked a fresh session; Q8 decided where the first visit runs |
| Implementation confidence | 3/5 | Cookie issuance, first-visit races, handler testability unresolved |
| Risk coverage | 3/5 | Malformed ids, cleanup racing a request, missing secret, rollback absent |
| Decision traceability | 4/5 | D9 claimed ACC-01 tests keep expectations; they could not |
| **Total** | **19/30** | **REVISE** |

Findings: F1 major ACC-01 tests depend on seed ids → fixed (D6, D9, How we prove it) · F2 major fake tickets keyed by seed ids → fixed (R5, D13) · F3 major malformed id becomes a 500 → fixed (R3, R9, D7) · F4 major cookie seam untestable, pages cannot set cookies → fixed (D12, Q8) · F5 major first-visit race → fixed (R1, R4, D12) · F6 major global cap is a one-line lockout → fixed (R14, D8; owner chose a per-address cap) · F7 major cleanup secret gaps → fixed (R16) · F8 major cleanup racing a request → fixed (R4) · F9 minor contact order → fixed (R11, position column) · F10 minor outage checks and all-or-nothing copy → fixed (R6, R17 checks) · F11 minor relative-date accounts unspecified → fixed (Data examples) · F12 minor "Secure in production" → fixed (R1: whenever https; Q11) · F13 minor environments and deploy order → fixed (How we prove it, D10) · F14 minor 409 for a quota → fixed (R13: 403, owner).

Round 2 (same reviewer, 2026-12-04), on v0.2:

| Dimension | Score | Evidence |
|---|---|---|
| Context completeness | 4/5 | Environment, dev database, deploy order and test database covered; preview databases still open (Q11) |
| Requirement testability | 4/5 | Every R bound; the constant-time clause and the deletion race lacked a method |
| Readiness | 3/5 | Q1, Q3, Q8 still block, each with a default and a fallback |
| Implementation confidence | 4/5 | D11 and D12 decide the shape; the pre-render hand-off is unconfirmed |
| Risk coverage | 3/5 | Dropping the global cap left total growth unbounded |
| Decision traceability | 4/5 | D12, D13 name alternatives and reasons |
| **Total** | **22/30** | **REVISE** (last allowed round) |

Round 1 re-check: F1-F3, F5, F7, F9, F11-F14 verified fixed (seed dates recomputed and matched); F4 partly (Q8 open, with fallback); F8 and F10 lacked a named test → fixed in v0.3 (R4 second test, R6 test method).

Findings: F15 major total sandboxes unbounded, spoofable address header → fixed in v0.3 (R19, D8 amendment, Q10, Q12; owner chose a live-sandbox ceiling) · F16 minor malformed API cookie → fixed (R4) · F17 minor caps and cleanup need an injectable clock → fixed (seam table) · F18 minor constant-time clause unobservable → fixed (R16 bound to review) · F19 minor unset salt → fixed (R20) · F20 minor R11 wording vs its test → fixed (R11).

v0.3 is not re-scored; the owner accepted it on 2026-12-04. The v0.4 Q8 amendment (redirect through a start route, R21) was approved by the owner without a review round. Q3 was answered by a test, and Q1 and Q12 from Neon's docs; nothing blocks implementation.

## Risks

- Several platform facts are unverified at v0.4 (Q7, Q10, Q11). Each is an open question until checked against current documentation, not an assumption the design depends on silently. None blocks implementation.
- The free database gets 100 compute-hours a month and sleeps after 5 idle minutes (Q1). Anything that requests a page more often than every 5 minutes around the clock (an uptime monitor, an aggressive crawler) keeps it awake and could use up the month's compute, which suspends the demo until the next month. No uptime monitor pings the database; check usage on Neon's dashboard after launch.
- The first request after the database has slept waits for it to wake up. The 5-second limit in R17 must leave room for that; measure it after the first deploy.
- Postgres drivers often turn `date` columns into JavaScript `Date` objects at midnight UTC, which can shift a day in Chicago time. Confirmed for PGlite (Q3): `2026-11-02` comes back as `2026-11-02T00:00:00.000Z`, which displays as November 1 in Chicago; selecting `start_date::text` returns `"2026-11-02"`. The data access module reads every date one consistent way, and R5 and R11 tests catch a shift.
- The test engine (PGlite, PostgreSQL 19) may be newer than the hosted database (Q1), so a query can pass tests and fail live. Keep the SQL to long-standing features; a smoke check against the hosted database after each deploy reduces this.
- A sandbox id is effectively a password to that sandbox's sample data. Acceptable because no real data is ever stored (ACC-01 R15).
- Visitors sharing one network address (an office, a conference) share the 20-per-hour cap; a busy office could hit it. Acceptable for a portfolio demo.
- A deliberate attack from many addresses can reach the 2,000-sandbox ceiling (R19) and block new visitors until cleanup frees room (up to 7 days of idle time). Existing visitors keep working. Accepted (owner, 2026-12-04) over evicting real visitors' sandboxes.
- `npm run dev` now needs a development database (`DATABASE_URL`); the README must say how to get one.
