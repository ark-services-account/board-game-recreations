/** Hand-drawn SVG scenery behind the landing page and lobby. */
function Palm({ x, y, s = 1, flip = false }: { x: number; y: number; s?: number; flip?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`}>
      <path d="M0 0 Q6 -40 -4 -86" stroke="#8a5a2b" strokeWidth={9} fill="none" strokeLinecap="round" />
      {[
        "M-4 -86 Q-40 -104 -70 -78",
        "M-4 -86 Q-30 -70 -46 -40",
        "M-4 -86 Q30 -110 64 -86",
        "M-4 -86 Q26 -76 40 -44",
        "M-4 -86 Q-6 -120 18 -132",
      ].map((d, i) => (
        <path key={i} d={d} stroke={i % 2 ? "#3f9a3c" : "#5cb846"} strokeWidth={14} fill="none" strokeLinecap="round" />
      ))}
      <circle cx={-2} cy={-82} r={6} fill="#8a5a2b" />
    </g>
  );
}

export function IslandBackdrop() {
  return (
    <svg className="backdrop" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs>
        <linearGradient id="bd-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3fb4f2" />
          <stop offset="1" stopColor="#bdeeff" />
        </linearGradient>
        <linearGradient id="bd-sea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1fb3d6" />
          <stop offset="1" stopColor="#0563a8" />
        </linearGradient>
        <radialGradient id="bd-sun">
          <stop offset="0" stopColor="#fff7c2" />
          <stop offset="1" stopColor="#ffd34d" />
        </radialGradient>
      </defs>
      <rect width={1600} height={900} fill="url(#bd-sky)" />
      <circle cx={1330} cy={150} r={70} fill="url(#bd-sun)" />
      <g fill="#ffffff" opacity={0.92}>
        <ellipse cx={260} cy={130} rx={110} ry={30} />
        <ellipse cx={320} cy={110} rx={70} ry={36} />
        <ellipse cx={900} cy={90} rx={130} ry={28} />
        <ellipse cx={960} cy={70} rx={70} ry={30} />
        <ellipse cx={1480} cy={260} rx={90} ry={22} />
      </g>
      <rect y={380} width={1600} height={520} fill="url(#bd-sea)" />
      <g stroke="#ffffff" strokeOpacity={0.35} strokeWidth={4} fill="none" strokeLinecap="round">
        {Array.from({ length: 26 }, (_, i) => {
          const x = (i * 263) % 1600,
            y = 420 + ((i * 137) % 460);
          return <path key={i} d={`M${x} ${y} q24 -10 48 0`} />;
        })}
      </g>
      {/* The island */}
      <path d="M690 560 Q720 430 900 410 Q1040 380 1180 420 Q1340 450 1360 560 Q1330 650 1120 668 Q900 690 760 640 Q680 610 690 560Z" fill="#7fe0e0" />
      <path d="M720 556 Q750 450 905 432 Q1040 404 1170 440 Q1310 466 1326 556 Q1300 632 1118 646 Q910 664 780 622 Q712 596 720 556Z" fill="#f5dfa6" />
      <path d="M760 540 Q790 466 910 452 Q1040 428 1160 460 Q1280 484 1290 548 Q1262 604 1110 616 Q920 630 810 596 Q756 576 760 540Z" fill="#83c35a" />
      {/* Glass towers */}
      <g>
        <rect x={1040} y={330} width={44} height={170} fill="#3e8fb8" />
        <rect x={1090} y={370} width={40} height={130} fill="#5aa9cf" />
        <g stroke="#cfeffa" strokeWidth={2}>
          {[350, 380, 410, 440, 470].map((y) => (
            <line key={y} x1={1040} y1={y} x2={1084} y2={y} />
          ))}
          {[395, 425, 455, 485].map((y) => (
            <line key={y} x1={1090} y1={y} x2={1130} y2={y} />
          ))}
        </g>
        <rect x={1036} y={326} width={52} height={6} fill="#ffffff" />
      </g>
      {/* Seashell dome */}
      <g>
        <rect x={880} y={470} width={110} height={40} fill="#fff4ef" />
        <path d="M876 474 Q935 360 994 474Z" fill="#fbe6ea" />
        <g stroke="#e3b8c4" strokeWidth={3} fill="none">
          <path d="M935 384 L900 474" />
          <path d="M935 384 L922 474" />
          <path d="M935 384 L948 474" />
          <path d="M935 384 L970 474" />
        </g>
        <path d="M928 392 L935 350 L942 392Z" fill="#fbe6ea" />
      </g>
      {/* Lighthouse */}
      <g>
        <path d="M1206 520 L1214 400 L1238 400 L1246 520Z" fill="#ffffff" />
        <path d="M1210 470 L1242 470 L1244 494 L1208 494Z M1212 420 L1240 420 L1241 440 L1211 440Z" fill="#d8322b" />
        <rect x={1210} y={384} width={32} height={16} fill="#bfefff" />
        <path d="M1206 386 L1226 364 L1246 386Z" fill="#d8322b" />
      </g>
      {/* Thatched hut */}
      <g>
        <rect x={800} y={516} width={56} height={30} fill="#f4e3c1" />
        <path d="M790 518 L828 482 L866 518Z" fill="#d9b45c" />
        <rect x={822} y={528} width={12} height={18} fill="#7b4a2a" />
      </g>
      <Palm x={760} y={560} s={0.9} />
      <Palm x={1300} y={556} s={0.8} flip />
      <Palm x={1010} y={600} s={0.7} />
      {/* Seaplane */}
      <g transform="translate(520 230) rotate(-8)">
        <path d="M0 0 L110 0 Q130 6 110 14 L0 14Z" fill="#ffffff" />
        <path d="M40 2 L70 -34 L84 -34 L66 4Z" fill="#e8452c" />
        <path d="M0 0 L-6 -22 L10 -22 L18 0Z" fill="#e8452c" />
        <path d="M30 14 L26 30 M80 14 L84 30" stroke="#59636b" strokeWidth={3} />
        <rect x={10} y={30} width={96} height={6} rx={3} fill="#f6c522" />
      </g>
      {/* Sailboat */}
      <g transform="translate(1420 640)">
        <path d="M-40 0 L40 0 L28 16 L-28 16Z" fill="#ffffff" />
        <path d="M0 -4 L0 -80 L36 -8Z" fill="#ffffff" />
        <path d="M-4 -4 L-4 -60 L-30 -8Z" fill="#e0532e" />
      </g>
    </svg>
  );
}
