import {
  useEffect,
  useRef,
  useState,
  useCallback,
  type CSSProperties,
} from "react";
import {
  ChevronRight,
  Dices,
  History,
  Layers,
  Menu,
  LogOut,
  X,
  Wallet,
  Trophy,
  Plane,
  Scan,
  CircleHelp,
  Volume2,
  VolumeX,
  Home,
  Landmark,
} from "lucide-react";
import { DEEDS, BUILDING_COUNTS, type HotelId } from "@hotel-tycoon/game-data";
import {
  legalEntranceSpacesFor,
  type GameState,
  type GameEvent,
  type EngineIntent,
} from "@hotel-tycoon/engine";
import { net } from "../net";
import { navigate } from "../router";
import { describeEvent, money, HOTEL_IDS_ORDER } from "../format";
import { DeedCardModal } from "../components/DeedCardModal";
import { Portrait } from "../components/Portrait";
import {
  ChoiceBar,
  PropertyAction,
  SpaceInfo,
  AuctionBar,
  choices,
  hotelArt,
  short,
} from "../components/TableActions";
import type { GameSceneHandle } from "../three/boardScene";
import "../table.css";

type Tray = "money" | "deeds" | null;
type Panel =
  | "menu"
  | "log"
  | "list"
  | "player"
  | "exit"
  | "wallet"
  | "help"
  | null;
function Note({ value }: { value: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let ok = true;
    void import("../three/modelkit/prints").then(({ paintNote }) => {
      if (ref.current && ok) void paintNote(ref.current, value);
    });
    return () => {
      ok = false;
    };
  }, [value]);
  return (
    <canvas
      ref={ref}
      className="paperMoney"
      width="512"
      height="240"
      aria-label={money(value)}
    />
  );
}
function noteCounts(balance: number) {
  let left = Math.max(0, balance);
  return [5000, 1000, 500, 100, 50].map((value) => {
    const count = Math.floor(left / value);
    left -= count * value;
    return { value, count };
  });
}
function summary(e: GameEvent, name: (id: string) => string) {
  if (e.kind === "dice_rolled") {
    if (e.permit)
      return (
        name(e.seatId) +
        " · " +
        {
          GREEN: "Permit approved",
          RED: "Permit denied",
          H: "Free construction",
          DOUBLE: "Double cost",
          BLANK: "No permit",
        }[e.permit]
      );
    if (e.movement) return name(e.seatId) + " rolled " + e.movement;
  }
  return describeEvent(e, name);
}
export function GamePage() {
  useEffect(() => {
    document.documentElement.classList.add("ark-playing");
    return () => document.documentElement.classList.remove("ark-playing");
  }, []);
  const [state, update] = useState<GameState | null>(net.lastState);
  const [connected, connection] = useState(net.connected);
  const [ready, loaded] = useState(false),
    [failed, fail] = useState(false);
  const [selection, highlight] = useState<HotelId | null>(null),
    [space, mark] = useState<number | null>(null);
  const [tray, showTray] = useState<Tray>(null),
    [panel, open] = useState<Panel>(null);
  const [profile, person] = useState(""),
    [deed, inspect] = useState<HotelId | null>(null);
  const [note, chooseNote] = useState(0),
    [info, notify] = useState("");
  const [busy, lock] = useState(false);
  const [rolling, animate] = useState(false);
  const [beat, caption] = useState("Rolling the die");
  const [sound, mute] = useState(() => {
    try {
      return localStorage.getItem("ht.audio") !== "off";
    } catch {
      return true;
    }
  });
  const ctx = useRef<AudioContext | null>(null);
  const viewport = useRef<HTMLDivElement>(null),
    header = useRef<HTMLElement>(null),
    dock = useRef<HTMLElement>(null);
  const scene = useRef<GameSceneHandle | null>(null);
  const prior = useRef<GameState | null>(null);
  const me = net.session?.seatId ?? "";
  const mine = state?.currentSeatId === me && state.phase !== "over";
  const pending = state?.pending;
  const selected =
    mine && pending?.kind === "approve_build" ? pending.plotId : selection;
  const participant = state?.players.find((p) => p.seatId === me);
  const current = state?.seats.find((s) => s.id === state.currentSeatId);
  const name = (id: string) =>
    state?.seats.find((s) => s.id === id)?.name ?? "Bank";
  const eligible = state && mine && !state.auction ? choices(state) : [];
  const placing =
    pending?.kind === "place_entrance" || pending?.kind === "yellow_entrances";
  const spaces =
    state && placing && selected && eligible.includes(selected)
      ? legalEntranceSpacesFor(state, selected)
      : [];
  const reset = () => {
    highlight(null);
    mark(null);
    showTray(null);
    open(null);
    inspect(null);
  };
  const select = (id: HotelId | null) => {
    reset();
    highlight(id);
  };
  const player = (id: string) => {
    person(id);
    open("player");
  };
  const wallet = (value: number) => {
    chooseNote(value);
    open("wallet");
  };
  const hit = (i: number) => {
    if (state?.auction) {
      inspect(state.auction.hotelId);
      return;
    }
    if (spaces.includes(i)) {
      mark(i);
      return;
    }
    if (placing && state && mine) {
      const ids = eligible.filter((id) =>
        legalEntranceSpacesFor(state, id).includes(i),
      );
      if (ids.length === 1) {
        select(ids[0]);
        mark(i);
        return;
      }
    }
    reset();
    mark(i);
  };
  const plot = (id: HotelId) => {
    if (state?.auction || tray === "deeds") inspect(id);
    else select(id);
  };
  function chime(freq: number, length = 0.09) {
    if (!sound || !window.AudioContext) return;
    try {
      const audio = (ctx.current ??= new AudioContext());
      if (audio.state === "suspended") void audio.resume();
      const o = audio.createOscillator(),
        g = audio.createGain();
      o.type = "sine";
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.055, audio.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + length);
      o.connect(g).connect(audio.destination);
      o.start();
      o.stop(audio.currentTime + length);
    } catch {}
  }
  const refs = useRef({ plot, hit, player, wallet, chime });
  refs.current = { plot, hit, player, wallet, chime };
  useEffect(() => {
    let disposed = false,
      timer = 0,
      flightTimer = 0;
    if (!net.connected) net.connect();
    const display = (s: GameState) => {
      animate(false);
      const prev = prior.current;
      prior.current = s;
      update(s);
      lock(false);
      if (
        !prev ||
        prev.currentSeatId !== s.currentSeatId ||
        prev.pending?.kind !== s.pending?.kind ||
        prev.auction?.hotelId !== s.auction?.hotelId ||
        (s.currentSeatId === net.session?.seatId && s.pending && !s.auction)
      ) {
        highlight(null);
        mark(null);
        if (
          s.currentSeatId === net.session?.seatId ||
          s.auction ||
          s.phase === "over"
        ) {
          showTray(null);
          open((p) => (p === "exit" ? p : null));
          inspect(null);
        }
      }
      scene.current?.applyState(s);
    };
    const offState = net.onState((s, ms) => {
      window.clearTimeout(timer);
      window.clearTimeout(flightTimer);
      if (ms && prior.current && !document.hidden) {
        animate(true);
        timer = window.setTimeout(() => display(s), ms);
      } else display(s);
    });
    const offEvents = net.onEvents((events) => {
      scene.current?.playEvents(events);
      if (events.some((e) => e.kind === "dice_rolled") && !document.hidden) {
        const roll = events.find((e) => e.kind === "dice_rolled");
        caption(
          roll?.kind === "dice_rolled" && roll.permit
            ? "Checking planning permission"
            : roll?.kind === "dice_rolled" && roll.nights
              ? "Rolling for nights"
              : "Rolling the die",
        );
        const flight = events.find((e) => e.kind === "piece_moved");
        if (flight?.kind === "piece_moved")
          flightTimer = window.setTimeout(
            () =>
              caption(
                (prior.current?.seats.find((s) => s.id === flight.seatId)
                  ?.name ?? "Plane") + " in flight",
              ),
            1360,
          );
        refs.current.chime(205, 0.14);
      }
      if (
        events.some(
          (e) => e.kind === "turn_started" && e.seatId === net.session?.seatId,
        )
      )
        refs.current.chime(620, 0.32);
    });
    const offMsg = net.onMessage((m) => {
      if (m.t === "lobby_error") {
        lock(false);
        notify(m.message);
      }
      if (m.t === "lobby_left" || (m.t === "lobby_error" && !net.session))
        navigate("/");
    });
    const offConn = net.onConnection((c) => {
      lock(false);
      connection(c);
    });
    void import("../three/boardScene")
      .then(({ createGameScene }) => {
        if (disposed || !viewport.current) return;
        const handle = createGameScene(viewport.current, {
          onDeedClick: (id) => refs.current.plot(id),
          onSpaceClick: (i) => refs.current.hit(i),
          onPlayerClick: (id) => refs.current.player(id),
          onMoneyClick: (value) => refs.current.wallet(value),
        });
        scene.current = handle;
        if (net.lastState) handle.applyState(net.lastState);
        loaded(true);
      })
      .catch((e) => {
        console.error(e);
        if (!disposed) fail(true);
      });
    return () => {
      disposed = true;
      offMsg();
      offConn();
      offState();
      offEvents();
      window.clearTimeout(timer);
      window.clearTimeout(flightTimer);
      scene.current?.dispose();
      scene.current = null;
      void ctx.current?.close();
      ctx.current = null;
    };
  }, []);

  useEffect(() => {
    if (info) {
      const t = setTimeout(() => notify(""), 3600);
      return () => clearTimeout(t);
    }
  }, [info]);
  useEffect(() => {
    if (busy) {
      const t = setTimeout(() => lock(false), 3500);
      return () => clearTimeout(t);
    }
  }, [busy]);
  useEffect(() => {
    if (!ready || !header.current || !dock.current) return;
    const resize = () =>
      scene.current?.setInsets(
        header.current?.offsetHeight ?? 0,
        dock.current?.querySelector(".flightMessage")
          ? window.innerHeight < 500
            ? 80
            : 144
          : (dock.current?.offsetHeight ?? 0),
      );
    const ro = new ResizeObserver(resize);
    ro.observe(header.current);
    ro.observe(dock.current);
    resize();
    return () => ro.disconnect();
  }, [ready, !!state]);
  useEffect(() => {
    scene.current?.setTray(tray);
  }, [tray, ready]);
  useEffect(() => {
    scene.current?.setSelection(
      selected ?? state?.auction?.hotelId ?? null,
      rolling ? [] : eligible,
      rolling ? [] : spaces,
      space ?? (spaces.length === 1 ? spaces[0] : null),
    );
  }, [ready, selected, state, rolling, space]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (deed) inspect(null);
        else if (panel) open(null);
        else reset();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  function send(fn: () => void) {
    if (busy || !connected) return;
    lock(true);
    reset();
    chime(410);
    fn();
  }
  const act = (a: EngineIntent) => send(() => net.act(a));
  const bid = (amount?: number) =>
    send(() => net.auctionBid(amount, amount === undefined));
  const leave = () => {
    open(null);
    lock(true);
    window.setTimeout(() => {
      net.leaveLobby();
      navigate("/");
    }, scene.current?.depart() ?? 0);
  };
  const toggle = (mode: Tray) => {
    select(null);
    showTray(tray === mode ? null : mode);
  };
  const active = state?.seats.find((s) => s.id === profile) ?? current;
  const holdings = Object.values(state?.plots ?? {}).filter(
    (p) => p.ownerSeatId === active?.id,
  );
  const funds = state?.players.find((p) => p.seatId === active?.id)?.money ?? 0;
  const cash = participant?.money ?? 0;
  const last = state?.log
    .slice()
    .reverse()
    .find(
      (e) => !["turn_started", "piece_moved", "bank_paid"].includes(e.kind),
    );
  const lastLine = last && summary(last, name);
  const preview = useCallback(
    (id: HotelId | null, n: number) => scene.current?.previewBuild(id, n),
    [ready],
  );
  const tools = {
    state: state!,
    me,
    selected,
    space,
    select,
    mark,
    inspect,
    act,
    bid,
    close: reset,
    focus: (id: HotelId) => scene.current?.focus(id),
    preview,
  };
  const turn = mine ? "Your turn" : (current?.name ?? "Player") + "’s turn";
  const title = turn;
  const facilities =
    state && mine && !pending
      ? Object.values(state.plots).filter(
          (p) =>
            p.ownerSeatId === me &&
            !p.facility &&
            p.buildings === BUILDING_COUNTS[p.hotelId] &&
            cash >= DEEDS[p.hotelId].facilityCost,
        )
      : [];
  const showDefault =
    !tray &&
    !selected &&
    space === null &&
    !state?.auction &&
    (!mine || !pending);
  const lastRoll = state?.log
    .slice()
    .reverse()
    .find((e) => e.kind === "dice_rolled" && e.movement);
  const bonus =
    lastRoll?.kind === "dice_rolled" &&
    lastRoll.seatId === me &&
    lastRoll.movement === 6 &&
    mine &&
    !pending;
  return (
    <main className="tableV2">
      <div className="world" ref={viewport} />
      {!ready && (
        <div className="loadingBoard">
          {failed ? (
            <>
              <p>3D needs WebGL. You can still play using the property list.</p>
              <button className="secondary" onClick={() => open("list")}>
                Properties
              </button>
            </>
          ) : (
            <>
              <span className="spinner" />
              {state ? "Setting up the board…" : "Rejoining your table…"}
            </>
          )}
        </div>
      )}
      <header ref={header} className="flightDeck">
        <div className="topTools">
          <button
            className="round"
            aria-label="Game menu"
            onClick={() => open("menu")}
          >
            <Menu />
          </button>
          <button
            className="tableName"
            onClick={() => open("menu")}
            aria-label="Room details"
          >
            HOTEL <i>Tycoon</i>
          </button>
          <button
            className="round"
            aria-label="Reset view"
            onClick={() => {
              reset();
              scene.current?.resetView();
              notify("View reset");
            }}
          >
            <Scan />
          </button>
        </div>
        <div className="travellers">
          {state?.seats.map((seat) => {
            const p = state.players.find((v) => v.seatId === seat.id)!;
            const current = seat.id === state.currentSeatId;
            return (
              <button
                key={seat.id}
                className={
                  "traveller" +
                  (current ? " active" : "") +
                  (p.eliminated ? " out" : "")
                }
                style={{ "--player": seat.color } as CSSProperties}
                onClick={() => player(seat.id)}
                aria-label={
                  seat.name +
                  " · " +
                  money(p.money) +
                  (current ? " · Current turn" : "")
                }
              >
                <span className="face">
                  <Portrait color={seat.color} portrait={seat.portrait} avatar={seat.avatar} />
                  <span className="miniPlane">
                    <Plane size={13} fill="white" />
                  </span>
                </span>
                <span className="identity">
                  <span>{seat.id === me ? "You" : seat.name}</span>
                  <b>{p.eliminated ? "Out" : money(p.money)}</b>
                </span>
              </button>
            );
          })}
        </div>
      </header>
      {(!connected || info) && (
        <div className="tableToast" role="status">
          {!connected ? "Reconnecting to the table…" : info}
        </div>
      )}
      <footer ref={dock} className="command">
        {state && (
          <>
            {showDefault && !rolling && (
              <div className="turnPrompt" aria-live="polite">
                <strong>
                  {rolling ? "Rolling…" : bonus ? "Roll again!" : title}
                </strong>
                <button className="recent" onClick={() => open("log")}>
                  {lastLine || "Tap any hotel to inspect it"}{" "}
                  <History size={15} />
                </button>
              </div>
            )}
            <fieldset
              disabled={!connected || rolling || busy || (!ready && !failed)}
            >
              {rolling ? (
                <div className="flightMessage" role="status">
                  <Plane size={21} /> {beat}
                </div>
              ) : tray ? (
                <div className="choiceBox trayInfo">
                  <div className="line">
                    <strong>
                      {tray === "deeds"
                        ? "Title deeds"
                        : "Your cash · " + money(cash)}
                    </strong>
                    <button
                      className="quiet square"
                      aria-label="Close tray"
                      onClick={() => showTray(null)}
                    >
                      <X />
                    </button>
                  </div>
                  <div className="line">
                    <small>
                      {tray === "deeds"
                        ? "Tap a card to flip it"
                        : "Tap a banknote to inspect it"}
                    </small>
                    <button
                      className="secondary"
                      onClick={() =>
                        tray === "deeds" ? open("list") : wallet(0)
                      }
                    >
                      {tray === "deeds" ? "All hotels" : "Wallet"}
                    </button>
                  </div>
                </div>
              ) : state.auction ? (
                <AuctionBar {...tools} />
              ) : selected ? (
                <PropertyAction key={selected} {...tools} />
              ) : space !== null ? (
                <SpaceInfo {...tools} />
              ) : mine && pending ? (
                <ChoiceBar {...tools} />
              ) : (
                <>
                  {facilities.length > 0 && (
                    <button
                      className="facilityHint"
                      onClick={() => select(facilities[0].hotelId)}
                    >
                      Upgrade {short(facilities[0].hotelId)}{" "}
                      <ChevronRight size={16} />
                    </button>
                  )}
                  <div className="dockButtons">
                    <button
                      className="toolButton"
                      onClick={() => toggle("deeds")}
                    >
                      <span>
                        <Layers />
                      </span>
                      Deeds
                    </button>
                    {mine ? (
                      <button
                        className="throw primary"
                        disabled={rolling}
                        onClick={() => send(() => net.roll())}
                      >
                        <Dices />
                        {"Roll dice"}
                      </button>
                    ) : (
                      <button
                        className="waitingTurn"
                        onClick={() => open("log")}
                      >
                        <History />
                        {pending ? "Choosing…" : "Activity"}
                      </button>
                    )}
                    <button
                      className="toolButton"
                      onClick={() => toggle("money")}
                    >
                      <span>
                        <Wallet />
                      </span>
                      Cash
                    </button>
                  </div>
                </>
              )}
            </fieldset>
          </>
        )}
      </footer>
      {panel && (
        <div className="shade" onClick={() => open(null)}>
          <section
            className="sheet"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="line">
              <strong>
                {
                  {
                    menu: "Game menu",
                    log: "Activity",
                    player: active?.name,
                    wallet: "Your wallet",
                    list: "Properties",
                    exit: "Leave the table?",
                    help: "Playing on the board",
                  }[panel]
                }
              </strong>
              <button
                aria-label="Close"
                className="quiet square"
                onClick={() => open(null)}
              >
                <X />
              </button>
            </div>
            {panel === "menu" && (
              <>
                <div className="roomCode">
                  Table code <b>{net.session?.code}</b>
                </div>
                {import.meta.env.BASE_URL !== "/" && (
                  <button onClick={() => window.dispatchEvent(new Event("ark-open"))}>
                    ARK account &amp; friends
                    <ChevronRight />
                  </button>
                )}
                <button onClick={() => open("list")}>
                  <Landmark />
                  All properties
                  <ChevronRight />
                </button>
                <button onClick={() => open("log")}>
                  <History />
                  Activity
                  <ChevronRight />
                </button>
                <button onClick={() => open("help")}>
                  <CircleHelp />
                  How to play
                  <ChevronRight />
                </button>
                <button
                  onClick={() => {
                    try {
                      localStorage.setItem("ht.audio", sound ? "off" : "on");
                    } catch {}
                    mute(!sound);
                  }}
                >
                  {sound ? <Volume2 /> : <VolumeX />}Sound{" "}
                  {sound ? "on" : "off"}
                </button>
                <button onClick={() => open("exit")}>
                  <LogOut />
                  Leave game
                </button>
              </>
            )}
            {panel === "exit" && (
              <>
                <p>
                  Your seat will play automatically. You won’t be able to
                  reclaim it after leaving.
                </p>
                <div className="line">
                  <button className="primary" onClick={() => open(null)}>
                    Stay
                  </button>
                  <button className="secondary" onClick={leave}>
                    Leave game
                  </button>
                </div>
              </>
            )}
            {panel === "help" && (
              <>
                <p>
                  Drag to orbit and pinch to zoom. Tap the corners icon to reset
                  your view. Tap a portrait to see what that player owns.
                </p>
                <p>
                  Roll to move. A six earns another turn. On a purchase space,
                  choose a highlighted property. Buy it or put bank land up for
                  auction. Tap your own property before rolling to sell it by
                  auction.
                </p>
                <p>
                  Pick a hotel and roll for planning. Green offers normal prices
                  and 2 doubles them. Choose a quantity or decline for free. Red
                  refuses permission. H completes every remaining building free.
                  Buy the leisure facility separately before a roll.
                </p>
                <p>
                  Cross red for income and yellow to place entrances. Tap a
                  marked space and confirm. Visitors pay for the nights rolled.
                  The last solvent player wins.
                </p>
              </>
            )}
            {panel === "log" && (
              <div className="eventList">
                {state?.log
                  .slice()
                  .reverse()
                  .map((e, i) => <p key={i}>{summary(e, name)}</p>)}
              </div>
            )}
            {panel === "player" && active && (
              <>
                <div className="playerIntro">
                  <Portrait color={active.color} portrait={active.portrait} avatar={active.avatar} />
                  <div>
                    <strong>{money(funds)}</strong>
                    <small>
                      {active.kind === "bot"
                        ? active.difficulty + " bot"
                        : active.id === me
                          ? "Your account"
                          : "Player"}{" "}
                      · {holdings.length} properties
                    </small>
                  </div>
                </div>
                {holdings.length === 0 && <p>No properties yet.</p>}
                {holdings.map((p) => (
                  <button key={p.hotelId} onClick={() => select(p.hotelId)}>
                    <img src={hotelArt(p.hotelId)} alt="" />
                    {short(p.hotelId)}
                    <small>
                      {p.buildings}/{BUILDING_COUNTS[p.hotelId]} built
                    </small>
                    <ChevronRight />
                  </button>
                ))}
                {active.id === me && (
                  <button onClick={() => wallet(0)}>
                    <Wallet />
                    View cash
                    <ChevronRight />
                  </button>
                )}
              </>
            )}
            {panel === "list" &&
              state &&
              HOTEL_IDS_ORDER.map((id) => {
                const owner = state.seats.find(
                  (s) => s.id === state.plots[id].ownerSeatId,
                );
                return (
                  <button
                    key={id}
                    onClick={() => {
                      if (state.auction) {
                        inspect(id);
                        return;
                      }
                      select(id);
                    }}
                  >
                    <img src={hotelArt(id)} alt="" />
                    {short(id)}
                    <small
                      style={{
                        borderLeft:
                          "4px solid " + (owner?.color ?? "transparent"),
                      }}
                    >
                      {owner?.name ?? money(DEEDS[id].land)}
                    </small>
                    <ChevronRight />
                  </button>
                );
              })}
            {panel === "wallet" && (
              <>
                <strong className="walletTotal">{money(cash)}</strong>
                {note !== 0 && <Note value={note} />}
                <p>Cash in equivalent notes</p>
                {noteCounts(cash).map(({ value, count }) => (
                  <button
                    className="bill"
                    key={value}
                    onClick={() => chooseNote(value)}
                  >
                    <Note value={value} />
                    {money(value)} <b>× {count}</b>
                  </button>
                ))}
              </>
            )}
          </section>
        </div>
      )}
      {state?.phase === "over" && (
        <div className="shade victory">
          <section className="sheet">
            <Trophy size={66} />
            <strong>
              {state.winnerSeatId
                ? name(state.winnerSeatId) + " wins!"
                : "Game over"}
            </strong>
            {state.players.map((p) => (
              <p key={p.seatId}>
                {name(p.seatId)} · {p.eliminated ? "Out" : money(p.money)}
              </p>
            ))}
            <button onClick={leave} className="primary">
              <Home />
              Back to home
            </button>
          </section>
        </div>
      )}
      {deed && <DeedCardModal hotelId={deed} onClose={() => inspect(null)} />}
    </main>
  );
}
