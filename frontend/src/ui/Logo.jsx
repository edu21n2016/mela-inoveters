// Mela mark: an open door (መላ = a way out) with a lit candle inside.
// Shown ONLY inside the private screens (locked files, PIN sheet), never on the calculator.
export default function Logo({ size = 48, className = '' }) {
  return (
    <svg className={`logo ${className}`} width={size} height={size} viewBox="96 110 208 236" aria-hidden="true" focusable="false">
      <circle cx="200" cy="196" r="62" fill="#f29d38" opacity="0.18" />
      <path d="M128 330 V186 a72 72 0 0 1 144 0 V330" fill="none" stroke="#1c1b1a" strokeWidth="30" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M200 146 C224 178 238 200 229 220 A30 30 0 0 1 171 220 C162 200 176 178 200 146 Z" fill="#f29d38" />
      <path d="M200 184 C210 199 216 209 212 220 A12.5 12.5 0 0 1 188 220 C184 209 190 199 200 184 Z" fill="#ffd9a8" />
      <path d="M200 236 V248" stroke="#1c1b1a" strokeWidth="5" strokeLinecap="round" />
      <rect x="181" y="250" width="38" height="66" rx="9" fill="#1c1b1a" />
    </svg>
  );
}
