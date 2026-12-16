import { mountInventoryApp } from "./app.js";
import { STORAGE_KEY } from "./config.js";
import { createStore } from "./core/store.js";
import { watchUser, login, logout, sync } from "./cloud/firebase.js";

const root = document.getElementById("app");
const account = document.getElementById("account");
let stop = () => {};

function gate(message, button) {
  root.className = "inv-app";
  root.innerHTML = `<main class="inv-main"><section class="inv-card"><h2>Café Inventory</h2><p class="inv-help"></p>${button ? `<div class="inv-actions"><button type="button" class="inv-btn">${button}</button></div>` : ""}</section></main>`;
  root.querySelector("p").textContent = message;
  root.querySelector("button")?.addEventListener("click", async () => {
    try { await login(); } catch (e) { root.querySelector("p").textContent = `Sign-in failed (${e.code || e.message}). Try again.`; }
  });
}

gate("Loading…");
watchUser((user) => {
  stop();
  stop = () => {};
  account.hidden = !user;
  if (!user) return gate("Sign in to see and update your stock.", "Sign in with Google");
  gate("Loading your inventory…");
  const store = createStore({ key: `${STORAGE_KEY}:${user.uid}` });
  let app;
  const unsync = sync(user.uid, store, {
    initial: () => ({}),
    onReady() { root.innerHTML = ""; app = mountInventoryApp(root, { store }); },
    onChange: () => app.refresh(),
    onWaiting: () => gate("Connect to the internet to load your inventory the first time."),
    onError(e) {
      const msg = `Could not sync (${e.code || e.message}). Check the Firestore rules and your connection.`;
      if (app) alert(msg); else gate(msg);
    },
  });
  stop = () => { unsync(); app?.destroy(); store.destroy(); };
  account.querySelector("span").textContent = user.email || "Signed in";
});
account.querySelector("button").addEventListener("click", () => confirm("Sign out?") && logout());
