/**
 * The home page's themes: which one is on, and what it says.
 *
 * Two themes, each with its own switch in Admin → App features (Customers → Look):
 *
 *   customer.festival_themes  a festival's look, on its own dates only
 *   customer.everyday_theme   the look on every other day
 *
 * A festival wins on its dates. With festivals switched off its dates are normal
 * days. With both off, Home is exactly the plain page.
 *
 * Dates and hours are India's, never the server's: Vercel runs in UTC, where
 * 1 January starts at 05:30 in Bemetara.
 *
 * Safe for the browser: no server imports. Words here make no promise the app
 * can't keep: no offers, no delivery times.
 */

export type HomeThemeId = "everyday" | "newyear";

export interface Caption {
  title: string;
  sub: string;
}

/** Everything Home needs, decided once on the server and passed down. */
export interface HomeTheme {
  id: HomeThemeId;
  /** Shuffled. The hero shows the first, then moves on each time it comes round. */
  captions: Caption[];
  /** Heading of the food row under the hero. */
  picksTitle: string;
  /** Home category ids, best first. */
  picks: string[];
  /** Sits over every ad's headline, so the ad reads as part of the day. */
  adTag: string;
}

export type DayPart = "morning" | "lunch" | "evening" | "night";

interface IndiaTime {
  weekday: string;
  year: number;
  month: number;
  day: number;
  hour: number;
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const INDIA_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export function indiaTime(now: Date): IndiaTime {
  const t = new Date(now.getTime() + INDIA_OFFSET_MS);
  return { weekday: WEEKDAYS[t.getUTCDay()], year: t.getUTCFullYear(), month: t.getUTCMonth() + 1, day: t.getUTCDate(), hour: t.getUTCHours() };
}

export function dayPart(hour: number): DayPart {
  if (hour >= 5 && hour < 11) return "morning";
  if (hour >= 11 && hour < 16) return "lunch";
  if (hour >= 16 && hour < 19) return "evening";
  return "night";
}

/** The festival on this date, if any. New Year: 30 December to 1 January, every year. */
export function festivalOn(now: Date): "newyear" | null {
  const { month, day } = indiaTime(now);
  return (month === 12 && day >= 30) || (month === 1 && day === 1) ? "newyear" : null;
}

export function activeThemeId(now: Date, on: { festival: boolean; everyday: boolean }): HomeThemeId | null {
  return (on.festival ? festivalOn(now) : null) ?? (on.everyday ? "everyday" : null);
}

export function isHomeThemeId(value: unknown): value is HomeThemeId {
  return value === "everyday" || value === "newyear";
}

const ANY_TIME: Caption[] = [
  { title: "Hot food, close to home", sub: "Fresh from Bemetara kitchens" },
  { title: "Hungry? Good timing", sub: "Pick a dish and we will bring it" },
  { title: "Your town, your taste", sub: "Food from shops you know" },
  { title: "Cook less, eat well", sub: "Leave the kitchen to us today" },
  { title: "One plate more?", sub: "Order for the whole family" },
  { title: "Bhookh lagi hai?", sub: "Bas order kijiye" },
  { title: "Kya khaoge aaj?", sub: "Search a dish or pick one below" },
];

const BY_TIME: Record<DayPart, { captions: Caption[]; title: string; picks: string[] }> = {
  morning: {
    captions: [
      { title: "Good morning, Bemetara", sub: "Start with a hot breakfast" },
      { title: "Nashta ready?", sub: "Dosa, samosa and more" },
      { title: "Early and hungry", sub: "See which kitchens are open" },
    ],
    title: "Good for breakfast",
    picks: ["south", "snacks", "thali", "momos"],
  },
  lunch: {
    captions: [
      { title: "It is lunch time", sub: "Thali, biryani or something new" },
      { title: "Lunch, sorted", sub: "Hot food at your door" },
      { title: "Khana kha liya?", sub: "Your lunch is one order away" },
    ],
    title: "Good for lunch",
    picks: ["thali", "biryani", "south", "chinese"],
  },
  evening: {
    captions: [
      { title: "Chai needs a friend", sub: "Snacks for the evening" },
      { title: "Shaam ki bhookh?", sub: "Momos, samosa and more" },
      { title: "Small hunger, big taste", sub: "An evening bite is waiting" },
    ],
    title: "Evening bites",
    picks: ["snacks", "momos", "burgers", "pizza"],
  },
  night: {
    captions: [
      { title: "Dinner at home tonight", sub: "Eat in, without the cooking" },
      { title: "Long day? Eat well", sub: "Let a kitchen near you cook" },
      { title: "Aaj raat kya khaoge?", sub: "Pick your dinner below" },
    ],
    title: "Good for dinner",
    picks: ["biryani", "thali", "chinese", "desserts"],
  },
};

/** The year the New Year theme is about: on 30 and 31 December, the one coming. */
function newYearNumber(now: Date): number {
  const { year, month } = indiaTime(now);
  return month === 12 ? year + 1 : year;
}

function newYearCaptions(now: Date): Caption[] {
  const next = newYearNumber(now);
  const wishes: Caption[] = [
    { title: `Happy New Year ${next}`, sub: "Party food, delivered hot" },
    { title: "New year, new plate", sub: "Try a dish you have not had yet" },
    { title: `Welcome ${next}`, sub: "With everyone round one table" },
    { title: "Naya saal mubarak", sub: "Saath baithiye, saath khaiye" },
  ];
  if (indiaTime(now).month === 1) {
    return [...wishes, { title: "First meal of the year", sub: "Make it a good one" }];
  }
  return [
    ...wishes,
    { title: `Goodbye ${next - 1}`, sub: "End the year with a feast" },
    { title: "Party at home?", sub: "You bring the music, we bring food" },
  ];
}

/** Fisher–Yates. `random` is passed in so the tests can fix it. */
function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Runs on the server only, once per page load. The shuffled list goes down as a
 * prop, so the server and the browser never disagree about which caption is first.
 */
export function buildHomeTheme(id: HomeThemeId, now: Date, random: () => number = Math.random): HomeTheme {
  if (id === "newyear") {
    return {
      id,
      captions: shuffled(newYearCaptions(now), random),
      picksTitle: "For the party table",
      picks: ["pizza", "burgers", "chinese", "biryani"],
      adTag: `New Year ${newYearNumber(now)}`,
    };
  }
  const part = BY_TIME[dayPart(indiaTime(now).hour)];
  return {
    id,
    captions: shuffled([...part.captions, ...ANY_TIME], random),
    picksTitle: part.title,
    picks: part.picks,
    adTag: `Your ${indiaTime(now).weekday}`,
  };
}

/** The wish on the opening screen and the "Order placed" message. Null on normal days. */
export function festivalGreeting(now: Date, festivalsOn: boolean): string | null {
  return festivalsOn && festivalOn(now) === "newyear" ? `Happy New Year ${newYearNumber(now)}` : null;
}
