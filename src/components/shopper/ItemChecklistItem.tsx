/**
 * Item Checklist Item Component
 * File: src/components/shopper/ItemChecklistItem.tsx
 *
 * PURPOSE:
 * A single row in ShoppingScreen's item list. Shows the ordered item and
 * lets the shopper mark it found (full or partial quantity), out of
 * stock, or propose a substitute.
 *
 * WHY A SEPARATE COMPONENT INSTEAD OF INLINE IN ShoppingScreen?
 * Same reasoning as ProductCard/CartItemCard - a list row with several
 * interactive controls is easier to read and test as its own component
 * than inline in a FlatList renderItem.
 */

import React from 'react';
import { View, StyleSheet, useWindowDimensions } from 'react-native';
import { Card, Text, IconButton, Button, Chip } from 'react-native-paper';
import {
  useAppTheme,
  fontFamilies,
  minTouchTarget,
  radius,
  spacing,
  tabularNums,
} from '../../theme';
import { formatPrice } from '../../services/productService';
import ProductImage from '../common/ProductImage';
import type { ItemChecklistItemProps } from '../../types';

const ItemChecklistItem: React.FC<ItemChecklistItemProps> = ({
  product,
  orderedQty,
  pickedQty,
  issue,
  onMarkFound,
  onQuantityChange,
  onMarkOutOfStock,
  onSubstitute,
}) => {
  const theme = useAppTheme();
  const productName = product?.name ?? 'Unknown Product';

  // Image column is 40% of the card's inner width (screen minus the card's
  // outer margins and Card.Content's 16px padding on each side).
  const { width: screenWidth } = useWindowDimensions();
  const imageSize = Math.floor((screenWidth - spacing.lg * 2 - 32) * 0.4);

  const dynamicStyles = {
    card: {
      backgroundColor: theme.colors.elevation.level1,
    },
    name: {
      color: theme.colors.onSurface,
    },
    detail: {
      ...tabularNums,
      color: theme.custom.textSecondary,
    },
    // status meanings are fixed: picked green, short/substituted amber,
    // unavailable gray (out of stock is not an alarm; red is for actions)
    foundChip: {
      backgroundColor: theme.custom.status.picked.container,
    },
    foundChipText: {
      color: theme.custom.status.picked.onContainer,
    },
    oosChip: {
      backgroundColor: theme.custom.status.unavailable.container,
    },
    oosChipText: {
      color: theme.custom.status.unavailable.onContainer,
    },
    pendingChip: {
      backgroundColor: theme.custom.status.substituted.container,
    },
    pendingChipText: {
      color: theme.custom.status.substituted.onContainer,
    },
  };

  /**
   * WHY DERIVE STATUS INSTEAD OF STORING IT?
   * - The row's visual state (found/partial/oos/substituted) is fully
   *   determined by pickedQty + issue - no separate status field needed
   */
  const renderStatusChip = (): React.ReactElement | null => {
    if (issue?.kind === 'oos') {
      return (
        <Chip
          style={[styles.chip, dynamicStyles.oosChip]}
          textStyle={dynamicStyles.oosChipText}
        >
          Out of Stock
        </Chip>
      );
    }
    if (issue?.kind === 'sub') {
      if (issue.status === 'pending') {
        return (
          <Chip
            style={[styles.chip, dynamicStyles.pendingChip]}
            textStyle={dynamicStyles.pendingChipText}
          >
            Awaiting approval
          </Chip>
        );
      }
      if (issue.status === 'approved') {
        return (
          <Chip
            style={[styles.chip, dynamicStyles.foundChip]}
            textStyle={dynamicStyles.foundChipText}
          >
            Substitute approved
          </Chip>
        );
      }
      return (
        <Chip
          style={[styles.chip, dynamicStyles.oosChip]}
          textStyle={dynamicStyles.oosChipText}
        >
          Substitute rejected
        </Chip>
      );
    }
    if (pickedQty >= orderedQty && orderedQty > 0) {
      return (
        <Chip
          style={[styles.chip, dynamicStyles.foundChip]}
          textStyle={dynamicStyles.foundChipText}
        >
          Found
        </Chip>
      );
    }
    if (pickedQty > 0) {
      return (
        <Chip
          style={[styles.chip, dynamicStyles.pendingChip]}
          textStyle={dynamicStyles.pendingChipText}
        >
          Partial ({pickedQty}/{orderedQty})
        </Chip>
      );
    }
    return null;
  };

  // Once a substitution is proposed (any status), the found/oos/substitute
  // controls step aside for the resolution chip above - re-proposing or
  // marking found while a substitute is pending/resolved would leave two
  // conflicting signals on the same item.
  const controlsDisabled = issue?.kind === 'sub' && issue.status !== 'rejected';

  return (
    <Card style={[styles.card, dynamicStyles.card]} elevation={1}>
      <Card.Content>
        <View style={styles.headerRow}>
          <View style={{ width: imageSize }}>
            {product && <ProductImage product={product} size={imageSize} />}
            <Text
              variant="titleMedium"
              style={[styles.qty, dynamicStyles.name]}
            >
              {!product || product.unit === 'each'
                ? `Qty ${orderedQty}`
                : `${orderedQty} ${product.unit}`}
            </Text>
          </View>
          <View style={styles.infoBlock}>
            <Text
              variant="titleMedium"
              style={[styles.name, dynamicStyles.name]}
              numberOfLines={3}
            >
              {productName}
            </Text>
            {product && (
              <Text variant="bodySmall" style={dynamicStyles.detail}>
                {formatPrice(product.price)}{' '}
                {product.unit === 'each' ? 'each' : `/ ${product.unit}`}
              </Text>
            )}
            {renderStatusChip()}
            {!controlsDisabled && (
              <View style={styles.stepper}>
                <IconButton
                  icon="minus"
                  mode="outlined"
                  size={24}
                  style={styles.stepperButton}
                  onPress={() => onQuantityChange(Math.max(0, pickedQty - 1))}
                  disabled={pickedQty <= 0}
                />
                <Text variant="bodyLarge" style={styles.stepperText}>
                  {pickedQty}
                </Text>
                <IconButton
                  icon="plus"
                  mode="outlined"
                  size={24}
                  style={styles.stepperButton}
                  onPress={() =>
                    onQuantityChange(Math.min(orderedQty, pickedQty + 1))
                  }
                  disabled={pickedQty >= orderedQty}
                />
              </View>
            )}
          </View>
        </View>

        {!controlsDisabled && (
          <View style={styles.controlsRow}>
            <Button
              mode="contained-tonal"
              contentStyle={styles.touchTarget}
              onPress={onMarkFound}
              style={styles.actionButton}
            >
              Found
            </Button>
            <Button
              mode="outlined"
              contentStyle={styles.touchTarget}
              onPress={onMarkOutOfStock}
              style={styles.actionButton}
            >
              Out of Stock
            </Button>
            <Button
              mode="outlined"
              contentStyle={styles.touchTarget}
              onPress={onSubstitute}
              style={styles.actionButton}
            >
              Substitute
            </Button>
          </View>
        )}

        {issue?.kind === 'sub' && issue.status === 'rejected' && (
          <View style={styles.controlsRow}>
            <Button
              mode="contained-tonal"
              contentStyle={styles.touchTarget}
              onPress={onSubstitute}
              style={styles.actionButton}
            >
              Propose Another
            </Button>
            <Button
              mode="outlined"
              contentStyle={styles.touchTarget}
              onPress={onMarkOutOfStock}
              style={styles.actionButton}
            >
              Mark Out of Stock
            </Button>
          </View>
        )}
      </Card.Content>
    </Card>
  );
};

const styles = StyleSheet.create({
  touchTarget: {
    minHeight: minTouchTarget,
  },
  stepperButton: {
    width: minTouchTarget,
    height: minTouchTarget,
    margin: 0,
  },
  card: {
    marginHorizontal: spacing.lg,
    marginBottom: 10,
    borderRadius: radius.md,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  infoBlock: {
    flex: 1,
    gap: spacing.xs,
  },
  qty: {
    ...tabularNums,
    fontFamily: fontFamilies.bodySemiBold,
    marginTop: spacing.xs,
    textAlign: 'center',
  },
  name: {
    fontFamily: fontFamilies.bodySemiBold,
  },
  chip: {
    alignSelf: 'flex-start',
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: 10,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stepperText: {
    ...tabularNums,
    minWidth: 24,
    textAlign: 'center',
  },
  actionButton: {
    marginLeft: 0,
  },
});

export default ItemChecklistItem;
