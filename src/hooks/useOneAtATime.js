import { useCallback, useRef } from 'react';

/**
 * Returns run(action): runs `action` (async) unless one is already running, so a
 * fast double tap does not save twice. A state flag only changes on the next
 * render; this ref stops the second tap before that. Resolves to the action's
 * result, or undefined when the tap was ignored.
 */
export function useOneAtATime() {
  const running = useRef(false);
  return useCallback(async (action) => {
    if (running.current) {
      return undefined;
    }
    running.current = true;
    try {
      return await action();
    } finally {
      running.current = false;
    }
  }, []);
}
