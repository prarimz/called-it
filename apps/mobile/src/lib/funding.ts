/**
 * Money in and out: where it comes from and where it goes. Add money and Withdraw only
 * talk to `rails`, so the real bank, card and Apple Pay rails replace `sampleRails` in one
 * place when trading ships. USDC stays the on-chain wallet flow in Add money.
 */

import type { IconName } from '@/components/Icon';

export type SourceKind = 'bank' | 'card' | 'apple_pay' | 'usdc';

export interface FundingSource {
  id: string;
  kind: SourceKind;
  /** "Chase checking", "Visa debit", "Apple Pay". */
  name: string;
  last4?: string;
  /** When added money lands in your cash. */
  arrives: string;
  /** Can money be sent back here? (Withdrawals go to a bank account.) */
  canWithdraw: boolean;
}

export interface MoneyRails {
  sources(): FundingSource[];
  /** The fee for adding `amount` from a source. */
  fee(source: FundingSource, amount: number): number;
  /** How long a withdrawal takes to reach the account. */
  withdrawArrives: string;
}

/** "Chase checking ••4821" */
export const sourceLabel = (s: Pick<FundingSource, 'name' | 'last4'>) => (s.last4 ? `${s.name} ••${s.last4}` : s.name);

export const KIND_LABEL: Record<SourceKind, string> = {
  bank: 'Bank account',
  card: 'Debit card',
  apple_pay: 'Apple Pay',
  usdc: 'Crypto wallet (USDC)',
};

export const SOURCE_ICON: Record<SourceKind, IconName> = { bank: 'bank', card: 'card', apple_pay: 'apple', usdc: 'dollar' };

const SAMPLE: FundingSource[] = [
  { id: 'bank-4821', kind: 'bank', name: 'Chase checking', last4: '4821', arrives: 'Instantly', canWithdraw: true },
  { id: 'card-0392', kind: 'card', name: 'Visa debit', last4: '0392', arrives: 'Instantly', canWithdraw: false },
  { id: 'apple-pay', kind: 'apple_pay', name: 'Apple Pay', arrives: 'Instantly', canWithdraw: false },
  { id: 'usdc', kind: 'usdc', name: 'USDC wallet', arrives: 'After one network confirmation', canWithdraw: false },
];

/** The preview's rails: a sample bank account, card and Apple Pay; deposits land at once, free. */
const sampleRails: MoneyRails = {
  sources: () => SAMPLE,
  fee: () => 0,
  withdrawArrives: '1–2 business days',
};

export const rails: MoneyRails = sampleRails;

export const sourceById = (id: string | undefined) => rails.sources().find((s) => s.id === id);
/** Where withdrawals go: the first bank account. */
export const payoutAccount = () => rails.sources().find((s) => s.canWithdraw);
