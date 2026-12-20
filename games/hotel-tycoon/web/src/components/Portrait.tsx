import { useEffect, useState, useSyncExternalStore } from "react";
import { PLAYER_COLORS } from "@hotel-tycoon/game-data";
import { net, type LobbySeat } from "../net";
import { Check, Pencil, X } from "lucide-react";

const localCast = [
  "Sofia",
  "Miles",
  "Ava",
  "Arthur",
  "Captain Kai",
  "Yuki",
  "Hugo",
  "Ruby",
  "Raj",
  "Zuri",
  "Leo",
  "Belle",
  "Mei",
];
function subscribeAvatar(update: () => void) {
  window.addEventListener("ark-avatar", update);
  return () => window.removeEventListener("ark-avatar", update);
}
const accountAvatar = () => Reflect.get(window, "arkAvatar");

export function Portrait({
  color,
  avatar,
  portrait,
}: {
  color: string;
  avatar?: number;
  portrait?: string;
}) {
  const account = useSyncExternalStore(subscribeAvatar, accountAvatar);
  const id = avatar ?? Math.max(0, PLAYER_COLORS.indexOf(color));
  if (portrait || import.meta.env.BASE_URL !== "/") {
    const version = portrait && account?.id === portrait ? "?v=" + account.revision : "";
    return <span className="portrait" aria-hidden style={{
      backgroundImage: "url(/avatars/" + (portrait ?? id) + version + ")", backgroundSize: "cover", borderColor: color,
    }} />;
  }
  const extra = id >= 4,
    n = extra ? 3 : 2,
    i = extra ? id - 4 : id;
  return (
    <span
      className="portrait"
      aria-hidden
      style={{
        backgroundImage: extra ? "url("+import.meta.env.BASE_URL+"travellers.webp)" : "url("+import.meta.env.BASE_URL+"players.png)",
        backgroundSize: n * 100 + "% " + n * 100 + "%",
        backgroundPosition:
          ((i % n) * 100) / (n - 1) +
          "% " +
          (Math.floor(i / n) * 100) / (n - 1) +
          "%",
        borderColor: color,
      }}
    />
  );
}
export function CharacterPicker({
  seats,
  self,
}: {
  seats: LobbySeat[];
  self: string | null;
}) {
  const [open, set] = useState(false);
  const [cast, setCast] = useState(localCast);
  useEffect(() => {
    if (import.meta.env.BASE_URL === "/") return;
    fetch("/portraits.json").then(r => r.json()).then(setCast).catch(() => {});
  }, []);
  const me = seats.find((s) => s.id === self);
  if (!me) return null;
  const id = me.avatar ?? 0;
  return (
    <section className="pickCast">
      <button
        className="pickHeader"
        onClick={() => set(!open)}
        aria-expanded={open}
        aria-label="Change character"
      >
        <Portrait color={me.color} portrait={me.portrait} avatar={id} />
        <span>
          <small>Your character</small>
          <strong>{me.portrait ? "Account avatar" : cast[id]}</strong>
        </span>
        {open ? (
          <X />
        ) : (
          <>
            <Pencil size={16} />
            Change
          </>
        )}
      </button>
      {open && (
        <>
          {Reflect.get(window, "arkUser") && (
            <button onClick={() => { net.setAvatar(-1); set(false); }}>Use account avatar</button>
          )}
          <div className="castGrid">
            {cast.map((name, i) => {
              const taken = seats.find(
                (s) => !s.portrait && s.avatar === i && s.id !== self && s.kind === "human",
              );
              return (
                <button
                  key={name}
                  disabled={!!taken}
                  aria-pressed={!me.portrait && id === i}
                  aria-label={name}
                  onClick={() => {
                    net.setAvatar(i);
                    set(false);
                  }}
                >
                  <Portrait
                    color={!me.portrait && id === i ? me.color : "#ffffff69"}
                    avatar={i}
                  />
                  {!me.portrait && id === i && <Check size={18} />}
                  <span>{taken ? "Taken" : name}</span>
                </button>
              );
            })}
          </div>
          <small>
            Pick a face. Your plane and properties keep their colour.
          </small>
        </>
      )}
    </section>
  );
}
