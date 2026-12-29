// The shapes here mirror the Pydantic models in api/main.py.

export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snack'

export interface Budget {
  kcal: number
  carbs_g: number | null
  protein_g: number | null
  fat_g: number | null
  meal: Meal
}

export interface Item {
  product_id: string
  name: string
  amount: string
  kcal: number
  finishes_open_pack: boolean
  leftover_g: number
}

export interface Suggestion {
  kcal: number
  carbs_g: number
  protein_g: number
  fat_g: number
  items: Item[]
}

export async function fetchSuggestions(budget: Budget): Promise<Suggestion[]> {
  const response = await fetch('/api/suggestions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(budget),
  })
  if (!response.ok) {
    throw new Error(`API answered with status ${response.status}`)
  }
  const data: { suggestions: Suggestion[] } = await response.json()
  return data.suggestions
}
