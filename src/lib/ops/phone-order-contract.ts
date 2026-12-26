import type { PhoneOrderInput } from "@/lib/data-access/manager-phone-orders";
import { isUuid } from "@/lib/auth/manager-scope";

/**
 * The Manager app's phone-order body → the desk's input, or the field at fault.
 * Shape only: whether the shop is open, the dish on sale or the number real is
 * `placePhoneOrder`'s to decide. Any amount in the body is ignored.
 */
export function parsePhoneOrderBody(
  body: Record<string, unknown> | null
): { ok: true; input: PhoneOrderInput & { clientActionId: string } } | { ok: false; field: string } {
  const text = (key: string, max: number) => {
    const v = body?.[key];
    return typeof v === "string" && v.trim() && v.length <= max ? v.trim() : null;
  };
  const optional = (key: string, max: number) => {
    const v = body?.[key];
    return v === undefined || v === null || (typeof v === "string" && v.length <= max);
  };

  const phone = text("phone", 30);
  if (!phone) return { ok: false, field: "phone" };
  const shop = text("shop", 120);
  if (!shop) return { ok: false, field: "shop" };
  const address = text("address", 500);
  if (!address) return { ok: false, field: "address" };
  // Inside the delivery area or not is the desk's to say; this is only "is it a place".
  const { lat, lng } = (body?.pin ?? {}) as { lat?: unknown; lng?: unknown };
  if (typeof lat !== "number" || typeof lng !== "number" || !(Math.abs(lat) <= 90) || !(Math.abs(lng) <= 180)) {
    return { ok: false, field: "pin" };
  }
  if (!optional("customerName", 80)) return { ok: false, field: "customerName" };
  // Longer than the desk's own 300 so that limit answers in its own words.
  if (!optional("note", 1000)) return { ok: false, field: "note" };
  const clientActionId = body?.clientActionId;
  if (!isUuid(clientActionId)) return { ok: false, field: "clientActionId" };

  const raw = body?.lines;
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 100) return { ok: false, field: "lines" };
  const lines: PhoneOrderInput["lines"] = [];
  for (const l of raw as unknown[]) {
    const { itemId, qty } = (l ?? {}) as { itemId?: unknown; qty?: unknown };
    if (typeof itemId !== "string" || !itemId || itemId.length > 120) return { ok: false, field: "lines" };
    if (typeof qty !== "number" || !Number.isInteger(qty) || qty < 1 || qty > 50) return { ok: false, field: "lines" };
    lines.push({ itemId, qty });
  }

  return {
    ok: true,
    input: {
      phone,
      restaurantSlug: shop,
      lines,
      address: { label: "Phone order", line: address, lat, lng },
      customerName: text("customerName", 80) ?? undefined,
      note: text("note", 1000) ?? undefined,
      clientActionId,
    },
  };
}
