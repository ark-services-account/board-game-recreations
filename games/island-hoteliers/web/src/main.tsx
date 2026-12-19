import { BASE } from "./router.js";
import { createRoot } from "react-dom/client";
import "./styles.css";
import { App } from "./App.js";

if (import.meta.env.PROD && "serviceWorker" in navigator)
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register(`${BASE}/sw.js`).catch(() => {});
  });
createRoot(document.getElementById("root")!).render(<App />);

if (import.meta.env.BASE_URL !== "/") {
  const account = document.createElement("script");
  account.src = "/account.js";
  document.head.append(account);
}
