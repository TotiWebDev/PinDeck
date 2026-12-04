/** The Boardcast Studio logo (same drawing as public/brand/logo.svg and app/icon.svg). */
export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden="true">
      <rect width="512" height="512" rx="116" fill="#b8336a"/>
  <g transform="translate(-14 22)">
  <g transform="rotate(-10 200 270)">
    <rect x="118" y="150" width="164" height="246" rx="26" fill="#f3c6d8"/>
  </g>
  <g transform="rotate(6 300 280)">
    <rect x="214" y="140" width="176" height="264" rx="28" fill="#ffffff"/>
    <path d="M214 168a28 28 0 0 1 28-28h120a28 28 0 0 1 28 28v100H214z" fill="#fcf0f5"/>
    <circle cx="344" cy="190" r="20" fill="#d4618f"/>
    <path d="M214 268l52-56 40 38 30-26 54 44z" fill="#6b1d3e"/>
    <rect x="238" y="298" width="112" height="18" rx="9" fill="#6b1d3e"/>
    <rect x="238" y="330" width="76" height="14" rx="7" fill="#d4618f"/>
  </g>
  </g>
  <path d="M378 106a46 46 0 0 1 46 46" fill="none" stroke="#ffffff" strokeWidth="18" strokeLinecap="round"/>
  <path d="M378 66a86 86 0 0 1 86 86" fill="none" stroke="#ffffff" strokeWidth="18" strokeLinecap="round" opacity=".55"/>
    </svg>
  );
}
