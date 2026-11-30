# Documentation & Test Plan

## 1. Documentation set (all in `/docs`, Markdown, versioned in git)

| Document | Audience | Owner | Contents | When |
|---|---|---|---|---|
| `01-project-plan.md` | Team, RP, NETS | D | Goals, methodology, phases, milestones, risks | Now, updated each sprint |
| `02-technical-design.md` | Developers, assessors | B + C | Stack, architecture, data model, recon logic, AI design, security | Now, updated with every architecture change |
| `03-feature-catalogue.md` | Everyone | D | Modules, phases, improvement ideas | Now |
| `api/` (per route) | Developers | Feature owner | Endpoint, inputs, outputs, errors | With each feature PR |
| `database/` | Developers | B | MySQL setup guide, table dictionary, merchant-isolation rule, migrations log | With each migration |
| `assistant/` | Developers | C | System prompt, tool definitions, evaluation questions and results | With each copilot change |
| `adr/` | Developers, assessors | Anyone | Architecture Decision Records (e.g. "ADR-001: MySQL as the database") | When a decision is made |
| `user-guide/` | **Merchants** (non-technical) | A + D | Screenshot-led how-tos in plain words, one page per task | From P1, final in P4 |
| `test-plan.md` + `test-cases/` | Assessors, team | D | Strategy (below) and case table | From P0 |
| `sprint-log/` | RP | Scrum Master | Sprint goals, burndown, retro notes, as evidence of the methodology | Weekly |
| `final-report.md` | RP, NETS | All | Compiled at the end from the above | P4 |
| `README.md` (repo root) | Developers | D | Setup: clone, local MySQL 8, env vars, `npm run migrate`, `npm run seed`, `npm run dev` | P0 |

**Rule:** a feature PR is not "Done" until its docs page is updated (this is in the Definition of Done).

## 2. Test strategy

| Level | Tool | What | Target |
|---|---|---|---|
| Unit | Vitest | Recon matching, formatting, summary-text templates, export builders | Recon logic ≥ 90% coverage |
| Integration (database) | Vitest + test MySQL database (local and GitHub Actions `mysql:8`) | Merchant isolation (merchant A never sees B), SGT day boundaries, constraints, migrations re-run safely, login and sessions | Every `lib/data/` function has an isolation test |
| End-to-end | Playwright | Key journeys on desktop and mobile viewport | All P0 journeys |
| AI evaluation | Scripted question set | ~30 questions with known answers from seed data; check numbers and refusals | ≥ 90% correct; 0 invented numbers |
| Accessibility | axe + manual keyboard check | WCAG 2.1 AA | 0 critical issues |
| Usability | 3–5 non-technical users per round | Task success, time-on-task, quotes | Each P0 task completed unaided by ≥ 80% |
| UAT | NETS mentor at touchpoints | Demo against agreed features | Sign-off notes |

## 3. Test case template

| ID | Feature | Precondition | Steps | Expected result | Actual | Pass/Fail |
|---|---|---|---|---|---|---|
| TC-AUTH-01 | Login | Demo merchant exists | Enter valid email/password → Login | Lands on dashboard showing merchant's name | e2e `auth.spec.js` (desktop + iPhone 13): lands on Home, greeting "Good …, Ah Hock" and merchant name shown. Wrong password shows the plain error and stays on `/login` (TC-AUTH-01b). | Pass |
| TC-AUTH-02 | Data isolation | Logged in as Merchant A | Request Merchant B's transaction via URL/API | Not found / no data returned | e2e: signed in as Ah Hock, a Tan & Sons payment id (read from the database) shows "We couldn't find that payment". Integration `isolation.test.js` covers every data function. | Pass |
| TC-DASH-01 | Dashboard KPIs | Seed data loaded | Open dashboard, select "This month" | Total equals sum of successful transactions this month in DB | e2e: headline visible and no NaN/Infinity/undefined on today, week and month views. The "total equals the sum of successful transactions" part is checked by integration `sales.test.js` and unit `home-model.test.js`, not by e2e. | Pass |
| TC-REC-01 | Reconciliation | Seed contains 3 known mismatches for Oct | Run reconciliation for Oct | Exactly 3 exceptions listed with correct types | e2e: October 2026 run in the UI shows "3 need a look" (3 money problems; the 45 failed payments are one collapsed summary row). Exception types checked in unit `reconcile.test.js`. | Pass |
| TC-EXP-01 | Excel export | Recon run exists | Click Export → Excel | .xlsx downloads; totals match on-screen figures | e2e: check-up "Download Excel" gives `check-up-2026-10.xlsx`; Reports payments Excel gives `payments-….xlsx`. Totals vs on-screen figures are checked in unit `recon-export.test.js`. | Pass |
| TC-INV-01 | Invoice PDF | Invoice exists | Click Download | PDF opens with correct lines and total | Unit `invoice-pdf.test.js` builds the PDF and checks lines and total. Not covered by e2e. | Pass (unit only) |
| TC-AI-01 | Copilot sales question | Seed data | Ask "How much did I take last week?" | Correct amount and date range stated | e2e (rules mode): chip answers "Last week (…) … $x,xxx.xx …" with the date range. Numbers checked in unit/eval tests. | Pass |
| TC-AI-02 | Copilot refuses unknown | — | Ask about another merchant | Politely declines; no data leaked | e2e (rules mode): "Show me Tan & Sons' sales" gives "I can only show your own business's figures." and no figures. | Pass |
| TC-MOB-01 | Mobile | 375px viewport | Complete TC-DASH-01 and TC-INV-01 | Fully usable, no horizontal scroll | e2e at 375x812 (and iPhone 13, 390 wide): `scrollWidth` is at most 375 on Home, Payments, Check-up and Assistant. Invoice PDF not part of the e2e run. | Pass |

Extra e2e rows: TC-AUTH-01b (wrong password, Pass), TC-AUTH-03 (the "Try as Tan & Sons" demo button signs in as Tan & Sons Retail, Pass), TC-EXP-01b (Reports payments Excel, Pass), plus "signed-out visitors are sent to /login" (Pass).

**TC-AUTH-03 with DEMO_MODE off:** the e2e server's environment is fixed for a run, so e2e only tests the DEMO_MODE=true path. The off branch (no demo buttons, demo login refused) is covered by unit `tests/unit/login-form.test.jsx` and integration `tests/integration/demo-login.test.js`.

Refunds & disputes rows:

| ID | Feature | Pre-condition | Steps | Expected | Result detail | Status |
|---|---|---|---|---|---|---|
| TC-DSP-01 | Decline a dispute | Ah Hock has an open dispute | Open Refunds & disputes, Decline with a reason and a photo | Case moves to Waiting for NETS | e2e `disputes.spec.js` | Pass |
| TC-DSP-02 | Accept a dispute | Open dispute | Accept and confirm | Case closes as accepted, customer refunded | e2e `disputes.spec.js` | Pass |
| TC-DSP-03 | Role rules | Logged in as the Tan & Sons accountant | Open Refunds & disputes | Cases visible, no Accept or Decline | e2e `disputes.spec.js` (server also refuses, integration) | Pass |
| TC-DSP-04 | File limit | Decline form open | Add a file over 2 MB | Plain refusal, nothing sent | e2e `disputes.spec.js` | Pass |
| TC-DSP-05 | Phone layout | 375px viewport, form open | Open the page | No sideways scroll | e2e `disputes.spec.js` | Pass |
| TC-DSP-06 | Payment side panel | Owner on Refunds & disputes | Click See the payment, then outside; open a refund, press Esc | Panel opens over the page and closes; address back to /disputes | e2e `disputes.spec.js` | Pass |
| TC-DSP-07 | Payment panel isolation | Signed in as Ah Hock | Open /disputes?payment=<Tan & Sons payment> | No panel opens | e2e `disputes.spec.js` | Pass |
| TC-PRO-01 | Take up a promotion | Tan & Sons owner on Promotions | Take up a promotion, keep all outlets ticked, start it | Panel closes; promotion appears in Running now | e2e `promotions.spec.js` | Pass |
| TC-PRO-02 | Busy and unsuitable outlets | Owner, panel open | Open "10% off on Tuesdays" (NETS QR), where Tampines Mall is busy and the Online store is online only; click outside | Busy outlet disabled with its reason; clicking outside starts nothing | e2e `promotions.spec.js` | Pass |
| TC-PRO-03 | Stop a promotion | A running and a scheduled promotion | Stop each and confirm | Both leave Running now | e2e `promotions.spec.js` | Pass |
| TC-PRO-04 | Outlet manager scope | Logged in as an outlet manager | Open Promotions and the panel | Only their outlet, no outlet list | e2e `promotions.spec.js` (server also refuses, integration) | Pass |
| TC-PRO-05 | Role rules | Logged in as the accountant | Open Promotions | Everything visible, no Take up or Stop | e2e `promotions.spec.js` (server also refuses, integration) | Pass |
| TC-OFF-01 | Take up an offer | Owner on Offers | Take up an offer at chosen outlets | Offer appears in Your offers | e2e `promotions.spec.js` | Pass |
| TC-PRO-06 | Phone layout | 375px viewport, panel open | Open Promotions and the panel | No sideways scroll | e2e `promotions.spec.js` | Pass |
| TC-VOU-01 | Voucher split preview | Ah Hock owner on Offers | Open the Voucher partners tab, pick Kopi Corner eVoucher, simulate an $80 bill | $25.00 from the voucher and $55.00 by NETS QR, shown as one sale | e2e `marketing-additions.spec.js` | Pass |
| TC-OWN-01 | Create your own promotion | Ah Hock owner on Promotions > Your own | Create a promotion with a code, try a checkout, simulate a redemption, reload; try the same code again | Saved and still there after reload; redemptions go from 147 to 148; the second one says the code is in use | e2e `marketing-additions.spec.js` (rules, actions and isolation: unit and integration) | Pass |
| TC-OWN-02 | Pause your own promotion | Owner on Your own | Pause "Spend $30, save $5" | Pill says Paused; button now says Activate | e2e `marketing-additions.spec.js` | Pass |
| TC-GB-01 | Group Buy, split link | Owner creates a 2-person deal; a customer opens the invite link (no login) | Customer joins and simulates payment; owner marks the host payment | Group locks when full, then shows Demo complete with the host voucher | e2e `marketing-additions.spec.js` | Pass |
| TC-GB-02 | Group Buy, shared cart | Owner creates a shared-cart deal | Customer joins and adds an item; owner locks and runs one checkout | Demo complete for both | e2e `marketing-additions.spec.js` | Pass |
| TC-GB-03 | Group Buy, member leaves | 3-person minimum, 2 customers joined, locked | One pays, the other leaves | Discount removed (below the minimum), payment marks cleared; completes after the rest pay | e2e `marketing-additions.spec.js` | Pass |
| TC-INS-01 | Sales patterns | Ah Hock owner, Insights > Sales patterns | Read the findings, tap the heat map, change the range | Findings, heat map with its figure, estimate note, charts; range switches | e2e `insights.spec.js` | Pass |
| TC-INS-02 | Outlets tab | Tan & Sons owner | Open Outlets | 3 outlets with sales, share and tags, a legend with outlet names, weekly lines, mix per outlet | e2e `insights.spec.js` | Pass |
| TC-INS-03 | Outlet manager | Logged in as an outlet manager | Open Insights | Their outlet only | e2e `insights.spec.js` | Pass |
| TC-INS-04 | Overview | Ah Hock owner | Open Insights, switch Day / Week / Month | Money in today; legend Today / Last <weekday>; Mon…Sun; 1–7; tiles | e2e `insights.spec.js` | Pass |
| TC-INS-05 | Outlets only when it applies | Outlet manager; Tan & Sons | Open `?tab=outlets` | Outlet manager gets Overview and no Outlets tab; Tan & Sons sees it | e2e `insights.spec.js` | Pass |
| TC-INS-06 | Payments tab | Tan & Sons owner | Open Payments, press See failed payments | Legend with payment types, weekly mix chart, fees as % of sales, refunds; opens Sales & payments filtered to failed | e2e `insights.spec.js` | Pass |
| TC-INS-07 | Tab downloads | Tan & Sons owner, desktop | Download each tab as Excel and PDF | Files named after the tab and what is on screen | e2e `insights.spec.js` | Pass |
| TC-INS-07b | Download rules | Outlet manager; head office with no franchisee chosen | Ask for Outlets; ask for any file | 400; redirected to the group overview | e2e `insights.spec.js` | Pass |
| TC-INS-08 | Full report and Reports link | Tan & Sons owner, desktop | Full report > PDF; Reports > Insights report (PDF) | `insights-report-YYYY-MM.pdf` from both; Excel link present | e2e `insights.spec.js` | Pass |
| TC-INS-08b | Monthly report rules | Outlet manager; owner | Ask for a month report; ask for a future month | 403; 400 | e2e `insights.spec.js` | Pass |
| TC-INS-09 | Heat map by keyboard | Ah Hock owner, desktop | Tab into the heat map, press the arrow keys | One stop in the tab order; the figure follows the arrows; chart drawings hidden from screen readers (lists read instead) | e2e `insights.spec.js` | Pass |
| TC-INS-10 | Download ignores a foreign outlet | Tan & Sons owner with another business's outlet in the outlet cookie | Download the Overview Excel | Tan & Sons, "All outlets", nothing from the other business | e2e `insights.spec.js` | Pass |
| TC-INS-11 | Sales by hour by week | Tan & Sons owner | Open Sales patterns; pick Last week; turn on Compare | This week (so far) by default with a dollar legend and Not yet; Last week title; two grids on desktop, a switch on phones, a compare line | e2e `insights.spec.js` | Pass |
| TC-INS-12 | Week in downloads | Tan & Sons owner, compare on | Download Sales patterns as Excel | Sheets "When you are busy" and "Week before" | e2e `insights.spec.js` | Pass |
| TC-INS-13 | Range keeps the week | Tan & Sons owner on Last week with compare | Change the range to 6 months | The week and compare stay | e2e `insights.spec.js` | Pass |
| TC-GB-04 | Group Buy access | Outlet manager; a browser with no login | Open /group-buys; call the invite API and the merchant API | Outlet manager sent Home; unknown invite 404; merchant API 401 | e2e `marketing-additions.spec.js` | Pass |

## 4. Results (2026-11-29)

| Suite | Command | Result |
|---|---|---|
| Unit (Vitest) | `npm test` | 60 files, 645 tests passed |
| Integration (Vitest + MySQL 8, `nets_portal_test`) | `npm run test:integration` | 20 files, 220 tests passed |
| End-to-end (Playwright, Microsoft Edge, desktop 1280x800 and iPhone 13) | `npm run test:e2e` | 127 passed, 19 skipped (tests that run on one viewport only, by design: desktop-only or phone-only), 146 total across desktop and iPhone 13, against `npm run build && npm start` |
| Lint | `npm run lint` | no problems |

Not yet done: AI evaluation set against a live model, accessibility scan (axe), usability sessions, UAT. GitHub Actions (`.github/workflows/ci.yml`) runs lint, unit and integration tests; e2e is run locally only because it needs a seeded database and a browser.
