import type { Meal } from '../api.ts'

const meals: Record<Meal, string> = {
  breakfast: 'breakfast',
  lunch: 'lunch',
  dinner: 'dinner',
  snack: 'snack',
}

/** Every text of the page. This object is also the type of all other languages,
    so TypeScript reports a text that is missing in one of them. A text with a gap
    is a function, because the word order differs between languages. */
export const en = {
  languageName: 'English',

  // Used in several places
  signIn: 'Sign in',
  pantry: 'Pantry',
  settings: 'Settings',
  cancel: 'Cancel',
  save: 'Save',
  close: 'Close',
  back: 'Back',
  undo: 'Undo',
  name: 'Name',
  amount: 'Amount',
  addProduct: 'Add product',
  carbs: 'Carbs',
  protein: 'Protein',
  fat: 'Fat',
  /** In an empty field for a macro. */
  any: 'any',
  per100g: 'Per 100 g',
  meal: 'Meal',
  meals,
  /** Where four of them are next to each other. */
  mealsShort: meals,

  // Start page
  mealsPage: 'Meals',
  forMeal: (meal: Meal) => `For ${meals[meal]}`,
  caloriesLeft: 'Calories left',
  ofKcalLeft: (kcal: number) => `of ${kcal} kcal left`,
  kcalOver: 'kcal over',
  goalReached: 'Goal reached',
  backToRecommended: 'Back to the recommended amount',
  maxLeft: 'Max: all the calories left',
  setGoal: 'Set a goal',
  limits: 'Calories can go up to 5000, and macros up to 1000 g.',
  noSuggestions: 'Could not get suggestions. Check that the API is running.',
  nothingFits: (kcal: number, meal: Meal) =>
    `Nothing in your pantry fits ${kcal} kcal for ${meals[meal]}. Try another amount or another meal.`,
  tryAgain: 'Try again',
  added: (what: string) => `${what} added`,
  removed: (what: string) => `${what} removed`,

  // Suggestions
  chooseYourMeal: 'Choose your meal',
  filter: 'Filter by food',
  onlyMealsWith: 'Only meals with…',
  filterHelp: (most: number) => `Up to ${most}. Every meal has all of them.`,
  clear: 'Clear',
  nothingFitsWith: (kcal: number, foods: string) =>
    `No meal with ${foods} fits ${kcal} kcal. Try another amount or other food.`,
  suggestions: 'Suggestions',
  select: (foods: string) => `Select ${foods}`,
  chooseThisMeal: 'Choose this meal',
  changeMeal: 'Change this meal',
  less: (food: string) => `Less ${food}`,
  more: (food: string) => `More ${food}`,
  onTarget: 'On target',
  over: (kcal: number) => `${kcal} kcal over`,
  under: (kcal: number) => `${kcal} kcal under`,
  finishesPack: 'Uses up the open pack',
  finishesAndOpensPack: (left: string) => `Uses up the open pack and opens a new one, ${left} left`,
  leftOpen: (left: string) => `${left} left open`,

  // What was eaten today
  eatenToday: 'Eaten today',
  nothingYet: 'Nothing yet.',
  remove: (what: string) => `Remove ${what}`,
  reallyRemove: (what: string) => `Really remove ${what}?`,
  removeShort: 'Remove?',

  // Adding food
  addFood: 'Add food',
  from: 'From',
  barcode: 'Barcode',
  calories: 'Calories',
  product: 'Product',
  choose: 'Choose…',
  barcodeNumber: 'Barcode number',
  nameOptional: 'Name (optional)',
  caloriesEaten: 'Calories eaten',
  add: 'Add',
  /** Keeps the food in a list and goes on with the next one. */
  addMore: 'Add more',
  foods: (count: number) => `${count} ${count === 1 ? 'food' : 'foods'}`,
  addToPantry: 'Add to pantry?',
  unnamedProduct: 'Unnamed product',
  somethingElse: 'Something else',
  chooseProduct: 'Choose a product.',
  scanFirst: 'Scan a barcode first.',
  valuesMissing: 'Some values are missing. Copy them from the packet.',
  productUnknown: 'Open Food Facts does not know it. Copy the values from the packet.',

  // Barcode scanner
  lookUp: 'Look up',
  scanBarcode: 'Scan barcode',
  light: 'Light',
  cameraBlocked: 'The camera is blocked. Allow it, or type the number.',
  cameraFailed: 'The camera did not start. Type the number instead.',
  cameraNeedsHttps: 'The camera needs HTTPS. Type the number instead.',

  // Daily goal
  dailyGoal: 'Daily goal',
  notSet: 'Not set',
  caloriesPerDay: 'Calories per day',
  calculator: 'Calculator',
  macros: 'Macros',
  noGoal: 'No goal',
  custom: 'Custom',
  splits: { balanced: 'Balanced', protein: 'Protein', lowCarb: 'Low carb' },
  splitProblem: (sum: number) => `The shares have to add up to 100%, not ${sum}%.`,
  weight: 'Weight',
  height: 'Height',
  inches: 'Inches',
  age: 'Age',
  sex: 'Sex',
  female: 'Female',
  male: 'Male',
  optional: 'optional',
  activity: 'Activity',
  activities: {
    sitting: 'Mostly sitting',
    light: 'Light: sport 1 to 3 times a week',
    active: 'Active: sport 3 to 5 times a week',
    veryActive: 'Very active: sport 6 to 7 times a week',
  },
  weightGoal: 'Weight goal',
  directions: { lose: 'Lose', keep: 'Keep', gain: 'Gain' },
  perWeek: 'Per week',
  onlyAdults: 'This formula is only made for adults.',
  underweight: 'You are already underweight. Better not lose more.',
  tooFast: (limit: string) => `That is fast. Up to ${limit} a week is healthier.`,
  tooLittle: 'Under 1200 kcal a day only with a doctor.',

  // Pantry
  pantryHelp: 'Switch off what you have run out of. Tap a product to change it.',
  pantryEmpty: 'Your pantry is empty.',
  range: (from: string, to: string) => `${from} to ${to}`,
  packWeight: (weight: string, unit: string) => `${weight} per ${unit}`,
  open: (weight: string) => `${weight} open`,
  checkValues: (problem: string) => `Check the values: ${problem}`,
  inStock: (product: string) => `${product} in stock`,

  // Product
  changeProduct: 'Change product',
  barcodeOptional: 'Barcode (optional)',
  foundIt: 'Found it. Check the values against the packet.',
  amountsToSuggest: 'Amounts to suggest',
  measured: 'Measured',
  inGrams: 'In grams',
  inOunces: 'In ounces',
  inPacks: 'In packs or pieces',
  smallest: 'From',
  largest: 'To',
  inStepsOf: 'In steps of',
  called: 'Called',
  pack: 'pack',
  oneWeighs: 'One weighs',
  canBeSplit: 'Can be split',
  wholeOnly: 'No, whole only',
  halves: 'Into halves',
  quarters: 'Into quarters',
  atMostPerMeal: 'At most per meal',
  alreadyOpen: 'Already open',
  goodFor: 'Good for',
  chooseMeal: 'Choose at least one meal.',
  delete: 'Delete',
  deleteForGood: 'Delete for good?',

  // Account
  account: 'Account',
  signOut: 'Sign out',
  downloadData: 'Download my data',
  deleteAccount: 'Delete account',
  deleteAccountHelp: 'This deletes your account, your pantry and everything you tracked for good.',
  yourPassword: 'Your password',
  createAccount: 'Create account',
  email: 'Email',
  password: 'Password',
  newPassword: 'Password (at least 10 characters)',
  inviteCode: 'Invite code',
  haveAccount: 'I already have an account',
  newHere: 'I am new here',
  forgotPassword: 'Forgot password?',
  chooseNewPassword: 'Choose a new password',
  sendCode: 'Send code',
  sendNewCode: 'Send a new code',
  codeFromEmail: 'Code from the email',
  codeSent: (email: string) => `We sent an email to ${email}. It can take a minute, or be in spam.`,
  codeSentIfKnown: (email: string) =>
    `If ${email} has an account, a code is on its way. It can take a minute, or be in spam.`,

  // First steps
  step: (n: number, of: number) => `Step ${n} of ${of}`,
  next: 'Next',
  skip: 'Skip',
  done: 'Done',
  atHome: 'What do you have at home?',
  everythingElse: 'Everything else',
  brandsDiffer: 'Values differ by brand, so scan the pack.',
  scan: 'Scan',
  typeIn: 'Type in',
  /** Saved as the name of the product. */
  staples: {
    eggs: 'Eggs',
    bananas: 'Bananas',
    apples: 'Apples',
    potatoes: 'Potatoes',
    carrots: 'Carrots',
    tomatoes: 'Tomatoes',
    rice: 'Rice, dry',
    pasta: 'Pasta, dry',
    oats: 'Oats',
    butter: 'Butter',
    oil: 'Olive oil',
  },

  // Settings
  language: 'Language',
  units: 'Units',
  unitSystems: { metric: 'Metric', us: 'US' },
  appearance: 'Appearance',
  mode: 'Mode',
  themes: { dark: 'dark', light: 'light' },
  design: 'Design',
  designs: { basic: 'basic', latte: 'latte', aqua: 'aqua', sage: 'sage', lavender: 'lavender' },

  /** Between the whole number and the decimals. */
  decimalPoint: '.',

  /** Messages from the API, which are always in English, with # for every number.
      Only for other languages. A message that is missing stays in English. */
  api: {} as Record<string, string>,

  /** Units of packs in the pantry, for one and for several. The solver writes them
      the English way, with an s. Only for other languages. */
  packUnits: {} as Record<string, [one: string, several: string]>,
}

export type Texts = typeof en
