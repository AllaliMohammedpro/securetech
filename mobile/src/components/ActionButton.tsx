import { Pressable, StyleSheet, Text } from 'react-native';
import { colors, spacing } from '../theme/theme';

type ActionButtonProps = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
};

export function ActionButton({ label, onPress, disabled = false }: ActionButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        (pressed || disabled) && styles.inactive,
      ]}
    >
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.black,
    borderRadius: 4,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  inactive: { opacity: 0.66 },
  label: { color: colors.white, fontSize: 15, fontWeight: '700', textAlign: 'center' },
});
