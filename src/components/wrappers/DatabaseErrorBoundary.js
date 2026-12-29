import * as SplashScreen from 'expo-splash-screen';
import { Component } from 'react';
import { StyleSheet, View } from 'react-native';
import { colors } from '../../constants/theme';
import { NEWER_DATABASE } from '../../db/migrations';
import { ErrorState } from '../basics/ScreenStates';

// If the database cannot be opened or migrated, show a message instead of a
// blank or crashed screen. Error boundaries must be class components in React.
// Try again remounts the children: SQLiteProvider (without Suspense) then opens
// the database afresh. With Suspense, expo-sqlite kept the failed attempt.
export class DatabaseErrorBoundary extends Component {
  state = { error: null, attempt: 0 };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    console.error('Database error', error);
    // The splash waits for the database; hide it so this message can be seen.
    SplashScreen.hide();
  }

  retry = () => {
    // Changing the key remounts the children, which reopens the database.
    this.setState((state) => ({ error: null, attempt: state.attempt + 1 }));
  };

  render() {
    if (this.state.error) {
      const message =
        this.state.error.code === NEWER_DATABASE
          ? 'Your data was saved by a newer version of RozPay. Install the latest version to open it. Nothing was deleted.'
          : 'Your expenses could not be opened. Your saved data has not been deleted. Try again, or restart the app.';
      return (
        <View style={styles.container}>
          <ErrorState message={message} onRetry={this.retry} />
        </View>
      );
    }
    return (
      <View key={this.state.attempt} style={styles.container}>
        {this.props.children}
      </View>
    );
  }
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', backgroundColor: colors.background },
});
