"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import type { Banner } from "@/types";
import { bannerHref, bannerIsExternal } from "@/lib/banner-href";
import { ThemedAd } from "@/components/home/themed-ad";
import { PhotoTile } from "@/components/shared/photo-tile";
import { cn } from "@/lib/utils/cn";

const MIN_MS = 3000;
const MAX_MS = 8000;

/** Fire-and-forget analytics ping. Never blocks or throws into the UI. */
function track(
  bannerId: string,
  kind: "impression" | "click",
  placement: string,
) {
  const body = JSON.stringify({ bannerId, kind, placement });
  try {
    if (typeof navigator !== "undefined" && "sendBeacon" in navigator) {
      navigator.sendBeacon(
        "/api/banners/track",
        new Blob([body], { type: "application/json" }),
      );
      return;
    }
    void fetch("/api/banners/track", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      keepalive: true,
    });
  } catch {
    // analytics is best-effort — a blocked beacon must not surface to the user
  }
}

/**
 * The home promotional carousel. Renders whatever campaigns the backend served
 * for its placement — it hardcodes nothing. Auto-advances (per-banner cadence),
 * supports native swipe, shows pagination dots and a "Sponsored" badge on paid
 * slots, and logs an impression per slide plus a click on the CTA.
 *
 * `analytics={false}` renders the same slide without logging anything. The admin
 * previews are the reason: they mount this component precisely so what an
 * operator sees cannot drift from what a customer sees, but every mount was
 * posting a real impression — so opening the edit screen inflated the campaign's
 * own "Shown" figure, and the CTR shown on the campaigns page was measured
 * partly against admins looking at it.
 */
export function PromoBannerCarousel({
  banners,
  placement = "home_hero",
  analytics = true,
  lead,
  adTag,
  adArt,
  onLeadLeave,
}: Readonly<{
  banners: Banner[];
  placement?: string;
  /** Set false for admin previews — renders identically, records nothing. */
  analytics?: boolean;
  /**
   * A first slide that is not an ad: the home theme's caption and drawing. It logs
   * nothing, so an ad still counts as shown only once it has slid into view.
   */
  lead?: ReactNode;
  /**
   * Set inside a home theme's stage: the day's name, shown over each headline. The
   * carousel then runs edge to edge and draws each ad into the scene, with no card.
   */
  adTag?: string;
  /** The theme's drawing, for an ad that has no photo of its own. */
  adArt?: ReactNode;
  /** The lead slide has just gone out of view. */
  onLeadLeave?: () => void;
}>) {
  const scroller = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  // Suspends auto-advance while the user is touching or hovering the carousel.
  const paused = useRef(false);
  // One impression per banner per mount.
  const impressed = useRef<Set<string>>(new Set());

  const themed = adTag !== undefined;
  const hasLead = lead !== undefined;
  /** How many slides come before the first ad. */
  const offset = hasLead ? 1 : 0;
  const count = banners.length + offset;

  const logImpression = useCallback(
    (i: number) => {
      if (!analytics) return;
      const b = banners[i - offset];
      if (!b || impressed.current.has(b.id)) return;
      impressed.current.add(b.id);
      track(b.id, "impression", placement);
    },
    [banners, placement, analytics, offset],
  );

  // Derive the active index from scroll position — keeps dots in sync with a
  // manual swipe and with programmatic auto-advance alike.
  const onScroll = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const i = Math.round(el.scrollLeft / el.clientWidth);
    setIndex((prev) => (prev === i ? prev : i));
  }, []);

  const goTo = useCallback((i: number) => {
    const el = scroller.current;
    if (!el) return;
    el.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
  }, []);

  // First slide's impression fires on mount.
  useEffect(() => {
    logImpression(0);
  }, [logImpression]);

  // Log the impression whenever the active slide settles on a new banner.
  useEffect(() => {
    logImpression(index);
  }, [index, logImpression]);

  const leadShown = useRef(hasLead);
  useEffect(() => {
    const now = hasLead && index === 0;
    if (leadShown.current && !now) onLeadLeave?.();
    leadShown.current = now;
  }, [index, hasLead, onLeadLeave]);

  // Auto-advance. Cadence follows the *current* banner, clamped to 3–8s. Pauses
  // when the tab is hidden or the user is interacting; loops back to the start.
  useEffect(() => {
    if (count <= 1) return;
    const current = banners[index - offset];
    const ms = Math.min(MAX_MS, Math.max(MIN_MS, current?.autoSlideMs ?? 4500));
    const id = window.setInterval(() => {
      if (paused.current || document.hidden) return;
      const next = (index + 1) % count;
      goTo(next);
    }, ms);
    return () => window.clearInterval(id);
  }, [index, count, banners, goTo, offset]);

  if (count === 0) return null;

  const hold = () => (paused.current = true);
  const release = () => (paused.current = false);

  return (
    <div className={themed ? "h-full" : "px-4"}>
      <div
        className={cn("relative", themed && "h-full")}
        onMouseEnter={hold}
        onMouseLeave={release}
        onTouchStart={hold}
        onTouchEnd={release}
      >
        <div
          ref={scroller}
          onScroll={onScroll}
          className={cn(
            "no-scrollbar flex snap-x snap-mandatory overflow-x-auto scroll-smooth",
            themed ? "h-full" : "rounded-2xl",
          )}
          style={{ scrollbarWidth: "none" }}
        >
          {hasLead ? (
            <div className="h-full w-full shrink-0 snap-start snap-always">{lead}</div>
          ) : null}
          {banners.map((b, i) => (
            <BannerSlide
              key={b.id}
              banner={b}
              // Only the first slide is guaranteed to be in the initial
              // viewport — later ones are lazy, same as everything else.
              priority={i === 0}
              tag={adTag}
              art={adArt}
              onCta={() => {
                if (analytics) track(b.id, "click", placement);
              }}
            />
          ))}
        </div>

        {count > 1 ? (
          <div
            className={cn(
              "pointer-events-none absolute flex justify-center gap-1.5",
              themed ? "theme-dots" : "inset-x-0 bottom-3",
            )}
          >
            {Array.from({ length: count }, (_, i) => (
              <button
                key={i}
                type="button"
                aria-label={`Go to slide ${i + 1}`}
                aria-current={i === index}
                onClick={() => goTo(i)}
                className={cn(
                  "tap-target pointer-events-auto h-1.5 rounded-full bg-white/60 transition-colors duration-300",
                  i === index ? "w-5 bg-white" : "w-1.5",
                )}
              />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function BannerSlide({
  banner,
  onCta,
  priority = false,
  tag,
  art,
}: Readonly<{
  banner: Banner;
  onCta: () => void;
  priority?: boolean;
  tag?: string;
  art?: ReactNode;
}>) {
  const href = bannerHref(banner);
  const external = bannerIsExternal(banner);
  const sponsored = banner.kind === "sponsored";

  if (tag !== undefined) {
    return (
      <div className="h-full w-full shrink-0 snap-start snap-always">
        <Link
          href={href}
          onClick={onCta}
          {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
          className="block h-full"
        >
          <ThemedAd banner={banner} tag={tag} art={art} priority={priority} />
        </Link>
      </div>
    );
  }

  return (
    <div className="w-full shrink-0 snap-start snap-always">
      <Link
        href={href}
        onClick={onCta}
        {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
        className="press relative flex h-40 items-stretch overflow-hidden rounded-2xl"
      >
        {/* Full-bleed art with the gradient tint underneath while it loads. */}
        <PhotoTile
          tint={banner.tint}
          src={banner.mobileImageUrl ?? banner.imageUrl}
          alt={banner.headline}
          className="absolute inset-0 h-full w-full"
          sizes="100vw"
          priority={priority}
        />
        {/* Scrim so text stays legible over any photo. */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(90deg, rgba(6,8,10,0.82) 0%, rgba(6,8,10,0.5) 45%, rgba(6,8,10,0.08) 100%)",
          }}
        />

        {sponsored ? (
          <span className="absolute right-3 top-3 rounded-full bg-black/45 px-2 py-0.5 text-[12px] font-semibold text-white/90 backdrop-blur-sm">
            {"Sponsored"}
            {banner.sponsorName ? ` · ${banner.sponsorName}` : ""}
          </span>
        ) : null}

        <div className="relative z-10 flex max-w-[76%] flex-col justify-center gap-1.5 p-5">
          {banner.glyph ? (
            <span className="text-2xl leading-none drop-shadow-sm">
              {banner.glyph}
            </span>
          ) : null}
          <p className="text-[18px] font-extrabold leading-tight tracking-tight text-white">
            {banner.headline}
          </p>
          <p className="line-clamp-2 text-[13px] font-medium leading-snug text-white/80">
            {banner.description}
          </p>
          <span className="press mt-1 inline-flex w-fit items-center gap-1 rounded-full bg-white px-3.5 py-1.5 text-[13px] font-bold text-[var(--on-white)] shadow-sm">
            {banner.ctaLabel}
          </span>
        </div>
      </Link>
    </div>
  );
}
