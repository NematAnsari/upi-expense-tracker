// Small drawings for empty screens, in the app's greens, shown by EmptyState
// and ErrorState (ScreenStates.js).
//   search: a magnifier over leaves (nothing matches)
//   empty:  a wallet with a ₹ coin (nothing added yet)
//   error:  a cloud with a small warning mark (could not load)

import Svg, { Circle, Ellipse, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { colors } from '../../constants/theme';

const DEEP = colors.primary;
const LEAF = '#7CC495';
const PALE = colors.primarySoft;

function Leaves() {
  return (
    <G>
      <Path d="M30 118c-6-18 4-34 22-38-2 18-8 32-22 38z" fill={LEAF} />
      <Path d="M30 118c8-12 14-22 22-38" stroke={DEEP} strokeWidth={2} fill="none" strokeLinecap="round" />
      <Path d="M150 120c8-16 0-32-18-38 0 18 6 32 18 38z" fill={LEAF} opacity={0.8} />
      <Path d="M150 120c-6-12-12-24-18-38" stroke={DEEP} strokeWidth={2} fill="none" strokeLinecap="round" />
    </G>
  );
}

const DRAWINGS = {
  search: () => (
    <>
      <Leaves />
      <Circle cx={86} cy={74} r={30} fill={colors.surface} stroke={DEEP} strokeWidth={6} />
      <Circle cx={86} cy={74} r={18} fill={PALE} />
      <Path d="M76 66a12 12 0 0 1 12-6" stroke={colors.surface} strokeWidth={4} strokeLinecap="round" fill="none" />
      <Path d="M108 96l22 22" stroke={DEEP} strokeWidth={10} strokeLinecap="round" />
    </>
  ),
  empty: () => (
    <>
      <Leaves />
      <Rect x={46} y={58} width={88} height={60} rx={12} fill={DEEP} />
      <Rect x={46} y={50} width={80} height={18} rx={8} fill={LEAF} />
      <Rect x={104} y={78} width={34} height={22} rx={8} fill={colors.dark} />
      <Circle cx={116} cy={89} r={4} fill={LEAF} />
      <Circle cx={72} cy={42} r={16} fill="#F4C95D" stroke="#D9A93A" strokeWidth={3} />
      <SvgText x={72} y={48} fontSize={17} fontWeight="700" fill="#8A5A00" textAnchor="middle">
        ₹
      </SvgText>
    </>
  ),
  error: () => (
    <>
      <Leaves />
      <Path
        d="M56 104h68a22 22 0 0 0 2-44 30 30 0 0 0-56-6 20 20 0 0 0-14 50z"
        fill={colors.surface}
        stroke={DEEP}
        strokeWidth={5}
        strokeLinejoin="round"
      />
      <Path d="M90 66v18" stroke={colors.warning} strokeWidth={6} strokeLinecap="round" />
      <Circle cx={90} cy={94} r={3.5} fill={colors.warning} />
    </>
  ),
};

/** One drawing on a soft mint circle. art: 'search' | 'empty' | 'error'. */
export function Illustration({ art = 'empty' }) {
  const draw = DRAWINGS[art] ?? DRAWINGS.empty;
  return (
    <Svg width={160} height={128} viewBox="0 0 180 144" accessible={false}>
      <Ellipse cx={90} cy={80} rx={74} ry={62} fill={PALE} />
      <Ellipse cx={90} cy={132} rx={46} ry={5} fill={colors.border} />
      {draw()}
    </Svg>
  );
}
