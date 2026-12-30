/** How strenuous something is, as a multiple of lying still (MET). From the 2024
    Adult Compendium of Physical Activities, https://pacompendium.com. */
export const SPORTS = {
  badminton: 5.5,
  basketball: 7.5,
  climbing: 5.8,
  cycling: 7,
  dancing: 5,
  elliptical: 5,
  football: 7,
  hiit: 7,
  hiking: 5.3,
  jogging: 7.5,
  martialArts: 5.3,
  pilates: 2.8,
  rowing: 5,
  running: 9.3,
  skiing: 6.3,
  strength: 3.5,
  swimming: 5.8,
  tennis: 6.8,
  volleyball: 4,
  walking: 4.8,
  yoga: 2.3,
}

/** For everything else. The middle of what counts as light, moderate and vigorous. */
export const INTENSITIES = { light: 2.5, moderate: 4.5, vigorous: 7.5 }

export type Kind = keyof typeof SPORTS | keyof typeof INTENSITIES

/** Only what comes on top of doing nothing: 1 MET is already part of the daily goal. */
export function burnedKcal(kind: Kind, minutes: number, weightKg: number): number {
  const met = { ...SPORTS, ...INTENSITIES }[kind]
  return Math.round(((met - 1) * weightKg * minutes) / 60)
}
