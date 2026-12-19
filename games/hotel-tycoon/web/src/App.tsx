/** App shell: routes "/" → Landing, "/lobby" → Lobby, "/game" → Game via the hand-rolled router. */

import { useEffect, useState } from "react";
import { routePath, subscribe } from "./router.js";
import { net } from "./net.js";
import { LandingPage } from "./pages/Landing.js";
import { LobbyPage } from "./pages/Lobby.js";
import { GamePage } from "./pages/Game.js";

export function App() {
  const [route, setRoute] = useState(routePath());

  useEffect(() => subscribe(() => setRoute(routePath())), []);

  // Open the socket once for the whole session (server proxies /ws in dev).
  useEffect(() => {
    net.connect();
    return () => { /* keep connection alive across route changes */ };
  }, []);

  // Clear stale lobby/state caches when leaving a page so late mounts replay cleanly.
  useEffect(() => {
    if(route==="/game"&&!net.session&&!net.lastState) location.replace(import.meta.env.BASE_URL);
  }, [route]);

  if (route.startsWith("/lobby")) return <LobbyPage />;
  if (route.startsWith("/game")) return <GamePage />;
  return <LandingPage />;
}