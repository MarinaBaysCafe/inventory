# Café Inventory (v3)

Bar, Kitchen and Stockroom in one system. Plain HTML, CSS and ES modules, no build step.
Run locally with `python3 -m http.server`, or upload to GitHub Pages (keep `.nojekyll` if you have one).

## What changed from the daily-count version

| Problem | Now |
|---|---|
| A number with no unit | Every item has a **unit** (kg, L, pc, pack, bottle...) and an optional **pack size** ("1 box = 10 kg"). You can receive in boxes; stock shows `25 kg (2.5 box)`. |
| No expiry tracking | Stock is kept in **batches with expiry dates**. Set a shelf life on an item and the date fills in on receiving. Use/move always takes the earliest-expiring first. |
| No production info | **Servings per unit** on an item ("1 kg fries = 6 servings") and **recipes** ("1 batch = 5 kg chicken, makes 8 servings"). The Make tab shows how many batches your stock covers and what runs out first. "Make it" deducts ingredients and can add a prepared item (e.g. marinated chicken) with its own expiry. |
| Hard to add items | **New item** form (name, unit, where, alert level, optional stock now) and **Add many** (one line each: `Fresh milk, L, 5`). |
| Separate stations, duplicate items | One **catalog**. An item can be kept at several places; stock is tracked per place. **Move** transfers between Stockroom, Kitchen and Bar. |
| No reports | Home alerts, **shopping list** (grouped by supplier, in boxes, copy or CSV), expiry report with "throw out expired", stock-on-hand CSV, **Print report** (shopping list, expiry and stock per place), activity log. |

## Sign-in and sync
In the Firebase console: enable Authentication > Sign-in method > Google, and add your site's domain under Authentication > Settings > Authorized domains. Data is stored at `users/{uid}/cafeInventory`, so each Google account has its own inventory.

Sign-in is optional. Without it, data stays on the device.

## Daily use

- **Delivery arrives:** Quick entry > Delivery. Pick the place, type the amounts and expiry dates, save once.
- **Take to Kitchen/Bar:** Move. **Used or wasted:** Use. **Real count differs:** Count (one item) or Count [place] (whole place, blank rows unchanged).
- **Alerts:** set "Low-stock alert at" per item. Optional "Restock up to" sets the order quantity (default is twice the alert level).

## First run

The app starts empty. Add your categories (Items > Add category), then your items.

## Sign-in and sync
In the Firebase console: enable Authentication > Sign-in method > Google, and add your site's domain under Authentication > Settings > Authorized domains. Data is stored at `users/{uid}/cafeInventory`, so each Google account has its own inventory.

## Daily use

- **Delivery arrives:** Quick entry > Delivery. Pick the place, type the amounts and expiry dates, save once.
- **Take to Kitchen/Bar:** Move. **Used or wasted:** Use. **Real count differs:** Count (one item) or Count [place] (whole place, blank rows unchanged).
- **Alerts:** set "Low-stock alert at" per item. Optional "Restock up to" sets the order quantity (default is twice the alert level).

## First run

The catalog is built from your old paper lists. Units were **guessed from names**, so Items > "Check unit" walks through them. Starting stock is zero: do one Count per place. Old data from the v1/v2 app is not imported (different format).

## Structure

```
js/config.js           places, units, tabs
js/data/seed.js        item lists copied from the old paper forms
js/data/catalog.js     first-run catalog built from seed.js, sample recipes
js/core/store.js       persistence (items, batches, moves, recipes, settings)
js/core/inv.js         all rules and writes (receive, move, use, count, produce, reports)
js/ui/                 sheet.js (pop-up + form helpers), forms.js (every form)
js/views/              home, stock, make, items, reports
js/export/download.js  save a file from the browser
js/lib/                small helpers (dates, numbers, DOM)
tests/inv.test.mjs     run with: node --test
```

## v4 changes (these replace any older notes above)
- Places now include Comis. The Recipes tab is gone: use **Quick entry > Made** for the actual count made.
- **Daily** screen takes deliveries with expiry dates; Enter jumps to the next box.
- New items get a category from their name. **Setup > Settings > Add items from paper forms** loads the printed lists.
- Count sheets fit one letter page per place, in the same layout as the paper forms. Setup > Settings > Import PDF sheets reads them back (typed PDFs only, not scans).
- Updates: upload the new files, then reload the app (GitHub Pages can take about 10 minutes).
