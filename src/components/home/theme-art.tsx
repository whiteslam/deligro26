import type { HomeThemeId } from "@/lib/themes/home-theme";

/**
 * The drawings behind the home themes. Fixed artwork colours, like the splash:
 * they follow neither the light nor the dark palette.
 *
 * Each is in layers, because the ads slide between them: the ground stays put behind,
 * the subject belongs to the caption slide, and New Year's skyline stands in front of
 * everything, so an ad's photo rises from behind the rooftops.
 */

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

function Handi() {
  return (
    <>
      <circle cx="312" cy="118" r="86" fill="#ffd05a" opacity=".55" />
      <g transform="translate(312 138)">
        <ellipse cy="46" rx="80" ry="10" fill="#000" opacity=".2" />
        <path d="M-66-12C-78 30-46 48 0 48S78 30 66-12Z" fill="#9a3412" />
        <path d="M14-12H66C78 30 46 48 0 48C34 36 32 10 14-12Z" fill="#6f1f0c" />
        <ellipse cy="-13" rx="70" ry="14" fill="#c2541c" />
        <ellipse cy="-14" rx="60" ry="10" fill="#ffd36b" />
        {range(9).map((i) => (
          <circle key={i} cx={-44 + i * 11} cy={-16 + (i % 3) * 3} r="4.5" fill={["#f08a1d", "#fff2c2", "#4f8a2c"][i % 3]} />
        ))}
        <path d="M-58 14Q0 32 58 14" fill="none" stroke="#ffb35c" strokeWidth="3" strokeLinecap="round" strokeDasharray="1 9" />
      </g>
      <path
        className="theme-float"
        d="M290 98q-12-14 0-28t0-28M314 94q-12-14 0-28t0-28M338 98q-12-14 0-28t0-28"
        fill="none"
        stroke="#fff8e6"
        strokeWidth="5"
        strokeLinecap="round"
        opacity=".75"
      />
    </>
  );
}

function Burst({ x, y, s, a, b, delay }: Readonly<{ x: number; y: number; s: number; a: string; b: string; delay: number }>) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g className="theme-twinkle" style={{ animationDelay: `-${delay}s` }}>
        {range(12).map((i) => (
          <g key={i} transform={`rotate(${i * 30})`}>
            <path d="M0-12V-30" stroke={a} strokeWidth="2.6" strokeLinecap="round" />
            <circle cy="-39" r="2.6" fill={b} />
            <path d="M0-9V-18" stroke={b} strokeWidth="1.6" strokeLinecap="round" transform="rotate(15)" />
          </g>
        ))}
        <circle r="3" fill="#fff" />
      </g>
    </g>
  );
}

/** None behind the caption: a star beside a word reads as a full stop. */
const STARS = [
  [246, 14], [272, 34], [294, 8], [352, 12], [388, 26], [366, 66], [396, 76], [240, 62],
  [286, 150], [338, 172], [214, 146], [180, 170], [140, 152], [96, 176], [52, 158], [16, 172],
];

const ROOFS = [36, 50, 30, 60, 42, 54, 33];

function Fireworks() {
  return (
    <>
      {STARS.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i % 3 ? 1 : 1.7} fill="#fff" opacity={0.35 + (i % 4) * 0.15} />
      ))}
      <Burst x={322} y={62} s={1.25} a="#ffc94d" b="#fff0b8" delay={0.2} />
      <Burst x={250} y={108} s={0.62} a="#ff6f91" b="#ffd0dc" delay={1} />
      <Burst x={376} y={128} s={0.62} a="#5fe0d0" b="#d5fff8" delay={1.7} />
    </>
  );
}

/** Drawn on 402×80, standing on its bottom edge. */
function Skyline() {
  return range(16).map((i) => {
    const h = ROOFS[i % 7];
    const x = i * 26;
    // Dark windows in the middle, where the slide dots sit.
    const lit = x < 140 || x > 240;
    return (
      <g key={i}>
        <rect x={x} y={80 - h} width="27" height={h} fill={i % 2 ? "#081537" : "#0b1c47"} />
        {lit
          ? range(4).map((j) => (
              <rect
                key={j}
                x={x + 6 + (j % 2) * 9}
                y={88 - h + (j >> 1) * 12}
                width="4"
                height="6"
                fill="#ffd36b"
                opacity={(i + j) % 3 ? 0.9 : 0.2}
              />
            ))
          : null}
      </g>
    );
  });
}

/** Everyday's far hill, on 402×110, behind the slides. */
function FarHill() {
  return <path d="M0 62Q110 26 230 52T402 34V110H0Z" fill="#ef7a16" />;
}

/** Everyday's near hill and its houses, on 402×80, in front. The right is left clear for the food. */
function Town() {
  return (
    <>
      {[[14, 32, 18], [36, 27, 22], [92, 26, 19], [114, 30, 22], [172, 34, 20]].map(([x, y, w]) => (
        <g key={x} fill="#c9560c">
          <rect x={x} y={y} width={w} height="34" />
          <path d={`M${x - 4} ${y}L${x + w / 2} ${y - 10}L${x + w + 4} ${y}Z`} fill="#a8430a" />
          <rect x={x + w / 2 - 3} y={y + 6} width="6" height="8" fill="#ffd873" />
        </g>
      ))}
      {[[72, 27, 9], [148, 32, 9], [206, 38, 8]].map(([x, y, r]) => (
        <g key={x}>
          <rect x={x - 1.5} y={y} width="3" height="24" fill="#8f3a08" />
          <circle cx={x} cy={y} r={r} fill="#b94a0a" />
        </g>
      ))}
      <path d="M0 52Q100 34 210 52T402 48V80H0Z" fill="#d9590f" />
    </>
  );
}

/** What stays still while the slides move: the ground behind them, the rooftops in front. */
export function ThemeScenery({ id }: Readonly<{ id: HomeThemeId }>) {
  return (
    <>
      {id === "everyday" ? (
        <svg viewBox="0 0 402 110" preserveAspectRatio="xMidYMax slice" className="theme-scenery h-[110px]" aria-hidden>
          <FarHill />
        </svg>
      ) : null}
      <svg viewBox="0 0 402 80" preserveAspectRatio="xMidYMax slice" className="theme-scenery theme-scenery-front h-20" aria-hidden>
        {id === "newyear" ? <Skyline /> : <Town />}
      </svg>
    </>
  );
}

/** Kept to the edges: the words, wherever a style puts them, are never under one. */
const CONFETTI: [number, number, number][] = [
  [8, 62, 20], [9, 118, 70], [10, 172, 10], [168, 12, 65], [206, 20, 30], [246, 10, 80], [288, 22, 15],
  [326, 10, 50], [362, 26, 25], [391, 58, 75], [393, 112, 5], [390, 168, 45],
];

/** Paper confetti in the theme's own colours. */
export function ThemeConfetti() {
  return (
    <svg viewBox="0 0 402 256" preserveAspectRatio="xMidYMid slice" className="theme-confetti absolute inset-0 size-full" aria-hidden>
      {CONFETTI.map(([x, y, r], i) => (
        <g key={i} transform={`translate(${x} ${y}) rotate(${r})`}>
          {i % 3 === 0 ? <circle r="3" /> : <rect x="-5" y="-2" width="10" height="4" rx="1.5" />}
        </g>
      ))}
    </svg>
  );
}

/** The caption slide's own drawing: the handi, or the fireworks. */
export function ThemeSubject({ id, className }: Readonly<{ id: HomeThemeId; className?: string }>) {
  return (
    <svg viewBox="0 0 402 256" preserveAspectRatio="xMidYMax slice" className={className} aria-hidden>
      <g transform={id === "newyear" ? undefined : "translate(0 36)"}>
        {id === "newyear" ? <Fireworks /> : <Handi />}
      </g>
    </svg>
  );
}

/** The whole scene in one picture, for the opening screen and the order card. */
export function ThemeArt({
  id,
  viewBox = "0 0 402 208",
  className,
}: Readonly<{ id: HomeThemeId; viewBox?: string; className?: string }>) {
  return (
    <svg viewBox={viewBox} preserveAspectRatio="xMidYMax slice" className={className} aria-hidden>
      {id === "newyear" ? (
        <>
          <Fireworks />
          <g transform="translate(0 128)">
            <Skyline />
          </g>
        </>
      ) : (
        <>
          <g transform="translate(0 98)">
            <FarHill />
          </g>
          <Handi />
          <g transform="translate(0 128)">
            <Town />
          </g>
        </>
      )}
    </svg>
  );
}
