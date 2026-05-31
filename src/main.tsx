import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./styles/global.css";
import "@xterm/xterm/css/xterm.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

/**
 * Cold-launch handshake.
 *
 * The Tauri window is configured with `visible: false`. We only show
 * it after React has had a chance to mount and the browser has done
 * its first real layout pass — otherwise WebView2 on Windows hands
 * the page stale dimensions and welcome layouts render with
 * media-query / vw / vh values computed against the wrong size.
 */
async function bootWindow() {
  if (!("__TAURI_INTERNALS__" in window)) return;
  try {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    const w = getCurrentWindow();

    // Belt-and-suspenders: nudge a synthetic resize so any listeners
    // (xterm fit, etc.) re-measure against final dimensions.
    window.dispatchEvent(new Event("resize"));

    // Round-trip the size — forces WebView2 to publish real dims.
    const inner = await w.innerSize();
    await w.setSize(inner);

    // Now reveal.
    await w.show();
    await w.setFocus();

    // One more resize after reveal in case the unhide changed anything.
    requestAnimationFrame(() => {
      window.dispatchEvent(new Event("resize"));
    });

    // Intercept the close button so we minimize to tray instead of
    // exiting, unless the user has explicitly opted out via settings.
    // The setting key is read at close time (not subscribed) — by then
    // localStorage is hot, and a stale capture would mean closing
    // Saarthi the wrong way after a settings flip.
    await w.onCloseRequested(async (event) => {
      let closeToTray = true;
      try {
        const raw = localStorage.getItem("saarthi.closeToTray");
        if (raw !== null) closeToTray = JSON.parse(raw);
      } catch {
        // default to true
      }
      if (closeToTray) {
        event.preventDefault();
        await w.hide();
      }
    });
  } catch (e) {
    console.warn("[boot] window show failed:", e);
  }
}

// Wait for React's first paint, then show window.
requestAnimationFrame(() => {
  requestAnimationFrame(() => {
    bootWindow();
  });
});
