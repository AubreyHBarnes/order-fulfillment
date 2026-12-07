/**
 * Shown over ShoppingScreen when its order stops being this shopper's
 * (reassigned, swapped, or cancelled) so the stale checklist isn't left
 * up with buttons the server will reject. The interrupt case doesn't use
 * this - OrderInterruptedModal already explains that one.
 */
import React from 'react';
import { StyleSheet } from 'react-native';
import { Button } from 'react-native-paper';
import { useAppTheme } from '../../theme';
import ModalCard, { Details, DetailText } from './ModalCard';

interface OrderNoLongerAssignedModalProps {
  visible: boolean;
  onDismiss: () => void;
}

const OrderNoLongerAssignedModal: React.FC<OrderNoLongerAssignedModalProps> = ({ visible, onDismiss }) => {
  const theme = useAppTheme();

  return (
    <ModalCard visible={visible} icon="alert-circle-outline" iconColor={theme.colors.primary} title="No Longer Assigned to You">
      <Details>
        <DetailText>This order is no longer assigned to you, or it was cancelled.</DetailText>
      </Details>
      <Button mode="contained" onPress={onDismiss} style={styles.button}>
        Back to Home
      </Button>
    </ModalCard>
  );
};

const styles = StyleSheet.create({
  button: { width: '100%' },
});

export default OrderNoLongerAssignedModal;
