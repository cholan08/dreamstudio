import { useId } from 'react';

/*
 * The Lov-it product logo ("The Fit"), drawn from the supplied brand files
 * (`Lov-it-final-navy/logo/svg`, favicon art in `web/favicon.svg`). Paths are copied as they
 * are: never retype, recolour or rearrange the mark (brand rules). Only the brand's own
 * colourways are offered: `light` = for light backgrounds, `dark` = for dark backgrounds.
 * The supplied files carry one wall width (44 units) of clear space; here the view box is
 * tight, so leave about a third of the logo's height free around it.
 */

const COLOURS = {
  light: { walls: '#1E4089', ink: '#14213D', module: '#E8483F' },
  dark: { walls: '#6B83BA', ink: '#FFFFFF', module: '#E8483F' },
} as const;

/** Symbol: two walls (L) with a 45° joint and the coral module, on a 140-unit square. */
const SYMBOL_CLIP = 'M0 0H140V140H26A26 26 0 0 1 0 114V0Z';
const WALL_UPRIGHT = 'M0 0H44V93L0 137Z';
const WALL_FLOOR = 'M3 140L47 96H140V140Z';
/** Below 32 px the brand drops the joint: both walls as one shape (favicon art). */
const WALLS_NO_JOINT = 'M0 0H44V96H140V140H26A26 26 0 0 1 0 114Z';
const MODULE = 'M68 0H114A26 26 0 0 1 140 26V72H94A26 26 0 0 1 68 46V0Z';

/** Wordmark "Lov-it", 460 × 140 units; the dot of the i is a coral module. */
const WORD_L = 'M0 0H22V118H76V140H0Z';
const WORD_O =
  'M120 40H152A34 34 0 0 1 186 74V106A34 34 0 0 1 152 140H120A34 34 0 0 1 86 106V74A34 34 0 0 1 120 40ZM122 62H150A14 14 0 0 1 164 76V104A14 14 0 0 1 150 118H122A14 14 0 0 1 108 104V76A14 14 0 0 1 122 62Z';
const WORD_V =
  'M194.00 40.00L219.08 40.00L246.00 107.30L272.92 40.00L298.00 40.00L258.00 140.00L234.00 140.00Z';
const WORD_HYPHEN = 'M306 79.0h40v22h-40Z';
const WORD_I = 'M360 40h22v100h-22Z';
const WORD_I_DOT = 'M359 0H375A8 8 0 0 1 383 8V24H367A8 8 0 0 1 359 16V0Z';
const WORD_T =
  'M408.00 30.00L430.00 8.00L430.00 40.00L460.00 40.00L460.00 62.00L430.00 62.00L430.00 118.00L460.00 118.00L460.00 140.00L408.00 140.00L408.00 62.00L398.00 62.00L398.00 40.00L408.00 40.00Z';

/** Gap between symbol and wordmark in the primary logo (52 units) — wordmark starts at 192. */
const WORDMARK_X = 192;

type Colours = (typeof COLOURS)[keyof typeof COLOURS];

function Mark({
  colours,
  compact,
  clipId,
}: {
  colours: Colours;
  compact: boolean;
  clipId: string;
}) {
  return (
    <>
      {compact ? (
        <path d={WALLS_NO_JOINT} fill={colours.walls} />
      ) : (
        <>
          <defs>
            <clipPath id={clipId}>
              <path d={SYMBOL_CLIP} />
            </clipPath>
          </defs>
          <g clipPath={`url(#${clipId})`}>
            <path d={WALL_UPRIGHT} fill={colours.walls} />
            <path d={WALL_FLOOR} fill={colours.walls} />
          </g>
        </>
      )}
      <path d={MODULE} fill={colours.module} />
    </>
  );
}

function Wordmark({ colours }: { colours: Colours }) {
  return (
    <>
      <path d={WORD_L} fill={colours.ink} />
      <path d={WORD_O} fill={colours.ink} fillRule="evenodd" />
      <path d={WORD_V} fill={colours.ink} />
      <path d={WORD_HYPHEN} fill={colours.ink} />
      <path d={WORD_I} fill={colours.ink} />
      <path d={WORD_I_DOT} fill={colours.module} />
      <path d={WORD_T} fill={colours.ink} />
    </>
  );
}

const VIEW_BOX = {
  primary: `0 0 ${WORDMARK_X + 460} 140`,
  symbol: '0 0 140 140',
  wordmark: '0 0 460 140',
} as const;

/**
 * Lov-it logo. Size it with a height class (`h-6`); the width follows.
 * - `primary`: symbol + wordmark (at least 96 px wide);
 * - `symbol`: the mark alone — pass `compact` when it is shown under 32 px;
 * - `wordmark`: the name alone.
 */
export function LovitLogo({
  variant = 'primary',
  on = 'light',
  compact = false,
  decorative = false,
  className,
}: {
  variant?: keyof typeof VIEW_BOX;
  on?: keyof typeof COLOURS;
  compact?: boolean;
  /** True when the name is already written next to it (screen readers skip the logo). */
  decorative?: boolean;
  className?: string;
}) {
  // useId gives characters that are awkward inside url(#…); keep letters, digits, - and _.
  const clipId = `lovit-joint-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const colours = COLOURS[on];
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={VIEW_BOX[variant]}
      className={className}
      {...(decorative ? { 'aria-hidden': true } : { role: 'img', 'aria-label': 'Lov-it' })}
    >
      {variant !== 'wordmark' && <Mark colours={colours} compact={compact} clipId={clipId} />}
      {variant === 'wordmark' && <Wordmark colours={colours} />}
      {variant === 'primary' && (
        <g transform={`translate(${WORDMARK_X} 0)`}>
          <Wordmark colours={colours} />
        </g>
      )}
    </svg>
  );
}
