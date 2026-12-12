/**
 * Skeleton
 * File: src/components/common/Skeleton.tsx
 *
 * Gray placeholder block that pulses softly while content loads, so the
 * screen keeps its shape instead of jumping from a spinner to a list.
 * Reduced motion: a still block, no pulse. See D18.
 */
import React, { useEffect } from 'react';
import { StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useAppTheme, easing, radius } from '../../theme';

const PULSE_MS = 800;

interface SkeletonProps {
  width?: DimensionValue;
  height: number;
  /** Corner radius; defaults to the small token. Pass radius.full for circles. */
  rounded?: number;
  style?: StyleProp<ViewStyle>;
}

export const Skeleton: React.FC<SkeletonProps> = ({ width = '100%', height, rounded = radius.sm, style }) => {
  const theme = useAppTheme();
  const reduced = useReducedMotion();
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (reduced) return;
    const ease = Easing.bezier(...easing.emphasized);
    opacity.value = withRepeat(
      withSequence(
        withTiming(0.45, { duration: PULSE_MS, easing: ease, reduceMotion: ReduceMotion.System }),
        withTiming(1, { duration: PULSE_MS, easing: ease, reduceMotion: ReduceMotion.System })
      ),
      -1
    );
  }, [reduced, opacity]);

  const pulse = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View
      style={[{ width, height, borderRadius: rounded, backgroundColor: theme.colors.outlineVariant }, pulse, style]}
    />
  );
};

/** Wrapper that tells screen readers one thing is loading, not ten gray boxes. */
export const SkeletonGroup: React.FC<{ label: string; style?: StyleProp<ViewStyle>; children: React.ReactNode }> = ({
  label,
  style,
  children,
}) => (
  <View
    style={[styles.group, style]}
    accessible
    accessibilityRole="progressbar"
    accessibilityLabel={label}
    importantForAccessibility="yes"
  >
    {children}
  </View>
);

const styles = StyleSheet.create({
  group: { flex: 1 },
});
