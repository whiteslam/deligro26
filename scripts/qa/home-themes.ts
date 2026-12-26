/**
 * QA — the home page's Everyday theme, and the same page on a festival.
 *
 * Everyday has a switch; a festival comes from Developer → Festival themes. This holds
 * that the two meet as one page: the festival brings its colours, greeting and town, the
 * ads stay in the scene in either, show once and not twice, and are counted honestly.
 * The festival's own rules (dates, colours, saving) are npm run test:festival.
 *
 * Offline: no Supabase, no network, no server.
 *
 * Usage: npm run test:home-themes
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { buildHomeTheme, dayPart, dressForFestival } from "../../src/lib/themes/home-theme";
import { TOWN_GLOW_KEYS, TOWN_KEYS, townPictures } from "../../src/lib/themes/festival-town";
import { FESTIVALS, CUSTOM_START, type PublicFestival } from "../../src/lib/festival/catalog";
import { paletteVars } from "../../src/lib/festival/look";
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
const plain = ist("2027-02-10T13:00:00");
const newYear: PublicFestival = { ...FESTIVALS.find((f) => f.key === "new-year")!, id: "x", startsAt: "", endsAt: "" };

console.log("\n═══ captions ═══");
check("times of day", [6, 12, 17, 21, 2].map(dayPart).join() === "morning,lunch,evening,night,night");
const firsts = new Set(Array.from({ length: 300 }, () => buildHomeTheme(plain).captions[0].title));
check("the first caption changes from visit to visit", firsts.size >= 8, firsts.size);
const lunch = buildHomeTheme(plain).captions.map((c) => c.title);
check("lunch captions at lunch, none from other times", lunch.includes("Lunch, sorted") && !lunch.includes("Dinner at home tonight"));
check("no caption twice in one list", new Set(lunch).size === lunch.length);
const hours = [6, 12, 17, 21].map((h) => ist(`2027-02-10T${String(h).padStart(2, "0")}:00:00`));
const themes = [...hours.map((d) => buildHomeTheme(d))];
const all = themes.flatMap((t) => t.captions);
check("captions fit two lines and one or two under them", all.every((c) => c.title.length <= 24 && c.sub.length <= 36), all.filter((c) => c.title.length > 24 || c.sub.length > 36).map((c) => c.title).join(" | "));
check("no caption promises a price, an offer or a time", all.every((c) => !/₹|%|\boff\b|\bfree\b|\bmin(ute)?s?\b/i.test(`${c.title} ${c.sub}`)));
check("every food pick is a real home category", themes.every((t) => t.picks.every((p) => HOME_CATEGORIES.some((c) => c.id === p))));

check("English only", !/bhookh|khaoge|khana|nashta|shaam|raat|kijiye|mubarak/i.test(JSON.stringify(all)));

console.log("\n═══ on a festival ═══");
const ordinary = buildHomeTheme(plain);
const fest = dressForFestival(ordinary, newYear);
check("its greeting is the first caption, the day's own follow", fest.captions[0].title === "Happy New Year" && fest.captions.length === ordinary.captions.length + 1);
check("it names the day over each ad, and keeps the food row", fest.adTag === "Happy New Year" && fest.picks === ordinary.picks);
check("an ordinary day has no festival", ordinary.festival === null && ordinary.adTag === "Your Wednesday");
const TOWN = "apps/customer/third_party/deligro_motion/assets/town";
const pictures = [...TOWN_KEYS, "custom"].flatMap((k) => Object.values(townPictures(k)).filter((v): v is string => v !== null));
check("every festival's town is the app's own picture", pictures.every((f) => existsSync(`public${f}`) && readFileSync(`public${f}`).equals(readFileSync(`${TOWN}/${f.split("/").pop()}`))));
check("no picture is left over", readdirSync("public/festival").length === pictures.length);
check("every ready festival has a town", FESTIVALS.every((f) => TOWN_KEYS.includes(f.key)), FESTIVALS.filter((f) => !TOWN_KEYS.includes(f.key)).map((f) => f.key).join());
check("one with lights in the app has them here", TOWN_KEYS.every((k) => (readFileSync(`${TOWN}/${k}_glow.webp`).length > 2500) === TOWN_GLOW_KEYS.includes(k)));
check("an unknown key gets the plain town", townPictures("custom-1").town === "/festival/custom.webp" && townPictures("custom-1").glow === null);

console.log("\n═══ ads ═══");
const view = src("src/components/home/home-view.tsx");
const carousel = src("src/components/home/promo-banner-carousel.tsx");
check("the hero gets every ad the page loaded", view.includes("<ThemedHero theme={theme} banners={banners} />"));
check("the lower carousel shows only without a theme", view.includes("banners.length && !theme ? ("));
check("the greeting strip shows only without a theme: the hero says it", view.includes("{festival && !theme ? <HomeGreeting"));
check("each ad carries the day's name", src("src/components/home/themed-hero.tsx").includes("adTag={theme.adTag}"));
const ad = src("src/components/home/themed-ad.tsx");
check("a paid ad still says Sponsored inside a theme", /theme-ad-sponsor">\s*\{"Sponsored"\}/.test(ad));
check("the caption slide is never counted as an ad", carousel.includes("const b = banners[i - offset];") && carousel.includes("if (!b ||"));

console.log("\n═══ ad styles ═══");
const sql0219 = src("supabase/migrations/0219_banner_style.sql");
const inSql = (/check \(style in \(([^)]+)\)/.exec(sql0219)?.[1].match(/\w+/g) ?? []).sort().join();
check("the database allows exactly the styles the app draws", inSql === BANNER_STYLES.map((s) => s.id).sort().join(), inSql);
check("an unknown or missing style is the default", [undefined, null, "", "neon"].every((s) => toBannerStyle(s) === "blend") && toBannerStyle("arch") === "arch");
check("a photo style without a photo melts in", (["plate", "arch", "full"] as const).every((s) => drawnStyle(s, false) === "blend" && drawnStyle(s, true) === s));
check("the word styles work without a photo", (["offer", "ticket", "announce"] as const).every((s) => drawnStyle(s, false) === s));
const access = src("src/lib/data-access/banners.ts");
check("no banner read asks for the style outside the fallback", !/\.select\(SELECT\)/.test(access) && (access.match(/withStyleColumn\(\(columns\)/g) ?? []).length === 3);
check("a chosen style is never dropped silently", access.includes("if (style !== DEFAULT_BANNER_STYLE) throw new BannerStyleNotMigratedError()"));

console.log("\n═══ wiring and colours ═══");
const page = src("src/app/(customer)/page.tsx");
check("Home follows its switch", page.includes('customerFeatureOn("customer.everyday_theme")') && page.includes("theme={everydayOn ? buildHomeTheme("));
check("the look goes when the festival's last second passes", view.includes("useFestivalOver(festival?.endsAt ?? null)") && view.includes("!festivalOver"));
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
const light = block(`\n.app-shell:has([data-home-theme="everyday"])`);
const dark = block(`[data-theme="dark"] .app-shell:has([data-home-theme="everyday"])`);
for (const [mode, b] of [["light", light], ["dark", dark]] as const) {
  const get = (n: string) => val(b, n) ?? val(light, n) ?? "";
  check(`${mode}: the phone's status strip matches the header`, get("--theme-top") === HOME_THEME_BAR[mode], get("--theme-top"));
  const worst = Math.min(ratio(get("--theme-ink"), get("--theme-top")), ratio(get("--theme-ink"), get("--theme-end")));
  check(`${mode}: the ad button is readable`, ratio(get("--theme-cta"), get("--theme-cta-ink")) >= 4.5);
  check(`${mode}: the day's name is readable`, ratio(get("--theme-order-mark"), get("--theme-top")) >= 4.5, ratio(get("--theme-order-mark"), get("--theme-top")).toFixed(2));
  check(`${mode}: text is readable on the whole stage (${worst.toFixed(1)}:1)`, worst >= 4.5);
}
const palettes = [...FESTIVALS, CUSTOM_START].flatMap((f) => [f.light, f.dark]);
check("on every festival, marks and buttons are readable on the stage", palettes.every((p) => {
  const mark = paletteVars(p)["--fest-mark"];
  return ratio(mark, p.bannerFrom) >= 4.5 && ratio(mark, p.bannerTo) >= 4.5;
}));
check("New Year's marks are gold", paletteVars(newYear.light)["--fest-mark"] === "#ffd56b");

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
