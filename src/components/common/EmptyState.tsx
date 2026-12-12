/**
 * Empty State
 * File: src/components/common/EmptyState.tsx
 *
 * One pattern for "nothing here yet": icon, a plain headline, one line of
 * help, and (when there is a next step) one button. Use as a list's
 * ListEmptyComponent. See D18.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Icon, Text } from 'react-native-paper';
import { useAppTheme, fontFamilies, minTouchTarget, spacing } from '../../theme';

interface EmptyStateProps {
  icon: string;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
}

const EmptyState: React.FC<EmptyStateProps> = ({ icon, title, message, actionLabel, onAction }) => {
  const theme = useAppTheme();
  return (
    <View style={styles.container} accessible accessibilityLabel={message ? `${title}. ${message}` : title}>
      <View style={[styles.iconWrap, { backgroundColor: theme.colors.surfaceVariant }]}>
        <Icon source={icon} size={40} color={theme.custom.textSecondary} />
      </View>
      <Text variant="titleLarge" style={[styles.title, { color: theme.colors.onSurface }]}>
        {title}
      </Text>
      {message ? (
        <Text variant="bodyMedium" style={[styles.message, { color: theme.custom.textSecondary }]}>
          {message}
        </Text>
      ) : null}
      {actionLabel && onAction ? (
        <Button mode="contained" onPress={onAction} style={styles.action} contentStyle={styles.actionContent}>
          {actionLabel}
        </Button>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { alignItems: 'center', paddingHorizontal: spacing.xl, paddingVertical: spacing.xxxl, gap: spacing.sm },
  iconWrap: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm },
  title: { fontFamily: fontFamilies.heading, textAlign: 'center' },
  message: { textAlign: 'center' },
  action: { marginTop: spacing.md },
  actionContent: { minHeight: minTouchTarget },
});

export default EmptyState;
