/**
 * ── BUSINESS SETTINGS SLOT (B2-BusinessSettings) ─────────────────────────────────────────────────────────────────
 * Owned by the Business agent (M7b). The Settings hub draws this inside "Your money", right after "Where your money
 * lives", as one more `<ListRow divided … />` (the web shows it only when GET /v1/business says `available`, with the
 * business name, "Paused" or "Off" as its line, and opens the business settings screen).
 *
 * The Business agent replaces the body of this component (and adds its own route, e.g. app/(app)/settings/business.tsx
 * or a business/ folder); nothing else in the Settings screens needs to change. Until then it draws nothing.
 * ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
 */
export function BusinessSettingsRow(_props: { lang: "EN" | "PCM" }) {
  return null;
}
