import type { PublicFestival } from "@/lib/festival/catalog";
import { FestivalMotifMark } from "@/components/festival/festival-motif";
import { townPictures } from "@/lib/themes/festival-town";
import { cn } from "@/lib/utils/cn";

/**
 * The drawings behind Home's stage. Everyday's are fixed artwork colours, like the
 * splash: they follow neither the light nor the dark palette. A festival's town is the
 * customer app's own picture.
 *
 * Each is in layers, because the ads slide between them: the ground stays put behind,
 * the subject belongs to the caption slide, and the rooftops stand in front of
 * everything, so an ad's photo rises from behind them.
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
export function ThemeScenery({ festival }: Readonly<{ festival: PublicFestival | null }>) {
  if (festival) {
    const { town, glow } = townPictures(festival.key);
    return (
      <>
        {glow ? <span className="theme-town theme-town-glow" style={{ backgroundImage: `url(${glow})` }} aria-hidden /> : null}
        <span className="theme-town theme-scenery-front" style={{ backgroundImage: `url(${town})` }} aria-hidden />
      </>
    );
  }
  return (
    <>
      <svg viewBox="0 0 402 110" preserveAspectRatio="xMidYMax slice" className="theme-scenery h-[110px]" aria-hidden>
        <FarHill />
      </svg>
      <svg viewBox="0 0 402 80" preserveAspectRatio="xMidYMax slice" className="theme-scenery theme-scenery-front h-20" aria-hidden>
        <Town />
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

/** The caption slide's own drawing: the handi, or the festival's pattern. */
export function ThemeSubject({ festival }: Readonly<{ festival: PublicFestival | null }>) {
  if (festival) {
    return festival.motif === "none" ? null : (
      <span className="theme-motif" aria-hidden>
        <FestivalMotifMark motif={festival.motif} className="theme-twinkle size-14" />
      </span>
    );
  }
  return (
    <svg viewBox="0 0 402 256" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 size-full" aria-hidden>
      <g transform="translate(0 36)">
        <Handi />
      </g>
    </svg>
  );
}

/** A small square of the same drawing, for an ongoing order whose shop has no photo. */
export function ThemeTile({ festival, className }: Readonly<{ festival: PublicFestival | null; className?: string }>) {
  if (festival) {
    return (
      <span className={cn("grid place-items-center", className)} aria-hidden>
        <FestivalMotifMark motif={festival.motif} className="size-7" />
      </span>
    );
  }
  return (
    <svg viewBox="224 44 176 176" preserveAspectRatio="xMidYMax slice" className={className} aria-hidden>
      <Handi />
    </svg>
  );
}
