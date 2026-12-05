import type { CeilingTemplate, WallPanelTemplate, WindowTemplate } from '@dreamstudio/shared';
import type { LightTemplate } from '../lightFixtures';

/** Small front views of the wall panel templates (floor at the bottom). */
export function PanelPicture({ template }: { template: WallPanelTemplate }) {
  const accent = 'var(--color-accent)';
  return (
    <svg viewBox="0 0 120 56" className="h-14 w-full" aria-hidden>
      <rect
        x="0"
        y="0"
        width="120"
        height="56"
        rx="4"
        fill="currentColor"
        className="text-neutral-100"
      />
      <line
        x1="0"
        y1="52"
        x2="120"
        y2="52"
        stroke="currentColor"
        className="text-neutral-400"
        strokeWidth="1.5"
      />
      {template === 'flat' && <rect x="40" y="6" width="40" height="46" rx="1" fill="#d6c3a1" />}
      {template === 'fluted' &&
        Array.from({ length: 10 }, (_, i) => (
          <rect
            key={i}
            x={40 + i * 4}
            y="6"
            width="3"
            height="46"
            rx="1.5"
            fill="#efe9dc"
            stroke="#cfc8b8"
            strokeWidth="0.5"
          />
        ))}
      {template === 'slats' && (
        <>
          <rect x="40" y="6" width="40" height="46" fill="#1f1f1f" />
          {Array.from({ length: 7 }, (_, i) => (
            <rect key={i} x={41 + i * 5.6} y="6" width="3.4" height="46" fill="#a16207" />
          ))}
        </>
      )}
      {template === 'wainscot' && (
        <>
          <rect
            x="14"
            y="28"
            width="92"
            height="24"
            fill="#f4f4f2"
            stroke={accent}
            strokeWidth="1"
          />
          <rect x="12" y="26" width="96" height="3" fill={accent} />
          {[0, 1, 2].map((i) => (
            <rect
              key={i}
              x={18 + i * 30}
              y="32"
              width="24"
              height="15"
              fill="none"
              stroke={accent}
              strokeWidth="1"
            />
          ))}
        </>
      )}
    </svg>
  );
}

/** Small cross-section drawings of the false-ceiling templates (ceiling at the top). */
export function CeilingPicture({ template }: { template: CeilingTemplate }) {
  const stroke = 'currentColor';
  return (
    <svg viewBox="0 0 120 56" className="h-14 w-full text-neutral-500" aria-hidden>
      {/* Room ceiling and walls */}
      <path
        d="M4 10 H116 M4 10 V52 M116 10 V52"
        stroke={stroke}
        strokeWidth="1.5"
        fill="none"
        opacity="0.5"
      />
      {template === 'flat' && (
        <rect x="4" y="18" width="112" height="5" rx="1" fill="var(--color-accent)" />
      )}
      {template === 'border' && (
        <>
          <ellipse cx="60" cy="14" rx="32" ry="5" fill="#facc15" opacity="0.45" />
          <path
            d="M4 10 V28 H30 V20 M116 10 V28 H90 V20"
            stroke="var(--color-accent)"
            strokeWidth="4"
            fill="none"
            strokeLinejoin="round"
          />
        </>
      )}
      {template === 'tray' && (
        <path
          d="M4 30 H24 V20 H40 V10 M116 30 H96 V20 H80 V10"
          stroke="var(--color-accent)"
          strokeWidth="4"
          fill="none"
          strokeLinejoin="round"
        />
      )}
      {template === 'slats' &&
        Array.from({ length: 11 }, (_, i) => (
          <rect key={i} x={14 + i * 9} y="16" width="4" height="10" rx="1" fill="#a16207" />
        ))}
    </svg>
  );
}

/** Small front views of the window templates. */
export function WindowPicture({ template }: { template: WindowTemplate }) {
  const frame = 'var(--color-accent)';
  const glass = '#7dd3fc';
  return (
    <svg viewBox="0 0 120 56" className="h-14 w-full" aria-hidden>
      <rect
        x="0"
        y="0"
        width="120"
        height="56"
        rx="4"
        fill="currentColor"
        className="text-neutral-100"
      />
      {template === 'casement' && (
        <>
          <rect
            x="38"
            y="8"
            width="44"
            height="36"
            fill={glass}
            opacity="0.5"
            stroke={frame}
            strokeWidth="3"
          />
          <line x1="60" y1="8" x2="60" y2="44" stroke={frame} strokeWidth="3" />
          <rect x="34" y="44" width="52" height="3" fill={frame} opacity="0.6" />
        </>
      )}
      {template === 'sliding' && (
        <>
          <rect
            x="26"
            y="10"
            width="68"
            height="34"
            fill={glass}
            opacity="0.5"
            stroke={frame}
            strokeWidth="3"
          />
          <rect x="26" y="10" width="38" height="34" fill="none" stroke={frame} strokeWidth="2" />
          <path d="M70 27 h14 m-4 -4 l4 4 -4 4" stroke={frame} strokeWidth="2" fill="none" />
        </>
      )}
      {template === 'picture' && (
        <rect
          x="20"
          y="8"
          width="80"
          height="40"
          fill={glass}
          opacity="0.55"
          stroke={frame}
          strokeWidth="2.5"
        />
      )}
      {template === 'french' && (
        <>
          <rect
            x="38"
            y="4"
            width="44"
            height="52"
            fill={glass}
            opacity="0.5"
            stroke={frame}
            strokeWidth="3"
          />
          <line x1="60" y1="4" x2="60" y2="56" stroke={frame} strokeWidth="3" />
          <line x1="38" y1="44" x2="82" y2="44" stroke={frame} strokeWidth="3" />
        </>
      )}
    </svg>
  );
}

/** Small pictures of the light fixtures (ceiling at the top, a warm glow where the light goes). */
export function LightPicture({ template }: { template: LightTemplate }) {
  const metal = 'currentColor';
  const glow = '#ffd27a';
  return (
    <svg viewBox="0 0 120 56" className="h-14 w-full text-neutral-500" aria-hidden>
      <defs>
        <linearGradient id={`beam-${template}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={glow} stopOpacity="0.7" />
          <stop offset="1" stopColor={glow} stopOpacity="0" />
        </linearGradient>
      </defs>
      {['round', 'square', 'surface', 'track', 'pendant'].includes(template) && (
        <line x1="6" y1="6" x2="114" y2="6" stroke={metal} strokeWidth="1.5" opacity="0.5" />
      )}
      {template === 'round' && (
        <>
          <path d="M52 8 L68 8 L84 52 L36 52 Z" fill={`url(#beam-${template})`} />
          <rect x="50" y="5" width="20" height="3" rx="1.5" fill={metal} />
        </>
      )}
      {template === 'square' && (
        <>
          <path d="M51 8 L69 8 L84 52 L36 52 Z" fill={`url(#beam-${template})`} />
          <rect x="49" y="5" width="22" height="3" fill={metal} />
        </>
      )}
      {template === 'surface' && (
        <>
          <path d="M54 20 L66 20 L78 52 L42 52 Z" fill={`url(#beam-${template})`} />
          <rect x="53" y="6" width="14" height="14" rx="2" fill={metal} />
        </>
      )}
      {template === 'track' && (
        <>
          <rect x="22" y="6" width="76" height="4" rx="1" fill={metal} />
          {[34, 60, 86].map((x) => (
            <g key={x}>
              <path
                d={`M${x - 4} 20 L${x + 4} 20 L${x + 16} 52 L${x - 6} 52 Z`}
                fill={`url(#beam-${template})`}
              />
              <rect
                x={x - 4}
                y="10"
                width="8"
                height="11"
                rx="2"
                fill={metal}
                transform={`rotate(-15 ${x} 15)`}
              />
            </g>
          ))}
        </>
      )}
      {template === 'pendant' && (
        <>
          <line x1="60" y1="6" x2="60" y2="22" stroke={metal} strokeWidth="1.2" />
          <path d="M46 34 A14 12 0 0 1 74 34 Z" fill={metal} />
          <path d="M47 34 L73 34 L88 52 L32 52 Z" fill={`url(#beam-${template})`} />
          <circle cx="60" cy="33" r="3" fill={glow} />
        </>
      )}
      {template === 'wall' && (
        <>
          <line x1="40" y1="2" x2="40" y2="54" stroke={metal} strokeWidth="1.5" opacity="0.5" />
          <path
            d="M44 22 L52 22 L58 2 L42 2 Z"
            fill={`url(#beam-${template})`}
            transform="rotate(180 50 12)"
          />
          <path d="M44 34 L52 34 L58 54 L42 54 Z" fill={`url(#beam-${template})`} />
          <rect x="41" y="22" width="10" height="12" rx="1.5" fill={metal} />
        </>
      )}
      {template === 'floor-lamp' && (
        <>
          <ellipse cx="60" cy="26" rx="22" ry="14" fill={glow} opacity="0.35" />
          <path d="M50 14 L70 14 L74 28 L46 28 Z" fill="#efe6d6" stroke={metal} strokeWidth="0.8" />
          <line x1="60" y1="28" x2="60" y2="50" stroke={metal} strokeWidth="2" />
          <rect x="52" y="50" width="16" height="3" rx="1.5" fill={metal} />
        </>
      )}
      {template === 'table-lamp' && (
        <>
          <line x1="20" y1="48" x2="100" y2="48" stroke={metal} strokeWidth="2" opacity="0.5" />
          <ellipse cx="60" cy="28" rx="20" ry="12" fill={glow} opacity="0.35" />
          <path d="M51 18 L69 18 L72 30 L48 30 Z" fill="#efe6d6" stroke={metal} strokeWidth="0.8" />
          <path d="M56 30 L64 30 L66 47 L54 47 Z" fill={metal} />
        </>
      )}
    </svg>
  );
}
