// Syncnox Driver App: design tokens.
//
// Two looks, one set of names. Screens never write a color; they ask for a role (C.text, C.card).
// Dark is drawn the way iOS draws its own dark apps: true black, then steps of gray.
// Light is drawn the way iOS draws grouped lists: a soft gray page with white cards.
// Color is kept for meaning only: green is done, orange is waiting, red is a problem.
// The main action is the strongest neutral (white on dark, black on light), never a status color.

export type Scheme = 'light' | 'dark';

const dark = {
  bg: '#000000',            // Page
  card: '#1C1C1E',          // Grouped content
  surface: '#2C2C2E',       // Raised or pressed
  surface2: '#3A3A3C',
  sep: 'rgba(84,84,88,0.65)',       // Hairline separator, drawn 0.5pt
  fill: 'rgba(118,118,128,0.24)',   // Quiet buttons, search fields
  segment: '#636366',       // Chosen part of a segmented control
  overlay: 'rgba(28,28,30,0.92)',   // Panels floating on the map
  bar: 'rgba(22,22,24,0.88)',       // Tab bar
  text: '#FFFFFF',          // Primary label, and the main button
  onPrimary: '#000000',     // Label on the main button
  label: '#98989F',         // Secondary label
  muted: '#636366',         // Tertiary label, chevrons, disabled
  green: '#30D158',
  onGreen: '#000000',
  red: '#FF453A',
  amber: '#FF9F0A',
  blue: '#0A84FF',
  greenTint: 'rgba(48,209,88,0.14)',
  redTint: 'rgba(255,69,58,0.14)',
  amberTint: 'rgba(255,159,10,0.14)',
  blueTint: 'rgba(10,132,255,0.16)',
  statusBar: 'light-content' as 'light-content' | 'dark-content',
};

// Light status colors are the darker "accessible" versions, so words in green, red and orange
// still pass contrast on a white card in daylight.
const light: typeof dark = {
  bg: '#F2F2F7',
  card: '#FFFFFF',
  surface: '#E5E5EA',
  surface2: '#D1D1D6',
  sep: 'rgba(60,60,67,0.29)',
  fill: 'rgba(118,118,128,0.12)',
  segment: '#FFFFFF',
  overlay: 'rgba(255,255,255,0.94)',
  bar: 'rgba(249,249,249,0.94)',
  text: '#000000',
  onPrimary: '#FFFFFF',
  label: '#6C6C70',
  muted: '#AEAEB2',
  green: '#248A3D',
  onGreen: '#FFFFFF',
  red: '#D70015',
  amber: '#B25000',
  blue: '#0040DD',
  greenTint: 'rgba(52,199,89,0.16)',
  redTint: 'rgba(255,59,48,0.12)',
  amberTint: 'rgba(255,149,0,0.16)',
  blueTint: 'rgba(0,122,255,0.12)',
  statusBar: 'dark-content',
};

export type Palette = typeof dark;
const PALETTES: Record<Scheme, Palette> = { dark, light };

let current: Scheme = 'dark';
/** Called by useScheme() before a screen draws. */
export function setScheme(scheme: Scheme) { current = scheme; }
export function getScheme(): Scheme { return current; }

/**
 * The live palette. Every read returns the color for the look in use right now,
 * so a screen that re-renders after a change picks up the new colors with no other work.
 * Read it inside components only; a value copied at file level would freeze on the first look.
 */
export const C = {} as Palette;
for (const key of Object.keys(dark) as (keyof Palette)[]) {
  Object.defineProperty(C, key, { enumerable: true, get: () => PALETTES[current][key] });
}

// Fixed dark values, for the welcome screen only: it sits on a photo and is always dark.
export const BG = dark.bg;
export const TEXT = dark.text;
export const LABEL = dark.label;
export const G = dark.green;
export const G_DEEP = '#0B291B';  // Syncnox deep green, for brand moments only

/** Text styles for screens and driving controls. */
export const TYPE = {
  largeTitle: { fontSize: 30, lineHeight: 37, fontWeight: '700', letterSpacing: 0.25 },
  title1: { fontSize: 26, lineHeight: 32, fontWeight: '700', letterSpacing: 0.2 },
  title2: { fontSize: 22, lineHeight: 28, fontWeight: '700', letterSpacing: 0.35 },
  title3: { fontSize: 20, lineHeight: 25, fontWeight: '600', letterSpacing: 0.38 },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600', letterSpacing: -0.41 },
  body: { fontSize: 17, lineHeight: 22, fontWeight: '400', letterSpacing: -0.41 },
  callout: { fontSize: 16, lineHeight: 21, fontWeight: '400', letterSpacing: -0.32 },
  action: { fontSize: 16, lineHeight: 21, fontWeight: '600', letterSpacing: -0.24 },
  subhead: { fontSize: 15, lineHeight: 20, fontWeight: '400', letterSpacing: -0.24 },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '400', letterSpacing: -0.08 },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '400', letterSpacing: 0 },
} as const;

/** Minimum touch target. */
export const TOUCH = 44;
export const RADIUS = { control: 12, card: 16, button: 14 } as const;
/** Screen side margin. */
export const MARGIN = 20;
