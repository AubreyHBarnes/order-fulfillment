/**
 * Order Timeline Component
 * File: src/components/customer/OrderTimeline.tsx
 *
 * Displays order status progression as a vertical timeline.
 *
 * When the status moves on (a realtime update while the customer watches),
 * the line fills down to the new step, the dots change colour as it passes
 * and the new current dot pulses. First render draws in place with no
 * animation. See DESIGN_DECISIONS.md D16.
 */

import React, { useEffect, useRef } from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from 'react-native-paper';
import Animated, {
  Easing,
  ReduceMotion,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useAppTheme, duration, easing, fontFamilies, radius, spacing } from '../../theme';
import type { OrderTimelineProps, OrderStatus } from '../../types';

/**
 * Order of statuses for timeline display, branching by fulfillment type -
 * pickup orders pass through 'ready_for_pickup', delivery orders through
 * 'out_for_delivery' instead (see OrderCompletionScreen/completeOrder).
 */
const getStatusOrder = (isPickup: boolean): OrderStatus[] =>
  isPickup
    ? ['pending', 'assigned', 'shopping', 'ready_for_pickup', 'completed']
    : ['pending', 'assigned', 'shopping', 'out_for_delivery', 'completed'];

/**
 * Get the index of a status in the timeline
 */
const getStatusIndex = (status: OrderStatus, statusOrder: OrderStatus[]): number => {
  if (status === 'cancelled') return -1;
  return statusOrder.indexOf(status);
};

/**
 * Format timestamp for display
 */
const formatTimestamp = (dateString: string): string => {
  const date = new Date(dateString);
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
};

/**
 * Get label for status
 */
const getStatusLabel = (status: OrderStatus): string => {
  switch (status) {
    case 'pending':
      return 'Order Placed';
    case 'assigned':
      return 'Shopper Assigned';
    case 'shopping':
      return 'Shopping';
    case 'ready_for_pickup':
      return 'Ready for Pickup';
    case 'out_for_delivery':
      return 'Out for Delivery';
    case 'completed':
      return 'Completed';
    case 'cancelled':
      return 'Cancelled';
    default:
      return status;
  }
};

const clamp01 = (n: number): number => {
  'worklet';
  return Math.min(1, Math.max(0, n));
};

/**
 * One dot. `progress` is the (fractional) index of the current step: a dot
 * is empty before progress reaches it, the current colour at it, and the
 * completed colour once progress has moved a step past it.
 */
const StepDot: React.FC<{ index: number; progress: SharedValue<number>; isCurrent: boolean }> = ({
  index,
  progress,
  isCurrent,
}) => {
  const theme = useAppTheme();
  const pending = theme.custom.textDisabled;
  const current = theme.colors.primary;
  const done = theme.custom.success;
  const pulse = useSharedValue(1);
  const mounted = useRef(false);

  useEffect(() => {
    // pulse when a step becomes current after mount, once the line has arrived
    if (mounted.current && isCurrent) {
      const ms = duration.fast;
      pulse.value = withDelay(
        duration.base,
        withSequence(
          withTiming(1.3, { duration: ms, reduceMotion: ReduceMotion.System }),
          withTiming(1, { duration: ms, reduceMotion: ReduceMotion.System })
        ),
        ReduceMotion.System
      );
    }
    mounted.current = true;
  }, [isCurrent, pulse]);

  const ring = useAnimatedStyle(() => ({
    borderColor: interpolateColor(progress.value, [index - 1, index, index + 1], [pending, current, done]),
    transform: [{ scale: pulse.value }],
  }));
  const fill = useAnimatedStyle(() => ({
    opacity: clamp01(progress.value - (index - 1)),
    backgroundColor: interpolateColor(progress.value, [index, index + 1], [current, done]),
  }));

  return (
    <Animated.View style={[styles.dot, ring]}>
      <Animated.View style={[styles.dotFill, fill]} />
    </Animated.View>
  );
};

/** Line below step `index`: fills with the success colour as progress passes it. */
const StepLine: React.FC<{ index: number; progress: SharedValue<number> }> = ({ index, progress }) => {
  const theme = useAppTheme();
  const fill = useAnimatedStyle(() => ({ height: `${clamp01(progress.value - index) * 100}%` }));
  return (
    <View style={[styles.line, { backgroundColor: theme.custom.textDisabled }]}>
      <Animated.View style={[styles.lineFill, { backgroundColor: theme.custom.success }, fill]} />
    </View>
  );
};

const OrderTimeline: React.FC<OrderTimelineProps> = ({ order }) => {
  const theme = useAppTheme();
  const isPickup = order.deliveryAddress.startsWith('PICKUP:');
  const statusOrder = getStatusOrder(isPickup);
  const currentStatusIndex = getStatusIndex(order.status, statusOrder);
  const isCancelled = order.status === 'cancelled';

  // starts at the current step (no animation on first render), then eases to each new one
  const progress = useSharedValue(Math.max(currentStatusIndex, 0));
  useEffect(() => {
    progress.value = withTiming(Math.max(currentStatusIndex, 0), {
      duration: duration.slow,
      easing: Easing.bezier(...easing.emphasized),
      reduceMotion: ReduceMotion.System,
    });
  }, [currentStatusIndex, progress]);

  const dynamicStyles = {
    completedDot: {
      backgroundColor: theme.custom.success,
      borderColor: theme.custom.success,
    },
    cancelledDot: {
      backgroundColor: theme.colors.error,
      borderColor: theme.colors.error,
    },
    pendingLine: {
      backgroundColor: theme.custom.textDisabled,
    },
    completedText: {
      color: theme.colors.onSurface,
    },
    pendingText: {
      color: theme.custom.textDisabled,
    },
    timestampText: {
      color: theme.custom.textSecondary,
    },
  };

  const renderStep = (status: OrderStatus, index: number) => {
    const isCompleted = index < currentStatusIndex;
    const isCurrent = index === currentStatusIndex;
    const isPending = index > currentStatusIndex;
    const isLast = index === statusOrder.length - 1;

    const textStyle = isPending ? dynamicStyles.pendingText : dynamicStyles.completedText;

    // Only the order's placement time is stored; later steps have no timestamp
    // of their own, so showing orderDate on them would be wrong.
    const showTimestamp = status === 'pending' && (isCompleted || isCurrent) && !isCancelled;

    return (
      <View key={status} style={styles.stepContainer}>
        <View style={styles.dotColumn}>
          <StepDot index={index} progress={progress} isCurrent={isCurrent} />
          {!isLast && <StepLine index={index} progress={progress} />}
        </View>

        <View style={styles.contentColumn}>
          <Text variant="bodyLarge" style={[styles.label, textStyle]}>
            {getStatusLabel(status)}
          </Text>
          {showTimestamp && (
            <Text
              variant="bodySmall"
              style={[styles.timestamp, dynamicStyles.timestampText]}
            >
              {formatTimestamp(order.orderDate)}
            </Text>
          )}
          {!showTimestamp && isPending && (
            <Text
              variant="bodySmall"
              style={[styles.timestamp, dynamicStyles.pendingText]}
            >
              Pending
            </Text>
          )}
        </View>
      </View>
    );
  };

  // If cancelled, show a simplified timeline
  if (isCancelled) {
    return (
      <View style={styles.container}>
        <View style={styles.stepContainer}>
          <View style={styles.dotColumn}>
            <View style={[styles.dot, dynamicStyles.completedDot]} />
            <View style={[styles.line, dynamicStyles.pendingLine]} />
          </View>
          <View style={styles.contentColumn}>
            <Text
              variant="bodyLarge"
              style={[styles.label, dynamicStyles.completedText]}
            >
              Order Placed
            </Text>
            <Text
              variant="bodySmall"
              style={[styles.timestamp, dynamicStyles.timestampText]}
            >
              {formatTimestamp(order.orderDate)}
            </Text>
          </View>
        </View>

        <View style={styles.stepContainer}>
          <View style={styles.dotColumn}>
            <View style={[styles.dot, dynamicStyles.cancelledDot]} />
          </View>
          <View style={styles.contentColumn}>
            <Text
              variant="bodyLarge"
              style={[styles.label, { color: theme.colors.error }]}
            >
              Cancelled
            </Text>
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {statusOrder.map((status, index) => renderStep(status, index))}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingVertical: spacing.sm,
  },
  stepContainer: {
    flexDirection: 'row',
    minHeight: 60,
  },
  dotColumn: {
    width: 32,
    alignItems: 'center',
  },
  dot: {
    width: 16,
    height: 16,
    borderRadius: radius.sm,
    borderWidth: 2,
    overflow: 'hidden',
  },
  dotFill: {
    ...StyleSheet.absoluteFillObject,
  },
  line: {
    flex: 1,
    width: 2,
    marginVertical: spacing.xs,
  },
  lineFill: {
    width: 2,
  },
  contentColumn: {
    flex: 1,
    paddingLeft: spacing.md,
    paddingBottom: spacing.lg,
  },
  label: {
    fontFamily: fontFamilies.bodySemiBold,
  },
  timestamp: {
    marginTop: spacing.xxs,
  },
});

export default OrderTimeline;
