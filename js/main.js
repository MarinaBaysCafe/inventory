import { mountInventoryApp } from "./app.js";
import { STORAGE_KEY } from "./config.js";
import { createStore } from "./core/store.js";

const root = document.getElementById("app");
const note = document.querySelector("#account span");
const button = document.querySelector("#account button");
let stop = () => {}, cloud = null, signedIn = false;

/** The app works without an account; this data stays on the device. */
function guest(message = "Saved on this device only") {
  const store = createStore({ key: STORAGE_KEY });
  const app = mountInventoryApp(root, { store });
  stop = () => { app.destroy(); store.destroy(); };
  note.textContent = message;
}

function account(user) {
  const was = signedIn;
  signedIn = !!user;
  button.textContent = user ? "Sign out" : "Sign in with Google";
  if (!user) { if (was) { stop(); guest(); } return; }
  stop();
  root.textContent = "Loading your inventory…";
  const store = createStore({ key: `${STORAGE_KEY}:${user.uid}` });
  let app;
  note.textContent = `Synced to ${user.email}`;
  const unsync = cloud.sync(user.uid, store, {
    /** First sign-in with an empty account: move this device's data into it. */
    initial() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          localStorage.setItem(STORAGE_KEY + "_backup", raw);
          localStorage.removeItem(STORAGE_KEY);
          return JSON.parse(raw);
        }
      } catch { /* start empty */ }
      return {};
    },
    onReady() {
      root.textContent = "";
      app = mountInventoryApp(root, { store });
      try {
        if (JSON.parse(localStorage.getItem(STORAGE_KEY))?.items?.length) note.textContent += ". Sign out to see this device's own items.";
      } catch { /* nothing kept on this device */ }
    },
    onChange: () => app.refresh(),
    onWaiting: () => (root.textContent = "Connect to the internet to load your inventory the first time."),
    onError: (e) => (note.textContent = `Not syncing (${e.code || e.message})`),
  });
  stop = () => { unsync(); app?.destroy(); store.destroy(); };
}

button.addEventListener("click", async () => {
  if (!cloud) return void (note.textContent = "Sign-in needs an internet connection. Reload and try again.");
  if (signedIn) return void (confirm("Sign out?") && cloud.logout());
  try { await cloud.login(); } catch (e) { note.textContent = `Sign-in failed (${e.code || e.message})`; }
});

guest();
import("./cloud/firebase.js").then((m) => { cloud = m; m.watchUser(account); }).catch(() => {});
if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(() => {});
