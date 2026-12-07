import { useEffect, useRef, useState } from 'react';
import { fetchBalance } from './sync';

/**
 * Real USDC on the user's account, polled while the screen is open. Ported
 * from topblock's payment watcher: a deposit is a chain read, not a callback,
 * so we ask every 6s, and back off to 30s when a read fails so a rate-limited
 * RPC isn't hammered. `arrived` is the size of the last increase seen.
 */
export function useUsdcBalance(address: string | undefined, { every = 6000 }: { every?: number } = {}) {
  const [usdc, setUsdc] = useState<number | null>(null);
  const [arrived, setArrived] = useState<number | null>(null);
  const last = useRef<number | null>(null);

  useEffect(() => {
    if (!address) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    let delay = every;
    const poll = async () => {
      const b = await fetchBalance(address);
      if (!alive) return;
      if (b) {
        delay = every;
        if (last.current !== null && b.usdc > last.current + 0.000001) setArrived(b.usdc - last.current);
        last.current = b.usdc;
        setUsdc(b.usdc);
      } else {
        // A failed read is not a missing deposit. Keep watching, less eagerly.
        delay = Math.min(delay * 2, 30000);
      }
      if (alive) timer = setTimeout(poll, delay);
    };
    void poll();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [address, every]);

  return { usdc, arrived, clearArrived: () => setArrived(null) };
}
