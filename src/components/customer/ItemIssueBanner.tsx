/**
 * Item Issue Banner
 * File: src/components/customer/ItemIssueBanner.tsx
 *
 * Non-blocking notice at the top of any customer screen when the shopper
 * proposes a substitute (needs an answer: red container) or marks an item
 * out of stock (information only: gray container). Tap opens the order.
 * Slides in and out; the animation is skipped when the phone asks for
 * reduced motion. See DESIGN_DECISIONS.md D14.
 */
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Icon, IconButton, Text } from 'react-native-paper';
import Animated, { Easing, ReduceMotion, SlideInUp, SlideOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme, duration, easing, fontFamilies, radius, spacing } from '../../theme';

export interface ItemIssueBannerProps {
  notice: { kind: 'sub' | 'oos'; message: string } | null;
  onView: () => void;
  onDismiss: () => void;
}

const slideIn = SlideInUp.duration(duration.base)
  .easing(Easing.bezier(...easing.standard))
  .reduceMotion(ReduceMotion.System);
const slideOut = SlideOutUp.duration(duration.base)
  .easing(Easing.bezier(...easing.exit))
  .reduceMotion(ReduceMotion.System);

const ItemIssueBanner: React.FC<ItemIssueBannerProps> = ({ notice, onView, onDismiss }) => {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  if (!notice) return null;

  const status = notice.kind === 'sub' ? theme.custom.status.actionNeeded : theme.custom.status.unavailable;

  return (
    <Animated.View
      entering={slideIn}
      exiting={slideOut}
      style={[styles.wrap, { top: insets.top + spacing.sm }]}
      pointerEvents="box-none"
    >
      <View style={[styles.banner, { backgroundColor: status.container }]}>
        <Pressable
          style={styles.body}
          onPress={onView}
          accessibilityRole="button"
          accessibilityLabel={`${notice.message}. Opens the order.`}
        >
          <Icon
            source={notice.kind === 'sub' ? 'swap-horizontal' : 'cart-remove'}
            size={24}
            color={status.onContainer}
          />
          <Text variant="bodyMedium" style={[styles.text, { color: status.onContainer }]}>
            {notice.message}
          </Text>
          <Text variant="labelLarge" style={{ color: status.onContainer, fontFamily: fontFamilies.bodyBold }}>
            View
          </Text>
        </Pressable>
        <IconButton icon="close" size={20} iconColor={status.onContainer} onPress={onDismiss} />
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: spacing.lg, right: spacing.lg, zIndex: 10 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.md,
    paddingLeft: spacing.md,
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  body: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56 },
  text: { flex: 1 },
});

export default ItemIssueBanner;
