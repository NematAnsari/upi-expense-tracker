// Root layout: wraps every screen. It opens the SQLite database once, runs
// migrations, and only then renders the app, so screens can always query it.
// SQLiteProvider runs without Suspense: its open is then not cached, so Try
// again on the database error screen really opens it again. While it opens,
// the splash screen is still up.

import { Stack, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { SQLiteProvider, useSQLiteContext } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { AppState, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { useReducedMotion } from 'react-native-reanimated';
import { AppErrorBoundary } from '../components/wrappers/AppErrorBoundary';
import { DatabaseErrorBoundary } from '../components/wrappers/DatabaseErrorBoundary';
import { SplashIntro } from '../components/wrappers/SplashIntro';
import { DialogHost } from '../components/basics/DialogHost';
import { colors } from '../constants/theme';
import { getAutoBackupSettings } from '../db/phoneSettings';
import { DATABASE_NAME, migrateDbIfNeeded } from '../db/migrations';
import { playsSplashIntro } from '../domain/splashIntro';
import { runAutoBackupIfDue } from '../services/autoBackup';
import { clearOldShareCopies } from '../services/backupFile';
import { syncAutoBackupTask } from '../services/autoBackupTask';

// A screen opened straight from a notification or link (Review payments, a
// person's page) gets the tabs underneath it, so it has a back button.
export const unstable_settings = { anchor: '(tabs)' };

// Keep the splash up until the database is open, so there is no blank flash. It fades out by itself.
SplashScreen.preventAutoHideAsync();

/** Hides the splash once it is drawn, which is after the database opened. */
function HideSplash() {
  useEffect(() => {
    SplashScreen.hide();
  }, []);
  return null;
}

/**
 * The splash animation ("Draw") over the first screen, once the database is open.
 * Decided once, for the screen the app opened on: left out when a link opened
 * another screen (the "Payment detected" alert opens Review straight away) and
 * with the phone's "Remove animations" on.
 */
function SplashIntroOnOpen() {
  const pathname = usePathname();
  const reduceMotion = useReducedMotion();
  const [playing, setPlaying] = useState(() => playsSplashIntro(pathname, reduceMotion));
  const done = useCallback(() => setPlaying(false), []);
  return playing ? <SplashIntro onDone={done} /> : null;
}

/**
 * When the app opens: schedules the nightly backup if it is on, and catches up a
 * missed one (Android may skip it). Checks again each time the app comes back to
 * the front, since it can stay open in the background for days. Also removes
 * old backup files made for sharing.
 */
function AutoBackupOnOpen() {
  const db = useSQLiteContext();
  useEffect(() => {
    clearOldShareCopies();
    getAutoBackupSettings(db)
      .then((settings) => {
        syncAutoBackupTask(settings.on);
        return runAutoBackupIfDue(db);
      })
      .catch((error) => console.error(error));
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        runAutoBackupIfDue(db);
      }
    });
    return () => subscription.remove();
  }, [db]);
  return null;
}

export default function RootLayout() {
  // GestureHandlerRootView: the root react-native-gesture-handler needs (no screen uses swipes now).
  // KeyboardProvider lets screens keep the box you are typing in above the keyboard.
  return (
    <GestureHandlerRootView style={styles.root}>
      <KeyboardProvider>
        <DatabaseErrorBoundary>
          {/* An open or migration error is thrown while drawing, so DatabaseErrorBoundary shows it. */}
          <SQLiteProvider databaseName={DATABASE_NAME} onInit={migrateDbIfNeeded}>
            <StatusBar style="dark" />
            <HideSplash />
            <AutoBackupOnOpen />
            {/* A screen that crashes shows "Something went wrong" with Try again; the database keeps its own message. */}
            <AppErrorBoundary>
              <Stack
                screenOptions={{
                  // Flat header on the mint background, no line under it.
                  headerStyle: { backgroundColor: colors.background },
                  headerShadowVisible: false,
                  headerTintColor: colors.text,
                  contentStyle: { backgroundColor: colors.background },
                }}
              >
                <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
                {/* The form sets its own title from what is selected ("Add Expense", "Edit Money Given"...). */}
                <Stack.Screen name="transaction/new" options={{ title: 'Add Expense' }} />
                <Stack.Screen name="transaction/[id]" options={{ title: 'Edit Expense' }} />
                <Stack.Screen name="review-payments" options={{ title: 'Review Payments' }} />
                <Stack.Screen name="payment-detection" options={{ title: 'Payment Detection' }} />
                <Stack.Screen name="bank-accounts" options={{ title: 'Bank Accounts' }} />
                <Stack.Screen name="history" options={{ title: 'History' }} />
                <Stack.Screen name="person/[name]" options={{ title: 'Details' }} />
                <Stack.Screen name="backup" options={{ title: 'Backup & Restore' }} />
                <Stack.Screen name="shops/index" options={{ title: 'Shop Accounts' }} />
                <Stack.Screen name="shops/[id]" options={{ title: 'Statement' }} />
                <Stack.Screen name="categories" options={{ title: 'Categories' }} />
              </Stack>
            </AppErrorBoundary>
            {/* Last, so it covers every screen while it plays. */}
            <SplashIntroOnOpen />
          </SQLiteProvider>
        </DatabaseErrorBoundary>
        {/* The app's popups (questions, errors), above every screen; outside the database so they always work. */}
        <DialogHost />
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
