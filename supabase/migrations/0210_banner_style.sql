-- ============================================================
-- 0210 — A banner remembers its style
-- ------------------------------------------------------------
-- STATUS: PENDING APPROVAL — not applied to any database.
-- Deploy order: … → 0208 → 0209 → 0210. The website works either way: without this
-- column every banner is drawn in the default style, and choosing another is refused
-- with a message instead of being lost. Restart (redeploy) after applying: a running
-- server remembers that the column was missing.
--
-- `style` is how an ad is drawn inside a home theme: src/lib/banner-styles.ts holds the
-- same list, and scripts/qa/home-themes.ts checks that the two agree.
--
-- Security review (docs/SECURITY_AUDIT.md): a layout name, public like the headline it
-- sits beside. `banners` has table-level SELECT, so the column is readable by anon where
-- the row is (0014: active and inside its dates). No policy or grant changes: only an
-- admin can write it, through "banners — admin all".
--
-- Rollback: alter table public.banners drop column if exists style;
-- Idempotent.
-- ============================================================

alter table public.banners
  add column if not exists style text not null default 'blend';

alter table public.banners drop constraint if exists banners_style_check;
alter table public.banners add constraint banners_style_check
  check (style in ('blend', 'plate', 'arch', 'offer', 'ticket', 'full', 'announce'));

comment on column public.banners.style is
  'How the ad is drawn inside a home theme (src/lib/banner-styles.ts). Ignored on the plain page.';

notify pgrst, 'reload schema';
