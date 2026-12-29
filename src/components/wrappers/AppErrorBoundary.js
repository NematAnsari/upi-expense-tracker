import { Component } from 'react';
import { StyleSheet, View } from 'react-native';
import { colors } from '../../constants/theme';
import { ErrorState } from '../basics/ScreenStates';

// If a screen crashes (a bug, not the database), show a calm message with Try
// again instead of closing the app. Try again draws the screens again from the
// start (Expenses). The database has its own message (DatabaseErrorBoundary).
// Error boundaries must be class components in React.
export class AppErrorBoundary extends Component {
  state = { error: null, attempt: 0 };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    console.error('Screen error', error);
  }

  retry = () => {
    // Changing the key draws the screens again from the start.
    this.setState((state) => ({ error: null, attempt: state.attempt + 1 }));
  };

  render() {
    if (this.state.error) {
      return (
        <View style={styles.message}>
          <ErrorState
            title="Something went wrong"
            message="The app hit a problem. Your saved entries are safe."
            onRetry={this.retry}
          />
        </View>
      );
    }
    return (
      <View key={this.state.attempt} style={styles.screens}>
        {this.props.children}
      </View>
    );
  }
}

const styles = StyleSheet.create({
  screens: { flex: 1 },
  message: { flex: 1, justifyContent: 'center', backgroundColor: colors.background },
});
