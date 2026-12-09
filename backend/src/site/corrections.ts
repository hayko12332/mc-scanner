// Corrections to the FMCSA census for one company, when the company shows its live SAFER record differs (the census
// can lag behind SAFER). Keyed by MC number; only the fields listed here are replaced. The weekly sync does not undo
// these: they are applied when a page is read.

export const CARGO_FIX: Record<number, string[]> = {
  // Coastline Disposal LLC, USDOT 3578209: SAFER lists Garbage/Refuse only (asked 2026-12-09).
  1207736: ['Garbage/Refuse'],
};
