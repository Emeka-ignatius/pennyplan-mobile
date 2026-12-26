/**
 * Values that follow a RECOMMENDED answer in SPEC_MOBILE_APP_Latest.md section 13.1, which the owner has not confirmed
 * yet. Each one lives here, once, so a change to the owner's answer is a one-line edit. When an item is confirmed, move
 * the rule into DESIGN.md and keep the value here.
 */

/** 13.1 item 5: how long a toast stays. 10 s when it carries Undo (after a save or delete), 4 s for an info toast. */
export const TOAST_UNDO_MS = 10_000;
export const TOAST_INFO_MS = 4_000;

/**
 * 13.1 item 8: the amount keypad. "k" multiplies what is typed by 1,000 (so "4" then "k" is ₦4,000), the keypad has a
 * backspace, and the same keypad is used for quick add, budgets, debts and payments (never a text field).
 */
export const KEYPAD_K_MULTIPLIER = 1_000;
export const KEYPAD_HAS_BACKSPACE = true;
/**
 * 13.1 item 8, layout: DESIGN.md's 3×4 grid with "000" and "k"; the backspace sits at the right of the amount row above
 * it (as on the quick-add artboard). The budget and debt artboards instead put the backspace where "k" is and drop "k".
 */
export const KEYPAD_ROWS = [
  ["1", "2", "3"],
  ["4", "5", "6"],
  ["7", "8", "9"],
  ["000", "0", "k"],
] as const;

/**
 * 13.1 item 9: closing a sheet with typed input keeps the draft (Android back closes the sheet; the draft comes back
 * next time). No "Discard?" prompt. DESIGN.md "Sheets" still says "asks Discard this entry?"; this overrides it.
 */
export const SHEET_KEEPS_DRAFT = true;

/** 13.1 item 10: chips keep their 36 px look, and `hitSlop` grows each one to a 48 px target. */
export const CHIP_HIT_TARGET = 48;

/**
 * 13.1 item 11: delete inside a sheet is a ghost button with red text, followed by the Undo toast. A filled red button
 * is used only in the delete-account dialog.
 */
export const SHEET_DELETE_VARIANT = "destructive-ghost" as const;

/**
 * 13.1 item 1: on the dark first-run screens (stage), the primary button is light orange with navy text, as on the live
 * site. The spec names #FB923C, which DESIGN.md lists only as the dark-mode `dark-secondary`; the web's light `:root`
 * has no such token, so `pnpm shared:check` would reject it in tokens.js. Until the owner adds it, the nearest existing
 * token is used: `brand-on-dark` (#FDBA74, DESIGN.md's "light orange on dark").
 */
export const STAGE_PRIMARY_BG = "bg-pp-brand-on-dark" as const;
export const STAGE_PRIMARY_TEXT = "text-pp-navy" as const;

/** 13.1 item 3: the business-only nav reads Home · Activity · ＋ · Report · Settings. */
export const BUSINESS_ONLY_NAV = ["home", "activity", "add", "report", "settings"] as const;
