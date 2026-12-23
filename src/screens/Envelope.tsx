/** A hand-drawn envelope sealed with a red stamp. */
export function Envelope() {
  return (
    <svg className="envelope" viewBox="0 0 270 190" aria-hidden="true" focusable="false">
      <ellipse className="shadow" cx="135" cy="184" rx="92" ry="4" />
      <path className="line" d="M14 18Q135 10 256 16Q260 92 254 170Q135 176 17 171Q11 95 14 18Z" />
      <rect className="slip" x="42" y="30" width="186" height="120" rx="3" />
      {/* front pocket: its top edge matches the flap, so closed shows one pair of lines */}
      <path className="line" d="M14 18Q80 66 135 104Q196 60 256 16Q260 92 254 170Q135 176 17 171Q11 95 14 18Z" />
      <path className="flap line" d="M14 18Q80 66 135 104Q196 60 256 16" />
      <g className="seal" transform="translate(135 98) rotate(-7)">
        <rect className="seal-paper" x="-21" y="-25" width="42" height="50" />
        <rect className="seal-edge" x="-21" y="-25" width="42" height="50" />
        <path className="seal-mark" d="M0-11V11M-9.5-5.5 9.5 5.5M-9.5 5.5 9.5-5.5M-3-8 0-5 3-8M-3 8 0 5 3 8" />
      </g>
    </svg>
  )
}
