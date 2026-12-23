// Shared loading, empty and error views, so every screen handles them the same way.
// Empty and error views show a small drawing above their words (Illustration.js).

import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated';
import { colors, fontSize, spacing, type } from '../../constants/theme';
import { Button } from './Button';
import { Illustration } from './Illustration';

const fadeIn = FadeIn.duration(250).reduceMotion(ReduceMotion.System);

export function LoadingState({ message = 'Loading...' }) {
  return (
    <View style={styles.loading}>
      <ActivityIndicator size="large" color={colors.primary} />
      <Text style={styles.loadingText}>{message}</Text>
    </View>
  );
}

/** The drawing, a title, a short line and an optional button. */
function DrawnState({ art, title, message, actionLabel, onAction, actionVariant }) {
  return (
    <Animated.View entering={fadeIn} style={styles.container}>
      <Illustration art={art} />
      <View style={styles.texts}>
        <Text style={styles.title}>{title}</Text>
        {message ? <Text style={styles.message}>{message}</Text> : null}
      </View>
      {actionLabel ? (
        <Button label={actionLabel} variant={actionVariant} onPress={onAction} style={styles.action} />
      ) : null}
    </Animated.View>
  );
}

/**
 * Nothing to show. art: 'empty' (a wallet: nothing added yet) or 'search'
 * (a magnifier: nothing matches, or not found).
 */
export function EmptyState({ art = 'empty', title, message, actionLabel, onAction }) {
  return (
    <DrawnState
      art={art}
      title={title}
      message={message}
      actionLabel={actionLabel}
      onAction={onAction}
      actionVariant="primary"
    />
  );
}

/** Loading failed: a cloud with a warning mark and Try again. */
export function ErrorState({
  title = 'Could not load data',
  message = 'Something went wrong while loading your data.',
  onRetry,
}) {
  return (
    <DrawnState
      art="error"
      title={title}
      message={message}
      actionLabel={onRetry ? 'Try again' : null}
      onAction={onRetry}
      actionVariant="secondary"
    />
  );
}

const styles = StyleSheet.create({
  loading: { alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.sm },
  loadingText: { fontSize: fontSize.md, color: colors.textMuted, textAlign: 'center' },
  container: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl, paddingHorizontal: spacing.lg },
  texts: { alignItems: 'center', gap: spacing.xs },
  title: { ...type.title, textAlign: 'center' },
  message: { ...type.muted, textAlign: 'center', maxWidth: 280 },
  action: { alignSelf: 'center', minWidth: 180, marginTop: spacing.xs },
});
