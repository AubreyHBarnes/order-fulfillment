/**
 * Style Guide (development only)
 * File: src/screens/dev/StyleGuideScreen.tsx
 *
 * One scrolling page showing every brand token and shared component in the
 * current theme, with a light/dark switch at the top. It is the reference
 * for the design system and the quickest way to check a token change in
 * both modes. Registered only when __DEV__, so it never ships. See D19.
 */
import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Chip, Divider, Icon, SegmentedButtons, Text } from 'react-native-paper';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useThemeMode } from '../../context/ThemeContext';
import EmptyState from '../../components/common/EmptyState';
import ErrorState from '../../components/common/ErrorState';
import { Skeleton } from '../../components/common/Skeleton';
import { CardListSkeleton, ItemListSkeleton, OrderDetailSkeleton } from '../../components/common/ScreenSkeletons';
import TripProgress, { type TripStage } from '../../components/shopper/TripProgress';
import {
  useAppTheme,
  duration,
  easing,
  fontFamilies,
  radius,
  spacing,
  type StatusKey,
  type ThemeMode,
} from '../../theme';

const Section: React.FC<{ title: string; note?: string; children: React.ReactNode }> = ({ title, note, children }) => {
  const theme = useAppTheme();
  return (
    <View style={styles.section}>
      <Text variant="titleMedium" style={{ color: theme.colors.primary, fontFamily: fontFamilies.heading }}>
        {title}
      </Text>
      {note ? (
        <Text variant="bodySmall" style={{ color: theme.custom.textSecondary }}>
          {note}
        </Text>
      ) : null}
      <View style={styles.sectionBody}>{children}</View>
      <Divider />
    </View>
  );
};

const Swatch: React.FC<{ name: string; color: string; onColor: string }> = ({ name, color, onColor }) => {
  const theme = useAppTheme();
  return (
    <View style={styles.swatchWrap}>
      <View style={[styles.swatch, { backgroundColor: color, borderColor: theme.colors.outlineVariant }]}>
        <Text variant="labelSmall" style={{ color: onColor }}>
          {color.toUpperCase()}
        </Text>
      </View>
      <Text variant="labelSmall" style={{ color: theme.custom.textSecondary }}>
        {name}
      </Text>
    </View>
  );
};

const STATUS: { key: StatusKey; label: string; meaning: string }[] = [
  { key: 'picked', label: 'Picked', meaning: 'found, as ordered' },
  { key: 'substituted', label: 'Substituted', meaning: 'short or swapped: look' },
  { key: 'unavailable', label: 'Unavailable', meaning: 'out of stock, or offline' },
  { key: 'actionNeeded', label: 'Needs action', meaning: 'the customer must answer' },
];

const MotionBars: React.FC = () => {
  const theme = useAppTheme();
  const fast = useSharedValue(0);
  const base = useSharedValue(0);
  const slow = useSharedValue(0);
  const play = () => {
    const ease = Easing.bezier(...easing.standard);
    [
      [fast, duration.fast],
      [base, duration.base],
      [slow, duration.slow],
    ].forEach(([v, ms]) => {
      (v as typeof fast).value = 0;
      (v as typeof fast).value = withTiming(1, { duration: ms as number, easing: ease });
    });
  };
  const bar = (v: typeof fast) =>
    // eslint-disable-next-line react-hooks/rules-of-hooks -- fixed call order, three bars
    useAnimatedStyle(() => ({ width: `${8 + v.value * 92}%` }));
  const sFast = bar(fast);
  const sBase = bar(base);
  const sSlow = bar(slow);
  return (
    <View style={styles.motion}>
      {(
        [
          ['fast 150ms', sFast],
          ['base 250ms', sBase],
          ['slow 400ms', sSlow],
        ] as const
      ).map(([label, style]) => (
        <View key={label} style={styles.motionRow}>
          <Text variant="labelSmall" style={[styles.motionLabel, { color: theme.custom.textSecondary }]}>
            {label}
          </Text>
          <View style={[styles.motionTrack, { backgroundColor: theme.colors.surfaceVariant }]}>
            <Animated.View style={[styles.motionBar, { backgroundColor: theme.colors.primary }, style]} />
          </View>
        </View>
      ))}
      <Button mode="outlined" icon="replay" onPress={play} style={styles.motionButton}>
        Replay
      </Button>
    </View>
  );
};

const StyleGuideScreen: React.FC = () => {
  const theme = useAppTheme();
  const { themeMode, setThemeMode } = useThemeMode();
  const [stage, setStage] = useState<TripStage>(1);
  const c = theme.colors;

  return (
    <ScrollView style={{ backgroundColor: c.background }} contentContainerStyle={styles.content}>
      <SegmentedButtons
        value={themeMode}
        onValueChange={(v) => setThemeMode(v as ThemeMode)}
        buttons={[
          { value: 'light', label: 'Light', icon: 'white-balance-sunny' },
          { value: 'dark', label: 'Dark', icon: 'weather-night' },
          { value: 'system', label: 'System', icon: 'cellphone' },
        ]}
      />

      <Section title="Brand" note="Clear. Assured. Seamless.">
        <View style={styles.swatchRow}>
          <Swatch name="primary" color={c.primary} onColor={c.onPrimary} />
          <Swatch name="primaryContainer" color={c.primaryContainer} onColor={c.onPrimaryContainer} />
          <Swatch name="background" color={c.background} onColor={c.onBackground} />
          <Swatch name="surface" color={c.surface} onColor={c.onSurface} />
          <Swatch name="level1 (cards)" color={c.elevation.level1} onColor={c.onSurface} />
          <Swatch name="level3 (modals)" color={c.elevation.level3} onColor={c.onSurface} />
          <Swatch name="surfaceVariant" color={c.surfaceVariant} onColor={c.onSurfaceVariant} />
          <Swatch name="outlineVariant" color={c.outlineVariant} onColor={c.onSurface} />
        </View>
      </Section>

      <Section title="Status colors" note="A fixed vocabulary: the meaning never changes between screens.">
        {STATUS.map(({ key, label, meaning }) => {
          const s = theme.custom.status[key];
          return (
            <View key={key} style={styles.statusRow}>
              <Chip
                style={{ backgroundColor: s.container }}
                textStyle={{ color: s.onContainer }}
                icon={() => <Icon source="circle" size={10} color={s.color} />}
              >
                {label}
              </Chip>
              <View style={[styles.solid, { backgroundColor: s.solid }]}>
                <Text variant="labelSmall" style={{ color: s.onSolid }}>
                  solid
                </Text>
              </View>
              <Text variant="bodySmall" style={[styles.meaning, { color: theme.custom.textSecondary }]}>
                {meaning}
              </Text>
            </View>
          );
        })}
      </Section>

      <Section title="Type" note="Plus Jakarta Sans for headings, Inter for body, tabular numerals for counts.">
        <Text variant="headlineMedium">Headline medium</Text>
        <Text variant="headlineSmall">Headline small</Text>
        <Text variant="titleLarge">Title large</Text>
        <Text variant="titleMedium">Title medium</Text>
        <Text variant="bodyLarge">Body large: found 3 of 4 items.</Text>
        <Text variant="bodyMedium">Body medium: Aisle A2, $2.49 each.</Text>
        <Text variant="bodySmall" style={{ color: theme.custom.textSecondary }}>
          Body small, secondary: SKU 480298083617
        </Text>
        <Text variant="labelLarge">LABEL LARGE</Text>
        <Text variant="headlineSmall" style={{ fontVariant: ['tabular-nums'] }}>
          1,111 / 0,000 (tabular)
        </Text>
      </Section>

      <Section title="Buttons">
        <View style={styles.row}>
          <Button mode="contained">Found</Button>
          <Button mode="contained-tonal">Tonal</Button>
          <Button mode="outlined">Outlined</Button>
          <Button mode="text">Problem?</Button>
          <Button mode="contained" disabled>
            Disabled
          </Button>
        </View>
      </Section>

      <Section title="Quantity" note="The count, then the unit; the pill marks more than one.">
        <View style={styles.row}>
          <View style={styles.qtyExample}>
            <Text variant="headlineSmall" style={{ fontFamily: fontFamilies.bodySemiBold }}>
              ×1
            </Text>
            <Text variant="titleMedium" style={{ color: theme.custom.textSecondary }}>
              lb
            </Text>
          </View>
          <View style={styles.qtyExample}>
            <View style={[styles.pill, { backgroundColor: c.primary }]}>
              <Text variant="headlineSmall" style={{ color: c.onPrimary, fontFamily: fontFamilies.bodySemiBold }}>
                ×2
              </Text>
            </View>
            <Text variant="titleMedium" style={{ color: theme.custom.textSecondary }}>
              gallon
            </Text>
          </View>
        </View>
      </Section>

      <Section title="Trip progress" note="Same strip on Shopping, Checkout and Drop-off. Tap a stage to see it animate.">
        <TripProgress orderId="style-guide" kind="delivery" stage={stage} />
        <SegmentedButtons
          value={String(stage)}
          onValueChange={(v) => setStage(Number(v) as TripStage)}
          buttons={['0', '1', '2', '3'].map((v) => ({ value: v, label: v }))}
        />
      </Section>

      <Section title="Motion tokens" note="Standard easing. Nothing a shopper waits on is slower than 400ms.">
        <MotionBars />
      </Section>

      <Section title="Loading" note="Placeholders that keep the screen's shape. Still when reduced motion is on.">
        <View style={styles.row}>
          <Skeleton width={120} height={20} />
          <Skeleton width={48} height={48} rounded={radius.full} />
        </View>
        <View style={styles.skeletonList}>
          <CardListSkeleton label="Sample loading list" rows={2} />
        </View>
        <View style={styles.skeletonTall}>
          <ItemListSkeleton rows={2} />
        </View>
        <View style={styles.skeletonTall}>
          <OrderDetailSkeleton />
        </View>
      </Section>

      <Section title="Empty state">
        <EmptyState
          icon="clipboard-check-outline"
          title="No tasks available"
          message="All orders have been claimed. Check back soon."
          actionLabel="Refresh"
          onAction={() => {}}
        />
      </Section>

      <Section title="Error state" note="Reads connectivity: offline shows the gray 'You're offline' version.">
        <View style={styles.errorBox}>
          <ErrorState what="orders" onRetry={() => {}} />
        </View>
      </Section>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xxxl * 2 },
  section: { gap: spacing.sm },
  sectionBody: { gap: spacing.sm, paddingVertical: spacing.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.md },
  swatchRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  swatchWrap: { width: 96, gap: spacing.xs },
  swatch: {
    height: 56,
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  solid: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.sm },
  meaning: { flex: 1 },
  qtyExample: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginRight: spacing.xl },
  pill: { paddingHorizontal: spacing.md, borderRadius: radius.sm },
  motion: { gap: spacing.sm },
  motionRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  motionLabel: { width: 76 },
  motionTrack: { flex: 1, height: 12, borderRadius: radius.full, overflow: 'hidden' },
  motionBar: { height: 12, borderRadius: radius.full },
  motionButton: { alignSelf: 'flex-start' },
  skeletonList: { height: 290, overflow: 'hidden' },
  skeletonTall: { height: 460, overflow: 'hidden' },
  errorBox: { height: 300 },
});

export default StyleGuideScreen;
