/**
 * New Assignment Modal Component
 * File: src/components/shopper/NewAssignmentModal.tsx
 *
 * PURPOSE:
 * Shown whenever an order auto-assigns to this shopper while idle -
 * either the instant result of toggling to Available (rendered from
 * ShopperDashboardScreen's own local state), or an order that lands on
 * an already-idle shopper asynchronously - a rush push, or a normal
 * order placed while they're just sitting Available (rendered globally
 * from ShopperAssignmentContext, which polls for this no matter which
 * shopper screen is open). Lets them start it or step back to
 * Unavailable, instead of silently being handed a task with no
 * confirmation step - matches the accept/decline pattern from
 * gig-fulfillment apps like Whole Foods/Amazon Flex.
 *
 * Follows the same Modal + Pressable backdrop pattern as
 * ShopperStatusDropdown (see that file for the fuller rationale on
 * choosing Modal over an absolutely-positioned View). One correction
 * carried over from there: the card itself is wrapped in its own
 * Pressable with an empty onPress, so taps on the card don't fall
 * through to the backdrop's dismiss handler - ShopperStatusDropdown's
 * comment claims this but its code doesn't actually do it.
 */

import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Button } from 'react-native-paper';
import { useAppTheme, spacing } from '../../theme';
import ModalCard, { Details, OrderId, DetailText } from './ModalCard';
import type { NewAssignmentModalProps } from '../../types';

const NewAssignmentModal: React.FC<NewAssignmentModalProps> = ({
  visible,
  task,
  onAccept,
  onDecline,
  declineLoading = false,
}) => {
  const theme = useAppTheme();

  return (
    <ModalCard visible={visible} icon="cart-check" iconColor={theme.colors.primary} title="New Order Assigned">
      {task && (
        <Details>
          <OrderId>#{task.shortOrderId}</OrderId>
          <DetailText>
            {task.customerName} &middot; {task.uniqueItemCount} unique item
            {task.uniqueItemCount === 1 ? '' : 's'}
          </DetailText>
          {task.dueTime && <DetailText>Due by {task.dueTime}</DetailText>}
        </Details>
      )}

      <View style={styles.buttonRow}>
        <Button
          mode="outlined"
          onPress={onDecline}
          loading={declineLoading}
          disabled={declineLoading}
          style={styles.button}
        >
          Unavailable
        </Button>
        <Button mode="contained" onPress={onAccept} disabled={declineLoading} style={styles.button}>
          Start Order
        </Button>
      </View>
    </ModalCard>
  );
};

const styles = StyleSheet.create({
  buttonRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  button: {
    flex: 1,
  },
});

export default NewAssignmentModal;
