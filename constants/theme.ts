// Syncnox Driver App: design tokens.
// One dark palette, built for a cab at 3 AM: no pure black, no neon, soft white text.
// Every screen takes its colors from here.

export const BG = '#0A0E0C';      // Page background (near-black with a hint of green)
export const CARD = '#131A16';    // Card background
export const SURFACE = '#1B2420'; // Raised surface, pressed states
export const LINE = '#2A3530';    // Strong border
export const SEP = 'rgba(255,255,255,0.08)'; // Hairline separator

export const TEXT = '#F2F5F3';    // Primary text (soft white)
export const LABEL = '#9AA6A0';   // Secondary text
export const MUTED = '#6F7B75';   // Disabled, placeholders

export const G = '#5EC299';       // Brand accent: actions, progress, "done"
export const G_DEEP = '#0B291B';  // Syncnox deep green: brand surfaces
export const ON_G = '#04120B';    // Text on the accent color

export const RED = '#F2726E';     // No-show, failed, destructive
export const AMBER = '#F2B84B';   // Waiting, needs attention
export const BLUE = '#7DB5FF';    // Informational, upcoming

/** Type scale. Nothing a driver acts on is smaller than `body`. */
export const TYPE = { caption: 13, label: 14, body: 16, title: 20, large: 28, hero: 34 } as const;
/** Minimum touch target, per Apple and Google guidance. */
export const TOUCH = 48;
export const RADIUS = { control: 14, card: 20, sheet: 28 } as const;
