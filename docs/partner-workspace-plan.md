# Partner workspace: plan (draft for review, nothing built yet)

Goal, in the owner's words: a Partner behaves like an admin inside their own world. Same pages and abilities as an admin, but only for the streams and countries they run. A Partner never sees another partner's data, company-wide rows, or projects the Owner hid from them.

## Where we are today
A Partner has one permission (`stream_partner`: view, create, edit; no delete, no export) and these pages: My dashboard, Revenue overview, Projects, Expenses, Subscriptions, Tasks, Team (employees), Messages. Every query goes through `lib/dal/scope.ts`: rows must match an assigned stream AND an assigned country (no countries means nothing).

Admin pages the Partner does NOT have an own-world version of yet: Overview/Home, Finances (charts, trends, comparisons, export), Transactions income side, Payments page, Streams and countries view, Marketing, Calendar, Tasks as a full page.

## Why this is not a switch
The admin pages decide access by the module scope own / assigned / all. That has no idea of streams or countries. Turning on the admin modules for a Partner would show company data. So each page below needs its own stream-and-country version built on `scope.ts`, with tests that one partner never sees another's rows. The rule stays: all access is enforced on the server through the shared helper; the old revenue-share role is not touched.

## Phases (each ends with tests, a report, and a stop for review; nothing is pushed or deployed without an explicit instruction)

### Phase 5: calendar and richer dashboard
- **Calendar for a Partner:** events they create or are invited to, plus, limited to their streams and countries: task deadlines, subscription due dates, and their employees' shift/pay dates. No schema change needed (events are per person already). New file `lib/dal/partner-calendar.ts` importing `./scope`.
- **Profit margin** (percent) per project and overall, using the same rule the admin Finances page uses (`marginPct`).
- **Trend and comparison** on their dashboard (month, quarter, year versus the one before), their own figures only.
- **CSV export** of their own income, expenses and project figures (the export respects the same scope; a test walks it).

### Phase 6: their own Transactions and Payments
- **Partner-entered income** in their own streams and countries (add, edit, attach an invoice, archive; no hard delete).
- **Payments page:** their subscriptions and payments due, in one list like the admin's, filtered to them.
- Taxes and fees on income keep working as built (partners and admins).

### Phase 7: their own streams view and marketing
- **My streams:** each stream they run, its countries, income, costs and projects in one place (admins already have this across everything).
- **Marketing for a Partner:** their own outreach and campaigns. This needs a stream on marketing rows (a new nullable `stream_id`, so one more migration file, review only).

## Decisions I need from the owner (I will not guess)
1. **Partner-entered income and shares.** Adding income on a project copies that project's revenue-share rows onto the entry (`snapshotShares`), and an entry can name a representative with a commission. If a Partner can do that, they could change what other people are owed. My proposed default: a Partner's income never takes a representative, and a Partner cannot add income to a project that has revenue-share partners (an admin does that). Is that right, or should partner-entered income go through an admin check?
2. **Edit and delete.** Proposed: partners can edit their own income and expenses and archive them, but not delete; an admin can restore. Same as expenses today.
3. **Marketing stream.** OK to add a `stream_id` to marketing rows (migration file only, not run on any real database)?
4. **Order.** Phase 5 first (calendar, margin, charts, export), then 6, then 7?

## Rules kept for every phase
Server-side scoping through `lib/dal/scope.ts`; boundary test requires new partner data files to import `./scope`; audit log on every write; archive instead of delete; migrations written as files and never run on the live database by me; full test suite before every commit; commits on `feature/stream-partners`; no push to `main` and no deploy unless the owner says so.
