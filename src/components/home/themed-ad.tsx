import type { ReactNode } from "react";
import type { Banner } from "@/types";
import { drawnStyle } from "@/lib/banner-styles";
import { PhotoTile } from "@/components/shared/photo-tile";
import { ThemeConfetti } from "@/components/home/theme-art";
import { cn } from "@/lib/utils/cn";

/**
 * One ad drawn into a home theme's scene, in the style its banner asks for. The styles
 * share this markup and differ in CSS (`.theme-ad[data-style]` in globals.css), so the
 * words, the day's name, the button and the Sponsored label are in every one of them.
 */
export function ThemedAd({
  banner,
  tag,
  art,
  priority,
}: Readonly<{ banner: Banner; tag: string; art?: ReactNode; priority?: boolean }>) {
  const photo = banner.mobileImageUrl || banner.imageUrl;
  const style = drawnStyle(banner.style, Boolean(photo));

  let picture = art;
  if (style === "announce") picture = null;
  else if (photo) {
    picture = (
      <PhotoTile
        tint={banner.tint}
        src={photo}
        alt=""
        className="theme-ad-photo"
        sizes="(max-width: 480px) 100vw, 402px"
        priority={priority}
      />
    );
  }

  return (
    <div className="theme-ad" data-style={style}>
      {style === "plate" || style === "arch" || style === "announce" ? <ThemeConfetti /> : null}
      {picture}
      <div className="theme-ad-text">
        <span className="theme-ad-tag">
          <svg viewBox="0 0 12 12" aria-hidden>
            <path d="M6 0Q6.6 5.4 12 6Q6.6 6.6 6 12Q5.4 6.6 0 6Q5.4 5.4 6 0Z" />
          </svg>
          {tag}
        </span>
        <p className={cn("theme-title line-clamp-3", banner.headline.length > 24 && "is-long")}>
          <Headline text={banner.headline} />
        </p>
        <p className="theme-ad-desc">{banner.description}</p>
        <span className="press theme-ad-cta">{banner.ctaLabel}</span>
      </div>
      {banner.kind === "sponsored" ? (
        <span className="theme-ad-sponsor">
          {"Sponsored"}
          {banner.sponsorName ? ` · ${banner.sponsorName}` : ""}
        </span>
      ) : null}
    </div>
  );
}

/** "Burger feast · 40% OFF" is two lines on the stage, the second in the accent. */
function Headline({ text }: Readonly<{ text: string }>) {
  const [first, second, ...more] = text.split(" · ");
  if (!second || more.length) return text;
  return (
    <>
      {first} <span className={cn("theme-headline-mark", second.length > 8 && "is-long")}>{second}</span>
    </>
  );
}
