/**
 * QA — phone orders from the Manager app (`/api/manager/phone-orders*`).
 *
 *   npm run test:manager-phone-orders
 *
 * Runs the desk's own functions against a small in-memory PostgREST: the order
 * lands on the account that holds the number, the server prices it, a resend never
 * makes a second one, and a shop outside the manager's zones is not there. Then the
 * body parser, and that both doors (website and app) pass the manager's zones.
 */
import http from "node:http";
import Module from "node:module";
import { readFileSync } from "node:fs";
import { parsePhoneOrderBody } from "../../src/lib/ops/phone-order-contract";

// The desk reads the catalogue through the request's cookies; there is no request here.
const mod = Module as unknown as { _load: (id: string, ...rest: unknown[]) => unknown };
const load = mod._load;
mod._load = function (id: string, ...rest: unknown[]) {
  if (id === "next/headers") return { cookies: async () => ({ getAll: () => [], set() {} }), headers: async () => new Headers() };
  return load.call(this, id, ...rest);
};

let passed = 0;
let failed = 0;
function check(name: string, ok: boolean, detail?: unknown) {
  if (ok) passed += 1;
  else failed += 1;
  console.log(`  ${ok ? "ok  " : "FAIL"} ${name}`, ok || detail === undefined ? "" : JSON.stringify(detail));
}

type Row = Record<string, unknown>;
const u = (n: number) => `7a7a7a7a-1111-4111-8111-${String(n).padStart(12, "0")}`;
const [Z1, Z2, S1, S2, M, NEHA, NEWBIE] = [1, 2, 3, 4, 5, 6, 7].map(u);
const KEY = u(90);
const PHONE = "+919876543210";
/** In Bemetara, and in Raipur, 60 km away. */
const DOOR = { lat: 21.7152, lng: 81.5339 };
const RAIPUR = { lat: 21.2514, lng: 81.6296 };

const dish = (id: string, name: string, extra: Row = {}): Row => ({
  id, external_id: null, name, price: 120, discount_price: null, veg: true, available: true, category: "Thali", stock_qty: null,
  available_days: null, available_from: null, available_to: null, restaurant_id: S1, approval_status: "approved",
  pending_price: null, hidden_by_ops: false, menu_item_variants: [], menu_item_addon_groups: [], ...extra,
});
const dishes = [
  dish("d1", "Paneer Thali", { discount_price: 100 }),
  dish("d2", "Pizza", { menu_item_variants: [{ available: true }] }),
  dish("d3", "Lassi", { stock_qty: 0 }),
];
const shop = (id: string, slug: string, zone: string): Row => ({
  id, slug, name: slug, zone_id: zone, is_open: true, approved: true, menu_items: slug === "spice-hub" ? dishes : [],
});
const tables: Record<string, Row[]> = {
  restaurants: [shop(S1, "spice-hub", Z1), shop(S2, "far-away", Z2)],
  menu_items: dishes,
  menu_item_variants: [{ menu_item_id: "d2", available: true }],
  profiles: [{ id: NEHA, full_name: "Neha", phone: PHONE, role: "customer" }],
  platform_settings: [{ id: true, delivery_fee: 30, tax_rate: 0.05, free_delivery_threshold: 0, min_order: 150, delivery_radius_km: 8, accepting_orders: true, tax_after_discount: true }],
  orders: [],
  order_items: [],
};
let shopStatus = "open";
let itemsFail = false;
let accounts = 0;

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://x");
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => {
    const send = (code: number, body: unknown) => {
      res.writeHead(code, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    };
    const body = raw ? (JSON.parse(raw) as Row | Row[]) : {};
    const one = (req.headers.accept ?? "").includes("vnd.pgrst.object");

    if (url.pathname === "/auth/v1/admin/users" && req.method === "POST") {
      accounts += 1;
      const b = body as Row;
      const phone = String(b.phone).startsWith("+") ? b.phone : `+${String(b.phone)}`;
      tables.profiles.push({ id: NEWBIE, full_name: null, phone, role: "customer" });
      return send(200, { id: NEWBIE, email: b.email, phone: b.phone });
    }
    if (url.pathname.startsWith("/auth/v1/admin/users/")) {
      const id = url.pathname.split("/").pop();
      return send(200, { id, email: "neha@example.test" });
    }
    const table = url.pathname.replace("/rest/v1/", "");
    if (table === "rpc/restaurant_status_now") return send(200, shopStatus);
    if (table === "rpc/recompute_order_total") {
      const order = tables.orders.find((o) => o.id === (body as Row).oid)!;
      const items = tables.order_items.filter((i) => i.order_id === order.id);
      order.total = items.reduce((s, i) => s + Number(i.price) * Number(i.qty), 0) + Number(order.delivery_fee) + Number(order.tax_amount);
      return send(200, order.total);
    }
    if (table.startsWith("rpc/")) return send(200, null);

    const hit = (r: Row) =>
      [...url.searchParams].every(([k, v]) => {
        if (["select", "order", "limit", "offset", "or", "columns"].includes(k) || k.includes(".")) return true;
        const [op, ...arg] = v.split(".");
        const want = arg.join(".");
        if (op === "eq") return String(r[k]) === want;
        if (op === "gt") return Number(r[k]) > Number(want);
        if (op === "in") return want.slice(1, -1).split(",").map((x) => x.replace(/"/g, "")).includes(String(r[k]));
        return true;
      });
    const rows = (tables[table] ??= []);
    if (req.method === "POST") {
      if (table === "order_items" && itemsFail) return send(500, { code: "XX000", message: "down" });
      const added: Row[] = [];
      for (const r of Array.isArray(body) ? body : [body]) {
        if (table === "orders" && r.idempotency_key && rows.some((o) => o.customer_id === r.customer_id && o.idempotency_key === r.idempotency_key)) {
          return send(409, { code: "23505", message: "duplicate key value" });
        }
        const row = { id: u(100 + rows.length), ...r };
        rows.push(row);
        added.push(row);
      }
      return send(201, one ? added[0] : added);
    }
    if (req.method === "DELETE") {
      tables[table] = rows.filter((r) => !hit(r));
      return send(200, []);
    }
    if (req.method === "PATCH") {
      for (const r of rows.filter(hit)) Object.assign(r, body);
      return send(200, []);
    }
    const found = rows.filter(hit);
    if (one) return found.length ? send(200, found[0]) : send(406, { code: "PGRST116", details: "The result contains 0 rows", message: "no rows" });
    return send(200, found);
  });
});

async function main() {
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  const { port } = server.address() as { port: number };
  process.env.NEXT_PUBLIC_SUPABASE_URL = `http://127.0.0.1:${port}`;
  process.env.SUPABASE_SERVICE_ROLE_KEY = "x".repeat(40);
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "y".repeat(40);
  const desk = await import("../../src/lib/data-access/manager-phone-orders");

  const mine = { all: false as const, zoneIds: [Z1] };
  const none = { all: false as const, zoneIds: [] };
  const actor = { id: M, role: "manager" } as Parameters<typeof desk.placePhoneOrder>[0];
  const input = (extra: Partial<Parameters<typeof desk.placePhoneOrder>[2]> = {}) => ({
    phone: "98765 43210", restaurantSlug: "spice-hub", lines: [{ itemId: "d1", qty: 2 }],
    address: { label: "Phone order", line: "12 Main Road", ...DOOR }, clientActionId: KEY, ...extra,
  });
  const refusal = async (p: Promise<unknown>) => p.then(() => "placed", (e) => desk.phoneOrderErrorCode(e) ?? `threw ${String((e as Error).message ?? e)}`);

  console.log("\n── zones ──");
  check("the shop list is the manager's zones", (await desk.listOrderableShops(mine)).map((s) => s.slug).join() === "spice-hub");
  check("no zones, no shops", (await desk.listOrderableShops(none)).length === 0);
  check("an admin sees every shop", (await desk.listOrderableShops({ all: true })).length === 2);
  check("another zone's menu is not found", (await desk.getShopMenu(mine, "far-away")) === null);
  check("another zone's shop can't be ordered from", (await refusal(desk.placePhoneOrder(actor, mine, input({ restaurantSlug: "far-away" })))) === "restaurant_not_found");
  check("a rider or customer can't place one", (await refusal(desk.placePhoneOrder({ ...actor, role: "customer" } as typeof actor, mine, input()))).startsWith("threw unauthorized"));

  console.log("\n── the menu says what can't be ordered ──");
  const menu = await desk.getShopMenu(mine, "spice-hub");
  const why = Object.fromEntries((menu?.items ?? []).map((i) => [i.id, i.refusal]));
  check("a plain dish is fine, sizes and sold out are marked", why.d1 === null && why.d2 === "needs_options" && why.d3 === "out_of_stock", why);
  check("the discount price is the one shown", menu?.items.find((i) => i.id === "d1")?.price === 100);
  shopStatus = "closed";
  check("outside its hours the shop is closed", (await desk.getShopMenu(mine, "spice-hub"))?.open === false);
  check("...and refused", (await refusal(desk.placePhoneOrder(actor, mine, input()))) === "restaurant_closed");
  shopStatus = "open";

  console.log("\n── the order ──");
  const first = await desk.placePhoneOrder(actor, mine, input());
  const row = tables.orders[0];
  check("it is on the account that holds the number", row.customer_id === NEHA && !first.customerCreated);
  check("it names the manager, the channel and cash", row.placed_by === M && row.channel === "phone" && row.payment_method === "cod" && row.status === "placed");
  check("the server priced it", first.total === row.total && Number(row.total) >= 200, { first: first.total, row: row.total });
  const kept = row.address as { lat?: number; lng?: number; line?: string };
  check("the pin is kept for the rider", kept.lat === DOOR.lat && kept.lng === DOOR.lng && kept.line === "12 Main Road", kept);
  shopStatus = "closed";
  const again = await desk.placePhoneOrder(actor, mine, input());
  shopStatus = "open";
  check("a resend answers with the same order, even after the shop closed", again.orderId === first.orderId && again.total === first.total && tables.orders.length === 1);
  const second = await desk.placePhoneOrder(actor, mine, input({ clientActionId: u(91) }));
  check("a new submit is a new order", second.orderId !== first.orderId && tables.orders.length === 2);

  const [a, b] = await Promise.allSettled([
    desk.placePhoneOrder(actor, mine, input({ clientActionId: u(92) })),
    desk.placePhoneOrder(actor, mine, input({ clientActionId: u(92) })),
  ]);
  const answers = [a, b].map((r) => (r.status === "fulfilled" ? r.value.orderId : desk.phoneOrderErrorCode(r.reason)));
  check("two sends at once make one order", tables.orders.length === 3 && answers.every((x) => x === tables.orders[2].id || x === "order_in_progress"), answers);

  itemsFail = true;
  const broke = await refusal(desk.placePhoneOrder(actor, mine, input({ clientActionId: u(93) })));
  itemsFail = false;
  check("an order whose dishes didn't save is taken back", broke.startsWith("threw") && tables.orders.length === 3, broke);
  check("...so its retry places it", (await refusal(desk.placePhoneOrder(actor, mine, input({ clientActionId: u(93) })))) === "placed" && tables.orders.length === 4);

  const fresh = await desk.placePhoneOrder(actor, mine, input({ phone: "9000000001", customerName: "Ravi", clientActionId: u(94) }));
  check("a new number gets one account, and the order is on it", fresh.customerCreated && accounts === 1 && tables.orders[4].customer_id === NEWBIE);
  check("a bad number is refused before any account", (await refusal(desk.placePhoneOrder(actor, mine, input({ phone: "12345", clientActionId: u(95) })))) === "invalid_phone" && accounts === 1);
  check("a dish with sizes is refused", (await refusal(desk.placePhoneOrder(actor, mine, input({ lines: [{ itemId: "d2", qty: 1 }], clientActionId: u(96) })))) === "needs_options");

  console.log("\n── the app's own rules (rule book, 2026-12-23) ──");
  const before = tables.orders.length;
  const at = (p: { lat: number; lng: number }) => input({ address: { label: "Phone order", line: "12 Main Road", ...p }, clientActionId: u(97) });
  check("an address outside the delivery area is refused", (await refusal(desk.placePhoneOrder(actor, mine, at(RAIPUR)))) === "outside_area");
  check("a pin that is nowhere is refused", (await refusal(desk.placePhoneOrder(actor, mine, at({ lat: NaN, lng: NaN })))) === "address_unpinned");
  const small = await desk.placePhoneOrder(actor, mine, input({ lines: [{ itemId: "d1", qty: 1 }], clientActionId: u(98) })).catch((e: unknown) => e);
  check("below the minimum order is refused, with how much to add", desk.phoneOrderErrorCode(small) === "below_minimum" && (desk.phoneOrderErrorDetail(small) ?? "").includes("₹50"), desk.phoneOrderErrorDetail(small));
  check("...and none of them left an order", tables.orders.length === before);
  server.close();

  console.log("\n── the request body ──");
  const good = { phone: "9876543210", shop: "spice-hub", lines: [{ itemId: "d1", qty: 2 }], address: "12 Main Road", pin: DOOR, clientActionId: KEY };
  const parsed = parsePhoneOrderBody({ ...good, total: 1, placedBy: "x" });
  check("a good body parses, and an amount in it is ignored", parsed.ok && !JSON.stringify(parsed.input).includes("total") && !JSON.stringify(parsed.input).includes("placedBy"));
  const bad = (patch: Row) => {
    const r = parsePhoneOrderBody({ ...good, ...patch });
    return r.ok ? "ok" : r.field;
  };
  check("the pin goes to the desk", parsed.ok && parsed.input.address.lat === DOOR.lat && parsed.input.address.lng === DOOR.lng);
  check("no pin, or one that is not a place, is named", [undefined, null, {}, { lat: "21", lng: 81 }, { lat: 91, lng: 81 }, { lat: 21, lng: 181 }].every((pin) => bad({ pin }) === "pin"));
  check("a missing body is refused", !parsePhoneOrderBody(null).ok);
  check("each bad field is named",
    bad({ phone: 98 }) === "phone" && bad({ shop: "" }) === "shop" && bad({ address: " " }) === "address" &&
    bad({ lines: [] }) === "lines" && bad({ lines: [{ itemId: "d1", qty: 1.5 }] }) === "lines" && bad({ lines: [{ itemId: "d1", qty: 51 }] }) === "lines" &&
    bad({ lines: [null] }) === "lines" && bad({ clientActionId: "1" }) === "clientActionId" && bad({ note: 5 }) === "note" && bad({ customerName: "x".repeat(81) }) === "customerName");

  console.log("\n── both doors ──");
  const action = readFileSync("src/app/manager/new-order/actions.ts", "utf8");
  const page = readFileSync("src/app/manager/new-order/page.tsx", "utf8");
  check("the website passes the manager's zones", (action.match(/staffScopeFor\(profile\)/g) ?? []).length === 2 && page.includes("staffScopeFor(profile).then(listOrderableShops)"));
  const lookup = readFileSync("src/app/api/manager/phone-orders/lookup/route.ts", "utf8");
  check("the app's lookup is a POST, audited, 30 a minute at most",
    !lookup.includes("function GET") && lookup.includes("lookupCaller(phone, ctx.profile.id)") && lookup.includes('"phone-order-lookup", 30)'));

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
