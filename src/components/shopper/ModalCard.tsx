/**
 * Shared shell for the shopper hand-off modals (new assignment, claimed,
 * reassigned, customer arrived): backdrop, card, icon, title, children.
 * Each modal keeps its own details and buttons; only the chrome is shared.
 *
 * The card sits in its own no-op Pressable so taps on it don't fall
 * through to the backdrop.
 */
import React from 'react';
import { View, StyleSheet, Modal, Pressable, type StyleProp, type TextStyle } from 'react-native';
import { Text, Icon } from 'react-native-paper';
import { useAppTheme } from '../../theme';

interface ModalCardProps {
  visible: boolean;
  icon: string;
  iconColor: string;
  title: string;
  onRequestClose?: () => void;
  children: React.ReactNode;
}

const ModalCard: React.FC<ModalCardProps> = ({
  visible,
  icon,
  iconColor,
  title,
  onRequestClose,
  children,
}) => {
  const theme = useAppTheme();
  return (
    <Modal visible={visible} transparent={true} animationType="fade" onRequestClose={onRequestClose}>
      <Pressable style={styles.overlay}>
        <Pressable onPress={() => {}} style={[styles.card, { backgroundColor: theme.colors.surface }]}>
          <View style={styles.iconRow}>
            <Icon source={icon} size={40} color={iconColor} />
          </View>
          <Text variant="titleLarge" style={[styles.title, { color: theme.colors.onSurface }]}>
            {title}
          </Text>
          {children}
        </Pressable>
      </Pressable>
    </Modal>
  );
};

/** Centered block under the title; holds OrderId and DetailText lines. */
export const Details: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <View style={styles.details}>{children}</View>
);

/** Bold "#ABC123" line; primary color unless `color` is given. */
export const OrderId: React.FC<{ children: React.ReactNode; color?: string }> = ({ children, color }) => {
  const theme = useAppTheme();
  return (
    <Text variant="titleMedium" style={[styles.orderId, { color: color ?? theme.colors.primary }]}>
      {children}
    </Text>
  );
};

/** Secondary-colored centered body line. */
export const DetailText: React.FC<{ children: React.ReactNode; style?: StyleProp<TextStyle> }> = ({
  children,
  style,
}) => {
  const theme = useAppTheme();
  return (
    <Text variant="bodyMedium" style={[styles.detailText, { color: theme.custom.textSecondary }, style]}>
      {children}
    </Text>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  card: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 16,
    padding: 24,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
  },
  iconRow: { alignItems: 'center', marginBottom: 12 },
  title: { fontWeight: '700', textAlign: 'center', marginBottom: 16 },
  details: { alignItems: 'center', marginBottom: 24, gap: 4 },
  detailText: { textAlign: 'center' },
  orderId: { fontWeight: '700' },
});

export default ModalCard;
