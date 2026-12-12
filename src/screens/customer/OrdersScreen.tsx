/**
 * Orders Screen
 * File: src/screens/customer/OrdersScreen.tsx
 *
 * Displays customer's order history with pull-to-refresh
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  FlatList,
  StyleSheet,
  RefreshControl,
  ListRenderItemInfo,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../../context/AuthContext';
import EmptyState from '../../components/common/EmptyState';
import ErrorState from '../../components/common/ErrorState';
import { CardListSkeleton } from '../../components/common/ScreenSkeletons';
import { useAppTheme, spacing } from '../../theme';
import { getOrdersByCustomerId } from '../../services/orderService';
import { subscribeToOrders } from '../../services/realtimeService';
import OrderCard from '../../components/customer/OrderCard';
import type { MainStackParamList, Order } from '../../types';

type OrdersScreenProps = NativeStackScreenProps<MainStackParamList, 'Orders'>;

const OrdersScreen: React.FC<OrdersScreenProps> = ({ navigation }) => {
  const theme = useAppTheme();
  const { user } = useAuth();

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const dynamicStyles = {
    container: {
      backgroundColor: theme.colors.background,
    },
    emptyText: {
      color: theme.custom.textSecondary,
    },
    errorText: {
      color: theme.colors.error,
    },
  };

  const loadOrders = useCallback(async () => {
    if (!user?.$id) return;

    try {
      setError(null);
      const result = await getOrdersByCustomerId(user.$id);

      if (result.success) {
        setOrders(result.data);
      } else {
        setError(result.error ?? 'Failed to load orders');
      }
    } catch (err) {
      console.error('Error loading orders:', err);
      setError('Failed to load orders. Please try again.');
    }
  }, [user?.$id]);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      await loadOrders();
      setLoading(false);
    };
    load();
  }, [loadOrders]);

  // Keep badges live: any event on one of this customer's orders refetches.
  useEffect(() => {
    if (!user?.$id) return;
    return subscribeToOrders((event) => {
      if (event.payload.customerID === user.$id) {
        loadOrders();
      }
    });
  }, [user?.$id, loadOrders]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadOrders();
    setRefreshing(false);
  };

  const handleOrderPress = (order: Order) => {
    navigation.navigate('OrderDetail', { orderId: order.$id });
  };

  const renderOrder = ({
    item,
  }: ListRenderItemInfo<Order>): React.ReactElement => {
    return <OrderCard order={item} onPress={handleOrderPress} />;
  };

  const renderEmptyState = (): React.ReactElement | null => {
    if (loading) return null;

    return (
      <EmptyState
        icon="clipboard-text-outline"
        title="No orders yet"
        message="Your order history will appear here once you place an order."
      />
    );
  };

  if (loading) {
    return (
      <View style={[styles.container, dynamicStyles.container]}>
        <CardListSkeleton label="Loading orders" />
      </View>
    );
  }

  if (error && orders.length === 0) {
    return (
      <View style={[styles.container, dynamicStyles.container]}>
        <ErrorState
          what="orders"
          onRetry={async () => {
            setLoading(true);
            await loadOrders();
            setLoading(false);
          }}
        />
      </View>
    );
  }

  return (
    <View style={[styles.container, dynamicStyles.container]}>
      <FlatList
        data={orders}
        renderItem={renderOrder}
        keyExtractor={(item) => item.$id}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={renderEmptyState}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            colors={[theme.colors.primary]}
            tintColor={theme.colors.primary}
          />
        }
      />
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
  listContent: {
    paddingVertical: spacing.md,
    flexGrow: 1,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xxxl,
  },
  emptyTitle: {
    marginBottom: spacing.sm,
    textAlign: 'center',
  },
  emptyText: {
    textAlign: 'center',
  },
  loadingText: {
    marginTop: spacing.lg,
  },
  errorText: {
    marginTop: spacing.sm,
    textAlign: 'center',
  },
});

export default OrdersScreen;
