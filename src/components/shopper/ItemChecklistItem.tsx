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
import { View, StyleSheet, Pressable, useWindowDimensions } from 'react-native';
import { Card, Text, Button, Chip } from 'react-native-paper';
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
  onOpenDetail,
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
    qtyPillMulti: {
      backgroundColor: theme.colors.primary,
    },
    qtyTextMulti: {
      color: theme.colors.onPrimary,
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

  const inlineUnit = !!product && product.unit !== 'each' && !/^\d/.test(product.unit);

  return (
    <Card style={[styles.card, dynamicStyles.card]} elevation={1}>
      <Pressable onPress={issue ? undefined : onOpenDetail}>
      {/* Paper only pads a direct child of Card, and the Pressable is in the way */}
      <Card.Content style={styles.content}>
        <View style={styles.headerRow}>
          <View style={{ width: imageSize }}>
            {product && <ProductImage product={product} size={imageSize} />}
            {/* "×2 gallon" on one line. A unit that starts with a digit ("1lb bag") would
                run into the count ("×1 1lb bag" reads as 11lb), so it drops to its own line.
                Above 1 the count gets a high-contrast brand-green pill (amber is for short/substituted) */}
            <View style={styles.qtyRow}>
              <View style={[styles.qtyPill, orderedQty > 1 && dynamicStyles.qtyPillMulti]}>
                <Text
                  variant="headlineSmall"
                  style={[styles.qty, orderedQty > 1 ? dynamicStyles.qtyTextMulti : dynamicStyles.name]}
                >
                  ×{orderedQty}
                </Text>
              </View>
              {inlineUnit && product && (
                <Text variant="titleMedium" style={[styles.unitInline, dynamicStyles.detail]}>
                  {product.unit}
                </Text>
              )}
            </View>
            {product && product.unit !== 'each' && !inlineUnit && (
              <Text variant="bodySmall" style={[styles.unit, dynamicStyles.detail]}>
                {product.unit}
              </Text>
            )}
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
            {/* last 4 of the barcode: how shoppers tell similar items apart (organic vs conventional) */}
            {product?.barcode ? (
              <Text variant="titleSmall" style={[styles.code, dynamicStyles.name]}>
                SKU: …{product.barcode.slice(-4)}
              </Text>
            ) : null}
            {renderStatusChip()}
            {!issue && (
              <>
                <Button
                  mode="contained-tonal"
                  contentStyle={styles.touchTarget}
                  onPress={onMarkFound}
                  style={styles.foundButton}
                >
                  Found
                </Button>
                <Button
                  mode="text"
                  compact
                  contentStyle={styles.touchTarget}
                  onPress={onOpenDetail}
                >
                  Problem?
                </Button>
              </>
            )}
          </View>
        </View>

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
      </Pressable>
    </Card>
  );
};

const styles = StyleSheet.create({
  touchTarget: {
    minHeight: minTouchTarget,
  },
  card: {
    marginHorizontal: spacing.lg,
    marginBottom: 10,
    borderRadius: radius.md,
  },
  content: {
    paddingVertical: spacing.md,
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
  qtyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    columnGap: spacing.xs,
  },
  unitInline: {
    flexShrink: 1,
  },
  qtyPill: {
    marginTop: spacing.xs,
    marginBottom: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
  },
  qty: {
    ...tabularNums,
    fontFamily: fontFamilies.bodySemiBold,
    textAlign: 'center',
  },
  unit: {
    textAlign: 'center',
  },
  code: {
    ...tabularNums,
    letterSpacing: 1,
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
  foundButton: {
    alignSelf: 'stretch',
    marginTop: spacing.xs,
  },
  actionButton: {
    marginLeft: 0,
  },
});

export default ItemChecklistItem;
