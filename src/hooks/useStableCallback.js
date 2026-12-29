import { useCallback, useLayoutEffect, useRef } from 'react';

/**
 * A function that stays the same on every render but always runs the newest
 * `callback`. Rows that skip redrawing (memo) then do not redraw only because
 * the screen made a new function.
 */
export function useStableCallback(callback) {
  const latest = useRef(callback);
  useLayoutEffect(() => {
    latest.current = callback;
  });
  return useCallback((...args) => latest.current(...args), []);
}
