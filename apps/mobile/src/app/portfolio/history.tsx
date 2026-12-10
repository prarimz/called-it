import { NeedsAccount } from '@/components/NeedsAccount';
import { Activity } from '../(tabs)/activity';

/** Portfolio → History: every dollar in, out and traded, by month, with a way back to Portfolio. */
export default function PortfolioHistory() {
  return (
    <NeedsAccount>
      <Activity history />
    </NeedsAccount>
  );
}
