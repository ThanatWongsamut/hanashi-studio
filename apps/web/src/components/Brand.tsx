export function Logo() {
  return (
    <svg width="39" height="39" viewBox="0 0 40 40" aria-hidden="true">
      <path fill="currentColor" d="M20 1A18.5 18.5 0 1 1 10 35L2 37l2-8A18.5 18.5 0 0 1 20 1Z" />
      <path
        d="M9 18v4m5-9v14m6-18v21m6-16v11m5-8v4"
        fill="none"
        stroke="white"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
export function Landscape() {
  return (
    <svg className="landscape" viewBox="0 0 560 145" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="fade">
          <stop stopColor="white" stopOpacity="0" />
          <stop offset=".22" stopColor="white" />
          <stop offset=".87" stopColor="white" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="mist" x2="0" y2="1">
          <stop offset=".55" stopColor="white" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <mask id="sides">
          <rect width="560" height="145" fill="url(#fade)" />
        </mask>
        <mask id="bottom">
          <rect width="560" height="145" fill="url(#mist)" />
        </mask>
        <filter id="paper">
          <feTurbulence type="fractalNoise" baseFrequency=".46" numOctaves="3" stitchTiles="stitch" />
        </filter>
        <filter id="rough">
          <feTurbulence baseFrequency=".075" numOctaves="3" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="5" />
        </filter>
        <g id="pine" fill="#838879">
          <path d="m0 0-3 7 1-1-3 6 2-1-4 6h6v4h2v-4h6l-4-6 2 1-4-7 2 2Z" />
        </g>
      </defs>
      <g mask="url(#sides)">
        <g mask="url(#bottom)">
          <circle cx="358" cy="67" r="38" fill="#ed785c" />
          <g filter="url(#rough)">
            <path
              fill="#dfddcf"
              d="M0 93 76 89 100 80 127 87 157 79 179 81 219 69 250 70 334 91 372 68 390 71 439 54 504 79 560 72V140H0Z"
            />
            <path
              fill="#bbc1b8"
              d="M30 129 117 103 164 88 199 76 239 57 263 40 285 40 309 57 349 76 399 95 463 115 542 141H30Z"
            />
            <path
              fill="#fdfaf2"
              d="m239 57 24-17h22l24 17 24 12-24-6 7 6-21-10 3 6-16-13 5 12-14-12-11 14 4-11-31 25 15-19-21 10 14-13-29 13Z"
            />
            <path fill="#929d95" opacity=".4" d="M275 49 297 73 289 71 304 86 366 122 227 126Z" />
            <path
              fill="#a5aa9f"
              d="M0 106 43 97 77 91 94 93 138 108 166 102 210 113 272 121 333 99 376 87 414 90 455 76 512 69 560 55V149H0Z"
            />
            <path
              fill="#fbfaf6"
              opacity=".62"
              d="M20 88 245 98 51 94ZM187 111 474 94 325 108ZM352 80 552 77 414 85Z"
            />
            <path fill="#858d82" d="m0 100 101 7 57 17 92 3 106-10 71-20 71-7 62-18v76H0Z" />
            <g opacity=".95">
              <use href="#pine" transform="translate(412 90) scale(.8)" />
              <use href="#pine" transform="translate(421 83)" />
              <use href="#pine" transform="translate(433 78) scale(1.2)" />
              <use href="#pine" transform="translate(447 82)" />
              <use href="#pine" transform="translate(466 68) scale(1.6)" />
              <use href="#pine" transform="translate(488 68) scale(1.8)" />
              <use href="#pine" transform="translate(507 51) scale(2.6)" />
            </g>
          </g>
          <g stroke="#75776d" strokeWidth="1.5" strokeLinecap="round">
            <path d="M144 47q6-1 10 4 3-7 10-8M177 35q4 0 7 3 3-5 8-5M184 54q4 0 6 2 2-4 6-4" />
          </g>
          <rect
            width="560"
            height="145"
            opacity=".18"
            filter="url(#paper)"
            style={{ mixBlendMode: 'multiply' }}
          />
        </g>
      </g>
    </svg>
  );
}
