# Daily Inventory

Bar, Kitchen and Stockroom counts for the café. Plain HTML, CSS and ES modules. No build step, no dependencies (jsPDF loads from cdnjs only when you press Save PDF).

## Put it on GitHub Pages

1. Create a repo and upload everything in this folder (keep `.nojekyll`).
2. Settings > Pages > Deploy from a branch > `main` / root.
3. Open `https://<user>.github.io/<repo>/`. All paths are relative, so a repo sub-path works.

To run locally use any static server (modules do not load from `file://`):
`python3 -m http.server` then open http://localhost:8000

## How a day works

| Column | Rule |
|---|---|
| OI | The last closing count (CI). Locked once it exists. Typed by hand only when there is no earlier CI. `0` means OS (out of stock). |
| IN | Typed. On Bar/Kitchen, IN of an item that is also in the Stockroom is added to the Stockroom OUT (switch it to "It was a delivery" to skip). |
| TOTAL | OI + IN |
| OUT | Typed |
| CI | TOTAL - OUT. Never typed. A blank OUT means nothing was used, so CI = TOTAL. "Counted" means OUT was entered (0 counts). |

The only CI you type is the **opening count** in Setup: pick the date that count belongs to, fill the numbers, save. The next day starts from it.

## Structure

```
index.html          standalone page (mounts the app on #app)
css/tokens.css      colors from the logo, light + dark
css/inventory.css   all styles, scoped under .inv-app
js/main.js          bootstrap
js/app.js           mountInventoryApp(root, options): shell, tabs, event routing
js/config.js        sheets, tabs, storage key
js/data/seed.js     default item lists from the paper forms
js/core/store.js    persistence behind a storage adapter
js/core/ledger.js   read-only rules (OI carry-over, TOTAL, CI, OS)
js/core/actions.js  every write (counts, opening count, lists, backup)
js/core/parse.js    item list text -> sections
js/views/           count.js, output.js, setup.js
js/export/          text.js, pdf.js, download.js
js/lib/             num, dates, dom, load-script
tests/              node --test tests/ledger.test.mjs
```

## Merging into another app

```js
import { mountInventoryApp } from "./inventory/js/app.js";
const app = mountInventoryApp(document.getElementById("inventory"), {
  storageKey: "myapp_inventory", // or pass store: createStore({ key, seed, storage })
  logoSrc: "/img/logo.png",
});
app.navigate("out"); app.destroy();
```

- Include `css/tokens.css` and `css/inventory.css`. Class names are prefixed `inv-`, CSS variables `--inv-*`, no globals, events are attached to the root element only.
- Storage goes through `createStore({ storage })`. Any object with `getItem(key)` and `setItem(key, value)` works, so a backend can replace localStorage without touching the rest.
- The default storage key is the same as the old single-file version, so existing browser data is kept.
