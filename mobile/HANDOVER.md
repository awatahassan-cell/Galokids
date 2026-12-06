# Galo Kids apps — handover / پێدانی ئەپەکان

Two apps, one API (`https://galokids.com/API/api`).

| | Shop (customer) | POS (till + admin) |
|---|---|---|
| Folder | `apps/shop` | `apps/pos` |
| Name | Galo Kids | Galo Kids POS |
| Package / bundle id | `com.galokids.shop` | `com.galokids.pos` |
| Who installs it | customers | staff only (log in with a staff account) |
| Works offline | basket is kept on the phone | yes — catalogue in SQLite, sales queued and sent later |

## What is in them / ئەوەی تێیدایە

**Shop:** browse and search, product pages with size/stock limits, basket (stock-checked, stale lines cleaned),
checkout, orders, **Try-the-Look** (dress the child outfit, add the whole look to basket).

**POS:** sell by barcode/search (also products hidden from the online shop), partial returns with cash/card/other refund method,
shifts and drawer count, purchases (weighted-average cost), products & variations, **discounts (% or fixed IQD, per product or bulk)**,
Looks editor, reports (revenue = goods only; delivery fees shown separately; cost frozen at the time of sale).

## Before building: server side
1. `php artisan migrate` on the server (looks, `refunds.method`, `order_items.unit_cost`, unique invoice numbers).
2. Server `.env`: `APP_URL` / `FRONTEND_URL` = `https://galokids.com`.
3. Create a staff account for the till (admin panel → users).

## Accounts the client needs
- **Expo account** (free) — https://expo.dev — builds the apps in the cloud.
- **Google Play Console** (one-off US$25) to publish on Android. For installing directly without the store an APK is enough.
- **Apple Developer Program** (US$99/year) only for iPhone / TestFlight / App Store.

## Build commands (run on a computer, not in this repo's sandbox)
```
cd mobile && npm install
npx eas-cli login                       # the Expo account
cd apps/shop && npx eas-cli init        # once per app: links the project to the account
cd ../pos    && npx eas-cli init
cd ../..
npm run build:shop:apk     # installable Android file for testing / direct install
npm run build:pos:apk
npm run build:shop:store   # Play Store (.aab) + App Store (.ipa) builds
npm run build:pos:store
```
Submit: `cd apps/<app> && npx eas-cli submit --platform android|ios`.
Both `eas.json` files already set `EXPO_PUBLIC_API_URL=https://galokids.com/API/api`.
Raise `version` in `app.json` for each store release (build numbers auto-increment).

## First-run checklist (POS)
1. Log in with the staff account → wait for the first catalogue download to finish (do it on Wi-Fi; do not close the app).
2. Open a shift with the starting cash.
3. Sell one test item, check stock went down on the website admin, then refund it.
4. Turn on aeroplane mode, sell one more, turn it back on — the sale must appear in the outbox, then in orders.
5. Close the shift and compare the counted cash with the expected figure.

## Checked in this repo
- Type-check clean in core / shop / pos; core tests and POS offline tests (22) pass.
- Android and iOS JavaScript bundles compile for both apps; web exports build.
- Screens crawled in a browser with no JS errors (shop 18 screens, POS 56).

## Not checked / limits (be honest with the client)
- The installable files (APK/AAB/IPA) were **not** built here — that needs the Expo account above. No test on a real phone/camera yet: scan the barcode camera and image picker once on a real device.
- Icons are generated from the shop logo (`assets/*.png`); replace with a designed icon if the client has one (keep sizes: icon 1024², adaptive 1024² with safe zone).
- Store listings (screenshots, privacy policy URL, description) are the client's to supply.
- A sale made offline uses the till's clock for its sold time; keep the device date/time on automatic.
