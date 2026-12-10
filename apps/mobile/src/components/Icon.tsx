import Svg, { Path } from 'react-native-svg';
import type { IconProps, IconWeight } from 'phosphor-react-native';
import { ArrowLeft } from 'phosphor-react-native/src/icons/ArrowLeft';
import { ArrowRight } from 'phosphor-react-native/src/icons/ArrowRight';
import { Bank } from 'phosphor-react-native/src/icons/Bank';
import { Bell } from 'phosphor-react-native/src/icons/Bell';
import { Car } from 'phosphor-react-native/src/icons/Car';
import { CaretRight } from 'phosphor-react-native/src/icons/CaretRight';
import { CaretDoubleLeft } from 'phosphor-react-native/src/icons/CaretDoubleLeft';
import { CaretDoubleRight } from 'phosphor-react-native/src/icons/CaretDoubleRight';
import { ChartLineUp } from 'phosphor-react-native/src/icons/ChartLineUp';
import { Check } from 'phosphor-react-native/src/icons/Check';
import { Clock } from 'phosphor-react-native/src/icons/Clock';
import { Scales } from 'phosphor-react-native/src/icons/Scales';
import { Hand } from 'phosphor-react-native/src/icons/Hand';
import { Pause } from 'phosphor-react-native/src/icons/Pause';
import { CalendarBlank } from 'phosphor-react-native/src/icons/CalendarBlank';
import { CheckCircle } from 'phosphor-react-native/src/icons/CheckCircle';
import { XCircle } from 'phosphor-react-native/src/icons/XCircle';
import { Info } from 'phosphor-react-native/src/icons/Info';
import { LockSimple } from 'phosphor-react-native/src/icons/LockSimple';
import { MagnifyingGlass } from 'phosphor-react-native/src/icons/MagnifyingGlass';
import { Coins } from 'phosphor-react-native/src/icons/Coins';
import { Compass } from 'phosphor-react-native/src/icons/Compass';
import { Copy } from 'phosphor-react-native/src/icons/Copy';
import { Cpu } from 'phosphor-react-native/src/icons/Cpu';
import { CreditCard } from 'phosphor-react-native/src/icons/CreditCard';
import { Cube } from 'phosphor-react-native/src/icons/Cube';
import { CurrencyBtc } from 'phosphor-react-native/src/icons/CurrencyBtc';
import { CurrencyCircleDollar } from 'phosphor-react-native/src/icons/CurrencyCircleDollar';
import { CurrencyDollar } from 'phosphor-react-native/src/icons/CurrencyDollar';
import { CurrencyEur } from 'phosphor-react-native/src/icons/CurrencyEur';
import { CurrencyJpy } from 'phosphor-react-native/src/icons/CurrencyJpy';
import { Drop } from 'phosphor-react-native/src/icons/Drop';
import { Envelope } from 'phosphor-react-native/src/icons/Envelope';
import { PaperPlaneTilt } from 'phosphor-react-native/src/icons/PaperPlaneTilt';
import { Flag } from 'phosphor-react-native/src/icons/Flag';
import { Flame } from 'phosphor-react-native/src/icons/Flame';
import { Globe } from 'phosphor-react-native/src/icons/Globe';
import { House } from 'phosphor-react-native/src/icons/House';
import { Lightning } from 'phosphor-react-native/src/icons/Lightning';
import { Percent } from 'phosphor-react-native/src/icons/Percent';
import { Pill } from 'phosphor-react-native/src/icons/Pill';
import { Plus } from 'phosphor-react-native/src/icons/Plus';
import { PlusCircle } from 'phosphor-react-native/src/icons/PlusCircle';
import { Robot } from 'phosphor-react-native/src/icons/Robot';
import { ShieldCheck } from 'phosphor-react-native/src/icons/ShieldCheck';
import { Sparkle } from 'phosphor-react-native/src/icons/Sparkle';
import { TrendDown } from 'phosphor-react-native/src/icons/TrendDown';
import { User } from 'phosphor-react-native/src/icons/User';
import { Users } from 'phosphor-react-native/src/icons/Users';
import { X } from 'phosphor-react-native/src/icons/X';
import { GearSix } from 'phosphor-react-native/src/icons/GearSix';
import { Star } from 'phosphor-react-native/src/icons/Star';
import { DotsThree } from 'phosphor-react-native/src/icons/DotsThree';
import { colors } from '@/lib/theme';
import { Glyph } from './icons';

export type IconName = 'explore' | 'activity' | 'profile' | 'offline' | 'back' | 'close' | 'settings' | 'watch' | 'deposit' | 'withdraw' | 'move' | 'trend-up' | 'home' | 'compass' | 'plus' | 'user' | 'mail' | 'card' | 'bank' | 'dollar' | 'arrow-left' | 'arrow-right' | 'share' | 'copy' | 'bolt' | 'check' | 'x' | 'shield' | 'bell' | 'sparkle' | 'chevron-right' | 'chevrons-left' | 'chevrons-right' | 'flag' | 'plus-circle' | 'chip' | 'zap' | 'bar' | 'percent' | 'pill' | 'car' | 'coin' | 'globe' | 'clock' | 'users' | 'bank-columns' | 'trend-down' | 'robot' | 'eur' | 'jpy' | 'usd' | 'drop' | 'flame' | 'cube' | 'chart-up' | 'search' | 'apple' | 'google' | 'more' | 'gear' | 'star' | 'info' | 'check-circle' | 'x-circle' | 'scale' | 'hand' | 'pause' | 'calendar' | 'lock';
export type { IconWeight };

// Phosphor icons (phosphor-react-native), imported one by one so the bundle
// only carries what we use. Apple and Google keep their real brand marks.
const MAP: Partial<Record<IconName, React.FC<IconProps>>> = {
  'home': House,
  'compass': Compass,
  'plus': Plus,
  'user': User,
  'search': MagnifyingGlass,
  'mail': Envelope,
  'card': CreditCard,
  'bank': Bank,
  'dollar': CurrencyCircleDollar,
  'arrow-left': ArrowLeft,
  'arrow-right': ArrowRight,
  'share': PaperPlaneTilt,
  'copy': Copy,
  'bolt': Lightning,
  'check': Check,
  'x': X,
  'more': DotsThree,
  'gear': GearSix,
  'star': Star,
  'info': Info,
  'check-circle': CheckCircle,
  'x-circle': XCircle,
  'scale': Scales,
  'hand': Hand,
  'pause': Pause,
  'calendar': CalendarBlank,
  'lock': LockSimple,
  'shield': ShieldCheck,
  'bell': Bell,
  'sparkle': Sparkle,
  'chevron-right': CaretRight,
  'chevrons-left': CaretDoubleLeft,
  'chevrons-right': CaretDoubleRight,
  'flag': Flag,
  'plus-circle': PlusCircle,
  'chip': Cpu,
  'zap': Lightning,
  'bar': Coins,
  'percent': Percent,
  'pill': Pill,
  'car': Car,
  'coin': CurrencyBtc,
  'globe': Globe,
  'clock': Clock,
  'users': Users,
  'bank-columns': Bank,
  'trend-down': TrendDown,
  'robot': Robot,
  'eur': CurrencyEur,
  'jpy': CurrencyJpy,
  'usd': CurrencyDollar,
  'drop': Drop,
  'flame': Flame,
  'cube': Cube,
  'chart-up': ChartLineUp,
};

/**
 * UI chrome uses Foresia's own glyphs (components/icons.tsx); old names point at the new
 * drawings so call sites don't change. Asset and topic glyphs inside logos (car, pill,
 * chip, coins, robot, currencies) stay Phosphor duotone: they're content, not chrome.
 */
const OWN: Partial<Record<IconName, string>> = {
  home: 'home', compass: 'explore', explore: 'explore', bell: 'activity', activity: 'activity', offline: 'offline',
  user: 'profile', profile: 'profile', plus: 'plus', 'arrow-left': 'back', back: 'back', 'arrow-right': 'forward',
  'chevron-right': 'chevron-right', 'chevrons-left': 'chevrons-left', 'chevrons-right': 'chevrons-right', x: 'close', close: 'close',
  share: 'share', deposit: 'deposit', withdraw: 'withdraw', more: 'more', search: 'search', gear: 'settings', settings: 'settings',
  star: 'watch', watch: 'watch', check: 'check', 'check-circle': 'check-circle', 'x-circle': 'x-circle', 'plus-circle': 'plus-circle',
  lock: 'lock', info: 'info', clock: 'clock', calendar: 'calendar', bank: 'bank', 'bank-columns': 'bank', dollar: 'coin',
  bolt: 'move', move: 'move', pause: 'pause', hand: 'hand', scale: 'scale', users: 'users', 'trend-up': 'trend-up', 'trend-down': 'trend-down',
  flag: 'flag', mail: 'mail', card: 'card', copy: 'copy', shield: 'shield', sparkle: 'sparkle',
};

/**
 * `weight`: regular for most UI, 'fill' for active states (own glyphs with a filled
 * variant), 'duotone' for topic tiles. `strokeWidth` is kept for older call sites: 2.2+ means bold.
 */
export function Icon({ name, size = 22, color = colors.ink, weight, strokeWidth }: { name: IconName; size?: number; color?: string; weight?: IconWeight; strokeWidth?: number }) {
  if (name === 'apple' || name === 'google') {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24">
        {name === 'apple' ? <Path fill={color} d="M16.4 12.6c0-2.4 2-3.6 2.1-3.7-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-1.9-.9-3.2-.8-1.6 0-3.2 1-4 2.5-1.7 3-.4 7.4 1.2 9.8.8 1.2 1.8 2.5 3 2.4 1.2 0 1.7-.8 3.1-.8 1.5 0 1.9.8 3.2.8 1.3 0 2.2-1.2 3-2.4.9-1.4 1.3-2.7 1.3-2.8 0 0-2.5-1-2.5-4zM14 5.6c.7-.8 1.1-1.9 1-3-1 0-2.1.7-2.8 1.5-.6.7-1.2 1.8-1 2.9 1.1.1 2.1-.6 2.8-1.4z" /> : <><Path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3z" /><Path fill="#34A853" d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22z" /><Path fill="#FBBC05" d="M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1a10 10 0 0 0 0 9.2z" /><Path fill="#EA4335" d="M12 6c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.4L6.4 10C7.2 7.7 9.4 6 12 6z" /></>}
      </Svg>
    );
  }
  const bold = weight === 'bold' || (!weight && !!strokeWidth && strokeWidth >= 2.2);
  const own = OWN[name];
  if (own) return <Glyph name={own} size={size} color={color} filled={weight === 'fill'} weight={bold ? 1.25 : 1} />;
  const C = MAP[name] ?? Info;
  return <C size={size} color={color} weight={weight ?? (bold ? 'bold' : 'regular')} />;
}
