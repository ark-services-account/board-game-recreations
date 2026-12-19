import { useState } from "react";
import { PLAYER_COLORS } from "@hotel-tycoon/game-data";
import { net, type LobbySeat } from "../net";
import { Check, Pencil, X } from "lucide-react";

const cast = [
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
export function Portrait({
  color,
  avatar,
}: {
  color: string;
  avatar?: number;
}) {
  const id = avatar ?? Math.max(0, PLAYER_COLORS.indexOf(color));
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
        <Portrait color={me.color} avatar={id} />
        <span>
          <small>Your character</small>
          <strong>{cast[id]}</strong>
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
          <div className="castGrid">
            {cast.map((name, i) => {
              const taken = seats.find(
                (s) => s.avatar === i && s.id !== self && s.kind === "human",
              );
              return (
                <button
                  key={name}
                  disabled={!!taken}
                  aria-pressed={id === i}
                  aria-label={name}
                  onClick={() => {
                    net.setAvatar(i);
                    set(false);
                  }}
                >
                  <Portrait
                    color={id === i ? me.color : "#ffffff69"}
                    avatar={i}
                  />
                  {id === i && <Check size={18} />}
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
