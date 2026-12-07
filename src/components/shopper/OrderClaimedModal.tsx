/**
 * Order Claimed Modal Component
 * File: src/components/shopper/OrderClaimedModal.tsx
 *
 * PURPOSE:
 * Confirms a shopper's own manual claim or swap from TaskDetailScreen
 * actually landed - which order is now their current one, and (for a
 * swap) which order was released back to the queue.
 *
 * WHY NOT REUSE NewAssignmentModal?
 * NewAssignmentModal asks "start this order or step back?" about an
 * order the system handed them. A manual claim/swap is a choice the
 * shopper already made, so offering "Unavailable" there would let one
 * tap undo the claim they just confirmed. This is an acknowledgement,
 * not a decision - one button, no decline path. ShopperAssignmentContext
 * skips NewAssignmentModal for these orders (autoAssigned: false) so
 * the two never stack.
 *
 * Same Modal + Pressable-backdrop pattern as NewAssignmentModal; the
 * card is wrapped in its own no-op Pressable so taps on it don't fall
 * through to the backdrop.
 */

import React from 'react';
import { StyleSheet } from 'react-native';
import { Button } from 'react-native-paper';
import { useAppTheme, spacing } from '../../theme';
import ModalCard, { Details, OrderId, DetailText } from './ModalCard';
import type { OrderClaimedModalProps } from '../../types';

const OrderClaimedModal: React.FC<OrderClaimedModalProps> = ({
  visible,
  shortOrderId,
  releasedShortOrderId,
  onContinue,
}) => {
  const theme = useAppTheme();
  const isSwap = !!releasedShortOrderId;

  return (
    <ModalCard
      visible={visible}
      icon={isSwap ? 'swap-horizontal-circle' : 'cart-check'}
      iconColor={theme.colors.primary}
      title={isSwap ? 'Order Swapped' : 'Order Claimed'}
      onRequestClose={onContinue}
    >
      <Details>
        <OrderId>#{shortOrderId}</OrderId>
        <DetailText>is now your current order.</DetailText>
        {isSwap && (
          <DetailText style={styles.releasedText}>
            Order #{releasedShortOrderId} was released back to the queue - any progress on it is
            kept for whoever picks it up next.
          </DetailText>
        )}
      </Details>

      <Button mode="contained" onPress={onContinue}>
        Start Shopping
      </Button>
    </ModalCard>
  );
};

const styles = StyleSheet.create({
  releasedText: {
    marginTop: spacing.sm,
  },
});

export default OrderClaimedModal;
