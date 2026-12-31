import type { Food, Item, Nutrition, Pack } from './api.ts'
import { gramsAsFood } from './budget.ts'

const FRACTIONS: Record<number, string> = { 0.25: '1/4', 0.5: '1/2', 0.75: '3/4' }

/** "1 1/2 tins (190 g)", written like the solver does it (format_packs in
    solver/mealculate/model.py), so amountText() can translate it. */
export function packAmount(count: number, pack: Pack): string {
  const whole = Math.floor(count)
  const fraction = FRACTIONS[count - whole]
  const number = fraction ? (whole ? `${whole} ${fraction}` : fraction) : String(count)
  return `${number} ${pack.unit}${count > 1 ? 's' : ''} (${Math.round(count * pack.pack_g)} g)`
}

/** A food that was counted, like 4 eggs. */
export function piecesAsFood(name: string, per100g: Nutrition, count: number, pack: Pack): Food {
  return {
    ...gramsAsFood(name, per100g, count * pack.pack_g),
    amount: packAmount(count, pack),
  }
}

/** The same food, but more or less of it. */
export function withGrams(item: Item, grams: number): Item {
  if (item.grams === null || grams === item.grams) return item
  const factor = grams / item.grams
  const { pack } = item
  const resize = (value: number | null) => value && value * factor
  return {
    ...item,
    grams,
    amount: pack
      ? packAmount(Math.round((grams / pack.pack_g) * 1000) / 1000, pack)
      : `${Math.round(grams)} g`,
    kcal: item.kcal * factor,
    carbs_g: resize(item.carbs_g),
    protein_g: resize(item.protein_g),
    fat_g: resize(item.fat_g),
  }
}
