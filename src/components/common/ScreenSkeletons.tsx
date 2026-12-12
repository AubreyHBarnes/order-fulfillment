/**
 * Screen skeletons
 * File: src/components/common/ScreenSkeletons.tsx
 *
 * Placeholder layouts that mirror the real screens (same card sizes and
 * spacing) so content appears in place instead of the screen reflowing.
 * Built from <Skeleton>; each is one screen-reader "loading" element.
 * See D18.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Skeleton, SkeletonGroup } from './Skeleton';
import { useAppTheme, radius, spacing } from '../../theme';

const PRODUCT_CARD_WIDTH = 160; // keep in step with ProductCard

/** 2-column product grid, as on the customer home screen. */
export const ProductGridSkeleton: React.FC<{ rows?: number }> = ({ rows = 3 }) => {
  const theme = useAppTheme();
  return (
    <SkeletonGroup label="Loading products" style={styles.noFlex}>
      {Array.from({ length: rows }).map((_, r) => (
        <View key={r} style={styles.gridRow}>
          {[0, 1].map((c) => (
            <View key={c} style={[styles.productCard, { backgroundColor: theme.colors.elevation.level1 }]}>
              <Skeleton width={PRODUCT_CARD_WIDTH} height={PRODUCT_CARD_WIDTH} rounded={0} />
              <View style={styles.productBody}>
                <Skeleton width="80%" height={16} />
                <Skeleton width="50%" height={12} />
                <Skeleton width="40%" height={22} />
                <Skeleton height={40} rounded={radius.full} />
              </View>
            </View>
          ))}
        </View>
      ))}
    </SkeletonGroup>
  );
};

/** Stack of cards with a few text lines and a chip: orders, tasks, drop offs, check-ins. */
export const CardListSkeleton: React.FC<{ label: string; rows?: number }> = ({ label, rows = 4 }) => {
  const theme = useAppTheme();
  return (
    <SkeletonGroup label={label} style={styles.list}>
      {Array.from({ length: rows }).map((_, i) => (
        <View key={i} style={[styles.card, { backgroundColor: theme.colors.elevation.level1 }]}>
          <Skeleton width="45%" height={20} />
          <Skeleton width="75%" height={14} />
          <Skeleton width="30%" height={28} rounded={radius.full} />
        </View>
      ))}
    </SkeletonGroup>
  );
};

/** Shopper item cards: photo on the left, name / price / button on the right. */
export const ItemListSkeleton: React.FC<{ rows?: number }> = ({ rows = 3 }) => {
  const theme = useAppTheme();
  return (
    <SkeletonGroup label="Loading items" style={styles.list}>
      {Array.from({ length: rows }).map((_, i) => (
        <View key={i} style={[styles.itemCard, { backgroundColor: theme.colors.elevation.level1 }]}>
          <View style={styles.itemPhoto}>
            <Skeleton height={140} />
            <Skeleton width="50%" height={24} style={styles.center} />
          </View>
          <View style={styles.itemInfo}>
            <Skeleton width="85%" height={20} />
            <Skeleton width="45%" height={14} />
            <Skeleton width="55%" height={16} />
            <Skeleton height={48} rounded={radius.full} />
          </View>
        </View>
      ))}
    </SkeletonGroup>
  );
};

/** Order detail: status card with timeline dots, then two info cards. */
export const OrderDetailSkeleton: React.FC = () => {
  const theme = useAppTheme();
  return (
    <SkeletonGroup label="Loading order" style={styles.list}>
      <View style={styles.detailHeader}>
        <Skeleton width="55%" height={28} />
        <Skeleton width={84} height={32} rounded={radius.full} />
      </View>
      <View style={[styles.card, { backgroundColor: theme.colors.elevation.level1 }]}>
        <Skeleton width="30%" height={14} />
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={styles.timelineRow}>
            <Skeleton width={24} height={24} rounded={radius.full} />
            <Skeleton width="50%" height={18} />
          </View>
        ))}
      </View>
      <View style={[styles.card, { backgroundColor: theme.colors.elevation.level1 }]}>
        <Skeleton width="35%" height={14} />
        <Skeleton width="70%" height={18} />
      </View>
      <View style={[styles.card, { backgroundColor: theme.colors.elevation.level1 }]}>
        <Skeleton width="35%" height={14} />
        <Skeleton height={18} />
        <Skeleton height={18} />
      </View>
    </SkeletonGroup>
  );
};

const styles = StyleSheet.create({
  noFlex: { flex: 0 },
  list: { padding: spacing.lg, gap: spacing.md },
  gridRow: { flexDirection: 'row', justifyContent: 'center', gap: spacing.md, marginVertical: 6 },
  productCard: { width: PRODUCT_CARD_WIDTH, borderRadius: radius.md, overflow: 'hidden' },
  productBody: { padding: spacing.md, gap: spacing.sm },
  card: { borderRadius: radius.md, padding: spacing.lg, gap: spacing.md },
  itemCard: { flexDirection: 'row', borderRadius: radius.md, padding: spacing.lg, gap: spacing.md },
  itemPhoto: { width: '40%', gap: spacing.sm },
  itemInfo: { flex: 1, gap: spacing.sm },
  center: { alignSelf: 'center' },
  detailHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  timelineRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
});
