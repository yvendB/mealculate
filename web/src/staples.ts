import type { Category, Meal, Nutrition, Portions, ProductInput } from './api.ts'
import type { Texts } from './texts/en.ts'

const grams = (min_g: number, max_g: number, step_g: number): Portions => ({
  kind: 'mass',
  min_g,
  max_g,
  step_g,
})

const pieces = (unit: string, pack_g: number, max_packs: number): Portions => ({
  kind: 'pack',
  pack_g,
  unit,
  fraction: 1,
  max_packs,
  open_g: 0,
})

const per100g = (kcal: number, carbs_g: number, protein_g: number, fat_g: number): Nutrition => ({
  kcal,
  carbs_g,
  protein_g,
  fat_g,
})

interface Staple {
  nutrition: Nutrition
  portions: Portions
  meals: Meal[]
  category: Category
}

const MAIN: Meal[] = ['lunch', 'dinner']

/** Food many people have at home, where the brand hardly changes the values and
    the size of the pack does not matter. Anything else has to be scanned.

    Values: Schweizer Nährwerttabelle (BLV), carbs without fibre as on packs in
    the EU. Eggs and oil are from the USDA, butter is from the table of the hkk.
    Pieces are weighed without shell, peel or core. */
export const STAPLES: Record<keyof Texts['staples'], Staple> = {
  eggs: {
    nutrition: per100g(143, 0.7, 12.6, 9.5),
    portions: pieces('egg', 52, 3),
    meals: ['breakfast', ...MAIN],
    category: 'dairy_eggs',
  },
  bananas: {
    nutrition: per100g(95, 21, 1.1, 0.3),
    portions: pieces('piece', 120, 2),
    meals: ['breakfast', 'snack'],
    category: 'fruit_vegetables',
  },
  apples: {
    nutrition: per100g(55, 11.7, 0.3, 0.3),
    portions: pieces('piece', 150, 2),
    meals: ['breakfast', 'snack'],
    category: 'fruit_vegetables',
  },
  potatoes: {
    nutrition: per100g(76, 15.6, 2, 0.1),
    portions: grams(100, 400, 50),
    meals: MAIN,
    category: 'grains',
  },
  carrots: {
    nutrition: per100g(38, 6.6, 0.8, 0.3),
    portions: grams(50, 200, 50),
    meals: [...MAIN, 'snack'],
    category: 'fruit_vegetables',
  },
  tomatoes: {
    nutrition: per100g(21, 3.2, 0.8, 0.3),
    portions: grams(50, 200, 50),
    meals: MAIN,
    category: 'fruit_vegetables',
  },
  rice: {
    nutrition: per100g(352, 78, 7.4, 0.9),
    portions: grams(40, 150, 10),
    meals: MAIN,
    category: 'grains',
  },
  pasta: {
    nutrition: per100g(353, 70.5, 12.6, 1.2),
    portions: grams(50, 150, 10),
    meals: MAIN,
    category: 'grains',
  },
  oats: {
    nutrition: per100g(381, 59.5, 13.5, 7.5),
    portions: grams(30, 100, 10),
    meals: ['breakfast'],
    category: 'grains',
  },
  butter: {
    nutrition: per100g(754, 0.7, 0.7, 83.2),
    portions: grams(5, 20, 5),
    meals: MAIN,
    category: 'dairy_eggs',
  },
  oil: {
    nutrition: per100g(884, 0, 0, 100),
    portions: grams(5, 20, 5),
    meals: MAIN,
    category: 'sauces',
  },
}

export type StapleName = keyof typeof STAPLES
export const STAPLE_NAMES = Object.keys(STAPLES) as StapleName[]

/** From here on it is a product like any other, named in the language of the user. */
export const stapleProduct = (name: StapleName, t: Texts): ProductInput => ({
  name: t.staples[name],
  barcode: null,
  in_stock: true,
  ...STAPLES[name].nutrition,
  portions: STAPLES[name].portions,
  meals: STAPLES[name].meals,
  category: STAPLES[name].category,
})
