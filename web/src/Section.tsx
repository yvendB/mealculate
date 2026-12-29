import { type ReactNode, useState } from 'react'

interface Props {
  title: string
  /** What is set in here, visible while it is closed. */
  summary?: string
  /** Only for the start. After that the browser keeps track. */
  open: boolean
  children: ReactNode
}

/** A part of a form that can be folded away. */
export function Section({ title, summary, open, children }: Props) {
  // React only acts when this value changes, so it never undoes a tap.
  const [startsOpen] = useState(open)

  return (
    <details
      className="section"
      open={startsOpen}
      // The browser cannot point to a wrong field while it is folded away.
      onInvalidCapture={(event) => {
        event.currentTarget.open = true
      }}
    >
      <summary>
        <h3>{title}</h3>
        {summary && <span>{summary}</span>}
      </summary>
      <div className="group">{children}</div>
    </details>
  )
}
