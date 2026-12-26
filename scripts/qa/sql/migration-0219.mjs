// Proves migration 0219 on the real migration chain: a banner's style defaults to
// 'blend', only the listed styles are accepted, anon can read it on a live banner and
// cannot write it, and applying it twice is harmless.
//
// Needs: npm i --no-save @electric-sql/pglite@0.2.17     Usage: node scripts/qa/sql/migration-0219.mjs
import { readFileSync } from "node:fs";
import { freshChain } from "./chain-lib.mjs";

let fails = 0;
const ok = (c, m, extra = "") => {
  if (!c) fails++;
  console.log(`${c ? "ok  " : "FAIL"} ${m}${!c && extra ? " — " + extra : ""}`);
};

const { db, err } = await freshChain();
if (err) {
  console.log(`FAIL the migration chain does not apply: ${err}`);
  process.exit(1);
}
const run = async (sql) => {
  try {
    return { ok: true, rows: (await db.query(sql)).rows };
  } catch (e) {
    return { ok: false, msg: String(e.message) };
  }
};

const made = await run(
  `insert into public.banners (name, headline, status, starts_at) values ('Style test', 'Style test', 'active', now() - interval '1 day') returning id, style`
);
ok(made.ok && made.rows[0].style === "blend", "a banner saved without a style is 'blend'", made.msg);
const id = made.rows?.[0]?.id;
for (const s of ["blend", "plate", "arch", "offer", "ticket", "full", "announce"]) {
  const r = await run(`update public.banners set style = '${s}' where id = '${id}'`);
  ok(r.ok, `'${s}' is accepted`, r.msg);
}
ok(!(await run(`update public.banners set style = 'neon' where id = '${id}'`)).ok, "an unknown style is refused");

await db.exec(`set role anon;`);
const seen = await run(`select style from public.banners where id = '${id}'`);
const wrote = await run(`update public.banners set style = 'plate' where id = '${id}' returning id`);
await db.exec(`reset role;`);
ok(seen.ok && seen.rows[0]?.style === "announce", "anon reads the style of a live banner", seen.msg);
ok(!wrote.ok || wrote.rows.length === 0, "anon cannot change it");

try {
  await db.exec(readFileSync(new URL("../../../supabase/migrations/0219_banner_style.sql", import.meta.url), "utf8"));
  ok((await run(`select style from public.banners where id = '${id}'`)).rows[0].style === "announce", "applying it again changes nothing");
} catch (e) {
  ok(false, "applying it again works", e.message);
}
console.log(fails ? `${fails} failed` : "all passed");
process.exit(fails ? 1 : 0);
