/**
 * Empty Cart Component
 * File: src/components/customer/EmptyCart.tsx
 *
 * The shared EmptyState with the cart's wording and a way back to the
 * catalog. Kept as its own component so CartScreen reads the same as before.
 */

import React from 'react';
import { View, StyleSheet } from 'react-native';
import EmptyState from '../common/EmptyState';
import type { EmptyCartProps } from '../../types';

const EmptyCart: React.FC<EmptyCartProps> = ({ onContinueShopping }) => (
  <View style={styles.container}>
    <EmptyState
      icon="cart-outline"
      title="Your cart is empty"
      message="Add a few things and they'll show up here."
      actionLabel="Continue shopping"
      onAction={onContinueShopping}
    />
  </View>
);

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center' },
});

export default EmptyCart;
