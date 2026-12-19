/**
 * WebSocket client for the Island Hoteliers server (docs/PROTOCOL.md).
 *
 * - connects to `/ws` same-origin (vite dev proxy in development);
 * - auto-reconnects with exponential backoff; on reconnect, rejoins the saved
 *   lobby ({ code, seatId } from sessionStorage) via `join_lobby`;
 * - exposes typed send helpers and a pub/sub bus delivering every server
 *   message plus derived state/events/chat streams.
 */

import { BASE } from "./router.js";
import type { EngineIntent, GameEvent, GameState } from "@island-hoteliers/engine";

export type BotDifficulty = "easy" | "medium" | "hard" | "extreme";

/** Lobby seat as broadcast by the server (PROTOCOL.md; `ready` tolerated). */
export interface LobbySeat {
  id: string;
  name: string;
  kind: "human" | "bot";
  difficulty?: BotDifficulty;
  color: string;
  avatar?: number;
  ready?: boolean;
}

export interface LobbyStateMsg { t: "lobby_state"; code: string; seats: LobbySeat[]; hostSeat: number }

/** Server -> client messages (docs/PROTOCOL.md + engine shapes). */
export type ServerMessage =
  | { t: "lobby_joined"; selfSeatId: string; code: string; resumeToken: string }
  | { t: "lobby_left" }
  | LobbyStateMsg
  | { t: "lobby_error"; message: string }
  | { t: "game_state"; animationMs?: number; state: GameState }
  | { t: "events"; events: GameEvent[] }
  | { t: "decision_request"; pending: NonNullable<GameState["pending"]>; deadlineMs?: number }
  | { t: "chat"; seatId: string; name: string; text: string };

/** Typed client -> server send helpers (docs/PROTOCOL.md). */
export type ClientSend = {
  createLobby(name: string): void;
  joinLobby(code: string, name: string): void;
  leaveLobby(): void;
  addBot(difficulty: BotDifficulty): void;
  removeSlot(seat: string): void;
  startGame(firstSeatId?:string): void;
  roll(): void;
  act(action: EngineIntent): void;
  auctionBid(amount?: number, pass?: boolean): void;
  chat(text: string): void;
};

type Listener<T> = (payload: T) => void;

const SESSION_KEY = "island-hoteliers.session";
const NAME_KEY = "island-hoteliers.name";

/** Saved lobby identity for auto-rejoin. */
export interface LobbySession { code: string; seatId: string; resumeToken: string }

function readSession(): LobbySession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LobbySession>;
    const requested = new URLSearchParams(location.search).get("code")?.toUpperCase();
    if (requested && requested !== parsed.code) return null;
    return parsed.code && parsed.seatId && parsed.resumeToken ? { resumeToken: parsed.resumeToken, code: String(parsed.code), seatId: String(parsed.seatId) } : null;
  } catch {
    return null;
  }
}

function writeSession(s: LobbySession | null): void {
  try {
    if (s) sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else sessionStorage.removeItem(SESSION_KEY);
  } catch { /* private mode etc. */ }
}

/**
 * Single persistent connection with auto-reconnect and lobby rejoin. One instance
 * per page (`net`); React components subscribe via the hooks below.
 */
export class GameNetClient implements ClientSend {
  private ws: WebSocket | null = null;
  private attempts = 0;
  private manualClose = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  session: LobbySession | null = readSession();

  /* ---- pub/sub buses -------------------------------------------------- */
  private msgListeners = new Set<Listener<ServerMessage>>();
  private stateListeners = new Set<(state: GameState, ms?: number) => void>();
  private eventListeners = new Set<Listener<GameEvent[]>>();
  private chatListeners = new Set<Listener<{ seatId: string; name: string; text: string }>>();
  private lobbyListeners = new Set<Listener<{ state: LobbyStateMsg; selfSeatId: string | null }>>();
  private decisionListeners = new Set<Listener<{ pending: NonNullable<GameState["pending"]>; deadlineMs?: number }>>();
  private connectionListeners = new Set<Listener<boolean>>();
  /** Latest snapshots replayed to late subscribers (cheap React renders). */
  lastState: GameState | null = null;
  lastLobby: { state: LobbyStateMsg; selfSeatId: string | null } | null = null;

  /* ---- lifecycle ------------------------------------------------------- */

  connect(): void {
    if (this.ws && this.ws.readyState <= WebSocket.OPEN) return;
    const proto = location.protocol === "https:" ? "wss" : "ws";
    const ws = new WebSocket(`${proto}://${location.host}${BASE}/ws`);
    this.ws = ws;
    this.manualClose = false;

    ws.onopen = () => {
      this.attempts = 0;

      // Rejoin the previous lobby after a drop.
      const s = this.session;
      if (s) this.rawSend({ t: "join_lobby", code: s.code, name: savedName(), resumeToken:s.resumeToken });
      this.emitConnection(true);
    };

    ws.onmessage = (ev) => {
      let msg: ServerMessage;
      try {
        msg = JSON.parse(String(ev.data)) as ServerMessage;
      } catch {
        return;
      }
      this.dispatch(msg);
    };

    ws.onclose = () => {
      this.ws = null;
      this.emitConnection(false);
      if (!this.manualClose) this.scheduleReconnect();
    };

    ws.onerror = () => { /* onclose follows */ };
  }

  /** Explicit disconnect (e.g. leaving a lobby). Cancels auto-reconnect. */
  disconnect(): void {
    this.manualClose = true;
    if (this.reconnectTimer !== null) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    const ws = this.ws;
    this.ws = null;
    ws?.close();
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer !== null) return;
    const delay = Math.min(8000, 500 * 2 ** this.attempts);
    this.attempts += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  /* ---- typed send helpers ---------------------------------------------- */

  createLobby(name: string): void { this.rawSend({ t: "create_lobby", name }); saveName(name); }
  joinLobby(code: string, name: string): void { this.rawSend({ t: "join_lobby", code, name }); saveName(name); }
  leaveLobby(): void { this.rawSend({ t: "leave_lobby" }); this.forget(); }
  forget():void {Reflect.set(window,"arkRoom",null);this.session=null;this.clearState();this.clearLobby();writeSession(null)}
  setAvatar(avatar: number) { this.rawSend({ t: "set_avatar", avatar }); }
  addBot(difficulty: BotDifficulty): void { this.rawSend({ t: "add_bot", difficulty }); }
  removeSlot(seat: string): void { this.rawSend({ t: "remove_slot", seat }); }
  startGame(firstSeatId?:string): void { this.rawSend({ t: "start_game",firstSeatId }); }
  roll(): void { this.rawSend({ t: "roll" }); }
  act(action: EngineIntent): void { this.rawSend({ t: "act", action }); }
  auctionBid(amount?: number, pass?: boolean): void {
    this.rawSend(pass ? { t: "auction_bid", pass: true } : { t: "auction_bid", amount });
  }
  chat(text: string): void { this.rawSend({ t: "chat", text }); }

  private rawSend(msg: Record<string, unknown>): void {
    const ws = this.ws;
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
  }

  /* ---- pub/sub ------------------------------------------------------------ */

  onMessage(fn: (msg: ServerMessage) => void): () => void {
    this.msgListeners.add(fn);
    return () => { this.msgListeners.delete(fn); };
  }
  onState(fn: (state: GameState, ms?: number) => void): () => void {
    this.stateListeners.add(fn);
    if (this.lastState) fn(this.lastState);
    return () => { this.stateListeners.delete(fn); };
  }
  onEvents(fn: (events: GameEvent[]) => void): () => void {
    this.eventListeners.add(fn);
    return () => { this.eventListeners.delete(fn); };
  }
  onChat(fn: (chat: { seatId: string; name: string; text: string }) => void): () => void {
    this.chatListeners.add(fn);
    return () => { this.chatListeners.delete(fn); };
  }
  onLobby(fn: (payload: { state: LobbyStateMsg; selfSeatId: string | null }) => void): () => void {
    this.lobbyListeners.add(fn);
    if (this.lastLobby) fn(this.lastLobby);
    return () => { this.lobbyListeners.delete(fn); };
  }
  onDecision(fn: (payload: { pending: NonNullable<GameState["pending"]>; deadlineMs?: number }) => void): () => void {
    this.decisionListeners.add(fn);
    return () => { this.decisionListeners.delete(fn); };
  }
  onConnection(fn: (connected: boolean) => void): () => void {
    this.connectionListeners.add(fn);
    return () => { this.connectionListeners.delete(fn); };
  }

  get connected(): boolean { return !!this.ws && this.ws.readyState === WebSocket.OPEN; }
  /** Clear stale game state when navigating away from /game. */
  clearState(): void { this.lastState = null; }
  clearLobby(): void { this.lastLobby = null; }

  /* ---- internals ---------------------------------------------------------- */

  private dispatch(msg: ServerMessage): void {
    switch (msg.t) {
      case "lobby_error": if(/saved seat has expired|No lobby with code/i.test(msg.message))this.forget();break;
      case "lobby_left": this.forget(); break;
      case "lobby_joined": {
        this.session = { code: msg.code, seatId: msg.selfSeatId, resumeToken:msg.resumeToken };
        writeSession(this.session);
        Reflect.set(window,"arkRoom",{game:"island-hoteliers",code:msg.code});
        break;
      }
      case "lobby_state": {
        const payload = { state: msg as LobbyStateMsg, selfSeatId: this.session?.seatId ?? null };
        this.lastLobby = payload;
        for (const l of this.lobbyListeners) l(payload);
        break;
      }
      case "game_state": {
        Reflect.set(window,"arkRoom",null);
        this.lastState = msg.state;
        for (const l of this.stateListeners) l(msg.state, msg.animationMs);
        break;
      }
      case "events": {
        for (const l of this.eventListeners) l(msg.events);
        break;
      }
      case "decision_request": {
        for (const l of this.decisionListeners) l({ pending: msg.pending, deadlineMs: msg.deadlineMs });
        break;
      }
      case "chat": {
        for (const l of this.chatListeners) l({ seatId: msg.seatId, name: msg.name, text: msg.text });
        break;
      }
      default:
        break;
    }
    for (const l of this.msgListeners) l(msg);
  }

  private emitConnection(connected: boolean): void {
    for (const l of this.connectionListeners) l(connected);
  }
}

function savedName(): string {
  if (Reflect.get(window,"arkUser")) return Reflect.get(window,"arkUser");
  try { return localStorage.getItem(NAME_KEY) ?? ""; } catch { return ""; }
}
function saveName(name: string): void {
  try { if (name.trim()) localStorage.setItem(NAME_KEY, name.trim()); } catch { /* ignore */ }
}

/** Player-name persistence for the lobby form. */
export function getSavedName(): string { return savedName(); }
export function savePlayerName(name: string): void { saveName(name); }

export const net = new GameNetClient();
