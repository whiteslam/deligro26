/**
 * "Our town" for the website: the drawings the customer app shows on a festival
 * (apps/customer/third_party/deligro_motion/assets/town), copied to /public/festival
 * so both look the same. `npm run test:home-themes` checks the copies are identical.
 */

/** The festivals with a drawing of their own. Any other key gets the plain town. */
export const TOWN_KEYS = [
  "christmas", "new-year", "makar-sankranti", "republic-day", "holi", "eid", "hareli", "independence-day",
  "raksha-bandhan", "janmashtami", "ganesh-chaturthi", "navratri-dussehra", "diwali", "winter", "summer", "monsoon",
];

/** The ones with lights as well: fireworks, lamps, colours in the air. */
export const TOWN_GLOW_KEYS = ["christmas", "new-year", "holi", "eid", "janmashtami", "navratri-dussehra", "diwali", "winter"];

export function townPictures(key: string): { town: string; glow: string | null } {
  const known = TOWN_KEYS.includes(key) ? key : "custom";
  return {
    town: `/festival/${known}.webp`,
    glow: TOWN_GLOW_KEYS.includes(known) ? `/festival/${known}_glow.webp` : null,
  };
}
