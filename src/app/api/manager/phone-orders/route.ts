import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { managerApiContext, managerWriteLimit, readJsonObject } from "@/lib/auth/manager-api.server";
import {
  listOrderableShops,
  phoneOrderErrorCode,
  phoneOrderErrorDetail,
  phoneOrdersReady,
  placePhoneOrder,
} from "@/lib/data-access/manager-phone-orders";
import { actionFailed, badField, loadFailed } from "@/lib/ops/route-answers";
import { parsePhoneOrderBody } from "@/lib/ops/phone-order-contract";
import { PHONE_ORDER_MESSAGES } from "@/lib/orders/phone-order-messages";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

/**
 * The Manager app's phone-order desk: an order taken for a customer who rang,
 * placed on the account that holds their number, so it appears in their own app.
 * The same code as the website's /manager/new-order (manager-phone-orders.ts).
 *
 * GET → 200 { ready, shops: [{ slug, name, open }], bill: { deliveryFee, taxRate,
 *   freeDeliveryThreshold, minOrder, deliveryRadiusKm, acceptingOrders, maintenanceMessage } }
 * POST { phone, customerName?, shop, lines: [{ itemId, qty }], address,
 *   pin: { lat, lng }, note?,
 *   clientActionId } → 201 { order: { id, code, total, customerCreated } }
 *   → 400 bad_request (field)  → 409 { error: <PhoneOrderError>, message }  → 429
 * The body carries no amount: the server prices the order. Sending the same
 * clientActionId again answers with the order it already placed.
 */
export async function GET() {
  const ctx = await managerApiContext("manager.phone_orders");
  if (ctx instanceof Response) return ctx;
  try {
    const [ready, shops, settings] = await Promise.all([
      phoneOrdersReady(),
      listOrderableShops(ctx.scope),
      getSettings(),
    ]);
    return NextResponse.json({
      ready,
      shops,
      bill: {
        deliveryFee: settings.deliveryFee,
        taxRate: settings.taxRate,
        freeDeliveryThreshold: settings.freeDeliveryThreshold,
        minOrder: settings.minOrder,
        deliveryRadiusKm: settings.deliveryRadiusKm,
        acceptingOrders: settings.acceptingOrders,
        maintenanceMessage: settings.maintenanceMessage,
      },
    });
  } catch {
    return loadFailed();
  }
}

export async function POST(request: Request) {
  const ctx = await managerApiContext("manager.phone_orders");
  if (ctx instanceof Response) return ctx;
  // The website's budget: a person on a call places one order every few minutes.
  const limited = await managerWriteLimit(ctx, "phone-order-place", 12);
  if (limited) return limited;
  const parsed = parsePhoneOrderBody(await readJsonObject(request));
  if (!parsed.ok) return badField(parsed.field);
  try {
    const placed = await placePhoneOrder(ctx.profile, ctx.scope, parsed.input);
    revalidatePath("/manager");
    return NextResponse.json(
      { order: { id: placed.orderId, code: placed.code, total: placed.total, customerCreated: placed.customerCreated } },
      { status: 201 }
    );
  } catch (err) {
    const code = phoneOrderErrorCode(err);
    if (code) return NextResponse.json({ error: code, message: phoneOrderErrorDetail(err) ?? PHONE_ORDER_MESSAGES[code] }, { status: 409 });
    return actionFailed();
  }
}
