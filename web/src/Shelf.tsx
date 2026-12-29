/** The drawing shown before the first search: a small pantry shelf. */
export function Shelf() {
  return (
    <svg className="shelf" viewBox="0 0 400 210" aria-hidden="true">
      {/* rice bag */}
      <path d="M22 78 q34 -12 72 0 l6 102 q-42 8 -84 0z" fill="var(--paper)" />
      <path d="M76 73 q10 1 18 5 l6 102 q-10 2 -20 3z" fill="var(--shade)" />
      <path d="M22 78 q34 -12 72 0 l-4 -16 q-32 -8 -64 0z" fill="var(--maize)" />
      <ellipse cx="54" cy="128" rx="21" ry="26" fill="var(--maize)" />
      <path d="M45 138 l5 -20 M54 140 v-24 M63 138 l-5 -20" stroke="var(--paper)" strokeWidth="4" strokeLinecap="round" />

      {/* tall tin, sweetcorn */}
      <rect x="118" y="88" width="72" height="94" rx="4" fill="var(--steel)" />
      <rect x="118" y="100" width="72" height="70" fill="var(--maize)" />
      <circle cx="148" cy="135" r="19" fill="var(--paper)" />
      <path d="M148 120 q12 15 0 30 q-12 -15 0 -30z" fill="var(--leaf)" />
      <rect x="172" y="88" width="18" height="94" rx="4" fill="var(--shade)" />

      {/* stacked tins, beans */}
      {[84, 133].map((y) => (
        <g key={y}>
          <rect x="206" y={y} width="78" height="49" rx="4" fill="var(--steel)" />
          <rect x="206" y={y + 8} width="78" height="33" fill="var(--tomato)" />
          <rect x="216" y={y + 18} width="38" height="13" rx="6.5" fill="var(--paper)" />
          <rect x="266" y={y} width="18" height="49" rx="4" fill="var(--shade)" />
        </g>
      ))}

      {/* oil bottle */}
      <path d="M314 28 h18 v32 q0 10 9 18 q7 7 7 18 v80 q0 6 -6 6 h-38 q-6 0 -6 -6 v-80 q0 -11 7 -18 q9 -8 9 -18z" fill="var(--leaf)" />
      <rect x="311" y="18" width="24" height="16" rx="3" fill="var(--tomato)" />
      <rect x="298" y="112" width="50" height="42" fill="var(--paper)" />
      <path d="M332 60 q0 10 9 18 q7 7 7 18 v80 q0 6 -6 6 h-8 v-96 q-6 -10 -6 -26z" fill="var(--shade)" />

      {/* egg */}
      <path d="M375 148 c10 0 16 13 16 21 a16 14 0 0 1 -32 0 c0 -8 6 -21 16 -21z" fill="var(--paper)" />
      <path d="M382 151 q9 9 9 18 a16 14 0 0 1 -16 14 q13 -12 7 -32z" fill="var(--shade)" />

      {/* board */}
      <rect y="182" width="400" height="12" fill="var(--wood)" />
      <rect y="194" width="400" height="6" fill="var(--wood)" />
      <rect y="194" width="400" height="6" fill="var(--shade)" />
    </svg>
  )
}
