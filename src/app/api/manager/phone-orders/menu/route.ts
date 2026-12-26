import { NextResponse } from "next/server";
import { managerApiContext, managerWriteLimit } from "@/lib/auth/manager-api.server";
import { getShopMenu } from "@/lib/data-access/manager-phone-orders";
import { badField, loadFailed, notFound } from "@/lib/ops/route-answers";

export const dynamic = "force-dynamic";

/**
 * GET /api/manager/phone-orders/menu?shop=<slug> — what a caller can order from
 * one shop in the manager's zones. `refusal` says why a dish can't be added.
 *
 * → 200 { slug, name, open, items: [{ id, name, price, category, veg, refusal }] }
 * → 400, 404 (unknown, unapproved or out of zone), 429, 500
 */
export async function GET(request: Request) {
  const ctx = await managerApiContext("manager.phone_orders");
  if (ctx instanceof Response) return ctx;
  const limited = await managerWriteLimit(ctx, "phone-order-menu", 120);
  if (limited) return limited;
  const slug = new URL(request.url).searchParams.get("shop")?.trim();
  if (!slug || slug.length > 120) return badField("shop");
  try {
    const menu = await getShopMenu(ctx.scope, slug);
    return menu ? NextResponse.json(menu) : notFound();
  } catch {
    return loadFailed();
  }
}
