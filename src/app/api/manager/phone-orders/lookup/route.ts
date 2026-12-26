import { NextResponse } from "next/server";
import { managerApiContext, managerWriteLimit, readJsonObject } from "@/lib/auth/manager-api.server";
import { lookupCaller } from "@/lib/data-access/manager-phone-orders";
import { badField, loadFailed } from "@/lib/ops/route-answers";
import { PHONE_ORDER_MESSAGES } from "@/lib/orders/phone-order-messages";

export const dynamic = "force-dynamic";

/**
 * POST /api/manager/phone-orders/lookup { phone } — who owns this number? A POST
 * so the number stays out of URLs and access logs. Audited per lookup (last four
 * digits, 0162) and capped at 30 a minute: a phone desk is not a directory.
 *
 * → 200 { phone, existing: { name, isStaff, status } | null }
 * → 409 { error: "invalid_phone", message }   → 400, 429, 500
 */
export async function POST(request: Request) {
  const ctx = await managerApiContext("manager.phone_orders");
  if (ctx instanceof Response) return ctx;
  const limited = await managerWriteLimit(ctx, "phone-order-lookup", 30);
  if (limited) return limited;
  const phone = (await readJsonObject(request))?.phone;
  if (typeof phone !== "string" || phone.length > 30) return badField("phone");
  try {
    const caller = await lookupCaller(phone, ctx.profile.id);
    if (!caller) {
      return NextResponse.json({ error: "invalid_phone", message: PHONE_ORDER_MESSAGES.invalid_phone }, { status: 409 });
    }
    return NextResponse.json(caller);
  } catch {
    return loadFailed();
  }
}
