import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { getDayKey } from '../utils/dates';

/**
 * Today, for "Today" and "Yesterday" labels: a new Date once the day has
 * changed and the app comes back to the front, the same Date otherwise (so
 * lists are not regrouped for nothing). A screen left open overnight then no
 * longer calls yesterday "Today".
 */
export function useToday() {
  const [today, setToday] = useState(() => new Date());
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        setToday((current) => (getDayKey(current) === getDayKey(Date.now()) ? current : new Date()));
      }
    });
    return () => subscription.remove();
  }, []);
  return today;
}
