// The shapes here mirror the Pydantic models in api/.

import type { Body } from './calories.ts'
import type { Language } from './language.ts'
import type { Intensity, Sport } from './sports.ts'

export const MEALS = ['breakfast', 'lunch', 'dinner', 'snack'] as const
export type Meal = (typeof MEALS)[number]

/** In the order in which the pantry shows them. The same as in categories.py. */
export const CATEGORIES = [
  'meat_fish',
  'dairy_eggs',
  'fruit_vegetables',
  'grains',
  'legumes_nuts',
  'sauces',
  'meals',
  'snacks',
  'drinks',
  'other',
] as const
export type Category = (typeof CATEGORIES)[number]

export interface Budget {
  kcal: number
  carbs_g: number | null
  protein_g: number | null
  fat_g: number | null
  meal: Meal
  /** Every suggestion has to contain these. */
  product_ids?: number[]
}

/** A suggestion has no more products than this. */
export const MAX_WANTED = 3

export interface Item extends MeasuredFood {
  /** A food of a saved meal has an ID of its own. */
  product_id: string
  finishes_open_pack: boolean
  leftover_g: number
}

export interface Suggestion {
  /** Only a saved meal has one. */
  name: string | null
  eaten_recently: boolean
  kcal: number
  carbs_g: number
  protein_g: number
  fat_g: number
  items: Item[]
}

export interface Nutrition {
  kcal: number
  carbs_g: number
  protein_g: number
  fat_g: number
}

export type Portions =
  | {
      kind: 'pack'
      pack_g: number
      unit: string
      fraction: number
      max_packs: number
      open_g: number
    }
  | {
      kind: 'mass'
      step_g: number
      min_g: number
      max_g: number
      /** What one piece weighs, if it is known. Only for tracking. */
      piece_g?: number | null
    }

/** A product as it is sent to the API. Nutrition is per 100 g. */
export interface ProductInput extends Nutrition {
  name: string
  barcode: string | null
  in_stock: boolean
  portions: Portions
  meals: Meal[]
  /** Without one the API guesses. null if it could not. */
  category?: Category | null
}

export interface Product extends ProductInput {
  id: number
  /** Signs of a typo in the nutrition values. */
  warnings: string[]
}

/** Nutrition that may have gaps. */
export type KnownNutrition = { [Name in keyof Nutrition]: number | null }

export const isComplete = (nutrition: KnownNutrition): nutrition is Nutrition =>
  Object.values(nutrition).every((value) => value !== null)

export interface BarcodeMatch {
  /** null if a food found by name has no real one. */
  barcode: string | null
  name: string
  pack_g: number | null
  nutrition: KnownNutrition
  category?: Category | null
}

/** The daily goal. null for a macro means "any amount". */
export interface Goal {
  kcal: number
  carbs_g: number | null
  protein_g: number | null
  fat_g: number | null
}

/** Something that was eaten. null for a macro means "not known". */
export interface Food extends Goal {
  name: string
  /** Empty if only the calories are known. */
  amount: string
}

/** One pack or piece of something, like an egg of 58 g. */
export interface Pack {
  pack_g: number
  unit: string
}

/** A food whose amount can still be changed, unless only the calories are known. */
export interface MeasuredFood extends Food {
  grams: number | null
  /** The difference to the next larger or smaller amount. */
  step_g: number | null
  /** null for food that is measured in grams. */
  pack: Pack | null
}

/** Foods that the user often eats together. */
export interface SavedMeal {
  id: number
  name: string
  /** What it is suggested for, besides the meals at which it was eaten. */
  meal: Meal
  foods: MeasuredFood[]
}

export interface Entry extends Food {
  id: number
  day: string
  meal: Meal
}

/** What was last typed into the calculator. At least the weight is known. */
export type SavedBody = { [Name in keyof Body]: Body[Name] | null } & { weight_kg: number }

export interface Activity {
  id: number
  day: string
  kind: Sport
  intensity: Intensity
  minutes: number
  kcal: number
}

export interface Day {
  goal: Goal | null
  /** Starts tomorrow. */
  next_goal: Goal | null
  body: SavedBody | null
  entries: Entry[]
  activities: Activity[]
  /** The last time of each of the last sports, newest first. */
  recent_activities: Activity[]
}

export const SIGNED_OUT = 'signed-out'

/** The message can be shown to the user. */
export class ApiError extends Error {
  /** undefined if there was no answer at all. */
  status: number | undefined

  constructor(message: string, status: number | undefined) {
    super(message)
    this.status = status
  }
}

/** Calls the API. Throws an ApiError unless it succeeds. */
async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => null)

  // The session has ended, for example after 30 days. App.tsx listens for this.
  if (response?.status === 401) window.dispatchEvent(new Event(SIGNED_OUT))
  if (!response?.ok) throw new ApiError(await errorText(response), response?.status)
  // 204 No Content is the answer to a delete.
  return response.status === 204 ? (undefined as T) : response.json()
}

/** FastAPI sends { detail: string }, or for invalid input a list of problems. */
async function errorText(response: Response | null): Promise<string> {
  const detail = (await response?.json().catch(() => null))?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) return detail[0].msg.replace('Value error, ', '')
  return 'The API did not answer. Check that it is running.'
}

export async function fetchSuggestions(budget: Budget): Promise<Suggestion[]> {
  const data = await call<{ suggestions: Suggestion[] }>('POST', '/api/suggestions', budget)
  return data.suggestions
}

export const fetchProducts = () => call<Product[]>('GET', '/api/products')

export const addProduct = (product: ProductInput) =>
  call<Product>('POST', '/api/products', product)

export const changeProduct = (id: number, product: ProductInput) =>
  call<Product>('PUT', `/api/products/${id}`, product)

export const deleteProduct = (id: number) => call<void>('DELETE', `/api/products/${id}`)

export const lookUpBarcode = (code: string) =>
  call<BarcodeMatch>('GET', `/api/barcodes/${encodeURIComponent(code)}`)

/** Food sold in Germany. Fast enough for every key. */
export const searchFoods = (text: string) =>
  call<BarcodeMatch[]>('GET', `/api/foods?${new URLSearchParams({ q: text })}`)

/** Names in the language of the page come first. Few of these are allowed a minute. */
export const searchFoodsWorldwide = (text: string) =>
  call<BarcodeMatch[]>(
    'GET',
    `/api/foods/worldwide?${new URLSearchParams({ q: text, language: document.documentElement.lang || 'en' })}`,
  )

/** A date where the user is, like 2026-12-29. Swedish happens to write dates the
    way the API wants them. */
const dayText = (date: Date) => date.toLocaleDateString('sv-SE')
const today = () => dayText(new Date())

export const fetchToday = () => call<Day>('GET', `/api/days/${today()}`)

export const setGoal = (goal: Goal) => call<Goal>('PUT', '/api/goal', goal)

export function setGoalFromTomorrow(goal: Goal) {
  const day = new Date()
  day.setDate(day.getDate() + 1)
  return call<Goal>('PUT', `/api/goal/from/${dayText(day)}`, goal)
}

/** What is left out is forgotten. */
export const setBody = (body: Partial<SavedBody>) => call<SavedBody>('PUT', '/api/body', body)

export const addActivity = (activity: Pick<Activity, 'kind' | 'intensity' | 'minutes' | 'kcal'>) =>
  call<Activity>('POST', '/api/activities', { ...activity, day: today() })

export const changeActivity = (activity: Activity) =>
  call<Activity>('PUT', `/api/activities/${activity.id}`, activity)

export const deleteActivity = (id: number) => call<void>('DELETE', `/api/activities/${id}`)

export const addToToday = (meal: Meal, foods: Food[]) =>
  call<Entry[]>('POST', '/api/entries', { day: today(), meal, foods })

export const fetchSavedMeals = () => call<SavedMeal[]>('GET', '/api/meals')

/** Replaces the one with the same name. */
export const saveMeal = (meal: Omit<SavedMeal, 'id'>) => call<SavedMeal>('POST', '/api/meals', meal)

export const deleteSavedMeal = (id: number) => call<void>('DELETE', `/api/meals/${id}`)

export const deleteMeal = (day: string, meal: Meal) =>
  call<void>('DELETE', `/api/days/${day}/${meal}`)

export const deleteEntry = (id: number) => call<void>('DELETE', `/api/entries/${id}`)

export interface Account {
  email: string
  /** Until the first steps are done. */
  is_new: boolean
  /** False if it was created with Google. */
  has_password: boolean
  /** To storing data about body, food and sport. null if the server does not ask. */
  consent: 'missing' | 'given' | null
  created_at: string
}

export const fetchAccount = () => call<Account>('GET', '/api/account')

export interface SignUpRules {
  invite_needed: boolean
  /** A new account needs a code from an email, and a forgotten password can be replaced. */
  sends_mail: boolean
  /** People can sign in with Google. */
  google: boolean
  /** There is a legal notice and a privacy policy. */
  legal: boolean
}

export const fetchSignUpRules = () => call<SignUpRules>('GET', '/api/sign-up-rules')

export const sendCode = (
  purpose: 'new_account' | 'new_password',
  email: string,
  inviteCode: string,
  language: Language,
) => call<void>('POST', '/api/email-codes', { purpose, email, invite_code: inviteCode, language })

export const createAccount = (email: string, password: string, inviteCode: string, code: string) =>
  call<Account>('POST', '/api/account', { email, password, invite_code: inviteCode, code })

export const resetPassword = (email: string, password: string, code: string) =>
  call<Account>('POST', '/api/account/password', { email, password, code })

/** Someone who has signed in at Google, but has no account here that belongs to it. */
export interface PendingGoogle {
  email: string
  /** There is an account with this email. Its password connects it with Google. */
  has_account: boolean
  invite_needed: boolean
}

export const fetchPendingGoogle = () => call<PendingGoogle>('GET', '/api/google/pending')

export const createGoogleAccount = (inviteCode: string) =>
  call<Account>('POST', '/api/google/account', { invite_code: inviteCode })

export const linkGoogle = (password: string) =>
  call<Account>('POST', '/api/google/link', { password })

export const finishOnboarding = () => call<void>('PUT', '/api/account/onboarded')

export const giveConsent = () => call<void>('PUT', '/api/account/consent')

/** Also deletes the goal, the body, and everything eaten and done. */
export const withdrawConsent = () => call<void>('DELETE', '/api/account/consent')

export const signIn = (email: string, password: string) =>
  call<Account>('POST', '/api/session', { email, password })

export const signOut = () => call<void>('DELETE', '/api/session')

/** Needs the password, or the email for an account without one. */
export const deleteAccount = (confirmation: { password: string } | { email: string }) =>
  call<void>('POST', '/api/account/delete', confirmation)
