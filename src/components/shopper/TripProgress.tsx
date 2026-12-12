/**
 * Trip Progress
 * File: src/components/shopper/TripProgress.tsx
 *
 * Four-stage strip that follows an order from the shelf to the handoff:
 * Shopping, Checkout, then Driving and Drop-off (delivery) or Ready and
 * Hand-off (pickup). It sits on Shopping, Complete Order and Drop Offs, so
 * the three screens read as one trip. Each mount starts from the stage the
 * previous screen left the same order at, then animates to its own, so the
 * bar moves forward across the navigation instead of redrawing.
 * See DESIGN_DECISIONS.md D15.
 */
import React, { useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import { Icon, Text } from 'react-native-paper';
import Animated, {
  Easing,
  ReduceMotion,
  interpolateColor,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useAppTheme, duration, easing, fontFamilies, spacing } from '../../theme';

export type TripKind = 'delivery' | 'pickup';
export type TripStage = 0 | 1 | 2 | 3;

const LABELS: Record<TripKind, string[]> = {
  delivery: ['Shopping', 'Checkout', 'Driving', 'Drop-off'],
  pickup: ['Shopping', 'Checkout', 'Ready', 'Hand-off'],
};

// Last stage shown per order, so the next screen can animate from it.
// ponytail: in-memory only; a cold start just draws the bar already in place.
const lastStage: Record<string, number> = {};

const DOT = 22;

interface TripProgressProps {
  orderId: string;
  kind: TripKind;
  stage: TripStage;
}

const Dot: React.FC<{ index: number; progress: SharedValue<number>; reached: boolean }> = ({
  index,
  progress,
  reached,
}) => {
  const theme = useAppTheme();
  const track = theme.custom.border;
  const active = theme.colors.primary;
  const style = useAnimatedStyle(() => {
    const color = interpolateColor(progress.value, [index - 0.5, index], [track, active]);
    return { backgroundColor: color, borderColor: color };
  });
  return (
    <Animated.View style={[styles.dot, style]}>
      {reached && <Icon source="check" size={14} color={theme.colors.onPrimary} />}
    </Animated.View>
  );
};

const TripProgress: React.FC<TripProgressProps> = ({ orderId, kind, stage }) => {
  const theme = useAppTheme();
  const progress = useSharedValue(lastStage[orderId] ?? stage);

  useEffect(() => {
    progress.value = withTiming(stage, {
      duration: duration.slow,
      easing: Easing.bezier(...easing.emphasized),
      reduceMotion: ReduceMotion.System,
    });
    lastStage[orderId] = stage;
  }, [orderId, stage, progress]);

  const fillStyle = useAnimatedStyle(() => ({ width: `${(progress.value / 3) * 100}%` }));
  const labels = LABELS[kind];

  return (
    <View
      style={[styles.wrap, { backgroundColor: theme.colors.surface }]}
      accessible
      accessibilityLabel={`Step ${stage + 1} of 4: ${labels[stage]}`}
    >
      <View style={styles.row}>
        {/* the line runs through the dot centres: columns are equal, so 12.5% in from each side */}
        <View style={[styles.track, { backgroundColor: theme.custom.border }]}>
          <Animated.View style={[styles.fill, { backgroundColor: theme.colors.primary }, fillStyle]} />
        </View>
        {labels.map((label, i) => (
          <View key={label} style={styles.col}>
            <Dot index={i} progress={progress} reached={i < stage} />
            <Text
              variant="labelSmall"
              numberOfLines={1}
              style={[
                styles.label,
                {
                  color: i === stage ? theme.colors.primary : theme.custom.textSecondary,
                  fontFamily: i === stage ? fontFamilies.bodyBold : fontFamilies.body,
                },
              ]}
            >
              {label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm },
  row: { flexDirection: 'row' },
  track: {
    position: 'absolute',
    left: '12.5%',
    right: '12.5%',
    top: DOT / 2 - 1.5,
    height: 3,
    borderRadius: 2,
    overflow: 'hidden',
  },
  fill: { height: 3 },
  col: { flex: 1, alignItems: 'center' },
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { marginTop: spacing.xs },
});

export default TripProgress;
