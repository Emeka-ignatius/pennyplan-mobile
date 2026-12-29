/** Types for `tokens.js` (kept as CommonJS so the Tailwind config can require it). */
type FontSize = readonly [string, { lineHeight: string; letterSpacing?: string; fontWeight: string }];

export declare const colors: Readonly<Record<string, string>>;
export declare const darkColors: Readonly<Record<string, string>>;
export declare const PENDING_WEB: readonly string[];
export declare const chartBar: Readonly<Record<"light" | "dark", { token: string; alpha: number }>>;
export declare const tileAlpha: Readonly<{ light: number; dark: number }>;
export declare const fontSize: Readonly<Record<string, FontSize>>;
export declare const borderRadius: Readonly<Record<string, string>>;
export declare const spacing: Readonly<Record<string, string>>;
export declare const boxShadow: Readonly<Record<string, string>>;
