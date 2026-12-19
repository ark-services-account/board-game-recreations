import { createRoot } from "react-dom/client";
import "./styles.css";
import { App } from "./App.js";

if (import.meta.env.PROD && "serviceWorker" in navigator)
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register(import.meta.env.BASE_URL+"sw.js").catch(() => {});
  });
createRoot(document.getElementById("root")!).render(<App />);
