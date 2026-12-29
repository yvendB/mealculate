import type { Item } from './api.ts'

const FRACTIONS: Record<number, string> = { 0.25: '1/4', 0.5: '1/2', 0.75: '3/4' }

/** "1 1/2 tins (190 g)", written like the solver does it (_format_packs in
    solver/whatfits/model.py), so amountText() can translate it. */
export function packAmount(count: number, pack: { pack_g: number; unit: string }): string {
  const whole = Math.floor(count)
  const fraction = FRACTIONS[count - whole]
  const number = fraction ? (whole ? `${whole} ${fraction}` : fraction) : String(count)
  return `${number} ${pack.unit}${count > 1 ? 's' : ''} (${Math.round(count * pack.pack_g)} g)`
}

/** The same food, but more or less of it. */
export function withGrams(item: Item, grams: number): Item {
  if (grams === item.grams) return item
  const factor = grams / item.grams
  const { pack } = item
  return {
    ...item,
    grams,
    amount: pack
      ? packAmount(Math.round((grams / pack.pack_g) * 1000) / 1000, pack)
      : `${Math.round(grams)} g`,
    kcal: item.kcal * factor,
    carbs_g: item.carbs_g * factor,
    protein_g: item.protein_g * factor,
    fat_g: item.fat_g * factor,
  }
}
