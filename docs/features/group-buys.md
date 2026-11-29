# Group Buys

## What it is for
A page in the "Grow" part of the menu (`/group-buys`, sub-label "Group discounts"). The merchant creates a group deal and shares a public invite link. Customers join with a display name and a sample order, then either add to a shared cart or pay separately (simulated). The bigger the group, the bigger the discount. The merchant funds the discount; NETS does not. Built by Lai Wei Jun Samuel. His first version kept groups in server memory (a no-database demo mode). Here they are saved in MySQL like the rest of the portal, so it also works on the live site.

## Where it lives
- Pages: `app/(portal)/group-buys/page.jsx` (merchant) and `app/group-buy/[token]/page.jsx` (public invite, no portal login)
- API: `app/api/group-buys/route.js` (the merchant's own deals: list, create) and `app/api/group-buys/[token]/route.js` (one deal by its invite token: join, add item, pay, leave; lock, shared checkout and host payment need the merchant's session)
- Components: `components/group-buys/` (`GroupBuysWorkspace`, `GroupBuyInvite`)
- Rules: `lib/group-buys/rules.js` (check the settings, discount per order, group pricing); API helper `lib/group-buys/http.js`
- Data: `lib/data/groupBuys.js`. Merchant functions take the session merchant id. Guest functions take the invite token, and a guest acts as a member only with their own access token. Every change runs in a transaction that locks the group's row.
- `middleware.js` lets `/group-buy/...` and `/api/group-buys/...` through without a session cookie. The handlers check the session themselves where needed.

## How it works
- Merchant settings: deal name, checkout style (split link or shared cart), minimum and maximum group size (2 to 20), invite time limit (5 minutes to 24 hours), reward (tiered percentage by group size, the same percentage for everyone, or the same dollar amount for everyone), a sample item for the host, and an optional host voucher.
- **Shared cart:** guests add sample items; the merchant locks the group and runs one simulated checkout.
- **Split link:** each active member marks their own simulated payment. The group completes only when all active members are marked paid.
- A member may leave a locked split-link group. Their order is removed and prices are worked out again. If the group drops below its minimum, it stays open at base price with no group discount, and payment marks are cleared.
- When the invite time runs out, a group that reached its minimum locks and a smaller one fails. A full group locks by itself.
- The host voucher is shown only after the group completes.
- Both pages refresh every 5 seconds, so the merchant sees guests join.

## Who can do what
- **Owner:** creates deals, locks, runs the shared checkout and marks the host payment.
- **Accountant, manager, cashier and head office:** can look only. The form is greyed out with a short note. The API refuses changes (403).
- **Outlet manager:** sent Home (Group Buys is a whole-business page, `MERCHANT_WIDE_PATHS`).
- **Customers:** need only the invite link. They see the deal, the group's display names and the sample prices, never the merchant's other data.

## Data model
Migration `0011`: `group_buys`, `group_buy_members`, `group_buy_items` (composite keys keep every row inside one merchant). The invite token is random (24 bytes) and stored as it is, because the merchant needs to show the link again. A guest's own access token is stored only as a SHA-256 hash, as session tokens are. The seed adds no group deals.

## Demo limits and safety
No real payment is processed, and no voucher, cashback or stock is reserved. The public page collects only a display name and sample items; it must not collect contact, card or QR payment details.

A production version needs idempotent payment handling, issuer and payment integrations, stock and expiry policy, refunds and reconciliation, privacy controls, rate limits on the public link, and compliance review. Do not treat this demo as evidence of a live NETS group-buy product.

## Tests
- Unit `tests/unit/group-buys-rules.test.js` (Samuel's): settings checks, tiered and flat discounts, pricing below the minimum
- Integration `tests/integration/group-buys.test.js`: Samuel's store tests (leave and recalculate, expiry locks or fails) against MySQL, plus lock when full, items only while open, shared checkout, merchant isolation, no token hashes returned, unknown tokens
- End-to-end `tests/e2e/marketing-additions.spec.js`: TC-GB-01 split link, TC-GB-02 shared cart, TC-GB-03 a member leaves, TC-GB-04 outlet manager and API access
