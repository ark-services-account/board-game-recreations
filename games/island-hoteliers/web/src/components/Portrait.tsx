import { useState } from "react";
import { PLAYER_COLORS } from "@island-hoteliers/game-data";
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
/**
 * Thirteen cartoon travellers drawn as inline SVG. Each is a combination of
 * backdrop, skin tone, hair style and one accessory.
 */
type Hair = "bob" | "short" | "curls" | "bald" | "bun" | "long" | "quiff";
type Extra = "cap" | "glasses" | "shades" | "beard" | "moustache" | "flower" | "headphones" | "hat" | "none";
const LOOKS: [string, string, string, Hair, Extra][] = [
  // backdrop, skin, hair colour, hair, accessory
  ["#ff5fa8", "#f2c4a0", "#3b2417", "bob", "flower"],
  ["#3aa7f0", "#e8b48c", "#5a3a22", "short", "moustache"],
  ["#ffd23a", "#a8693f", "#2b1a10", "curls", "shades"],
  ["#36d18a", "#f1c9a8", "#e9e5df", "quiff", "glasses"],
  ["#5b5fe0", "#7a4a2c", "#1a120c", "short", "cap"],
  ["#ffb02e", "#f4d2b5", "#1f1a17", "bob", "none"],
  ["#2fc6c9", "#f3cfb2", "#d9d6d0", "bald", "beard"],
  ["#ff6a4d", "#efbf98", "#b4542a", "long", "none"],
  ["#f0a32a", "#b57a4f", "#1d140e", "short", "beard"],
  ["#4f9df2", "#5e3a24", "#120c09", "bun", "glasses"],
  ["#9b5de5", "#d9a47c", "#3a2418", "quiff", "headphones"],
  ["#ff7fb6", "#f6d7bd", "#f1d27a", "long", "hat"],
  ["#e0533d", "#f0cfb0", "#cfcac4", "bun", "glasses"],
];

function hairShape(hair: Hair, c: string) {
  switch (hair) {
    case "bob":
      return <path d="M22 50 Q20 20 50 18 Q80 20 78 50 L78 64 Q72 52 70 38 Q50 34 30 38 Q28 52 22 64Z" fill={c} />;
    case "short":
      return <path d="M27 40 Q28 20 50 19 Q72 20 73 40 Q66 30 50 30 Q34 30 27 40Z" fill={c} />;
    case "curls":
      return (
        <g fill={c}>
          {[22, 32, 44, 56, 68, 78].map((x, i) => (
            <circle key={i} cx={x} cy={i % 2 ? 26 : 32} r={10} />
          ))}
        </g>
      );
    case "bald":
      return <path d="M26 44 Q24 36 30 34 M74 44 Q76 36 70 34" stroke={c} strokeWidth={6} strokeLinecap="round" fill="none" />;
    case "bun":
      return (
        <g fill={c}>
          <circle cx={50} cy={14} r={10} />
          <path d="M26 42 Q27 20 50 20 Q73 20 74 42 Q64 30 50 30 Q36 30 26 42Z" />
        </g>
      );
    case "long":
      return <path d="M24 46 Q22 18 50 18 Q78 18 76 46 L80 86 L66 86 L68 40 Q50 32 32 40 L34 86 L20 86Z" fill={c} />;
    case "quiff":
      return <path d="M28 40 Q26 22 44 18 Q60 10 72 24 Q74 32 72 40 Q62 28 48 30 Q36 30 28 40Z" fill={c} />;
  }
}
function extraShape(extra: Extra, hair: string) {
  switch (extra) {
    case "cap":
      return (
        <g>
          <path d="M26 36 Q28 16 50 16 Q72 16 74 36Z" fill="#e8452c" />
          <path d="M60 34 L86 38 L84 42 L60 40Z" fill="#c4361f" />
        </g>
      );
    case "glasses":
      return (
        <g fill="none" stroke="#2b2b2b" strokeWidth={2.4}>
          <circle cx={41} cy={50} r={7} />
          <circle cx={59} cy={50} r={7} />
          <path d="M48 50 L52 50" />
        </g>
      );
    case "shades":
      return (
        <g>
          <rect x={31} y={44} width={16} height={10} rx={4} fill="#1c1c1c" />
          <rect x={53} y={44} width={16} height={10} rx={4} fill="#1c1c1c" />
          <path d="M47 48 L53 48" stroke="#1c1c1c" strokeWidth={2.4} />
        </g>
      );
    case "beard":
      return <path d="M30 56 Q32 82 50 84 Q68 82 70 56 Q64 70 50 70 Q36 70 30 56Z" fill={hair} />;
    case "moustache":
      return <path d="M38 63 Q44 58 50 62 Q56 58 62 63 Q56 66 50 64 Q44 66 38 63Z" fill={hair} />;
    case "flower":
      return (
        <g transform="translate(72 30)">
          {[0, 72, 144, 216, 288].map((a) => (
            <ellipse key={a} cx={0} cy={-6} rx={4} ry={6} fill="#fff27a" transform={`rotate(${a})`} />
          ))}
          <circle r={3.4} fill="#ff8a1f" />
        </g>
      );
    case "headphones":
      return (
        <g>
          <path d="M26 50 Q26 18 50 18 Q74 18 74 50" fill="none" stroke="#2b2b2b" strokeWidth={4} />
          <rect x={20} y={44} width={10} height={16} rx={4} fill="#2b2b2b" />
          <rect x={70} y={44} width={10} height={16} rx={4} fill="#2b2b2b" />
        </g>
      );
    case "hat":
      return (
        <g>
          <ellipse cx={50} cy={30} rx={34} ry={7} fill="#f6d9a0" />
          <path d="M34 30 Q36 12 50 12 Q64 12 66 30Z" fill="#f6d9a0" />
          <rect x={35} y={24} width={30} height={5} fill="#e0533d" />
        </g>
      );
    default:
      return null;
  }
}

export function Avatar({ id }: { id: number }) {
  const [bg, skin, hairColour, hair, extra] = LOOKS[((id % LOOKS.length) + LOOKS.length) % LOOKS.length];
  return (
    <svg viewBox="0 0 100 100" width="100%" height="100%" aria-hidden>
      <rect width={100} height={100} fill={bg} />
      <circle cx={50} cy={50} r={46} fill="#ffffff" opacity={0.16} />
      <path d="M18 100 Q20 76 50 74 Q80 76 82 100Z" fill="#ffffff" opacity={0.9} />
      <path d="M40 74 L50 86 L60 74Z" fill={bg} opacity={0.7} />
      <rect x={43} y={62} width={14} height={14} rx={5} fill={skin} />
      {hair === "long" && hairShape(hair, hairColour)}
      <ellipse cx={50} cy={48} rx={23} ry={25} fill={skin} />
      <circle cx={27} cy={50} r={5} fill={skin} />
      <circle cx={73} cy={50} r={5} fill={skin} />
      <circle cx={41} cy={50} r={3} fill="#2a1d17" />
      <circle cx={59} cy={50} r={3} fill="#2a1d17" />
      <circle cx={36} cy={59} r={4} fill="#ff7a7a" opacity={0.35} />
      <circle cx={64} cy={59} r={4} fill="#ff7a7a" opacity={0.35} />
      <path d="M41 64 Q50 71 59 64" fill="none" stroke="#7a2f22" strokeWidth={2.6} strokeLinecap="round" />
      {hair !== "long" && hairShape(hair, hairColour)}
      {hair === "long" && <path d="M28 40 Q32 22 50 22 Q68 22 72 40 Q60 30 50 31 Q40 30 28 40Z" fill={hairColour} />}
      {extraShape(extra, hairColour)}
    </svg>
  );
}

export function Portrait({
  color,
  avatar,
}: {
  color: string;
  avatar?: number;
}) {
  const id = avatar ?? Math.max(0, PLAYER_COLORS.indexOf(color));
  return (
    <span className="portrait" aria-hidden style={{ borderColor: color }}>
      <Avatar id={id} />
    </span>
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
