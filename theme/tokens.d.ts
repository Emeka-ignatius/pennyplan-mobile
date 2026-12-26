/** Types for `tokens.js` (kept as CommonJS so the Tailwind config can require it). */
type FontSize = readonly [string, { lineHeight: string; letterSpacing?: string; fontWeight: string }];

export declare const colors: Readonly<Record<string, string>>;
export declare const fontSize: Readonly<Record<string, FontSize>>;
export declare const borderRadius: Readonly<Record<string, string>>;
export declare const spacing: Readonly<Record<string, string>>;
export declare const boxShadow: Readonly<Record<string, string>>;
