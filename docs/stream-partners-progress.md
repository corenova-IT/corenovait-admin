# Stream partners: progress

Branch: `feature/stream-partners`. Spec: [stream-partners-spec.md](stream-partners-spec.md). Plan and owner decisions: [stream-partners-plan.md](stream-partners-plan.md).

Approval gate: Phase N+1 starts only when this file contains the line "Phase N approved by Umair".

## Current status (updated end of run 8)
- Phases 1, 2 and 3 approved. **Phase 4 is finished** (all steps ticked; report below). All four phases are now built. Nothing is waiting on an approval gate. Admin unarchive (the last agreed item) is also done. What is left is YOUR review and local testing, your review of the four migration files, and a deploy only when you say so.
- Test status: typecheck clean; full suite ****534 passed, 0 failed** (44 files)**.
- Run 8 added the extra features (see "Extra features report"). Test status: typecheck clean; full suite **575 passed, 0 failed** (48 files).
- Blockers: none. The feature branch is pushed (on your instruction); `main` is untouched and nothing is deployed. The migrations `0013` to `0016` are files only: none has been run on a real database (only on throwaway test databases by the test suite).
- Needs your eyes: the four migration files, and the "What I was unsure about" lists in the Phase 3 and Phase 4 reports.

## Answers received after the Phase 2 report
1. Budgets: **skip for now** (no budgets are built or shown).
2. Partners marking subscriptions paid: **yes**, for subscriptions in their own streams (and countries), every change logged. It only records the cost and moves the due date on. **Done** (`markMySubscriptionPaid` in lib/dal/partner-writes.ts, "Mark as paid" button on /my-dashboard/subscriptions, 4 new tests).
3. Rows need a stream and a country; rows with the "Shared" country stay admin-only: **confirmed, no change**.
4. Unarchive: **later, after Phase 4** (see "Later" below).
Phase 2 is **not yet approved**: the line "Phase 2 approved by Umair" is still missing, so Phase 3 has not started.

## Later
- Admin "unarchive": **done** (run 7). Archived items page at `/archive` (admins only): restores an expense or task (clears the archived date) or a cancelled subscription (active again); every restore is logged; a task under a project hidden from that admin is not listed or restorable. `lib/dal/archive.ts`, `tests/dal/unarchive.test.ts`.
- Nothing else is queued. Budgets were skipped by decision.

## Status at the end of run 1 (2026-11-18)

- **Phase 1 is finished** (all steps below ticked). I stopped here, as required: Phase 2 does not start until the line "Phase 1 approved by Umair" appears in this file.
- **Next:** wait for your review of Phase 1. After approval, the first step is 2.1 (partner "My dashboard").
- **Blockers:** none. One thing needs your eyes: the migration file `drizzle/0013_stream_partners.sql` (see the report).
- **Test status:** typecheck clean. Full suite: **395 tests passed, 0 failed** (32 files) on commit `1195811`, which is the 367 earlier tests plus 28 new ones. A second full run after the small audit-label commit was also green: 395 passed, 0 failed.
- **Nothing was pushed, deployed or run against any real database.** The migration was applied only to throwaway test databases by the test suite.
- **Not checked in a browser.** The new screens (invite form, user edit page, the two landing pages) are covered by tests and the type checker, but I did not open them in a running app. Please click through them (steps below) on your local database.

## Answers received after run 1 (2026-11-18)
1. Archived rows: yes, first Phase 2 task (older lists and totals must ignore archived rows).
2. Stream field on the admin expense and subscription forms: yes, Phase 2.
3. Hide the Employee option until Phase 3: **done** (hidden in the invite and role pickers, and refused by the server; test added).
4. One role or the other: keep as is.
Phase 1 is **not yet approved**: the line "Phase 1 approved by Umair" is still missing, so Phase 2 has not started.

## Checklist

### Phase 1: streams and countries, new roles, scoped helper, migration, access tests
- [x] 1.1 Migration file `drizzle/0013_stream_partners.sql` (a file only, never run on the live database)
- [x] 1.2 Schema for the new tables and columns (`lib/db/schema.ts`)
- [x] 1.3 Presets `stream_partner` and `employee`, new permission modules, 2FA rule, presets locked from hand-editing
- [x] 1.4 Shared scoped-query helper `lib/dal/scope.ts` and the `scoped` field on the Actor
- [x] 1.5 Stream and country assignment on the invite form and the user edit page, one stream one partner, audit log
- [x] 1.6 Placeholder landing pages (`/my-dashboard`, `/work`) and `/home` redirects
- [x] 1.7 Access tests (`tests/dal/stream-partners.test.ts`, plus new cases in `tests/dal/routes.test.ts`)
- [x] 1.8 Phase 1 report (below)

### Phase 2: partner dashboard, admin Partners, partner writes (finished; waiting for approval)
- [x] 2.0a Archived expenses and tasks ignored by every older reader (lists, lookups, exports, totals, team progress, calendar, reminders) + all-readers test `tests/dal/archived.test.ts`
- [x] 2.0b Stream field on the admin expense and subscription forms ("Company-wide" by default); marking a subscription paid keeps its stream; `tests/dal/cost-streams.test.ts`
- [x] 2.1 Partner "My dashboard" (data: lib/dal/partner-dashboard.ts; page: app/(portal)/my-dashboard; tests/dal/partner-dashboard.test.ts). Budgets: the system has no budgets concept yet, so none shown. Employees panel arrives in Phase 3/4.
- [x] 2.2 Admin Partners list (lib/dal/admin-partners.ts, /partners; filters stream, country, date range)
- [x] 2.3 Admin per-partner page with "Changes made" (/partners/[id]; tests/dal/admin-partners.test.ts). Employees section is a placeholder until Phase 3.
- [x] 2.4 Partner writes: expenses, subscriptions, tasks (audited, archive only): lib/dal/partner-writes.ts, pages under /my-dashboard, tests/dal/partner-writes.test.ts
- [x] 2.5 Phase 2 report (below)

### Phase 3: employees, projects, pay, Team visible, chat (finished; waiting for approval)
- [x] 3.1 Employee invites (by partner and by admin): lib/dal/partner-employees.ts, /my-dashboard/team, Team invite form; tests/dal/employees.test.ts
- [x] 3.2 Project assignment and partner project management: lib/dal/partner-projects.ts, /my-dashboard/projects; tests/dal/partner-projects.test.ts
- [x] 3.3 Tasks for employees and the employee page: lib/dal/employee-work.ts, /work; tests/dal/employee-work.test.ts
- [x] 3.4 Pay records and cost under the stream (counted once): lib/dal/employee-pay.ts; tests/dal/employee-pay.test.ts
- [x] 3.5 Per-project "Team visible" (done with 3.2/3.3)
- [x] 3.6 Chat with the agreed visibility rules: lib/dal/scoped-chat.ts, /messages, /partners/chats; tests/dal/scoped-chat.test.ts
- [x] 3.7 Phase 3 report (below)

### Phase 4: shifts and admin Employees (finished; waiting for review)
- [x] 4.1 Clock in and out, hours and shift history: lib/dal/shifts.ts, /work; tests/dal/shifts.test.ts
- [x] 4.2 Forgotten clock-out flag (configurable in Settings), logged corrections by partner or admin
- [x] 4.3 Admin Employees list and per-employee pages: lib/dal/admin-employees.ts, /employees; tests/dal/admin-employees.test.ts
- [x] 4.4 Phase 4 report (below)

---

## Phase 1 report

### What changed

**New roles**
- Two new presets: **Stream partner** and **Employee**. Each holds only its own permission module (`stream_partner`, `employee`: view, create, edit; no delete, no export). They hold none of the older modules (transactions, payments, tasks, finances…), so every older page and query refuses them. A test calls eight of the older queries as each role and checks they are all refused.
- Stream partners must use two-factor (same rule as the old Partner). Employees may, but need not.
- The two presets are fixed. An admin can't edit them, can't give one of these people custom permissions, and can't give any other person these two modules by hand. The Permissions section of a stream partner's edit page says so.
- **The old Partner preset is untouched** (same name, same single "My earnings" module, still view-only, still 2FA). A test compares its rows to the original values.

**Streams and countries**
- On the **Invite a person** form, choosing the role "Stream partner" shows a list of streams and a list of countries. On the edit page ("Manage") a stream partner has a new "Streams and countries" section.
- A stream already owned by another partner is shown greyed out with that partner's name, and the server refuses it too. The database itself also refuses a second owner for a stream (so two admins clicking at the same moment can't both win; a test proves exactly one wins).
- A warning appears under the form when no country is chosen ("won't see any data until you assign at least one country"), and when a country is chosen but no stream.
- Every change is written to the audit log (action "Assigned", before and after, who did it). Saving without changing anything writes nothing. Changing a person's role away from Stream partner frees their streams and countries (also logged).
- Only an admin with two-factor done can do any of this. A partner cannot change their own streams, countries or permissions.

**The shared scoped-query helper (`lib/dal/scope.ts`)**
- The one place that decides which rows a Stream partner or Employee may touch. Rules built in:
  - Money rows (income, expenses, subscriptions): the row's stream **and** country must both be assigned. A row with no stream, or no country, never matches (so company-wide rows stay admin-only).
  - Projects and tasks: the stream must match (country is not compared, as you decided), and the partner must have at least one country, otherwise nothing.
  - A partner with streams but no countries, or countries but no streams, sees nothing.
  - A project the Owner hid from the partner disappears with everything filed under it (income, tasks).
  - Writes check the stream and country against the assignment on the server. A stream that doesn't exist and a stream that belongs to someone else give the identical "That no longer exists." answer, so guessing IDs tells nothing.
- The Actor (the signed-in person object) now carries the partner's streams and countries, loaded fresh on every request, so a change by an admin takes effect on the person's very next click.
- "What would this person see?" works for the new roles (it carries their scope and shows a plain-words note).
- Nothing reads company data for these roles yet (that begins in Phase 2). The only reader so far is the partner's own landing page, which shows just the names of their streams and countries, and goes through the helper. A test checks that file never touches a company table directly.

**Pages**
- `/my-dashboard` ("My dashboard"): shows the partner's streams and countries, or "Nothing to show yet" with the reason. `/work` ("My work"): an empty landing page for employees.
- Signing in or opening `/home` sends each role to its page. Search is not available to them. Every other page sends them to "no access" (tested for staff, old Partner, stream partner and employee).
- The Audit log page shows the new action and the two new record types in plain words.

### Migration summary (`drizzle/0013_stream_partners.sql`, not run anywhere real)
Only adds things; nothing is dropped or rewritten, and no existing row changes.
- 2 new tables: `stream_partner_streams` (primary key on the stream, so one partner per stream) and `stream_partner_countries`.
- New nullable columns: `stream_id` on `expenses`, `subscriptions` and `tasks`; `project_id` on `tasks`; `archived_at` on `expenses` and `tasks`. Every existing row gets NULL, so every existing row stays admin-only.
- 3 indexes for the new columns.
- The permission-module list (a database enum used in three tables) gains `stream_partner` and `employee`. This is the same kind of change as migration `0012` made for `partner`.
- 2 new rows in `role_presets` and 2 in `preset_permissions`.
- The normal deploy runs the existing automatic backup before migrating. I did not run it, and nothing was pushed or deployed.

### How to test it yourself, in plain words (on your local database only)
1. Start the local database and the app the way you normally do (`npm run db:local`, then `npm run dev`) and sign in as the Owner.
2. Go to **Team and permissions** and click **Invite person**. Choose the role **Stream partner**. A list of streams and countries appears. Tick one stream and one country, fill in a name and email, and send.
3. Open that person with **Manage**. Under "Streams and countries" you should see your ticks. Untick the country and save: you should see the message that they won't see any data until you give them a country.
4. Invite a second stream partner and try to tick the same stream: it should be greyed out with the first partner's name.
5. Open the **Audit log**. You should see "Assigned" rows for the streams and the countries, with before and after.
6. Open the first partner's invite link, set a password and two-factor, and sign in as them. You should land on **My dashboard**, which lists their stream and country. There should be no search box and no menu items except "My dashboard". Typing `/transactions` or `/team` in the address bar should show "no access".
7. Invite someone as **Employee**. After they sign in they land on **My work**, which is empty.
8. Sign in as an existing old-style **Partner**: they still land on **My earnings**, unchanged.
9. In **Team and permissions**, look at the Stream partner and Employee rows under "Role presets": they should say "Fixed" and have no Edit button.
10. As the Owner, open "What would this person see?" for a stream partner: you should see a note about stream-and-country matching.

### What I was unsure about
1. **Several rule changes in one commit.** Because the full test suite must pass before every commit and takes about 4 minutes, the Phase 1 code went in as one commit (`1195811`) instead of several tiny ones. Only the small audit-label change and this file are separate.
2. **Employee invites are possible now but pointless.** The Employee preset shows in the invite list today. An invited employee can sign in but is not tied to any partner or project yet (that arrives in Phase 3), so they see only the empty "My work" page. I left the preset in the list; tell me if you'd rather hide it until Phase 3.
3. **Archived rows.** The `archived_at` columns exist, but nothing writes them yet and the older lists and totals don't filter on them yet. That is deliberate and safe for now (no row can be archived), but it **must** be done in Phase 2 together with the first partner "archive" action, with the all-readers test from the plan. It is the first thing on my Phase 2 list.
4. **Stream on the admin forms.** The plan says the admin expense and subscription forms get a Stream field, so an admin can file a cost under a stream. I did not add it in Phase 1 (it changes existing finance screens). Until it exists, no expense or subscription is visible to any partner. I plan to add it at the start of Phase 2, and I would like your OK on touching those admin forms.
5. **The permission grid for custom roles** still lists the two new modules as rows (it lists every module). Ticking one is refused with a plain message ("can only come from those roles"), so it is safe, but a little confusing. I can hide those two rows from the grid in a small follow-up if you want.
6. **Deactivated partners keep their streams.** Deactivating a stream partner does not free their streams; an admin frees them by editing the partner's streams, or by changing their role. I did not change this automatically, because deactivation is meant to be reversible.
7. **Inactive streams** can still be assigned to a partner. I did not restrict this.
8. **Decision 6 from the plan is still unanswered** (can one person be both an old-style Partner and a Stream partner). I kept the working assumption: one role or the other.
9. **Windows line endings:** git prints "LF will be replaced by CRLF" warnings for the touched files. This already happens in this repo and does not change anything.

### Rules checked against this run
- Git identity `corenova-IT` passed with `git -c` on the commit; no push, no deploy, no force push.
- No secrets or database URL were printed (the only place a URL appeared was redacted on screen); only `.env.example` and `.env.local` were checked for names, not values.
- No migration was run against any real database; no data deleted (all new columns are NULL, "archive" only).
- The old Partner preset, other features and other branches were not changed. The website repo was not opened.
- Access rules are enforced on the server through `lib/dal/scope.ts` and `lib/dal/assignments.ts`; hiding buttons is not relied on (the UI hides the fields, and the server refuses the same requests).

## Phase 2 report

### What changed
**Older code**
- Archived expenses and tasks now drop out of every list, lookup, CSV export, total, team-progress figure, calendar entry and reminder (tests/dal/archived.test.ts walks each reader; the rows stay in the database).
- The admin Transactions (expense) and Payments (subscription) forms have a new **Stream** field, "Company-wide (no stream)" by default. Marking a subscription paid files the resulting expense under the same stream. Editing without touching the field leaves the stream alone. Changes show in the audit log.

**Stream partner: "My dashboard"** (`/my-dashboard`)
- Revenue (paid income only) per stream and overall, this month and all time; "still to come" (income not yet paid) shown separately; costs (expenses, which include paid subscriptions); net per stream and overall; subscriptions and renewals due soon (each shows its own currency and its base-currency value); open and overdue tasks and the next deadlines.
- All totals add base-currency values using the exchange rate stored on each row, never raw amounts in different currencies.
- Everything goes through the shared helper: a row counts only if its stream AND country are assigned (tasks: the stream, with at least one country); nothing archived; nothing under a project the Owner hid from them; nothing company-wide; nothing about other partners or the company's share.
- Three new pages for the partner to manage their own things: **Expenses**, **Subscriptions**, **Tasks** (`/my-dashboard/expenses`, `/subscriptions`, `/tasks`): add, edit, archive. The server checks the stream, country and project again, so a tampered form can't reach another stream. They can't enter income, change shares or hiding, or delete. No file attachments.
- "Delete" is an archive: an expense or task gets an archived date; a subscription becomes cancelled. Every add, edit and archive is written to the audit log.

**Admin: "Partners"** (`/partners`, `/partners/[id]`, admins only)
- List: name, streams, countries, revenue and profit for the chosen period (default this month), open tasks, payments due in 30 days, last active. Filters: stream, country, date range.
- Partner page: streams and countries, the same figures a partner sees, deadlines, upcoming subscriptions, task progress, and **Changes made** (what this partner added, edited or archived). Employees show as "later" until Phase 3.
- Uses the same rules as the partner's own view (shared in `lib/dal/scope.ts`), then removes whatever the Owner hid from the admin. "Changes made" only reads the partner's own changes to expenses, subscriptions, tasks and (later) projects; hiding and share records can never appear there. A person who isn't a stream partner gets the same "not found" as someone who doesn't exist.

### Migration summary
**None in Phase 2.** `0013` (from Phase 1) already added every column used. I did not check query plans on a large database, so I did not add the optional `0014` indexes. Nothing was run on any real database.

### How to test it yourself, in plain words (local database only)
1. As the Owner open **Transactions, Expenses, Add**. Choose the new **Stream** (e.g. Upwork) and a **Country** (not "Shared"), save. Do the same on **Payments** for a subscription due in the next few days. A row with no stream, or with "Shared" for country, stays admin-only on purpose.
2. In **Team**, make sure your test Stream partner has that stream and that country.
3. Sign in as the partner: **My dashboard** shows the stream, this month's revenue/costs/net (add an income entry as the Owner for that stream and country with status Paid to see revenue), the upcoming subscription and any open tasks. Use the **Expenses**, **Subscriptions** and **Tasks** buttons to add, edit and archive one of each. An archived item disappears.
4. Try to cheat: in the partner's forms the stream and country lists only contain theirs. (A tampered request is refused by the server; tests cover this.)
5. As the Owner open **Partners** in the admin menu: the partner appears with their figures. Click the name: you should see the same figures, and **Changes made** listing what they just did, with before and after.
6. As the Owner hide a project from that partner (Revenue streams, Projects) and confirm its income disappears from their dashboard but not from yours.
7. Open **Audit log**: partner actions show "Created / Changed / Archived".

### What I was unsure about
1. **Budgets.** The spec lists "budgets" on the dashboard, but the system has no budgets concept at all (no table or screen), so I showed none. I need your decision on what a budget is before I build it.
2. **Partner can't "mark a subscription as paid".** A subscription only becomes a cost when it is marked paid (that creates the expense). Partners can add expenses by hand, but have no "mark paid" button; the spec did not list one. Tell me if they should have it.
3. **Costs = expenses only.** Employee pay joins costs in Phase 3 (counted once, as decided).
4. **A partner's view and the admin's view can differ** in one case: if the Owner hid a project from the partner, the partner doesn't see it but an admin does (unless the Owner also hid it from that admin).
5. **Existing rows need both a stream and a country** before a partner sees them. "Shared" country rows never show to partners.
6. **Partner tasks have no assignee**, so no reminder emails or notifications are sent for them (partners have no notifications module). Admins see partner tasks in the normal Tasks page.
7. **No admin "unarchive"** yet, and archived items can no longer be opened by id even by an admin.
8. **The "Partners" menu item** shows to anyone who can open Team and permissions; a non-admin who clicks it gets "no access".
9. **Not checked in a browser.** Pages and forms are covered by tests and the type checker only; please click through them.
10. One earlier full test run had a one-off unexplained failure (see the run log); the full suite has been green since.

## Phase 3 report

### What changed
**Employees**
- The Employee role is now real. A **stream partner** invites employees from **My dashboard, My team** (always the Employee role, only for themselves, never anything higher). An **admin** can invite one from Team and permissions (the invite form asks "Works for" and lists stream partners), or move an employee to another partner. Each employee works for exactly ONE partner (the database enforces it). Every invite and assignment is logged. Someone who stops being an Employee leaves their partner and every project, and their pay stops.
- The Employee option is back in the Team invite list (it was hidden until now).

**Projects and "Team visible"** (`/my-dashboard/projects`)
- A partner sees, adds, renames and archives projects inside their own streams, and chooses which of their own employees are on each. Hiding, shares, deleting and the Owner's Projects page stay Owner-only; a project the Owner hid from the partner does not exist for them. Changes are logged as `partner_projects` (so admins see them on the partner's page).
- Per project **Team visible** (off by default): when on, people on it see each other's name and online status only.
- An admin can also set who is on a project (data layer only, no screen yet; see "unsure").

**Employee page** (`/work`)
- An employee sees only: their own tasks (and only in their partner's streams; a task in a project only while they are on it), the projects they are on (just the name), the name of their partner, and, on projects with Team visible switched on, the NAME and ONLINE status of the others. They can move their own tasks along (to do, in progress, review, done); every change is logged.
- Never any money, other streams or partners, other projects, other people's tasks, chats or hours (tests check this).
- Partners assign tasks to their own employees (one of theirs; if the task has a project, that employee must be on it).

**Employee pay, counted exactly once**
- Set by the partner OR an admin: a fixed monthly amount, or a fixed amount for one project, with currency and exchange rate stored. It always lands under one of the partner's own streams and countries (project pay uses the project's stream). Every set, change, stop and "mark paid" is logged and shows on the partner's page under "Changes made".
- Monthly pay creates one record per month, automatically and never twice; project pay is a cost only once marked paid, on the day it was paid; marking twice changes nothing.
- Pay lives only in its own tables and is never an expense row, so: the partner's costs and the admin Partners pages add expenses + pay (each once); company profit subtracts pay once on its own line (Home and Finances say "employee pay is on top"; the Finances CSV has an `employee_pay` column); the Finances expense list has none of it. A test builds an expense, a paid subscription, a monthly and a project pay record and checks all four places.
- Employees never see pay. A partner sees only their own employees' pay.
- The partner's team list shows each employee's cost this month; the admin partner page lists employees with their cost and has the same pay editor.

**Chat** (`/messages`, admin `/partners/chats`)
- Direct messages only. Allowed: employee with their own partner or any admin; partner with their own employees or any admin; an admin with any partner or employee. Everything else (partner to partner, employee to employee, employee to another partner) gives the same "That no longer exists." as someone who doesn't exist, and creates nothing.
- Partners and employees are never in #general or any channel, never appear in anyone's people list, and can't be reached through the older Team chat. The older chat code is untouched.
- An admin can start a conversation from a partner's page ("Message") and then use the normal Team chat. Admins can also read any conversation that includes a partner or employee that they are not in (Partner chats in the admin menu); every read is written to the audit log (who and when, never the messages). Conversations between two admins stay private and can't be opened there.
- If an employee moves to another partner, their old conversation with the old partner disappears for both of them (admins can still read it).

### Migration summary (`drizzle/0014_employees.sql`, a file only, never run on a real database)
Only adds things; no existing row changes. (Numbered 0014, not 0015 as the plan said, because Phase 2 needed no migration.)
- New tables: `employee_assignments` (primary key on the employee = one partner each), `project_members`, `employee_pay_plans`, `employee_pay_records` (unique on plan + period, so a month can't be created twice).
- New column: `projects.team_visible`, default off for every existing project.
- Indexes for the above. The normal deploy runs the automatic backup before migrating.

### How to test it yourself, in plain words (local database)
1. Run the local database and app. Apply the new migration the way you normally do on your **local** database (`npm run db:local` applies pending migrations and takes a backup first).
2. As a Stream partner (with a stream and a country): **My team, Invite an employee**. Also from the admin side: **Team, Invite person, Employee, choose "Works for"**.
3. As the partner: **Projects**: add a project, open it, tick the employee, switch **Team visible** on, save.
4. As the partner: **Tasks**: add a task, set **Assigned to** your employee (and the project).
5. Sign in as the employee (invite link): **My work** shows only that task and project; change the task's status. Add a second employee to the same project: with Team visible on, each sees the other's name and online dot; switch it off and they disappear. The employee should see no money anywhere.
6. As the partner: **My team**, open **Pay** on the employee, add monthly pay and a project pay; mark the project pay paid. **My dashboard** costs go up by the pay. As the Owner open **Partners, the partner**: employees and their cost, and **Changes made**. On **Home / Finances** profit goes down by the pay (it says "employee pay is on top"). **Transactions, Expenses** shows no pay rows.
7. **Messages**: the employee messages their partner or an admin; the partner replies. As an admin open **Partner chats**, read it; open the **Audit log**: a "Read" row appears. Try messaging between two employees or two partners: not possible.

### What I was unsure about
1. **Admin project assignment has no screen.** An admin can set who is on a project (and invite/assign employees), but only the partner has the project screen. Tell me if you want an admin screen.
2. **Hours** on the partner's employee list arrive in Phase 4 (with shifts); tasks, progress, online status and cost are there now.
3. **A project name that is "taken"** gives the same message whether a visible or an Owner-hidden project has it, so names of hidden projects can't be probed, but a partner can tell a name is unusable.
4. **Pay edits:** changing an amount applies from the next month that has no record yet (the month already created keeps its amount). Stopping keeps history. There is no "delete pay" (nothing is deleted).
5. **Company pay appears for people who can see ALL finances** (admins). Finance viewers limited to their own entries don't see pay in profit.
6. **Chat limits:** no file attachments, no editing or deleting messages, no live updates for partners and employees (they see new messages when they open or reload the page), no email or in-app notifications for them.
7. **Online status** is kept fresh as a partner or employee moves around the portal (not only on chat).
8. **Employee invites by a partner can't be re-sent** by the partner (an admin can use Resend invite). Partners also can't deactivate an employee (an admin does on the Team page).
9. **Not checked in a browser** (pages and forms are covered by tests and the type checker only).
10. **Budgets** were skipped as you decided; **unarchive** is still scheduled after Phase 4.

## Phase 4 report

### What changed
**Clock in and out** (employee page, `/work`, "My hours")
- An employee clocks in and out with one button, and sees hours for today, this week and this month plus their recent shifts (and any correction and its reason). They see only their own.
- A person can have only ONE open shift. The database itself enforces it, so two clicks at the same moment (or a bug) can't create two. Hours count closed shifts, attributed to the day they started in the company time zone.

**Forgotten clock-outs**
- An open shift older than a limit is flagged. The limit is configurable by an admin: **Settings, "Forgotten clock-outs"** (default 12 hours, 1 to 48; every change is logged).
- A flagged employee can't clock out of it, or start a new shift, themselves: they are told to ask their partner. The partner (their own employee only) or an admin **corrects the shift**: both times and a required reason. A correction can't be backwards, longer than 24 hours, in the future, or overlap another shift. It is recorded on the shift (who, when, why) and in the audit log with the times before and after, and shows under "Changes made" on the partner's and the employee's admin page, whoever made it.
- A partner sees each employee's hours this month, a "Forgot to clock out" badge, and the shifts with a Correct button on **My dashboard, My team, Hours and shifts**.

**Admin Employees** (`/employees`, `/employees/[id]`, admins only)
- List: name, partner, projects, open tasks (and overdue), hours, cost, online status or last seen, and a forgotten-clock-out badge. Filters: partner, stream, country, date range (hours and cost follow the range, default this month).
- Employee page: partner, streams and countries, projects, task progress and the next deadlines, shifts and hours (with the correction form), online status, cost, a "Message" button, and "Changes made" (shift corrections, pay changes and partner assignments for that person). Pay itself is still set on the partner's page.
- It respects what the Owner hid from the admin (tasks in a project hidden from that admin are left out, and so are audit rows they may not see). A person who isn't an employee gets the same "not found" as someone who doesn't exist.

### Migration summary (`drizzle/0015_shifts.sql`, a file only, never run on a real database)
Only adds things; no existing row changes.
- New table `shifts` (clock in, clock out, a generated "open" key with a unique key on person + open flag so only one open shift is possible, flagged and correction fields).
- New column `settings.shift_flag_hours` (default 12 for the existing settings row).
- One index. The normal deploy runs the automatic backup before migrating.

### How to test it yourself, in plain words (local database)
1. Apply the new migration to your **local** database the way you normally do (it takes a backup first), then run the app.
2. Sign in as an employee (linked to a partner): **My work, My hours, Clock in**. Wait a moment, **Clock out**: the shift and today's hours appear. Try Clock in twice quickly: only one shift opens.
3. As an admin open **Settings** and set the flag time to **1** hour. Clock the employee in, then (to avoid waiting) edit that shift's start in the database or wait; the employee page then says they forgot to clock out and the buttons stop working. (Set it back to 12 afterwards.)
4. As the partner: **My team, Hours and shifts**, **Correct this shift**: set the real times and a reason, save. The employee can clock in again. As an admin open **Employees**, then the employee: the correction is in **Changes made** with before and after, and the hours are updated. Open the **Audit log** to see it too.
5. As an admin open **Employees**: try the filters (partner, stream, country, date range) and click a name.
6. As a different partner or an employee, try to open another employee's shifts or correct them (change the id in the address): you get "not found" or "no access".

### What I was unsure about
1. **Hours attribution:** a shift counts for the day it **started**, in the company time zone. A shift that crosses midnight is not split between two days.
2. **Flag check:** a flagged state is worked out whenever someone looks (employee page, partner list, admin pages) and is also saved on the shift; there is no background job or email yet, so nobody is notified. Tell me if you want a notification.
3. **Corrections only fix a shift's two times.** There is no "add a missed shift" and no "delete a shift" (nothing is deleted). If an employee never clocked in at all, a correction can't create the shift; tell me if you want an "add a shift" option.
4. **A correction needs a clock-out in the past** and a shift of at most 24 hours (longer work has to be split in two).
5. **Pay isn't linked to hours.** Pay is a fixed monthly or per-project amount as decided; hours are shown separately.
6. **Employee page for an employee with no partner** shows no clock (they must be linked to a partner first).
7. **Admin Employees list loads everything for the period** in a few queries per page; fine for a small team, but I did not test it with hundreds of employees (no extra indexes added).
8. **Not checked in a browser.** Pages and forms are covered by tests and the type checker only; please click through them.
9. **Still later (agreed):** admin "unarchive" for archived expenses, tasks and cancelled subscriptions. Budgets are skipped.

## Extra features report (run 8): rename, kinds of work, project lead, revenue overview, documents

Requested in chat after Phase 4. Not part of the four phases, so no approval gate applies. Pushed to the feature branch only (never to `main`, so nothing deploys).

### What changed
- **Rename:** the "Stream partner" role is now shown as **Partner** everywhere on screen. Internal ids (`stream_partner`) are unchanged, so no data moves. Admin stays Admin (the earlier Admin/Director idea was dropped on your instruction).
- **Kinds of work (niches):** Motion graphics, Web development (WordPress, Shopify, Wix, Square, Other), App development (CRM, SaaS, Mobile app, Other), 3D. A partner picks a niche and a sub-category on each project, or types their own sub-category, which is saved, shared and never duplicated (any capitals). Admins manage the lists in Settings > Kinds of work. Code: `lib/dal/niches.ts`, `components/settings/NicheEditor.tsx`.
- **Project lead:** each project has a lead (the partner by default, or one of their employees) plus the employees working on it (the existing project members). Shown on the project list.
- **Taxes and fees on each payment:** three labelled boxes (platform fee such as Upwork or Fiverr, withdrawal tax, VAT or transfer charge) plus "add another" for anything else, entered as the real amounts. The partner can set them on payments in their own streams and countries; admins on any payment they can see. Validated, every change logged. Code: `lib/dal/income-deductions.ts`, `components/partner/DeductionsEditor.tsx`.
- **Revenue overview:** per project, total amount (in the payment currencies and in the base currency), taxes and fees, amount after them, what the project cost, and profit. Partner view `/my-dashboard/money` (own streams and countries only); admin view `/project-money` (filter by stream, country, partner and dates). Code: `lib/dal/project-money.ts`, `components/partner/ProjectMoneyView.tsx`.
- **Profit now subtracts taxes and fees** on the partner dashboard and in admin Finances (new "taxes and fees" CSV column), as a separate line, so revenue still means the gross amount paid.
- **Project cost** = pay for people on the project + expenses tagged to it. Partners and admins can tag any expense to a project (admin expense form and partner form both have a Project field). Costs with no project (office, laptop, internet) stay in the overall totals.
- **Documents and bills for partner expenses:** a partner can attach an invoice or receipt (PDF, PNG, JPG or WebP, up to 10 MB) to an expense, or press "Make a bill (PDF)" to create a simple bill (company name, bill number, date, item, amount). Only that partner and admins who can see transactions can download them; everyone else gets "not found". Code: `lib/pdf.ts`, `generateMyExpenseBill` and `partnerExpenseFileVisible` in `lib/dal/partner-writes.ts`, a new branch in `lib/dal/files.ts`.
- **Owner-hidden projects now also hide their costs:** an expense tagged to a project the Owner hid from an admin is hidden from that admin (ledger, totals, receipt download, tagging). This closes a gap the new project tag would otherwise have opened.

### Migration summary (`drizzle/0016_projects_niches_money.sql`, a file only, never run on a real database)
Adds tables `niches`, `sub_niches`, `income_deductions`; columns `projects.niche_id / sub_niche_id / lead_user_id`, `income_entries.deductions_minor` and a generated `net_base_minor`, `expenses.project_id`; a check that deductions never exceed the payment; seeds the four niches and their sub-categories; renames the role preset's stored name to "Partner" and refreshes the Employee role description. Additive only. Nothing was dropped or rewritten.

### How to test it yourself, in plain words (local database)
1. Sign in as an admin. Settings > Kinds of work: check the four niches; add a sub-category.
2. Sign in as a partner. Projects: add a project, pick Web development and WordPress (or type a new one), choose a lead. Edit the kind of work on an old project.
3. Expenses: add one tagged to a project, attach a PNG or PDF, then open it and press "Make a bill (PDF)" and download it.
4. As an admin add a paid payment for the partner's stream and country (Transactions), then as the partner open Revenue overview > the project > Taxes and fees: fill the platform fee, withdrawal tax and VAT boxes. Check total, deducted, after, cost and profit.
5. As an admin open Project revenue, filter by partner, and check the same numbers. As another partner, check none of this shows.

### What I was unsure about
- **Two roles named Partner: resolved on your instruction.** The older revenue-share role is now shown as "Revenue-share partner" (label only: its id `partner`, permissions and sort order are unchanged); the stream role stays "Partner". All screens read the stored role name, so dropdowns, user lists, invites and the audit log follow it; the rename is in `drizzle/0016_projects_niches_money.sql` (still a file only).
- **"Niche while making new streams":** I built the niche on each project (that is how you described Hamza and Andrew using it). A default niche on the stream itself is not built.
- The starting sub-categories for Motion graphics and 3D, and "Mobile app", are my suggestions: edit them in Settings.
- **Tax and fee amounts are typed in by the team.** I did not look up real tax rates (they change by country and platform); you said the team could handle it.
- **Monthly salaries are not split across projects**, so they are not in any single project's cost; they are in the overall Costs total and shown as "not tied to a project". Pay entered for a specific project is in that project's cost.
- A partner can change only the taxes and fees on an income entry, nothing else about it.
- The old document attachments rule ("no attachments for partners") is reversed by your request; files are only served to that partner and permitted admins.
- Not clicked through in a browser: covered by tests and the type checker.

## Partner workspace report (run 9): the Partner works like an admin inside their own world

Requested in chat ("start working on it please all of it", then "continue with phase 6"). Plan: [partner-workspace-plan.md](partner-workspace-plan.md). Not part of the four phases, so no approval gate applies. **Nothing is pushed, merged or deployed.** Migration `0017` is a file only.

### What changed
- **Phase 5, calendar:** `/my-dashboard/calendar`. A Partner has their own events plus, read-only, their task deadlines, subscription due dates and employee pay dates (own streams only, never what the Owner hid). They cannot invite anyone or see the people list. Code: `lib/dal/partner-calendar.ts` (and an own-only mode in `lib/dal/calendar.ts`).
- **Phase 5, comparisons, margin and downloads:** month, quarter and year against the one before, profit margin on the dashboard and per project, and CSV downloads of their own income, expenses and projects (`/api/my-dashboard/export`, rate limited, every download written to the audit log). Code: `lib/dal/partner-reports.ts`.
- **Phase 6, income:** `/my-dashboard/income`. A Partner adds and edits income in their own streams and countries, with an optional invoice. Never a representative, commission or share; never on a project that has revenue shares set by an admin; editable only by them, and only while nothing depends on it (no revenue shares on it). Code: `lib/dal/partner-income.ts`.
- **Phase 7, My streams:** `/my-dashboard/streams`. Each of their streams with its countries, this month's and all-time figures and its projects. Only joins data the dashboard and projects pages already read. Code: `lib/dal/partner-streams.ts`.
- **Phase 7, My outreach:** `/my-dashboard/marketing`. A Partner logs calls, emails and referrals in their own streams and sees their own numbers (contacts, replies, response rate, deals won). Always logged as themselves, never in a campaign, no delete. Code: `lib/dal/partner-marketing.ts`.
- Every new data file imports the shared scope helper, so the existing boundary test covers them. Tests: `partner-calendar` (8), `partner-reports` (9), `partner-income` (11), `partner-workspace` (11), plus new route entries.

### Migration summary (`drizzle/0017_partner_workspace.sql`, a file only, never run on a real database)
Adds `marketing_activities.stream_id` (nullable, foreign key to streams, with an index). Turns on the **download (export)** permission for the Partner preset and for existing Partners, and refreshes the preset description. Additive only. Nothing was dropped or rewritten. Old marketing rows keep an empty stream and are never visible to a Partner.

### How to test it yourself, in plain words (local database)
1. Run the migration on a copy first (never the live database). Sign in as a Partner with one stream and one country.
2. My income: add a payment with an invoice, edit it, then try another stream or country (it should say "That no longer exists.").
3. As an admin put revenue shares on a project, then as the Partner try to add income to it (refused, with a clear message).
4. My outreach: log a contact, mark one as a won deal, edit it. Check the numbers at the top.
5. My streams, My calendar and the new buttons on the dashboard: check that only their own streams, countries and projects show. Download the three CSV files from the dashboard.
6. As a second Partner and as an admin with a hidden project, check none of the first Partner's rows show up where they should not.

### What I was unsure about (questions for you)
1. **Export permission (spec conflict).** The Stream partners spec says a Partner has no export. The CSV downloads need it, so migration 0017 gives the Partner preset and existing Partners the download permission. If you do not want downloads, remove the three `can_export` statements from `0017` and the download buttons disappear on their own.
2. **No archive for income.** `income_entries` has no archive column, and adding one would touch about 14 files (revenue, finance, analytics, partners, project money, overview and more). So a Partner can add and edit income but cannot archive or delete it; a wrong entry is corrected by editing, or an admin removes it. Say if you want the archive column added as its own change.
3. **No Partner campaigns.** Campaign names are unique across the whole company, so a "name already taken" message would reveal other people's campaigns. Partners log activity only, with no campaign. Say if you want campaigns scoped to a stream (that needs a schema change).
4. **Partner events and outreach are visible to admins.** An admin whose calendar or marketing scope is "all" sees a Partner's own events and outreach, because they live in the shared tables. Partners never see anyone else's.
5. **Revenue-share projects are off limits to Partner income** on purpose, so a share can never be created or skipped by a Partner. An admin enters income for those.
6. **Not clicked through in a browser.** Covered by tests and the type checker only; please click through the new pages.
7. **Still to do on your side:** review `0017`; the earlier live items (migrations `0013` to `0016`, `UPLOAD_DIR`, re-applying Hamza Iqbal's Partner preset and assignments) are unchanged.

## Project details report (run 10): client, website, price, status, saved lists, exchange-rate helper

Requested in chat after the first live look at the Partner pages. Not part of the four phases. Migration `0018` is a file only. Pushed to the feature branch only; `main` is untouched.

### What changed
- **Project form (Partner and Owner):** stream, project name, client name, client website, price in any currency, status (Ongoing, Completed, Handed over), kind of work (pick, or type your own), led by (me, someone on my team, or any typed name), custom stream name, and a "What we did for this client" box so the work can be found again later.
- **Manage projects:** `/my-dashboard/projects` shows Ongoing by default, with tabs for Completed, Handed over and All. Every project can be edited. Each shows Price, Received so far and Still to receive (price against the paid income entered on the project).
- **Owner projects page** (`/streams/projects`): the same fields on add and edit, shown on each row.
- **"Add your own" everywhere on the project form:** anything typed is saved for next time as a suggestion. Saved lists are **private to each person** and are removed by hiding, never deleting (a "My saved lists" card on the projects page). A project keeps its value if the saved option is removed.
- **Exchange-rate helper** on the expense, income and project-price forms: the rate fills in from the last rate you typed for that currency, a line shows what the amount comes to in the base currency, and it warns when a non-base currency is left at a rate of 1. A project price in another currency is refused on the server unless a real rate is given.
- **Sidebar:** Expenses, Subscriptions, Projects, Tasks and My team are now in the Partner sidebar (before they were only buttons on the dashboard), and each page has a plain-words description.
- Code: `lib/dal/project-info.ts`, `lib/project-info.ts`, `components/partner/MoneyFields.tsx`, changes in `lib/dal/partner-projects.ts`, `lib/dal/projects.ts`, `lib/dal/partner-writes.ts`. Tests: `tests/dal/project-info.test.ts` (13).

### Migration summary (`drizzle/0018_project_info.sql`, a file only)
Adds `projects.client_name`, `website_url`, `work_notes`, `status` (default `ongoing`), `price_minor`, `price_currency`, `price_fx_rate_to_base`, `stream_label`, `kind_label`, `lead_name`, an index on `status`, and a new table `saved_options` (private per user). Additive only; nothing dropped or rewritten. Existing projects become "ongoing" with empty details.

### What I was unsure about (questions for you)
1. **Option A for income (my choice).** The project price is what you expect to earn. Payments you enter against the project count as received. The price alone is not counted as income, so reports and the dashboard still use real payments.
2. **Custom stream is a label, not a real stream.** A real stream controls who can see what and is assigned by an admin, so a typed stream name is stored on the project as text. An admin can turn it into a real stream later.
3. **A typed "Led by" name is plain text** (no login). Someone picked from the team is still a real person on the project.
4. **Dashboard currency switcher:** built in run 11 (see below). **Side-by-side box:** built in run 12. **Still not built:** (was) one box that shows the price, cost and profit in each currency side by side. Rates are still typed by people, as you decided. Say when you want these.
5. **Saved options exist for the project form only.** Expense categories, streams and other dropdowns across the portal do not have "add your own" yet.
6. **Rate guard is a warning on expenses and income** (not a block), and a block only on the project price.
7. **Not clicked through in a browser.**

## Currency switcher report (run 11): see the dashboard in AUD, USD, GBP, PKR

Requested in chat. No migration and no database change: the choice is a cookie in the person's own browser.

### What changed
- **Switcher** on My dashboard and the Revenue overview: pick a currency, type the rate yourself ("1 AUD = 277.5 PKR"), press Show. Every figure on those two pages is then shown in that currency. "Back to AUD" returns to the base currency.
- **Display only.** Saved amounts stay in the base currency (AUD); nothing is written to the database and no rate is looked up online. Amounts already in their own currency (an expense in PKR) keep showing as typed.
- **Starting currency by country:** a partner with exactly one country (AU, GB, PK, US, NZ, CA, IN, AE, SG) starts in that country's currency, but only once a rate for it is known from a rate they typed on an earlier form. With no known rate they see the base currency until they type one. Several countries means the base currency.
- **Where it applies:** My dashboard (cards, by stream, comparisons, upcoming payments) and My Revenue overview. Other Partner pages and the Owner pages still show the base currency.
- Code: `lib/display-currency.ts`, `lib/display-currency-server.ts`, `components/partner/CurrencySwitcher.tsx`, `setDisplayCurrency` and `clearDisplayCurrency` in `app/(portal)/my-dashboard/actions.ts`. Tests: `tests/display-currency.test.ts` (5).

### What I was unsure about (questions for you)
1. **"If someone is in Pakistan they see PKR" uses the assigned country, not where they are.** I did not use their location or IP, because that is unreliable and would be a privacy question. Say if you want it.
2. **The rate is per person and per browser** (a cookie), not shared. Two partners can use different rates. A shared company rate would need a table (a migration for review).
3. **Every currency is treated as two decimals,** as the rest of the app does.
4. **Not built yet:** the side-by-side box per project (price in the project currency, cost in the expense currency, profit in the chosen currency), and "add your own" on dropdowns outside the project form.
5. **Not clicked through in a browser.**

## Run log

### Run 1 (2026-11-18)
Read spec, plan and decisions. Created this file. Baseline: 367 tests passing. Built and tested Phase 1 (commit `1195811`: 395 tests passing). Added audit labels for the new action. Wrote the Phase 1 report and stopped at the approval gate.

### Run 2 (2026-11-18)
Recorded your four answers. Hid the Employee role until Phase 3 (picker + server refusal + test). Test status: typecheck clean; full suite **396 passed, 0 failed**. Note: one earlier full run of this same change showed 2 failures in 1 file that I did not capture; the new file passed alone (25/25) and a full re-run was green. I don't know the cause, so treat it as a possible flaky test. Phase 2 not started: still waiting for the line "Phase 1 approved by Umair".

### Run 3 (2026-11-18)
Phase 1 approved in chat by Umair ("approve the test 1 go for the second phase"); approval line recorded below. Did Phase 2 steps 2.0a and 2.0b (above). Then continued: 2.1 to 2.4 built and tested; Phase 2 report written; stopped at the approval gate.

Phase 1 approved by Umair

### Run 4 (2026-11-19)
Recorded your answers to the Phase 2 questions. Built partner "Mark as paid" for subscriptions in their own streams (logged, tests added). Full suite: 447 passed, 0 failed. Phase 3 not started: waiting for the line "Phase 2 approved by Umair".

Phase 2 approved by Umair

### Run 5 (2026-11-19)
Phase 2 approved in chat by Umair; approval line recorded. Phase 3 started. 3.0 migration file drizzle/0014_employees.sql (employee_assignments, project_members, projects.team_visible, employee_pay_plans, employee_pay_records; additive only, not run anywhere real; numbered 0014 because Phase 2 needed no migration). 3.1 employee invites by partner and by admin done (tests/dal/employees.test.ts). Full suite 458 passed.
Built and tested all of Phase 3 (employee invites, projects with Team visible, employee page and tasks, pay counted once, scoped chat) and wrote the Phase 3 report. Full suite 513 passed. Stopped at the approval gate: Phase 4 starts only after "Phase 3 approved by Umair".

Phase 3 approved by Umair

### Run 6 (2026-11-19)
Phase 3 approved in chat by Umair ("start phase 4"); approval line recorded. Built and tested all of Phase 4 (migration file 0015, shifts, forgotten clock-out flag and logged corrections, admin Employees pages, Settings field) and wrote the Phase 4 report. One full-suite run hit database-setup timeouts on a slow machine (11 files, no assertion failures); the re-run result is in the status line above.

### Run 7 (2026-11-20)
Built admin unarchive (the last agreed item): `/archive` page, restore for expenses, tasks and cancelled subscriptions, logged, admin only, Owner-hidden tasks respected. Full suite result is in the status line above.

### Run 8 (2026-11-21)
Extra features after Phase 4 (rename to Partner, kinds of work, project lead, taxes and fees, revenue overview, expense tagging, documents and bills; report above). Migration file `drizzle/0016_projects_niches_money.sql` (a file only). Full suite: typecheck clean; full suite **575 passed, 0 failed** (48 files). You said "do it and push the changes": pushed the feature branch only; `main` untouched, nothing deployed, no migration run on any real database.
Follow-up (2026-11-21): renamed the old role's label to "Revenue-share partner" and updated the tests. Full suite 575 passed, 0 failed.

### Run 9 (2026-12-02)
Partner workspace, Phases 5 to 7 (calendar, comparisons and downloads, income, My streams, My outreach; report above). Migration file `drizzle/0017_partner_workspace.sql` (a file only). Typecheck clean; full suite **619 passed, 0 failed** (52 files). Nothing pushed or deployed.

### Run 10 (2026-12-02)
Project details, saved "add your own" lists, project manager and exchange-rate helper (report above). Migration file `drizzle/0018_project_info.sql` (a file only). Typecheck clean; full suite first run 630 of 632 passed; the 2 failures (a field name and a page signature) were fixed and the 3 affected test files then passed (111 tests); the final full run passed (632 of 632). Pushed to the feature branch, then merged to `main` and deployed on request.

### Run 11 (2026-12-02)
Dashboard currency switcher (report above). No migration. Typecheck clean; full suite 637 of 637 passed. Merged to `main` and deployed on request.

### Run 12 (2026-12-02)
Side-by-side currency box on every project in the Revenue overview (My Revenue overview and the admin one). No migration. Each project now shows three columns: **Came in** (each payment currency, e.g. US$2,400), **Cost** (each expense in the currency it was paid in, e.g. Rs 24,000, plus employee pay in the base currency), and **Profit** (in the base currency and, if the switcher is on, in the chosen currency). Profit is still worked out in the base currency from the rate typed on each entry, so it is only as accurate as those rates. Code: `expenseCurrencies` and `expensesBaseMinor` in `lib/dal/project-money.ts`, `SideBySide` in `components/partner/ProjectMoneyView.tsx`. One new test. Typecheck clean. Full suite 638 of 638 passed. Merged to `main` and deployed on request.

### Run 13 (2026-12-02)
Partner dashboard graphs. No migration. My dashboard now has, under the stat cards: **Revenue, expenses and profit by month** (12 months), **Revenue by stream** (donut), **Revenue by country** (only for a partner with more than one country), **Top clients** and **Expenses by category**. They use the same chart components and look as the admin Overview, and follow the "Show figures in" currency choice. Data comes from `lib/dal/partner-charts.ts`, built on the scoped row conditions (`myConds`), so a partner's graphs hold only their own streams and countries, paid income, their own costs and employee pay; never another partner, a project the Owner hid, another country of the same stream, or any company-wide figure. Profit is revenue minus taxes and fees, expenses and employee pay, as on the admin Overview. Tests: `tests/dal/partner-charts.test.ts` (4, including a leak check). Typecheck clean. Full suite 642 of 642 passed. Merged to `main` and deployed on request.

Still different from admin in a partner's panel (not built, say if you want them): the All/country switch and date-range pills at the top, a calendar-style "Next meetings" card, and a Marketing summary card on the dashboard itself.

### Run 14 (2026-12-03)
Requested in chat after live use. **Migration `drizzle/0019_project_dates_rates.sql` is a file only: please review it before this is merged, because the deploy applies it.** It is additive: a new table `exchange_rates`, and `projects.received_on`, `due_on`, `fee_platform_minor`, `fee_withdrawal_minor`, `fee_vat_minor`, `fee_other_minor`.
- Project form: currency is a list (USD, AUD, PKR, GBP); no rate box. An admin sets one rate per currency in Settings, and project prices are converted with it. Rates typed earlier on projects (for example 800 for USD) are no longer used.
- Project form: date we got it, deliver-by date, and taxes and fees on the price. The project card shows Price, After taxes and fees, Received and Still to receive in the project's currency.
- Calendar colours: meeting blue, deadline red, task due orange, payment due purple, payment done green. My calendar also shows delivery dates (ongoing projects) as deadlines, and paid income, paid subscriptions and paid employee pay as payment done.
- Not changed: expense and income forms still ask for a typed rate. The admin calendar has the new colours but no delivery dates or payment done items.
- **Action needed after deploy:** set the USD, PKR and GBP rates in Settings, otherwise project prices in those currencies show no conversion.
- Not clicked through in a browser. Full suite 644 of 644 passed. Merged to `main` and deployed on request.


### Run 15 (2026-12-03)
Requested in chat: a completed project's money showed nowhere, because totals count only paid income entries. No migration.
- Each project now has a **Payments** panel (partners: My projects; Owner: Projects, "Paid / due" button): add what is not yet recorded as **paid** or **due**, and switch each payment between the two. Marking paid dates it today.
- These are ordinary income entries (`lib/dal/project-payment.ts`), so the existing income rules apply: scope, audit, shares, and a partner can change only their own entries without shares. Rate is the company rate from Settings; the project's taxes and fees are applied in proportion. Paid and due together can't exceed the price.
- Marking a project "Completed" still records no money.
- Not clicked through in a browser. Tests: `tests/dal/project-payment.test.ts` (4). Full suite 648 of 648 passed. Merged to `main` and deployed on request.

### Run 16 (2026-12-06)
Requested in chat: a stream (and a country) can be run by **several partners**; each partner can run many streams. This **changes the spec rule "one stream belongs to at most one partner"** on the owner's instruction (`stream-partners-spec.md` line 18 is now out of date).
**Migration `drizzle/0020_partner_owner_many_per_stream.sql` is a file only: please review it before this is merged, because the deploy applies it.** It is not run on the live database. What it does:
- Adds `partner_id` (the partner a row belongs to) to `projects`, `tasks`, `income_entries`, `expenses`, `subscriptions`, `employee_pay_plans`, `employee_pay_records`, plus `projects.partner_key` (a generated column) so a project name is unique per partner and stream.
- Fills it for every existing row with the partner who runs its stream today (money rows also need the row's country to be one of that partner's, which is exactly what the partner could see before). Anything the partner could not see before keeps no partner, so it stays admin only.
- Replaces the primary key of `stream_partner_streams` (was the stream alone, now stream + partner) and the unique project name key (was stream + name, now stream + name + partner). New indexes are added before the old keys are dropped (MySQL needs an index for the foreign keys at every step). Nothing is deleted.
- Tested on a throwaway database taken to migration 0019 with a partner and money, then migrated: `tests/dal/partner-owner-migration.test.ts` (2 tests).
Code:
- The scoped-query helper (`lib/dal/scope.ts`) adds "this row's `partner_id` is me" to every partner query, found automatically from the table's `partnerId` column. A row with no partner is admin only. So two partners with the same stream and country never see each other's projects, tasks, income, expenses, subscriptions or employee pay.
- Every partner write puts the partner's id on the row (expense, subscription and its paid expense, income, project, task, employee pay plan and monthly record).
- Rows an admin enters (`lib/dal/row-owner.ts`): on a project they belong to that project's partner; otherwise to the one partner who runs that stream and country; if several partners share it, to nobody (admin only). **An admin who wants a row to show for a partner should enter it against one of that partner's projects.** There is no "owner" chooser yet.
- Team page: streams are no longer greyed out; a stream shows "Also run by ...". The "already belongs to" refusal is gone. Two admins assigning at once is retried on a database deadlock.
- Employees: a task shows to an employee only if it belongs to the partner they work for.
Tests: the old "one partner per stream" tests now check the opposite; new test that two partners sharing a stream and country each see only their own rows. Typecheck clean.
Full suite 651 of 651 passed. Not pushed, not merged, not deployed: waiting for the review of migration 0020.
