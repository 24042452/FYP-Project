# Code map: find the code for a feature

Every code file (in `app/`, `components/`, `lib/`, `scripts/` and `middleware.js`) starts with one line:

```js
// Feature: Insights | Sales by hour heat map for a real week, with the colour legend
```

To find all the files for a feature, search the whole project in your editor (VS Code: Ctrl+Shift+F) for
`Feature: ` followed by the feature name, for example `Feature: Check-up`. Search `// Feature:` to list every file.

| Search for | What it covers | Main page |
|---|---|---|
| `Feature: Login` | Log in, sessions, passwords, the session check on every page | `/login` |
| `Feature: Access & roles` | Head office, owner, accountant, outlet manager: who sees what | (every page) |
| `Feature: Portal layout` | Sidebar, top bar, phone menu, "Coming soon" pages | (every page) |
| `Feature: Outlet menu` | The "Showing" menu: one outlet or all outlets | (sidebar) |
| `Feature: Home` | Answer first, health score, this week in numbers, money flow | `/` |
| `Feature: Sales & payments` | Payment list, filters, payment details panel, failure reasons | `/transactions` |
| `Feature: Search` | Search box with live suggestions, phone search | (top bar) |
| `Feature: Money to my bank` | NETS payouts (settlements), late payouts | `/settlements` |
| `Feature: Bills` | NETS bills (invoices), invoice PDF | `/invoices` |
| `Feature: Check-up` | Reconciliation, problems found, How to fix this guide | `/reconciliation` |
| `Feature: Reports & downloads` | Excel and PDF files | `/reports` |
| `Feature: Insights` | Four tabs, charts, heat map, suggestions | `/insights` |
| `Feature: Refunds & disputes` | Refunds, disputes, accept or decline with proof | `/disputes` |
| `Feature: Offers` | NETS and partner offers, voucher partners | `/offers` |
| `Feature: Promotions` | Ready-made promotions and your own promotions | `/campaigns` |
| `Feature: Group Buys` | Group deals and the public invite page | `/group-buys` |
| `Feature: NETS Assistant` | Questions answered from the merchant's own data | `/assistant` |
| `Feature: Alerts` | The alerts bell and alert messages | (top bar) |
| `Feature: Group overview` | Head office's view of all franchisees | `/group` |
| `Feature: Partner API` | Read-only REST API `/api/v1` | `/api/v1/...` |
| `Feature: Database` | MySQL connection, migrations, schema export | |
| `Feature: Demo data` | The made-up demo businesses and their data | `npm run seed` |
| `Feature: Shared` | Helpers used by many features (money, dates, fees, panels) | |
| `Feature: UI kit` | Buttons, dialogs, tabs and other building blocks (shadcn/ui) | |

## Inside a file: `Section:` comments

Longer files (50 lines or more) also mark where each part of a feature is built:

```js
// Section: Money has not arrived | sales days with no payout
{/* Section: This week in numbers */}
```

Section names use the words you see on screen, so to find the code behind something on a page, search
`Section: ` plus its heading, for example `Section: Needs your attention` or `Section: Sales by hour`.

Files whose name starts with `lib/data/` are the only ones that talk to the database. Every query there is
filtered by the logged-in merchant.

When you add a new code file, give it a `// Feature:` line too.
