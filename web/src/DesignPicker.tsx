import { useRemembered } from './useRemembered.ts'

/** The colours of each one are in designs.css. */
const DESIGNS = ['basic', 'latte', 'aqua', 'sage', 'lavender'] as const

/** A button that opens a small menu with the colour designs. */
export function DesignPicker() {
  const [design, setDesign] = useRemembered('design', DESIGNS)

  return (
    <>
      <button
        type="button"
        className="icon-button"
        aria-label="Choose a design"
        popoverTarget="designs"
      >
        <svg
          viewBox="0 0 24 24"
          width="22"
          height="22"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-1 2-2 0-1.3-1-1.6-1-2.7 0-.8.7-1.3 1.5-1.3H17a4 4 0 0 0 4-4c0-4.5-4-8-9-8z" />
          <path d="M7.5 12h.01M9.5 7.8h.01M14.5 7.8h.01" />
        </svg>
      </button>

      <div id="designs" className="designs" popover="auto" role="radiogroup" aria-label="Design">
        {DESIGNS.map((option) => (
          <label key={option}>
            <input
              type="radio"
              name="design"
              checked={design === option}
              onChange={() => setDesign(option)}
            />
            {/* The attribute gives the swatch the colours of its own design. */}
            <span className="swatch" data-design={option} />
            {option}
          </label>
        ))}
      </div>
    </>
  )
}
