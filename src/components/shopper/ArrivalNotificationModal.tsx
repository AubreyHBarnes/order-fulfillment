/**
 * Arrival Notification Modal Component
 * File: src/components/shopper/ArrivalNotificationModal.tsx
 *
 * PURPOSE:
 * Shown to the one shopper an order's hand-off is currently addressed
 * to (Order.shopperID) when the customer taps "I've Arrived" - or when
 * it gets reassigned to a different shopper after the previous one
 * didn't respond in time. See docs/DECISIONS.md's arrival hand-off
 * entry for why this is a targeted modal rather than the store-wide
 * toast this feature first shipped with, and for the timeout/
 * reassignment mechanism onDecline (and an unanswered timeout) feeds
 * into server-side.
 *
 * Same Modal + Pressable backdrop pattern as NewAssignmentModal - see
 * that file for the fuller rationale on Modal over an absolutely-
 * positioned View, and why the card gets its own no-op-Pressable
 * wrapper so a tap on it doesn't fall through to the backdrop.
 */

import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { Button } from 'react-native-paper';
import { useAppTheme, spacing } from '../../theme';
import ModalCard, { Details, OrderId, DetailText } from './ModalCard';
import type { ArrivalNotificationModalProps } from '../../types';

// Mirrors ARRIVAL_TIMEOUT_MS in functions/auto-assignment/src/main.js.
const ARRIVAL_TIMEOUT_MS = 60 * 1000;
const RETRY_AFTER_EXPIRY_MS = 10 * 1000;

const ArrivalNotificationModal: React.FC<ArrivalNotificationModalProps> = ({
  visible,
  arrival,
  onAccept,
  onDecline,
  declineLoading = false,
  unavailable = false,
  onDismissUnavailable,
  onTimeout,
}) => {
  const theme = useAppTheme();

  // Seconds left until the server reassigns this hand-off (null = no live countdown).
  const deadline = arrival ? new Date(arrival.notifiedShopperAt).getTime() + ARRIVAL_TIMEOUT_MS : null;
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const onTimeoutRef = useRef(onTimeout);
  onTimeoutRef.current = onTimeout;

  useEffect(() => {
    if (!visible || unavailable || deadline === null || Number.isNaN(deadline)) {
      setSecondsLeft(null);
      return;
    }
    let lastCall = 0;
    const tick = (): void => {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSecondsLeft(left);
      // Cron is unavailable on this plan, so the countdown also drives the
      // server sweep. Retry while still shown (device clock may run ahead).
      if (left === 0 && Date.now() - lastCall >= RETRY_AFTER_EXPIRY_MS) {
        lastCall = Date.now();
        onTimeoutRef.current?.();
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [visible, unavailable, deadline]);

  return (
    <ModalCard
      visible={visible}
      icon={unavailable ? 'alert-circle-outline' : 'account-check'}
      iconColor={theme.colors.primary}
      title={unavailable ? 'No Longer Available' : 'Customer Has Arrived'}
    >
      {unavailable && (
        <Details>
          <DetailText>
            This hand-off is no longer available, or the order is no longer assigned to you.
          </DetailText>
        </Details>
      )}

      {!unavailable && arrival && (
        <Details>
          <OrderId>#{arrival.shortOrderId}</OrderId>
          <DetailText>{arrival.customerName}</DetailText>
          {arrival.vehicleDescription && <DetailText>{arrival.vehicleDescription}</DetailText>}
          {arrival.notes && <DetailText>{arrival.notes}</DetailText>}
        </Details>
      )}

      {!unavailable && secondsLeft !== null && (
        <DetailText style={styles.countdown}>
          {secondsLeft > 0
            ? `Respond within ${secondsLeft}s or this goes to another shopper`
            : 'Time expired - reassigning...'}
        </DetailText>
      )}

      {unavailable ? (
        <Button mode="contained" onPress={onDismissUnavailable} style={styles.button}>
          OK
        </Button>
      ) : (
        <View style={styles.buttonRow}>
          <Button
            mode="outlined"
            onPress={onDecline}
            loading={declineLoading}
            disabled={declineLoading}
            style={styles.button}
          >
            Unavailable
          </Button>
          <Button mode="contained" onPress={onAccept} disabled={declineLoading} style={styles.button}>
            Hand Off Order
          </Button>
        </View>
      )}
    </ModalCard>
  );
};

const styles = StyleSheet.create({
  countdown: {
    marginBottom: spacing.lg,
  },
  // Stacked, not side by side: two flex:1 buttons in a 340px card left
  // "Hand Off Order" truncating on narrower screens
  buttonRow: {
    gap: spacing.md,
  },
  button: {
    width: '100%',
  },
});

export default ArrivalNotificationModal;
