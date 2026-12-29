/** Types for `css-vars.js` (CommonJS so the Tailwind config can require it). */
export declare function cssValue(hex: string): string;
export declare function colourVariables(set: Readonly<Record<string, string>>): Record<`--pp-${string}`, string>;
export declare function shadowVariables(dark: boolean): Record<`--pp-shadow-${string}`, string>;
