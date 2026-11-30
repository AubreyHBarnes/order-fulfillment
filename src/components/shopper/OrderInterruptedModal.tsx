/**
 * Order Interrupted Modal Component
 * File: src/components/shopper/OrderInterruptedModal.tsx
 *
 * PURPOSE:
 * Tells a shopper their current order was taken from them and put back
 * in the queue to make room for a rush order. Driven by
 * ShopperAssignmentContext, which polls for this - see that file for
 * why polling instead of a live push subscription.
 *
 * Same Modal + Pressable-backdrop pattern as NewAssignmentModal /
 * ShopperStatusDropdown; the card is wrapped in its own no-op Pressable
 * so taps on it don't fall through to the backdrop.
 */

import React from 'react';
import { StyleSheet } from 'react-native';
import { Button } from 'react-native-paper';
import { useAppTheme } from '../../theme';
import ModalCard, { Details, OrderId, DetailText } from './ModalCard';
import type { OrderInterruptedModalProps } from '../../types';

/**
 * Count unique products in the compact items string
 * ("productId:quantity,productId:quantity,...").
 *
 * WHY A LOCAL COPY INSTEAD OF IMPORTING FROM ShopperDashboardScreen?
 * ShopperDashboardScreen has its own equivalent parser, but it's a
 * screen, not a shared module - a component reaching into a screen file
 * for a helper would be a backwards dependency. This is a small enough
 * parse that duplicating it here is simpler than extracting a new
 * shared utils module for one three-line function.
 */
const countUniqueItems = (items: string): number => {
  if (!items || items.trim() === '') {
    return 0;
  }
  return items.split(',').filter((item) => item.length > 0).length;
};

const OrderInterruptedModal: React.FC<OrderInterruptedModalProps> = ({
  visible,
  order,
  onDismiss,
}) => {
  const theme = useAppTheme();

  return (
    <ModalCard visible={visible} icon="run-fast" iconColor={theme.custom.warning} title="Order Reassigned">
      {order && (
        <Details>
          <OrderId color={theme.colors.onSurface}>#{order.$id.slice(-8).toUpperCase()}</OrderId>
          <DetailText>
            {countUniqueItems(order.items)} unique item
            {countUniqueItems(order.items) === 1 ? '' : 's'} &middot; sent back to the queue
          </DetailText>
          <DetailText>Reassigned to make room for a rush order</DetailText>
        </Details>
      )}

      <Button mode="contained" onPress={onDismiss} style={styles.button}>
        OK
      </Button>
    </ModalCard>
  );
};

const styles = StyleSheet.create({
  button: {
    width: '100%',
  },
});

export default OrderInterruptedModal;
