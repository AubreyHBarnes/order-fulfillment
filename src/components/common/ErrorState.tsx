/**
 * Error State
 * File: src/components/common/ErrorState.tsx
 *
 * Full-screen "this did not load" with a retry button. Says "you're offline"
 * when the connectivity check agrees, since that is the cause the user can
 * do something about, and keeps the raw message out of sight otherwise.
 * See D18.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Icon, Text } from 'react-native-paper';
import { useConnectivity } from '../../context/ConnectivityContext';
import { useAppTheme, fontFamilies, minTouchTarget, spacing } from '../../theme';

interface ErrorStateProps {
  /** What failed to load, e.g. "orders". */
  what: string;
  onRetry: () => void;
}

const ErrorState: React.FC<ErrorStateProps> = ({ what, onRetry }) => {
  const theme = useAppTheme();
  const { online, recheck } = useConnectivity();
  const status = online ? theme.custom.status.actionNeeded : theme.custom.status.unavailable;

  const retry = () => {
    recheck();
    onRetry();
  };

  return (
    <View style={styles.container}>
      <View style={[styles.iconWrap, { backgroundColor: status.container }]}>
        <Icon source={online ? 'alert-circle-outline' : 'wifi-off'} size={40} color={status.onContainer} />
      </View>
      <Text variant="titleLarge" style={[styles.title, { color: theme.colors.onSurface }]}>
        {online ? `Couldn't load ${what}` : "You're offline"}
      </Text>
      <Text variant="bodyMedium" style={[styles.message, { color: theme.custom.textSecondary }]}>
        {online
          ? 'Something went wrong on our end. Try again in a moment.'
          : `Connect to the internet to see your ${what}.`}
      </Text>
      <Button mode="contained" onPress={retry} style={styles.action} contentStyle={styles.actionContent} icon="refresh">
        Try again
      </Button>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xl, gap: spacing.sm },
  iconWrap: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm },
  title: { fontFamily: fontFamilies.heading, textAlign: 'center' },
  message: { textAlign: 'center' },
  action: { marginTop: spacing.md },
  actionContent: { minHeight: minTouchTarget },
});

export default ErrorState;
