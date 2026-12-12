/**
 * Shopping Screen
 * File: src/screens/shopper/ShoppingScreen.tsx
 *
 * PURPOSE:
 * The core in-store shopping loop. Shows every item on the order as a
 * checklist row (ItemChecklistItem) - the shopper marks each one found,
 * out of stock, or proposes a substitute. Every change writes to
 * Appwrite immediately (optimistic local update, revert on failure).
 *
 * SUBSTITUTION FLOW:
 * Proposing a substitute writes a 'pending' entry to the order's
 * itemIssues field. While any substitution is pending, this screen
 * subscribes to this one order's realtime channel (see
 * docs/DECISIONS.md's realtime-migration entry) until the customer
 * approves or rejects it via OrderDetailScreen's matching subscription.
 * Not registered for reconnect reconciliation (unlike the two global
 * contexts) - this screen's own mount-time load() already covers that,
 * and it mounts/unmounts per visit rather than once per session.
 */

import React, { useState, useEffect, useCallback, useLayoutEffect } from 'react';
import { View, StyleSheet, Alert } from 'react-native';
import Animated, {
  Easing,
  LinearTransition,
  ReduceMotion,
  SlideOutRight,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
} from 'react-native-reanimated';
import { Button, IconButton, Badge } from 'react-native-paper';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import EmptyState from '../../components/common/EmptyState';
import ErrorState from '../../components/common/ErrorState';
import { ItemListSkeleton } from '../../components/common/ScreenSkeletons';
import { useAppTheme, radius, spacing, tabularNums, duration, easing, spring } from '../../theme';
import { getOrderById } from '../../services/orderService';
import { updatePickedItems, updateItemIssues } from '../../services/functionActionService';
import { getProductById } from '../../services/productService';
import { subscribeToOrders, isUpdateEvent, onAppForeground } from '../../services/realtimeService';
import { useAuth } from '../../context/AuthContext';
import {
  parseItemsString,
  parsePickedItemsString,
  formatPickedItemsString,
  parseItemIssues,
  formatItemIssues,
  type ItemIssue,
} from '../../utils/orderItems';
import ItemChecklistItem from '../../components/shopper/ItemChecklistItem';
import ItemDetailSheet from '../../components/shopper/ItemDetailSheet';
import HandledItemsSheet, { type HandledRow } from '../../components/shopper/HandledItemsSheet';
import TripProgress from '../../components/shopper/TripProgress';
import SubstitutionPickerModal from '../../components/shopper/SubstitutionPickerModal';
import OrderNoLongerAssignedModal from '../../components/shopper/OrderNoLongerAssignedModal';
import type { ShopperStackParamList, Product } from '../../types';

/**
 * Header badge: the handled-items count. It pops when the count goes up so
 * the shopper sees where the item they just picked went.
 */
const HandledBadge: React.FC<{ count: number }> = ({ count }) => {
  const theme = useAppTheme();
  const scale = useSharedValue(1);
  const previous = React.useRef(count);
  useEffect(() => {
    if (count > previous.current) {
      scale.value = withSequence(
        withSpring(1.35, { ...spring.pop, reduceMotion: ReduceMotion.System }),
        withSpring(1, { ...spring.settle, reduceMotion: ReduceMotion.System })
      );
    }
    previous.current = count;
  }, [count, scale]);
  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Animated.View style={[styles.badge, popStyle]} pointerEvents="none">
      <Badge
        visible={count > 0}
        style={{ backgroundColor: theme.colors.primary, color: theme.colors.onPrimary }}
      >
        {count}
      </Badge>
    </Animated.View>
  );
};

// A handled item slides out; the rows below glide up into its place.
const itemExit = SlideOutRight.duration(duration.base).reduceMotion(ReduceMotion.System);
// Timed, not sprung: a spring overshot and made the rows bounce past their spot.
const listLayout = LinearTransition.duration(duration.base)
  .easing(Easing.bezier(...easing.standard))
  .reduceMotion(ReduceMotion.System);

type ShoppingScreenProps = NativeStackScreenProps<ShopperStackParamList, 'Shopping'>;

const ShoppingScreen: React.FC<ShoppingScreenProps> = ({ route, navigation }) => {
  const theme = useAppTheme();
  const { orderId } = route.params;
  const { userProfile } = useAuth();
  const shopperId = userProfile?.shopperID;
  const [orderLost, setOrderLost] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [isPickup, setIsPickup] = useState(false);
  const [orderedItems, setOrderedItems] = useState<{ productId: string; quantity: number }[]>([]);
  const [products, setProducts] = useState<Record<string, Product | null>>({});
  const [substituteProducts, setSubstituteProducts] = useState<Record<string, Product>>({});
  const [pickedItems, setPickedItems] = useState<Record<string, number>>({});
  const [issues, setIssues] = useState<ItemIssue[]>([]);

  const [substitutionTarget, setSubstitutionTarget] = useState<string | null>(null);
  const [detailTarget, setDetailTarget] = useState<string | null>(null);
  const [handledOpen, setHandledOpen] = useState(false);

  const dynamicStyles = {
    container: {
      backgroundColor: theme.colors.background,
    },
    footer: {
      backgroundColor: theme.colors.surface,
      borderTopColor: theme.custom.border,
    },
    errorText: {
      color: theme.colors.error,
    },
    detailText: {
      ...tabularNums,
      color: theme.custom.textSecondary,
    },
  };

  // ============================================================
  // LOAD ORDER + PRODUCTS
  // ============================================================

  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const load = async (): Promise<void> => {
      setLoading(true);
      setError(null);

      const orderResult = await getOrderById(orderId);
      if (!orderResult.success || !orderResult.data) {
        setError(orderResult.error ?? 'Order not found');
        setLoading(false);
        return;
      }

      const order = orderResult.data;
      const items = parseItemsString(order.items);
      const picked = parsePickedItemsString(order.pickedItems);
      const parsedIssues = parseItemIssues(order.itemIssues ?? '');

      setIsPickup(order.deliveryAddress.startsWith('PICKUP:'));
      setOrderedItems(items);
      setPickedItems(picked);
      setIssues(parsedIssues);

      const productIds = new Set<string>(items.map((i) => i.productId));
      const subProductIds = parsedIssues
        .filter((i): i is Extract<ItemIssue, { kind: 'sub' }> => i.kind === 'sub')
        .map((i) => i.subProductId);
      subProductIds.forEach((id) => productIds.add(id));

      const productEntries = await Promise.all(
        Array.from(productIds).map(async (id) => {
          const result = await getProductById(id);
          return [id, result.success ? result.data : null] as const;
        })
      );

      const productMap: Record<string, Product | null> = {};
      const subMap: Record<string, Product> = {};
      for (const [id, product] of productEntries) {
        productMap[id] = product;
      }
      for (const issue of parsedIssues) {
        if (issue.kind === 'sub' && productMap[issue.subProductId]) {
          subMap[issue.productId] = productMap[issue.subProductId] as Product;
        }
      }

      setProducts(productMap);
      setSubstituteProducts(subMap);
      setLoading(false);
    };

    load();
  }, [orderId, reloadKey]);

  // ============================================================
  // LIVE UPDATE WHILE A SUBSTITUTION IS PENDING CUSTOMER APPROVAL
  // ============================================================

  useEffect(() => {
    const hasPending = issues.some((issue) => issue.kind === 'sub' && issue.status === 'pending');
    if (!hasPending) return;

    const unsubscribe = subscribeToOrders((event) => {
      if (event.payload.$id !== orderId || !isUpdateEvent(event)) {
        return;
      }
      setIssues(parseItemIssues(event.payload.itemIssues ?? ''));
    });

    return unsubscribe;
  }, [issues, orderId]);

  // ============================================================
  // LEAVE IF THE ORDER STOPS BEING THIS SHOPPER'S
  // ============================================================
  // Server writes already reject a shopper who no longer owns the order (403),
  // but until now the stale checklist just stayed up. Realtime can drop, so
  // also re-check on app resume.

  useEffect(() => {
    if (!shopperId) return;

    // A bump writes the order more than once: only react to the first.
    let handled = false;
    const check = (order: { shopperID?: string; status: string; interruptedAt?: string | null }): void => {
      if (handled || (order.shopperID === shopperId && order.status !== 'cancelled')) return;
      handled = true;
      // A rush bump already gets OrderInterruptedModal's explanation: just leave.
      if (order.interruptedAt) {
        navigation.popToTop();
      } else {
        setOrderLost(true);
      }
    };
    const recheck = async (): Promise<void> => {
      const result = await getOrderById(orderId);
      if (result.success && result.data) check(result.data);
    };

    const unsubscribe = subscribeToOrders((event) => {
      if (event.payload.$id === orderId && isUpdateEvent(event)) check(event.payload);
    });
    const stopWatchingForeground = onAppForeground(recheck);
    return () => {
      unsubscribe();
      stopWatchingForeground();
    };
  }, [orderId, shopperId, navigation]);

  // ============================================================
  // PERSISTENCE (optimistic update, revert on failure)
  // ============================================================

  const persistPicked = useCallback(
    async (next: Record<string, number>): Promise<void> => {
      const previous = pickedItems;
      setPickedItems(next);
      const result = await updatePickedItems(orderId, formatPickedItemsString(next));
      if (!result.success) {
        setPickedItems(previous);
        Alert.alert('Error', result.error ?? 'Failed to save progress. Please try again.');
      }
    },
    [orderId, pickedItems]
  );

  const persistIssues = useCallback(
    async (next: ItemIssue[]): Promise<void> => {
      const previous = issues;
      setIssues(next);
      const result = await updateItemIssues(orderId, formatItemIssues(next));
      if (!result.success) {
        setIssues(previous);
        Alert.alert('Error', result.error ?? 'Failed to save progress. Please try again.');
      }
    },
    [orderId, issues]
  );

  const clearIssueFor = (productId: string): ItemIssue[] =>
    issues.filter((issue) => issue.productId !== productId);

  // ============================================================
  // HANDLERS
  // ============================================================

  const handleMarkFound = (productId: string, orderedQty: number): void => {
    persistPicked({ ...pickedItems, [productId]: orderedQty });
    if (issues.some((issue) => issue.productId === productId)) {
      persistIssues(clearIssueFor(productId));
    }
  };

  const handleQuantityChange = (productId: string, qty: number): void => {
    persistPicked({ ...pickedItems, [productId]: qty });
  };

  const handleMarkOutOfStock = (productId: string): void => {
    persistPicked({ ...pickedItems, [productId]: 0 });
    persistIssues([...clearIssueFor(productId), { productId, kind: 'oos' }]);
  };

  const handleOpenSubstitute = (productId: string): void => {
    setSubstitutionTarget(productId);
  };

  const handleSelectSubstitute = (product: Product): void => {
    if (!substitutionTarget) return;
    const productId = substitutionTarget;

    setSubstituteProducts((prev) => ({ ...prev, [productId]: product }));
    persistIssues([
      ...clearIssueFor(productId),
      { productId, kind: 'sub', subProductId: product.$id, status: 'pending' },
    ]);
    setSubstitutionTarget(null);
  };

  const isItemResolved = (productId: string, orderedQty: number): boolean => {
    const issue = issues.find((i) => i.productId === productId);
    if (issue?.kind === 'oos') return true;
    if (issue?.kind === 'sub') return issue.status === 'approved';
    return (pickedItems[productId] ?? 0) >= orderedQty;
  };

  const allResolved =
    orderedItems.length > 0 && orderedItems.every((item) => isItemResolved(item.productId, item.quantity));

  // Handled = found in full, out of stock, or substitute approved. Pending /
  // rejected substitutes and partial picks stay in the main list.
  const issueOf = (productId: string): ItemIssue | undefined =>
    issues.find((i) => i.productId === productId);
  const isFound = (productId: string, qty: number): boolean =>
    !issueOf(productId) && (pickedItems[productId] ?? 0) >= qty;
  const isUnavailable = (productId: string): boolean => {
    const issue = issueOf(productId);
    return issue?.kind === 'oos' || (issue?.kind === 'sub' && issue.status === 'approved');
  };

  const mainItems = orderedItems.filter(
    (i) => !isFound(i.productId, i.quantity) && !isUnavailable(i.productId)
  );
  const toRow = (productId: string, detail: string, undoable: boolean): HandledRow => ({
    productId,
    name: products[productId]?.name ?? 'Unknown Product',
    detail,
    undoable,
  });
  const foundRows = orderedItems
    .filter((i) => isFound(i.productId, i.quantity))
    .map((i) => toRow(i.productId, `${i.quantity} picked`, true));
  const unavailableRows = orderedItems
    .filter((i) => isUnavailable(i.productId))
    .map((i) => {
      const issue = issueOf(i.productId);
      return issue?.kind === 'sub'
        ? toRow(i.productId, `Substituted: ${substituteProducts[i.productId]?.name ?? 'approved'}`, false)
        : toRow(i.productId, 'Out of stock', true);
    });
  const handledCount = foundRows.length + unavailableRows.length;

  const handleUndo = (productId: string): void => {
    if (issueOf(productId)) {
      persistIssues(clearIssueFor(productId));
    } else {
      persistPicked({ ...pickedItems, [productId]: 0 });
    }
  };

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <View>
          <IconButton icon="format-list-checks" onPress={() => setHandledOpen(true)} />
          <HandledBadge count={handledCount} />
        </View>
      ),
    });
  }, [navigation, handledCount, theme]);

  const handleContinue = (): void => {
    navigation.navigate('OrderCompletion', { orderId });
  };

  // ============================================================
  // RENDER
  // ============================================================

  if (loading) {
    return (
      <View style={[styles.container, dynamicStyles.container]}>
        <ItemListSkeleton />
      </View>
    );
  }

  if (error) {
    return (
      <View style={[styles.container, dynamicStyles.container]}>
        <ErrorState what="this order" onRetry={() => setReloadKey((k) => k + 1)} />
      </View>
    );
  }

  const substitutionOriginalProduct = substitutionTarget ? products[substitutionTarget] ?? null : null;

  return (
    <View style={[styles.container, dynamicStyles.container]}>
      <TripProgress orderId={orderId} kind={isPickup ? 'pickup' : 'delivery'} stage={0} />
      <Animated.FlatList
        data={mainItems}
        itemLayoutAnimation={listLayout}
        ListEmptyComponent={
          <EmptyState
            icon="check-circle-outline"
            title="All items handled"
            message="Review them from the list icon above, then continue."
          />
        }
        keyExtractor={(item) => item.productId}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => {
          const issue = issues.find((i) => i.productId === item.productId) ?? null;
          // a rejected substitute goes back to the original: that's what the shopper still needs
          const displayProduct =
            issue?.kind === 'sub' && issue.status !== 'rejected'
              ? substituteProducts[item.productId] ?? products[item.productId]
              : products[item.productId];

          return (
            <Animated.View exiting={itemExit}>
              <ItemChecklistItem
                product={displayProduct ?? null}
                productId={item.productId}
                orderedQty={item.quantity}
                pickedQty={pickedItems[item.productId] ?? 0}
                issue={issue}
                onMarkFound={() => handleMarkFound(item.productId, item.quantity)}
                onOpenDetail={() => setDetailTarget(item.productId)}
                onMarkOutOfStock={() => handleMarkOutOfStock(item.productId)}
                onSubstitute={() => handleOpenSubstitute(item.productId)}
              />
            </Animated.View>
          );
        }}
      />

      <View style={[styles.footer, dynamicStyles.footer]}>
        <Button mode="contained" onPress={handleContinue} disabled={!allResolved} style={styles.continueButton}>
          {allResolved ? 'Continue to Completion' : 'Resolve all items to continue'}
        </Button>
      </View>

      {(() => {
        const item = orderedItems.find((i) => i.productId === detailTarget);
        return (
          <ItemDetailSheet
            visible={detailTarget !== null && !!item}
            product={detailTarget ? products[detailTarget] ?? null : null}
            orderedQty={item?.quantity ?? 0}
            pickedQty={detailTarget ? pickedItems[detailTarget] ?? 0 : 0}
            onQuantityChange={(qty) => detailTarget && handleQuantityChange(detailTarget, qty)}
            onMarkOutOfStock={() => {
              if (detailTarget) handleMarkOutOfStock(detailTarget);
              setDetailTarget(null);
            }}
            onSubstitute={() => {
              // close first: two RN Modals open at once misbehave on Android
              const id = detailTarget;
              setDetailTarget(null);
              if (id) handleOpenSubstitute(id);
            }}
            onClose={() => setDetailTarget(null)}
          />
        );
      })()}

      <HandledItemsSheet
        visible={handledOpen}
        found={foundRows}
        unavailable={unavailableRows}
        onUndo={handleUndo}
        onClose={() => setHandledOpen(false)}
      />

      <SubstitutionPickerModal
        visible={substitutionTarget !== null}
        originalProduct={substitutionOriginalProduct}
        onSelect={handleSelectSubstitute}
        onCancel={() => setSubstitutionTarget(null)}
      />

      <OrderNoLongerAssignedModal visible={orderLost} onDismiss={() => navigation.popToTop()} />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
  },
  loadingText: {
    marginTop: spacing.lg,
  },
  errorText: {
    marginTop: spacing.sm,
    textAlign: 'center',
  },
  listContent: {
    paddingVertical: spacing.md,
    paddingBottom: spacing.xxl,
  },
  footer: {
    padding: spacing.lg,
    borderTopWidth: 1,
  },
  badge: {
    position: 'absolute',
    top: 4,
    right: 4,
  },
  continueButton: {
    borderRadius: radius.sm,
  },
});

export default ShoppingScreen;
