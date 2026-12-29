import { useState, useSyncExternalStore } from 'react'
import { EMPTY } from './budget.ts'
import { DesignPicker } from './DesignPicker.tsx'
import { Pantry } from './Pantry.tsx'
import { Planner } from './Planner.tsx'
import { ThemeButton } from './ThemeButton.tsx'

function onHashChange(callback: () => void) {
  window.addEventListener('hashchange', callback)
  return () => window.removeEventListener('hashchange', callback)
}

export default function App() {
  // The page is in the address (#pantry), so the back button works.
  const inPantry = useSyncExternalStore(onHashChange, () => location.hash === '#pantry')

  // Kept here so the numbers are still there after a visit to the pantry.
  const [fields, setFields] = useState(EMPTY)

  return (
    <main>
      <header className="top">
        <h1>WhatFits?</h1>
        <a className="switch-page" href={inPantry ? '#' : '#pantry'}>
          {inPantry ? 'Meals' : 'Pantry'}
        </a>
        <DesignPicker />
        <ThemeButton />
      </header>

      {inPantry ? <Pantry /> : <Planner fields={fields} onChange={setFields} />}
    </main>
  )
}
