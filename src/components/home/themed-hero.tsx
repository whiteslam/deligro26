"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { Banner, Category } from "@/types";
import type { PublicFestival } from "@/lib/festival/catalog";
import type { HomeTheme } from "@/lib/themes/home-theme";
import { HOME_THEME_BAR, THEME_BG } from "@/lib/theme-colors";
import { cn } from "@/lib/utils/cn";
import { PromoBannerCarousel } from "@/components/home/promo-banner-carousel";
import { ThemeScenery, ThemeSubject } from "@/components/home/theme-art";

/** How long a caption stays when there are no ads to move on to. */
const CAPTION_MS = 6000;

/**
 * The stage itself: ground, slides, scenery, curved foot. Also drawn by the admin's ad
 * form, which is why it takes its colours from `data-home-theme` on any parent.
 */
export function ThemeStage({
  festival,
  children,
}: Readonly<{ festival: PublicFestival | null; children: React.ReactNode }>) {
  return (
    <div className="theme-stage">
      <ThemeScenery festival={festival} />
      {children}
      <svg className="theme-edge" viewBox="0 0 402 16" preserveAspectRatio="none" aria-hidden>
        <path d="M0 16V0Q201 30 402 0V16Z" />
      </svg>
    </div>
  );
}

/**
 * The themed top of Home. One stage, shared: the theme's caption and drawing are
 * the first slide, and every live ad follows inside the same scene. An ad has no card
 * of its own: its photo fades into the ground and its words are set in the theme's.
 *
 * The caption changes while its slide is out of sight, so words never swap under
 * the reader. With no ads there is nothing to slide to, and it changes in place.
 */
export function ThemedHero({ theme, banners }: Readonly<{ theme: HomeTheme; banners: Banner[] }>) {
  const [turn, setTurn] = useState(0);
  const next = useCallback(() => setTurn((t) => t + 1), []);
  const alone = banners.length === 0;

  useEffect(() => {
    if (!alone || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => {
      if (!document.hidden) next();
    }, CAPTION_MS);
    return () => window.clearInterval(id);
  }, [alone, next]);

  // The phone tints the strip behind its own clock from this tag, so it has to be
  // the header's colour while Home is open and the page's again afterwards.
  const { festival } = theme;
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    const mode = () => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");
    meta?.setAttribute("content", festival ? festival[mode()].bannerFrom : HOME_THEME_BAR[mode()]);
    return () => meta?.setAttribute("content", THEME_BG[mode()]);
  }, [festival]);

  const caption = theme.captions[turn % theme.captions.length];
  const art = <ThemeSubject festival={festival} />;
  const lead = (
    <div className="relative h-full">
      {art}
      <div key={turn} className="theme-caption absolute left-[18px] top-5 w-[54%]">
        <p className={cn("theme-title", caption.title.length > 24 && "is-long")}>{caption.title}</p>
        <p className="mt-2 line-clamp-3 text-[14px] font-semibold leading-snug">{caption.sub}</p>
      </div>
    </div>
  );

  return (
    <ThemeStage festival={festival}>
      {alone ? (
        lead
      ) : (
        <PromoBannerCarousel
          banners={banners}
          placement="home_hero"
          lead={lead}
          adTag={theme.adTag}
          adArt={art}
          onLeadLeave={next}
        />
      )}
    </ThemeStage>
  );
}

/** Category tiles are requested at 200px; these cards are wider than that. */
function largerPhoto(src: string): string {
  return src.startsWith("https://images.unsplash.com/") ? src.replace("w=200&h=200", "w=400&h=460") : src;
}

/** The food row under the hero: the theme's picks from the live category list. */
export function ThemedPicks({ theme, categories }: Readonly<{ theme: HomeTheme; categories: Category[] }>) {
  const picks = theme.picks
    .map((id) => categories.find((c) => c.id === id))
    .filter((c): c is Category => c !== undefined);
  if (!picks.length) return null;

  return (
    <section className="space-y-3">
      <h2 className="px-4 text-heading">{theme.picksTitle}</h2>
      <div className="no-scrollbar flex gap-3 overflow-x-auto px-4">
        {picks.map((c) => (
          <Link
            key={c.id}
            href={`/search?category=${c.id}`}
            className="press theme-pick relative block h-[150px] w-[132px] shrink-0 overflow-hidden text-white"
            style={{ background: c.tint }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={largerPhoto(c.image)} alt="" loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover" />
            <span className="absolute inset-0 bg-gradient-to-b from-transparent from-40% to-black/85" />
            <span className="absolute inset-x-3 bottom-2.5 text-[14px] font-bold leading-tight">{c.label}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
