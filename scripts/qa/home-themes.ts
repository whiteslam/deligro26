/**
 * QA — the home page's Everyday and New Year themes.
 *
 * Which theme shows is a question of India's date and two admin switches, and both
 * are easy to get subtly wrong: the server runs in UTC, and a theme that ignores its
 * switch can't be taken down on the day it matters. The ads moved into the theme too,
 * so this also holds that they show once, not twice, and are counted honestly.
 *
 * Offline: no Supabase, no network, no server.
 *
 * Usage: npm run test:home-themes
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  activeThemeId,
  buildHomeTheme,
  dayPart,
  festivalGreeting,
  festivalOn,
} from "../../src/lib/themes/home-theme";
import { HOME_THEME_BAR } from "../../src/lib/theme-colors";
import { BANNER_STYLES, drawnStyle, toBannerStyle } from "../../src/lib/banner-styles";
import { HOME_CATEGORIES } from "../../src/lib/taxonomy";

const src = (p: string) => readFileSync(join(__dirname, "..", "..", p), "utf8").split("\r\n").join("\n");
let passed = 0;
let failed = 0;
function check(name: string, ok: boolean, detail: unknown = ""): void {
  if (ok) passed++;
  else failed++;
  console.log(`  ${ok ? "✓" : "✗"} ${name}${ok || detail === "" ? "" : ` — ${String(detail)}`}`);
}
const ist = (s: string) => new Date(`${s}+05:30`);
const both = { festival: true, everyday: true };

console.log("\n═══ dates, in India's time ═══");
check("29 Dec 23:59 is a normal day", festivalOn(ist("2026-12-29T23:59:59")) === null);
check("30 Dec 00:00 starts New Year (still 29 Dec in UTC)", festivalOn(ist("2026-12-30T00:00:00")) === "newyear");
check("1 Jan 23:59 is still New Year", festivalOn(ist("2027-01-01T23:59:59")) === "newyear");
check("2 Jan 00:00 ends it (still 1 Jan in UTC)", festivalOn(ist("2027-01-02T00:00:00")) === null);
check("it comes back every year", festivalOn(ist("2030-12-31T12:00:00")) === "newyear");
check("30 November is not New Year", festivalOn(ist("2026-11-30T12:00:00")) === null);

console.log("\n═══ the two switches ═══");
const nye = ist("2026-12-31T20:00:00");
const plain = ist("2027-02-10T13:00:00");
check("both on, festival date: New Year", activeThemeId(nye, both) === "newyear");
check("both on, normal day: Everyday", activeThemeId(plain, both) === "everyday");
check("festivals off, festival date: Everyday", activeThemeId(nye, { festival: false, everyday: true }) === "everyday");
check("everyday off, festival date: New Year", activeThemeId(nye, { festival: true, everyday: false }) === "newyear");
check("everyday off, normal day: the plain page", activeThemeId(plain, { festival: true, everyday: false }) === null);
check("both off: always the plain page", [nye, plain].every((d) => activeThemeId(d, { festival: false, everyday: false }) === null));
check("the wish follows the festival switch", festivalGreeting(nye, true) === "Happy New Year 2027" && festivalGreeting(nye, false) === null);
check("on 1 January it names the same year", festivalGreeting(ist("2027-01-01T09:00:00"), true) === "Happy New Year 2027");
check("no wish on a normal day", festivalGreeting(plain, true) === null);

console.log("\n═══ captions ═══");
check("times of day", [6, 12, 17, 21, 2].map(dayPart).join() === "morning,lunch,evening,night,night");
const firsts = new Set(Array.from({ length: 300 }, () => buildHomeTheme("everyday", plain).captions[0].title));
check("the first caption changes from visit to visit", firsts.size >= 8, firsts.size);
const lunch = buildHomeTheme("everyday", plain).captions.map((c) => c.title);
check("lunch captions at lunch, none from other times", lunch.includes("Lunch, sorted") && !lunch.includes("Dinner at home tonight"));
check("no caption twice in one list", new Set(lunch).size === lunch.length);
const dec = buildHomeTheme("newyear", nye).captions.map((c) => c.title);
const jan = buildHomeTheme("newyear", ist("2027-01-01T09:00:00")).captions.map((c) => c.title);
check("Goodbye 2026 before midnight only", dec.includes("Goodbye 2026") && !jan.some((t) => t.startsWith("Goodbye")));
check("First meal of the year on 1 January only", jan.includes("First meal of the year") && !dec.includes("First meal of the year"));
const hours = [6, 12, 17, 21].map((h) => ist(`2027-02-10T${String(h).padStart(2, "0")}:00:00`));
const themes = [...hours.map((d) => buildHomeTheme("everyday", d)), buildHomeTheme("newyear", nye), buildHomeTheme("newyear", ist("2027-01-01T09:00:00"))];
const all = themes.flatMap((t) => t.captions);
check("captions fit two lines and one or two under them", all.every((c) => c.title.length <= 24 && c.sub.length <= 36), all.filter((c) => c.title.length > 24 || c.sub.length > 36).map((c) => c.title).join(" | "));
check("no caption promises a price, an offer or a time", all.every((c) => !/₹|%|\boff\b|\bfree\b|\bmin(ute)?s?\b/i.test(`${c.title} ${c.sub}`)));
check("every food pick is a real home category", themes.every((t) => t.picks.every((p) => HOME_CATEGORIES.some((c) => c.id === p))));

console.log("\n═══ ads ═══");
const view = src("src/components/home/home-view.tsx");
const carousel = src("src/components/home/promo-banner-carousel.tsx");
check("the hero gets every ad the page loaded", view.includes("<ThemedHero theme={theme} banners={banners} />"));
check("the lower carousel shows only without a theme", view.includes("banners.length && !theme ? ("));
check("each ad carries the day's name", buildHomeTheme("newyear", nye).adTag === "New Year 2027" && buildHomeTheme("everyday", plain).adTag === "Your Wednesday" && src("src/components/home/themed-hero.tsx").includes("adTag={theme.adTag}"));
const ad = src("src/components/home/themed-ad.tsx");
check("a paid ad still says Sponsored inside a theme", /theme-ad-sponsor">\s*\{"Sponsored"\}/.test(ad));
check("the caption slide is never counted as an ad", carousel.includes("const b = banners[i - offset];") && carousel.includes("if (!b ||"));

console.log("\n═══ ad styles ═══");
const sql0210 = src("supabase/migrations/0210_banner_style.sql");
const inSql = (/check \(style in \(([^)]+)\)/.exec(sql0210)?.[1].match(/\w+/g) ?? []).sort().join();
check("the database allows exactly the styles the app draws", inSql === BANNER_STYLES.map((s) => s.id).sort().join(), inSql);
check("an unknown or missing style is the default", [undefined, null, "", "neon"].every((s) => toBannerStyle(s) === "blend") && toBannerStyle("arch") === "arch");
check("a photo style without a photo melts in", (["plate", "arch", "full"] as const).every((s) => drawnStyle(s, false) === "blend" && drawnStyle(s, true) === s));
check("the word styles work without a photo", (["offer", "ticket", "announce"] as const).every((s) => drawnStyle(s, false) === s));
const access = src("src/lib/data-access/banners.ts");
check("no banner read asks for the style outside the fallback", !/\.select\(SELECT\)/.test(access) && (access.match(/withStyleColumn\(\(columns\)/g) ?? []).length === 3);
check("a chosen style is never dropped silently", access.includes("if (style !== DEFAULT_BANNER_STYLE) throw new BannerStyleNotMigratedError()"));

console.log("\n═══ wiring and colours ═══");
const page = src("src/app/(customer)/page.tsx");
check("Home reads both switches", page.includes('customerFeatureOn("customer.festival_themes")') && page.includes('customerFeatureOn("customer.everyday_theme")'));
check("previewing a theme early is for admins", /isHomeThemeId\(preview\) && [^\n]*role === "admin"/.test(page));
const css = src("src/app/globals.css");
const block = (sel: string) => (css.split(`${sel} {`)[1] ?? css.split(`${sel},`)[1])?.split("}")[0] ?? "";
const val = (b: string, name: string) => new RegExp(`${name}:\\s*(#[0-9a-f]{6})`).exec(b)?.[1];
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
for (const id of ["everyday", "newyear"] as const) {
  const light = block(`\n.app-shell:has([data-home-theme="${id}"])`);
  const dark = block(`[data-theme="dark"] .app-shell:has([data-home-theme="${id}"])`);
  for (const [mode, b] of [["light", light], ["dark", dark]] as const) {
    const get = (n: string) => val(b, n) ?? val(light, n) ?? "";
    check(`${id}, ${mode}: the phone's status strip matches the header`, get("--theme-top") === HOME_THEME_BAR[id][mode], get("--theme-top"));
    const worst = Math.min(ratio(get("--theme-ink"), get("--theme-top")), ratio(get("--theme-ink"), get("--theme-end")));
    check(`${id}, ${mode}: the ad button is readable`, ratio(get("--theme-cta"), get("--theme-cta-ink")) >= 4.5);
    check(`${id}, ${mode}: the day's name is readable`, ratio(get("--theme-order-mark"), get("--theme-top")) >= 4.5, ratio(get("--theme-order-mark"), get("--theme-top")).toFixed(2));
    check(`${id}, ${mode}: text is readable on the whole stage (${worst.toFixed(1)}:1)`, worst >= 4.5);
  }
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
