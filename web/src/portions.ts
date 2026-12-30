import type { Food, Item, Nutrition } from './api.ts'
import { gramsAsFood } from './budget.ts'

/** One pack or piece of something, like an egg of 58 g. */
export interface Pack {
  pack_g: number
  unit: string
}

const FRACTIONS: Record<number, string> = { 0.25: '1/4', 0.5: '1/2', 0.75: '3/4' }

/** "1 1/2 tins (190 g)", written like the solver does it (_format_packs in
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
