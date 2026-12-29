import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

/**
 * Runs `loader` every time the screen comes into view, and again whenever
 * `loader` changes (wrap it in useCallback with its inputs as dependencies).
 * Reloading on focus keeps screens current after you add, edit or delete
 * an expense on another screen.
 */
export function useFocusQuery(loader) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  // Counts loads, so only the newest one (on focus, or a reload after an action) shows.
  const latest = useRef(0);

  const load = useCallback(() => {
    latest.current += 1;
    const request = latest.current;
    // Ignore results that arrive after the screen lost focus, the filters changed,
    // or a newer load started (an older month must not show under a newer one).
    let active = true;
    const current = () => active && request === latest.current;
    loader()
      .then((result) => {
        if (current()) {
          setData(result);
          setError(null);
        }
      })
      .catch((loadError) => {
        if (current()) {
          console.error(loadError);
          setError(loadError);
        }
      });
    return () => {
      active = false;
    };
  }, [loader]);

  useFocusEffect(load);

  return { data, error, reload: load };
}
