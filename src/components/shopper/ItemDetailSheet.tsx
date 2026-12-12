/**
 * Item Detail Sheet
 * File: src/components/shopper/ItemDetailSheet.tsx
 *
 * Bottom sheet opened from an item card (tap, or "Problem?"). Big photo,
 * aisle/description, a quantity stepper for partial picks, and the
 * Out of Stock / Substitute actions. Same Modal + Pressable pattern as
 * SubstitutionPickerModal.
 */

import React from 'react';
import { View, StyleSheet, Modal, Pressable, useWindowDimensions } from 'react-native';
import { Text, IconButton, Button } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme, fontFamilies, minTouchTarget, radius, spacing, tabularNums } from '../../theme';
import { formatPrice } from '../../services/productService';
import ProductImage from '../common/ProductImage';
import type { Product } from '../../types';

interface ItemDetailSheetProps {
  visible: boolean;
  product: Product | null;
  orderedQty: number;
  pickedQty: number;
  onQuantityChange: (qty: number) => void;
  onMarkOutOfStock: () => void;
  onSubstitute: () => void;
  onClose: () => void;
}

const ItemDetailSheet: React.FC<ItemDetailSheetProps> = ({
  visible,
  product,
  orderedQty,
  pickedQty,
  onQuantityChange,
  onMarkOutOfStock,
  onSubstitute,
  onClose,
}) => {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const imageSize = Math.min(width - spacing.xl * 2, 280);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <Pressable style={[styles.overlay, { backgroundColor: theme.custom.scrim }]} onPress={onClose}>
        <Pressable
          onPress={() => {}}
          style={[
            styles.sheet,
            { backgroundColor: theme.colors.elevation.level3, paddingBottom: spacing.xl + insets.bottom },
          ]}
        >
          <View style={styles.closeRow}>
            <IconButton icon="close" onPress={onClose} />
          </View>
          <View style={styles.center}>
            {product && <ProductImage product={product} size={imageSize} />}
          </View>
          <Text variant="titleLarge" style={[styles.title, { color: theme.colors.onSurface }]}>
            {product?.name ?? 'Unknown Product'}
          </Text>
          {product && (
            <Text variant="bodyMedium" style={{ ...tabularNums, color: theme.custom.textSecondary }}>
              {formatPrice(product.price)} {product.unit === 'each' ? 'each' : `/ ${product.unit}`}
              {product.aisle ? `  ·  Aisle ${product.aisle}` : ''}
            </Text>
          )}
          {product?.barcode ? (
            <Text variant="bodyMedium" style={{ ...tabularNums, color: theme.custom.textSecondary }}>
              SKU {product.barcode}
            </Text>
          ) : null}
          {product?.description ? (
            <Text variant="bodyMedium" style={[styles.description, { color: theme.custom.textSecondary }]}>
              {product.description}
            </Text>
          ) : null}

          <View style={styles.stepperRow}>
            <Text variant="titleMedium" style={{ color: theme.colors.onSurface }}>
              Picked
            </Text>
            <View style={styles.stepper}>
              <IconButton
                icon="minus"
                mode="outlined"
                style={styles.stepperButton}
                onPress={() => onQuantityChange(Math.max(0, pickedQty - 1))}
                disabled={pickedQty <= 0}
              />
              <Text variant="titleMedium" style={[styles.stepperText, { color: theme.colors.onSurface }]}>
                {pickedQty} / {orderedQty}
              </Text>
              <IconButton
                icon="plus"
                mode="outlined"
                style={styles.stepperButton}
                onPress={() => onQuantityChange(Math.min(orderedQty, pickedQty + 1))}
                disabled={pickedQty >= orderedQty}
              />
            </View>
          </View>

          <View style={styles.actions}>
            <Button mode="outlined" contentStyle={styles.touchTarget} style={styles.action} onPress={onMarkOutOfStock}>
              Out of Stock
            </Button>
            <Button mode="outlined" contentStyle={styles.touchTarget} style={styles.action} onPress={onSubstitute}>
              Substitute
            </Button>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    width: '100%',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xl,
    elevation: 8,
  },
  closeRow: { alignItems: 'flex-end' },
  center: { alignItems: 'center', marginBottom: spacing.md },
  title: { fontFamily: fontFamilies.heading },
  description: { marginTop: spacing.sm },
  stepperRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.lg,
  },
  stepper: { flexDirection: 'row', alignItems: 'center' },
  stepperButton: { width: minTouchTarget, height: minTouchTarget, margin: 0 },
  stepperText: { ...tabularNums, minWidth: 64, textAlign: 'center' },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  action: { flex: 1, borderRadius: radius.sm },
  touchTarget: { minHeight: minTouchTarget },
});

export default ItemDetailSheet;
