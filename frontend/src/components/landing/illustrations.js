/**
 * Flat, outlined spot illustrations for the marketing page. They are static,
 * hand-written SVG (no user data), so building them from markup is safe.
 * Parts tagged class="bob" / "bob-2" float gently via CSS.
 */
const INK = '#16141c'
const Y = '#ffd43b'
const G = '#22c55e'
const P = '#c04ff2'
const B = '#4f46e5'
const K = '#f472b6'

function art(viewBox, markup, label) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', viewBox)
  svg.setAttribute('class', 'illo')
  svg.setAttribute('role', 'img')
  svg.setAttribute('aria-label', label)
  svg.innerHTML = markup
  return svg
}

const line = `stroke="${INK}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"`

/** Phone with a refreshing follower count and chat bubbles. */
export const illoSync = () =>
  art(
    '0 0 320 260',
    `
    <g class="bob-2"><path d="M40 40 h70 a16 16 0 0 1 16 16 v30 a16 16 0 0 1 -16 16 h-44 l-18 16 v-16 h-8 a16 16 0 0 1 -16 -16 v-30 a16 16 0 0 1 16 -16z" fill="${G}" ${line}/>
      <path d="M61 66 c0 -10 15 -10 15 0 c0 -10 15 -10 15 0 c0 10 -15 18 -15 22 c0 -4 -15 -12 -15 -22z" fill="${K}" ${line} stroke-width="4"/></g>
    <rect x="112" y="60" width="104" height="180" rx="20" fill="${Y}" ${line}/>
    <rect x="124" y="82" width="80" height="128" rx="8" fill="#fff" ${line} stroke-width="4"/>
    <circle cx="164" cy="116" r="18" fill="${P}" ${line} stroke-width="4"/>
    <rect x="138" y="146" width="52" height="8" rx="4" fill="${INK}"/>
    <rect x="146" y="162" width="36" height="6" rx="3" fill="#c9c6d2"/>
    <rect x="136" y="180" width="56" height="18" rx="9" fill="${G}" ${line} stroke-width="3"/>
    <g class="spin-slow" style="transform-origin:262px 92px">
      <path d="M238 92 a24 24 0 0 1 41 -17" fill="none" ${line} stroke="${B}" stroke-width="8"/>
      <path d="M286 92 a24 24 0 0 1 -41 17" fill="none" ${line} stroke="${B}" stroke-width="8"/>
      <path d="M272 64 l9 10 -12 4z" fill="${B}" stroke="${B}" stroke-width="4" stroke-linejoin="round"/>
      <path d="M252 120 l-9 -10 12 -4z" fill="${B}" stroke="${B}" stroke-width="4" stroke-linejoin="round"/>
    </g>
    <g class="bob"><rect x="222" y="160" width="84" height="40" rx="20" fill="#fff" ${line}/>
      <text x="264" y="187" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-weight="800" font-size="18" fill="${G}">+1.2K</text></g>`,
    'A phone showing a creator profile with refreshing follower numbers',
  )

/** Growth board with three tier bars and rising arrows. */
export const illoTiers = () =>
  art(
    '0 0 320 260',
    `
    <rect x="34" y="48" width="252" height="176" rx="18" fill="#fff" ${line}/>
    <rect x="34" y="48" width="252" height="34" rx="18" fill="${G}" ${line}/>
    <circle cx="60" cy="65" r="6" fill="#fff"/><circle cx="80" cy="65" r="6" fill="#fff"/>
    <rect class="grow-bar" style="--h:1" x="74" y="150" width="44" height="50" rx="8" fill="${B}" ${line} stroke-width="4"/>
    <rect class="grow-bar" style="--h:1" x="138" y="122" width="44" height="78" rx="8" fill="${Y}" ${line} stroke-width="4"/>
    <rect class="grow-bar" style="--h:1" x="202" y="96" width="44" height="104" rx="8" fill="${P}" ${line} stroke-width="4"/>
    <line x1="58" y1="200" x2="262" y2="200" ${line}/>
    <g class="bob"><path d="M262 30 l22 -22 22 22 h-12 v26 h-20 v-26z" fill="${K}" ${line} stroke-width="4"/></g>
    <g class="bob-2"><path d="M14 120 l16 -16 16 16 h-9 v20 h-14 v-20z" fill="${Y}" ${line} stroke-width="4"/></g>`,
    'A chart with three bars for Micro, Macro and Mega tiers',
  )

/** Price tag with a rupee sign, on top of a coin stack. */
export const illoRates = () =>
  art(
    '0 0 320 260',
    `
    <g><ellipse cx="226" cy="214" rx="54" ry="16" fill="${Y}" ${line}/>
      <path d="M172 214 v-18 M280 214 v-18" ${line}/>
      <ellipse cx="226" cy="196" rx="54" ry="16" fill="${Y}" ${line}/>
      <path d="M172 196 v-18 M280 196 v-18" ${line}/>
      <ellipse cx="226" cy="178" rx="54" ry="16" fill="${Y}" ${line}/></g>
    <g class="bob"><path d="M60 70 h110 l50 50 -50 50 h-110 a14 14 0 0 1 -14 -14 v-72 a14 14 0 0 1 14 -14z" fill="${K}" ${line} transform="rotate(-12 130 120)"/>
      <circle cx="176" cy="108" r="8" fill="#fff" ${line} stroke-width="4"/>
      <text x="108" y="140" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-weight="800" font-size="56" fill="${INK}" transform="rotate(-12 108 120)">₹</text></g>
    <g class="bob-2"><circle cx="58" cy="210" r="22" fill="${G}" ${line}/><path d="M48 210 l7 7 13 -14" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></g>`,
    'A price tag with a rupee sign and a stack of coins',
  )

/** Megaphone with sound lines and confetti. */
export const illoCampaign = () =>
  art(
    '0 0 320 260',
    `
    <g class="tilt-loop" style="transform-origin:130px 140px">
      <path d="M70 116 l120 -56 v160 l-120 -56z" fill="${P}" ${line}/>
      <rect x="40" y="110" width="36" height="52" rx="10" fill="${G}" ${line}/>
      <path d="M82 162 l14 52 h26 l-12 -46" fill="${Y}" ${line}/>
      <ellipse cx="190" cy="140" rx="14" ry="80" fill="${B}" ${line}/>
    </g>
    <path class="pulse-line" d="M226 96 q20 -14 40 -10 M232 140 h44 M226 184 q20 14 40 10" fill="none" ${line} stroke-width="6"/>
    <g class="bob"><rect x="250" y="30" width="16" height="16" rx="3" fill="${Y}" ${line} stroke-width="3" transform="rotate(20 258 38)"/></g>
    <g class="bob-2"><circle cx="290" cy="220" r="9" fill="${K}" ${line} stroke-width="3"/><path d="M40 40 l10 18 -20 0z" fill="${G}" ${line} stroke-width="3"/></g>`,
    'A megaphone announcing a campaign',
  )

/** Three interlocking puzzle pieces: your tools fitting together. */
export const illoPuzzle = () => {
  const piece = (x, y, rot, fill, cls) =>
    `<g class="${cls}"><path transform="translate(${x} ${y}) rotate(${rot} 60 60)" d="M0 0 H45 a15 15 0 1 1 30 0 H120 V45 a15 15 0 1 1 0 30 V120 H0 Z" fill="${fill}" ${line}/></g>`
  return art(
    '-20 -30 420 300',
    `
    <circle cx="190" cy="130" r="120" fill="${Y}" opacity="0.35"/>
    ${piece(40, 70, -10, P, 'bob')}
    ${piece(150, 40, 6, G, 'bob-2')}
    ${piece(230, 120, -4, B, 'bob')}
    <path d="M30 20 l6 14 14 6 -14 6 -6 14 -6 -14 -14 -6 14 -6z" fill="${K}" ${line} stroke-width="3"/>
    <path d="M350 20 l5 10 10 5 -10 5 -5 10 -5 -10 -10 -5 10 -5z" fill="${Y}" ${line} stroke-width="3"/>`,
    'Puzzle pieces fitting together',
  )
}
