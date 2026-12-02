// Syncnox Driver App: design tokens.
//
// The surfaces are neutral, the way iOS draws its own dark apps: true black, then two steps of grey.
// Color is kept for meaning only. Green means done or moving, orange means waiting, red means a problem.
// The main action on a screen is a white button, so it is never confused with a status.

export const BG = '#000000';      // Page
export const CARD = '#1C1C1E';    // Grouped content
export const SURFACE = '#2C2C2E'; // Raised or pressed
export const LINE = '#3A3A3C';    // Solid divider
export const SEP = 'rgba(84,84,88,0.65)'; // Hairline separator, drawn 0.5pt

export const TEXT = '#FFFFFF';    // Primary label
export const LABEL = '#98989F';   // Secondary label
export const MUTED = '#636366';   // Tertiary label, placeholders

export const G = '#30D158';       // Done, on time, progress
export const G_DEEP = '#0B291B';  // Syncnox deep green, for brand moments only
export const ON_G = '#000000';

export const RED = '#FF453A';     // No-show, failed, destructive
export const AMBER = '#FF9F0A';   // Waiting, needs attention
export const BLUE = '#0A84FF';    // Links, upcoming

/** Apple's text styles. Use these names, not raw numbers. */
export const TYPE = {
  largeTitle: { fontSize: 34, lineHeight: 41, fontWeight: '700', letterSpacing: 0.37 },
  title1: { fontSize: 28, lineHeight: 34, fontWeight: '700', letterSpacing: 0.36 },
  title2: { fontSize: 22, lineHeight: 28, fontWeight: '700', letterSpacing: 0.35 },
  title3: { fontSize: 20, lineHeight: 25, fontWeight: '600', letterSpacing: 0.38 },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600', letterSpacing: -0.41 },
  body: { fontSize: 17, lineHeight: 22, fontWeight: '400', letterSpacing: -0.41 },
  callout: { fontSize: 16, lineHeight: 21, fontWeight: '400', letterSpacing: -0.32 },
  subhead: { fontSize: 15, lineHeight: 20, fontWeight: '400', letterSpacing: -0.24 },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '400', letterSpacing: -0.08 },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '400', letterSpacing: 0 },
} as const;

/** Minimum touch target. */
export const TOUCH = 44;
export const RADIUS = { control: 12, card: 16, button: 14 } as const;
/** Screen side margin. */
export const MARGIN = 20;
