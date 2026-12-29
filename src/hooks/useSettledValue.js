import { useEffect, useState } from 'react';

/**
 * `value` once it has stopped changing for `waitMs`. A search box shows each
 * letter at once, while the list behind it is read again only when typing pauses.
 */
export function useSettledValue(value, waitMs = 300) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), waitMs);
    return () => clearTimeout(timer);
  }, [value, waitMs]);
  return settled;
}
