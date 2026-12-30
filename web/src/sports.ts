export const INTENSITIES = ['light', 'moderate', 'vigorous'] as const
export type Intensity = (typeof INTENSITIES)[number]

/** How strenuous a sport is when it is light, moderate and vigorous, as a multiple of
    lying still (MET). From the 2024 Adult Compendium of Physical Activities,
    https://pacompendium.com. It does not have three values for every sport, so some
    of them are estimates that fit to the others. */
const MET = {
  aerobics: [4.8, 6.5, 8],
  badminton: [4.5, 5.5, 7],
  basketball: [5, 6, 8],
  boxing: [5.8, 7.8, 9.3],
  calisthenics: [2.8, 3.8, 7.5],
  climbing: [5.8, 7.3, 8.8],
  crossCountrySkiing: [6.8, 8.5, 11.3],
  cycling: [4, 7, 9],
  dancing: [3, 5.5, 9.8],
  elliptical: [4, 5, 9],
  football: [5, 7, 9.5],
  golf: [3.5, 4.5, 5],
  handball: [6, 8, 12],
  hiit: [5, 7, 11],
  hiking: [3.8, 5.3, 7],
  hockey: [6, 7.8, 10],
  horseRiding: [3.8, 5.5, 7.3],
  iceSkating: [5.5, 7, 9],
  inlineSkating: [7.5, 9.8, 12.3],
  martialArts: [5.3, 7.3, 10.3],
  padel: [4.5, 6, 8],
  pilates: [1.8, 2.8, 4],
  ropeJumping: [8.3, 11.8, 12.3],
  rowing: [5, 7.5, 11],
  running: [7.5, 9.3, 11.8],
  skiing: [4.3, 6.3, 8],
  spinning: [5, 6.8, 9],
  squash: [6, 7.3, 12],
  stairs: [4.5, 6.8, 9.3],
  strength: [3.5, 5, 6],
  swimming: [5.8, 8, 9.8],
  tableTennis: [3, 4, 5.5],
  tennis: [5, 6.8, 8],
  volleyball: [3, 4, 6],
  walking: [2.8, 3.8, 4.8],
  yoga: [2.3, 2.7, 4],
  other: [2.5, 4.5, 7.5],
}

export type Sport = keyof typeof MET
export const SPORTS = Object.keys(MET) as Sport[]

/** Only what comes on top of doing nothing: 1 MET is already part of the daily goal. */
export function burnedKcal(
  sport: Sport,
  intensity: Intensity,
  minutes: number,
  weightKg: number,
): number {
  const met = MET[sport][INTENSITIES.indexOf(intensity)]
  return Math.round(((met - 1) * weightKg * minutes) / 60)
}

/** In lower case and without accents, because nobody types those into a search. */
const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()

/** The sports with this text in their name or in one of their other names. "Other"
    is always there, as the last one. */
export function findSports(
  text: string,
  names: Record<Sport, string>,
  otherNames: Partial<Record<Sport, string>>,
): Sport[] {
  const found = SPORTS.filter(
    (sport) =>
      sport !== 'other' &&
      plain(`${names[sport]} ${otherNames[sport] ?? ''}`).includes(plain(text.trim())),
  )
  // A name that starts with the text is the most likely one.
  const later = (sport: Sport) => Number(!plain(names[sport]).startsWith(plain(text.trim())))
  found.sort((a, b) => later(a) - later(b) || names[a].localeCompare(names[b]))
  return [...found, 'other']
}
