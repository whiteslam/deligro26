/**
 * The ways an ad can be drawn inside a home theme. The admin picks one per banner.
 *
 * Each uses the theme's own colours, so every style suits every theme. The plain page
 * (both themes off) has one card and ignores this. The database holds the same list
 * (migration 0210), and `npm run test:home-themes` checks they agree.
 */
export const BANNER_STYLES = [
  { id: "blend", label: "Melt in", hint: "The photo fades into the scene. Good for any ad." },
  { id: "plate", label: "Round plate", hint: "The photo in a gold ring. Best for one dish." },
  { id: "arch", label: "Arch window", hint: "The photo in an arch. Feels festive." },
  { id: "offer", label: "Big offer", hint: "The part after the dot is extra large." },
  { id: "ticket", label: "Coupon", hint: "The words on a paper ticket. Good for deals." },
  { id: "full", label: "Full photo", hint: "The photo fills the top, words below. Needs a good photo." },
  { id: "announce", label: "Announcement", hint: "Words in the middle, no photo." },
] as const;

export type BannerStyle = (typeof BANNER_STYLES)[number]["id"];

export const DEFAULT_BANNER_STYLE: BannerStyle = "blend";

/** Anything unknown is the default: an old row, or a style a newer version added. */
export function toBannerStyle(value: unknown): BannerStyle {
  return BANNER_STYLES.find((s) => s.id === value)?.id ?? DEFAULT_BANNER_STYLE;
}

/** These three are nothing without a photo, so a banner that has none melts in instead. */
export function drawnStyle(style: BannerStyle | undefined, hasPhoto: boolean): BannerStyle {
  const s = style ?? DEFAULT_BANNER_STYLE;
  return !hasPhoto && (s === "plate" || s === "arch" || s === "full") ? DEFAULT_BANNER_STYLE : s;
}
