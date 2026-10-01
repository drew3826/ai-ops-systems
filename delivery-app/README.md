# delivery-app

An internal tracker for an agency's clients and ad batches, built with Next 16, React 19 and NextAuth.
Each client has batches of ads that move through stages (scripting, filming, editing, delivered, approved).
The app shows what is stuck, who has to chase it, and which rules were broken. **Airtable is its only database.**

## Why Airtable

- The team and the clients already live in Airtable, so there was nothing to migrate and no new login to teach.
- Non-coders can edit a record, add a field or fix a mistake in the table view without asking me.
- The app can start small. The first build only reads, and writes were added one at a time.

The cost is Airtable's limits, which the code is written around.

## How the code handles Airtable's limits

All reads and writes go through one file, `src/lib/airtable/client.ts`, which runs on the server only (`server-only`), so the token never reaches the browser.

- **4 requests a second.** Airtable allows 5 per base. A global limiter spaces calls 250 ms apart.
- **45 second read cache.** Pages share one snapshot of every table. Any write clears the cache.
- **429 and 5xx backoff.** Up to 5 retries with exponential backoff and a little jitter.
- **Batched writes.** Writes are sent in groups, not one record per call.
- **No delete function.** There is deliberately no way to delete a record from the app, and no `typecast`, so a bad select value fails loudly instead of quietly creating a new option.
- **Pure rules, kept apart from the store.** `src/lib/rules/` has no Airtable code. `batch.ts` holds the forcing rules, target clocks and next action. `flags.ts` holds the chase flags and "Rule broken". `purchase.ts` and `config.ts` hold purchase maths and constants. They take plain objects and return plain objects, so they can be tested without a network. (They do not have tests yet. See below.)

## Main files

- `src/lib/airtable/schema.ts`: table and field ids, the Stage options and the QA checklist. Ids here are placeholders.
- `src/lib/airtable/client.ts`: the rate-limited client.
- `src/lib/data.ts`: loads a snapshot of every table and maps it to the types in `src/lib/types.ts`.
- `src/lib/rules/`: the pure rules described above.
- `src/lib/team.ts`, `src/auth.ts`: the allowlist (`TEAM` env) and Google sign-in.
- `src/app/(app)/`: clients list, client page, new batch form, `/setup` (checks which expected fields exist in the base).
- `src/app/api/`: stage changes and new batches.
- `demo/`: the fake Airtable and the demo runner.

## Run the demo

Node 22.6+. No Airtable token, no Google sign-in, no outside network.

```bash
npm install
npm run demo
# open http://localhost:3010/   (Ctrl-C stops the app and the stub)
```

`npm run demo` starts `demo/airtable_stub.mts`, a fake Airtable on `127.0.0.1:8801` with ten invented clients,
18 batches, creators and purchases. Then it starts the app with `AIRTABLE_API_URL` pointed at the stub and a dev login
(`DEV_AUTH_EMAIL=alex@example.test`). The stub is read-only: writes get a 403, so the stage dropdown and
New Batch show an error instead of saving.

What I saw when I ran it: `/clients` 200 (ten clients, owners Alex, Jordan and Sam, each with its most urgent flag, for example
"Filming overdue · Jordan"), a client page 200 with its batches, stages and target clocks, `/setup` 200
("Everything in §4 is present"), `/` and `/login` answer 307 redirects. `next build` and `eslint` pass.

To run against a real base instead: copy `.env.example` to `.env.local`, fill in a token scoped to one base and the Google OAuth values, then `npm run dev`.

## Changes for the public copy

- Real base, table and field ids replaced with placeholders (`appXXXXXXXXXXXXXX`, `tbl000…`, `fld000…`).
- Team names are Alex, Jordan and Sam. The company is "Meridian Growth Studio" (logo "MG"). The real dev email in the old README is now `alex@example.test`.
- `client.ts` reads `AIRTABLE_API_URL` (default is the real Airtable URL). This is the only line the demo needs.
- Added `demo/`, `.env.example`, the `demo` script, and `demo` excluded from lint and the type check.
- Left out: `SPEC-REVIEW.md` (it names real staff and a real base), and the generated `AGENTS.md` and `CLAUDE.md` (Next boilerplate).

## Honest status

Build steps 1 to 3 of 6 are done:

1. Done: login, Airtable client, clients list, client page (read-only).
2. Done: stage dropdown on each batch card. It writes Stage; Approved or Live creates the check-in task.
3. Done: New Batch form. Confirming a package waits for a field that is not in the base yet.
4. Not built: dashboard.
5. Not built: filming load, calendar, timeline. The nav links exist and the pages do not.
6. Not built: QA, shipping, revisions.

**There are no automated tests.** The rules in `src/lib/rules/` are the part that most needs them, and they are written to be easy to test. I checked the app by hand against the live base while building it. It has not had a security review beyond the Google email allowlist.
