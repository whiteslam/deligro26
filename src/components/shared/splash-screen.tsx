"use client";

import { useEffect, useState } from "react";
import { useFestivalGreeting } from "@/components/home/festival-greeting";
import { ThemeArt } from "@/components/home/theme-art";
import { themeFont } from "@/components/home/theme-font";

/**
 * Has the splash already played during this page load? Module-level, so it
 * survives client navigation (welcome → login → the feed all share one JS
 * runtime) but resets on a real cold start. This lets the splash live on the
 * entry pages AND the customer shell without ever double-playing: whichever
 * screen mounts first shows it, the rest see the flag already set.
 */
let played = false;

/**
 * Cold-start splash. Overlays the app shell (or whichever entry screen loads
 * first), then fades out — so it appears before the login screen, the
 * way a native app does, not after it.
 *
 * Brand splash: solid Deligro orange with the wordmark and delivery-rider
 * artwork. Both raster pieces were cropped from the source and sharpened;
 * the background is a live CSS fill so it stays crisp on every screen.
 *
 * On a festival's dates it wears the festival instead. Only the customer layout says
 * so: opened from the login page there is no greeting, and the brand splash shows.
 */
export function SplashScreen() {
  // First mount this load → visible; any later mount (client nav) → skip.
  const [visible, setVisible] = useState(!played);
  const [hiding, setHiding] = useState(false);
  const greeting = useFestivalGreeting();

  useEffect(() => {
    if (!visible) return;
    played = true;
    const fade = setTimeout(() => setHiding(true), 1450);
    const remove = setTimeout(() => setVisible(false), 2000);
    return () => {
      clearTimeout(fade);
      clearTimeout(remove);
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      className={greeting ? `splash splash-newyear ${themeFont.variable}` : "splash"}
      data-hiding={hiding}
      role="status"
      aria-label="Deligro — all in one delivery app"
    >
      <div className="splash-brand">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          className="splash-logo"
          // The clear one has no amber box behind the letters.
          src={greeting ? "/splash-logo-clear.webp" : "/splash-logo.webp"}
          alt="Deligro"
          decoding="async"
        />
        {greeting ? <p className="splash-greeting">{greeting}</p> : null}
        <p className="splash-credit">Phoxera Solutions Private Limited</p>
      </div>
      {greeting ? (
        <ThemeArt id="newyear" viewBox="190 0 212 208" className="splash-art" />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          className="splash-art"
          src="/splash-art.webp"
          alt=""
          aria-hidden
          decoding="async"
        />
      )}
    </div>
  );
}
