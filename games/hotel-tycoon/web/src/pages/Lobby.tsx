/** Lobby: name entry (persisted), create/join by access code, seats + host controls, chat. */

import { useEffect, useRef, useState } from "react";
import {Portrait, CharacterPicker} from "../components/Portrait";
import { navigate, queryParams } from "../router.js";
import { getSavedName, net, savePlayerName, type BotDifficulty, type LobbySeat, type ServerMessage } from "../net.js";

interface ChatLine { key: number; seatId: string; name: string; text: string }

export function LobbyPage() {
  const params = queryParams();
  const wantsCreate = params.get("create") === "1";
  const initialCode = (params.get("code") ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");

  const [name, setName] = useState(getSavedName());
 useEffect(() => {
   const sync = () => { if (document.activeElement?.tagName !== "INPUT") setName(getSavedName()); };
   window.addEventListener("ark-user", sync);
   return () => window.removeEventListener("ark-user", sync);
 }, []);
  const [code, setCode] = useState(initialCode);
  const [seats, setSeats] = useState<LobbySeat[] | null>(null);
  const [lobbyCode, setLobbyCode] = useState<string | null>(net.session?.code ?? null);
  const [hostSeat, setHostSeat] = useState(0);
  const [selfSeatId, setSelfSeatId] = useState<string | null>(net.session?.seatId ?? null);
  const [error, setError] = useState<string | null>(null);
  const [chat, setChat] = useState<ChatLine[]>();
  const [draft, setDraft] = useState("");
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>("medium");
  const [connectedNow, setConnectedNow] = useState(net.connected);
  const [first,choose]=useState("");
  const [copied, setCopied] = useState(false);
  const autoTried = useRef(!!net.session);
  const chatKey = useRef(0);

  // Join/create flows on connect.
  useEffect(() => {
    if (!net.connected) net.connect();
    if(net.lastLobby){setSeats(net.lastLobby.state.seats);setHostSeat(net.lastLobby.state.hostSeat)}

    const offMsg = net.onMessage((msg: ServerMessage) => {
      switch (msg.t) {
        case "lobby_left": setSeats(null);setLobbyCode(null);setSelfSeatId(null);break;
        case "lobby_joined":
          setSelfSeatId(msg.selfSeatId);
          setLobbyCode(msg.code);
          setError(null);
          break;
        case "lobby_state":
          setSeats(msg.seats);
          setHostSeat(msg.hostSeat);
          setLobbyCode(msg.code);
          break;
        case "lobby_error":
          setError(msg.message);
          // Clear the auto-attempt so the user can retry manually.
          autoTried.current = true;
          break;
        case "game_state":
          navigate("/game");
          break;
        default:
          break;
      }
    });
    const offChat = net.onChat(({ seatId, name: chatName, text }) => {
      chatKey.current += 1;
      const key = chatKey.current;
      setChat((prev) => [...(prev ?? []), { key, seatId, name: chatName, text }].slice(-200));
    });
    const offConn = net.onConnection(setConnectedNow);
    return () => { offMsg(); offChat(); offConn(); };
  }, []);

  // Auto create/join when arriving from the landing page with intent; retries whenever a
  // connection becomes available until it succeeds once.
  useEffect(() => {
    let cancelled = false;

    const attempt = (): void => {
      if (cancelled || autoTried.current || !net.connected || !name.trim()) return;
      autoTried.current = true;
      savePlayerName(name.trim());
      if (initialCode.length === 4) net.joinLobby(initialCode, name.trim());
      else if (wantsCreate) net.createLobby(name.trim());
      else autoTried.current = false; // nothing requested yet — allow later attempts
    };

    attempt();
    const offConn = net.onConnection((connected) => { if (connected) attempt(); });
    return () => { cancelled = true; offConn();  };
  }, [initialCode, wantsCreate]);

  const isHost = !!selfSeatId && !!seats && seats[hostSeat]?.id === selfSeatId;
  const canStart = !!seats && seats.length >= 2 && seats.length <= 5 && isHost;

  function create(): void {
    if (!name.trim()) { setError("Enter a name first"); return; }
    savePlayerName(name);
    autoTried.current = true;
    net.createLobby(name.trim());
  }
  function join(): void {
    if (!name.trim()) { setError("Enter a name first"); return; }
    if (code.trim().length !== 4) { setError("Enter the 4-character access code"); return; }
    savePlayerName(name);
    autoTried.current = true;
    net.joinLobby(code.trim(), name.trim());
  }
  async function copyCode(): Promise<void> {
    if (!lobbyCode) return;
    try { await navigator.clipboard.writeText(lobbyCode); } catch { setError("Select the code and copy it manually.");return; }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  const inLobby = seats !== null && lobbyCode !== null;

  return (
    <div className="lobby">
      <header className="lobby-top">
        <button className="btn btn-ghost" onClick={() => {net.leaveLobby();navigate("/")}}>← Back</button>
        <span className="land-brand-mini">HOTEL <em>Tycoon</em></span>
        <span className={connectedNow ? "conn-dot on" : "conn-dot off"} title={connectedNow ? "connected" : "connecting…"} />
      </header>

      {!inLobby ? (
        <section className="lobby-entry">
          <h1>Join the table</h1>
          <label className="field">
            Your name
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={24} placeholder="e.g. Alex" autoFocus={!getSavedName()} />
          </label>
          {error && <p className="err">{error}</p>}
          <div className="lobby-actions">
            <button className="btn btn-gold" onClick={create}>Create a lobby</button>
            <span className="join-inline">
              <input
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4))}
                placeholder="CODE"
                maxLength={4}
                aria-label="Access code"
              />
              <button className="btn btn-outline" onClick={join}>Join</button>
            </span>
          </div>
        </section>
      ) : (
        <>
          <section className="lobby-code-bar">
            <div>
              <span className="muted">Share this access code</span>
              <strong className="access-code">{lobbyCode}</strong>
            </div>
            <button className="btn btn-outline" onClick={() => void copyCode()}>{copied ? "Copied!" : "Copy"}</button>
          </section>

          {error && <p className="err center">{error}</p>}

          <CharacterPicker seats={seats!} self={selfSeatId} />
          <section className="seats">
            <h2>Seats ({seats!.length}/5)</h2>
            <ul>
              {seats!.map((seat, i) => (
                <li key={seat.id} className={seat.id === selfSeatId ? "seat self" : "seat"}>
                  <Portrait color={seat.color} portrait={seat.portrait} avatar={seat.avatar}/>
                  <strong>{seat.name}</strong>
                  {i === hostSeat && <em className="host-tag">host</em>}
                  {seat.kind === "bot" && <em className="bot-tag">{seat.difficulty ?? "bot"} bot</em>}
                  {isHost && i !== hostSeat && (
                    <button className="btn btn-ghost small removeSeat" onClick={() => net.removeSlot(seat.id)}>Remove</button>
                  )}
                </li>
              ))}
              {seats!.length < 5 && isHost && (
                <li className="seat add-bot-row">
                  <select value={botDifficulty} onChange={(e) => setBotDifficulty(e.target.value as BotDifficulty)} aria-label="Bot difficulty">
                    <option value="easy">Easy bot</option>
                    <option value="medium">Medium bot</option>
                    <option value="hard">Hard bot</option>
                    <option value="extreme">Extreme bot</option>
                  </select>
                  <button className="btn btn-outline small" onClick={() => net.addBot(botDifficulty)}>Add bot</button>
                </li>
              )}
            </ul>
          </section>

          {isHost && seats && seats.length>1 && <label className="opener">First turn <select aria-label="First turn" value={seats.some(s=>s.id===first)?first:seats[0].id} onChange={e=>choose(e.target.value)}>{seats.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select><small>Youngest player starts</small></label>}
          <section className="lobby-chat">
            <h2>Table talk</h2>
            <div className="chat-log">
              {(chat ?? []).map((c) => (
                <p key={c.key}><strong>{c.name}:</strong> {c.text}</p>
              ))}
              {(!chat || chat.length === 0) && <p className="muted">No messages yet.</p>}
            </div>
            <form
              onSubmit={(e) => { e.preventDefault(); const t = draft.trim(); if (t) { net.chat(t); setDraft(""); } }}
            >
              <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Say something…" maxLength={200} />
              <button className="btn btn-outline small" type="submit">Send</button>
            </form>
          </section>

          <footer className="lobby-foot">
            {isHost ? (
              <button className="btn btn-gold big" disabled={!canStart||!connectedNow} onClick={() => net.startGame(seats?.find(s=>s.id===first)?.id)}>
                {canStart ? "Start game" : `Start needs 2–5 seats (${seats!.length}/5)`}
              </button>
            ) : (
              <p className="waiting">Waiting for the host to start the game…</p>
            )}
            <button className="btn btn-ghost small" onClick={() => { net.leaveLobby(); navigate("/"); }}>Leave lobby</button>
          </footer>
        </>
      )}
    </div>
  );
}
