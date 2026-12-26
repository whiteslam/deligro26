"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { Order, OrderStatus } from "@/types";
import type { HomeThemeId } from "@/lib/themes/home-theme";
import { ThemeArt } from "@/components/home/theme-art";
import { cn } from "@/lib/utils/cn";
import { STATUS_META } from "@/lib/utils/order-status";
import { PhotoTile } from "@/components/shared/photo-tile";

/** The steps an order in flight goes through, for the themed card's progress line. */
const STEPS: OrderStatus[] = ["PLACED", "KITCHEN", "READY", "ON_THE_WAY"];

/**
 * Ongoing-order card: a calm white row with a live green dot. With a home theme on
 * it wears the theme's ground, ring and drawing, and a line shows how far along it is.
 */
export function ActiveOrderStrip({
  order,
  theme = null,
}: Readonly<{ order: Order | null; theme?: HomeThemeId | null }>) {
  if (!order) return null;

  const meta = STATUS_META[order.status];
  const tint =
    order.restaurantAccent ?? "linear-gradient(135deg,#34e39a,#17b26a)";
  const image = order.restaurantImage;
  const step = STEPS.indexOf(order.status);

  return (
    <Link
      href={`/orders/${order.id}`}
      className={cn(
        "press flex items-center gap-3 rounded-2xl p-3",
        theme ? "theme-order" : "border border-line bg-surface",
      )}
    >
      {theme && !image ? (
        <ThemeArt
          id={theme}
          viewBox={theme === "newyear" ? "276 10 92 92" : "224 44 176 176"}
          className="theme-order-art size-14 shrink-0 rounded-xl"
        />
      ) : (
        <PhotoTile
          tint={tint}
          src={image}
          alt={order.restaurantName}
          className={cn("shrink-0 rounded-xl", theme ? "theme-order-art size-14" : "size-12")}
          sizes="56px"
        />
      )}
      <div className="min-w-0 flex-1">
        <span className={cn("flex items-center gap-1.5 text-[13px] font-bold", !theme && "text-green")}>
          <span
            className={cn("inline-block size-2 shrink-0 animate-pulse rounded-full", theme ? "theme-order-dot" : "bg-green")}
          />
          {"Ongoing order"} · {meta.label}
        </span>
        <p className="mt-0.5 truncate text-[15px] font-extrabold tracking-tight">
          {order.restaurantName}
        </p>
        {/* The words above already say the step; the line only shows it. */}
        {theme && step >= 0 ? (
          <span className="mt-2 flex gap-1" aria-hidden>
            {STEPS.map((s, i) => (
              <span key={s} className={cn("theme-order-step", i <= step && "is-done")} />
            ))}
          </span>
        ) : null}
      </div>
      <ChevronRight className={cn("size-5 shrink-0", !theme && "text-muted")} />
    </Link>
  );
}
