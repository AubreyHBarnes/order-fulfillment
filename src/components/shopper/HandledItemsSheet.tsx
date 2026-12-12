/**
 * Handled Items Sheet
 * File: src/components/shopper/HandledItemsSheet.tsx
 *
 * Opened from the Shopping header icon. Lists items already found and items
 * unavailable (out of stock / substituted). Tapping a found or out-of-stock
 * row sends it back to the main list (undo); substituted rows are display
 * only since the customer has already approved them.
 */

import React from 'react';
import { View, StyleSheet, Modal, Pressable, SectionList } from 'react-native';
import { Text, IconButton } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme, fontFamilies, spacing, tabularNums } from '../../theme';

export interface HandledRow {
  productId: string;
  name: string;
  detail: string;
  undoable: boolean;
}

interface HandledItemsSheetProps {
  visible: boolean;
  found: HandledRow[];
  unavailable: HandledRow[];
  onUndo: (productId: string) => void;
  onClose: () => void;
}

const HandledItemsSheet: React.FC<HandledItemsSheetProps> = ({
  visible,
  found,
  unavailable,
  onUndo,
  onClose,
}) => {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const sections = [
    { title: `Found (${found.length})`, data: found },
    { title: `Unavailable (${unavailable.length})`, data: unavailable },
  ];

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
          <View style={styles.header}>
            <Text variant="titleLarge" style={[styles.title, { color: theme.colors.onSurface }]}>
              Handled items
            </Text>
            <IconButton icon="close" onPress={onClose} />
          </View>
          <SectionList
            sections={sections}
            keyExtractor={(row) => row.productId}
            renderSectionHeader={({ section }) => (
              <Text variant="labelLarge" style={[styles.section, { color: theme.custom.textSecondary }]}>
                {section.title}
              </Text>
            )}
            renderSectionFooter={({ section }) =>
              section.data.length === 0 ? (
                <Text style={[styles.empty, { color: theme.custom.textDisabled }]}>None yet</Text>
              ) : null
            }
            renderItem={({ item }) => (
              <Pressable
                disabled={!item.undoable}
                onPress={() => onUndo(item.productId)}
                style={styles.row}
              >
                <View style={styles.rowText}>
                  <Text variant="bodyLarge" numberOfLines={1} style={{ color: theme.colors.onSurface }}>
                    {item.name}
                  </Text>
                  <Text variant="bodySmall" style={{ ...tabularNums, color: theme.custom.textSecondary }}>
                    {item.detail}
                  </Text>
                </View>
                {item.undoable && (
                  <Text variant="labelLarge" style={{ color: theme.colors.primary }}>
                    Undo
                  </Text>
                )}
              </Pressable>
            )}
          />
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    width: '100%',
    maxHeight: '75%',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: spacing.xl,
    elevation: 8,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontFamily: fontFamilies.heading },
  section: { marginTop: spacing.md, marginBottom: spacing.xs },
  empty: { paddingVertical: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    minHeight: 48,
  },
  rowText: { flex: 1, marginRight: spacing.md },
});

export default HandledItemsSheet;
