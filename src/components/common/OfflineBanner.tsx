/**
 * Offline Banner
 * File: src/components/common/OfflineBanner.tsx
 *
 * Slim, non-blocking strip at the top of every screen while the server is
 * unreachable. Gray (the "unavailable" status color), not red: being offline
 * is a condition, not something the user has to act on. Slides away on
 * reconnect. Mounted once inside the navigator. See D18.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon, Text } from 'react-native-paper';
import Animated, { Easing, ReduceMotion, SlideInUp, SlideOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useConnectivity } from '../../context/ConnectivityContext';
import { useAppTheme, duration, easing, radius, spacing } from '../../theme';

// Just under the standard 56dp toolbar so it never covers a screen title.
const HEADER_HEIGHT = 56;

const slideIn = SlideInUp.duration(duration.base)
  .easing(Easing.bezier(...easing.standard))
  .reduceMotion(ReduceMotion.System);
const slideOut = SlideOutUp.duration(duration.base)
  .easing(Easing.bezier(...easing.exit))
  .reduceMotion(ReduceMotion.System);

const OfflineBanner: React.FC = () => {
  const { online } = useConnectivity();
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  if (online) return null;

  const status = theme.custom.status.unavailable;
  return (
    <Animated.View
      entering={slideIn}
      exiting={slideOut}
      style={[styles.wrap, { top: insets.top + HEADER_HEIGHT + spacing.sm }]}
      pointerEvents="none"
    >
      <View
        style={[styles.pill, { backgroundColor: status.container }]}
        accessible
        accessibilityRole="alert"
        accessibilityLabel="You're offline. Showing what was last loaded."
      >
        <Icon source="wifi-off" size={18} color={status.onContainer} />
        <Text variant="labelLarge" style={{ color: status.onContainer }}>
          You're offline. Reconnecting...
        </Text>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 10 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
});

export default OfflineBanner;
