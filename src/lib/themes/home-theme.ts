/**
 * The home page's look: the Everyday theme, and the same page dressed for a festival.
 *
 * Everyday has a switch in Admin → App features (Customers → Look). Festivals are set in
 * Developer → Festival themes (src/lib/festival): their days, colours, greeting and
 * pattern come from there, and this only puts them on the page. With Everyday off, Home
 * is the plain page and a festival shows as its greeting strip.
 *
 * Hours are India's, never the server's: Vercel runs in UTC.
 *
 * Safe for the browser: no server imports. English only (docs/RULE-BOOK.md). Words here
 * make no promise the app can't keep: no offers, no delivery times.
 */
import type { PublicFestival } from "@/lib/festival/catalog";

export interface Caption {
  title: string;
  sub: string;
}

/** Everything Home needs. Built on the server and passed down. */
export interface HomeTheme {
  /** The festival whose colours are on, or null on an ordinary day. */
  festival: PublicFestival | null;
  /** The hero shows the first, then moves on each time it comes round. */
  captions: Caption[];
  /** Heading of the food row under the hero. */
  picksTitle: string;
  /** Home category ids, best first. */
  picks: string[];
  /** Sits over every ad's headline, so the ad reads as part of the day. */
  adTag: string;
}

export type DayPart = "morning" | "lunch" | "evening" | "night";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const INDIA_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function indiaTime(now: Date): { weekday: string; hour: number } {
  const t = new Date(now.getTime() + INDIA_OFFSET_MS);
  return { weekday: WEEKDAYS[t.getUTCDay()], hour: t.getUTCHours() };
}

export function dayPart(hour: number): DayPart {
  if (hour >= 5 && hour < 11) return "morning";
  if (hour >= 11 && hour < 16) return "lunch";
  if (hour >= 16 && hour < 19) return "evening";
  return "night";
}

const ANY_TIME: Caption[] = [
  { title: "Hot food, close to home", sub: "Fresh from Bemetara kitchens" },
  { title: "Hungry? Good timing", sub: "Pick a dish and we will bring it" },
  { title: "Your town, your taste", sub: "Food from shops you know" },
  { title: "Cook less, eat well", sub: "Leave the kitchen to us today" },
  { title: "One plate more?", sub: "Order for the whole family" },
  { title: "Hungry already?", sub: "Just place your order" },
  { title: "What will you eat today?", sub: "Search a dish or pick one below" },
];

const BY_TIME: Record<DayPart, { captions: Caption[]; title: string; picks: string[] }> = {
  morning: {
    captions: [
      { title: "Good morning, Bemetara", sub: "Start with a hot breakfast" },
      { title: "Breakfast time", sub: "Dosa, samosa and more" },
      { title: "Early and hungry", sub: "See which kitchens are open" },
    ],
    title: "Good for breakfast",
    picks: ["south", "snacks", "thali", "momos"],
  },
  lunch: {
    captions: [
      { title: "It is lunch time", sub: "Thali, biryani or something new" },
      { title: "Lunch, sorted", sub: "Hot food at your door" },
      { title: "Had your lunch yet?", sub: "Your lunch is one order away" },
    ],
    title: "Good for lunch",
    picks: ["thali", "biryani", "south", "chinese"],
  },
  evening: {
    captions: [
      { title: "Chai needs a friend", sub: "Snacks for the evening" },
      { title: "Evening hunger?", sub: "Momos, samosa and more" },
      { title: "Small hunger, big taste", sub: "An evening bite is waiting" },
    ],
    title: "Evening bites",
    picks: ["snacks", "momos", "burgers", "pizza"],
  },
  night: {
    captions: [
      { title: "Dinner at home tonight", sub: "Eat in, without the cooking" },
      { title: "Long day? Eat well", sub: "Let a kitchen near you cook" },
      { title: "What is for dinner?", sub: "Pick your dinner below" },
    ],
    title: "Good for dinner",
    picks: ["biryani", "thali", "chinese", "desserts"],
  },
};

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
export function buildHomeTheme(now: Date, random: () => number = Math.random): HomeTheme {
  const { weekday, hour } = indiaTime(now);
  const part = BY_TIME[dayPart(hour)];
  return {
    festival: null,
    captions: shuffled([...part.captions, ...ANY_TIME], random),
    picksTitle: part.title,
    picks: part.picks,
    adTag: `Your ${weekday}`,
  };
}

/** The same page on a festival: its greeting comes first, and names the day over each ad. */
export function dressForFestival(theme: HomeTheme, festival: PublicFestival): HomeTheme {
  const { title, subtitle } = festival.greeting;
  return { ...theme, festival, captions: [{ title, sub: subtitle }, ...theme.captions], adTag: title };
}
