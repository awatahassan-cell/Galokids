import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Check, ChevronDown } from 'lucide-react-native';
import { colors, fonts, radius, spacing, TOUCH_TARGET, typography } from '@/theme';

export interface SelectOption {
  id: string;
  label: string;
}

/**
 * A field that opens a list to choose from — the website's `<select>`.
 *
 * Used for the governorate and district, which have to be one of a fixed set:
 * the delivery price is looked up by governorate name, so a typed "Hawler" or
 * "هەولیر" would silently get the default rate.
 */
export function Select({
  value,
  options,
  placeholder,
  title,
  onChange,
  disabled,
}: {
  value: string;
  options: SelectOption[];
  placeholder: string;
  title: string;
  onChange: (id: string) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const current = options.find(option => option.id === value);

  return (
    <>
      <Pressable
        style={[styles.field, disabled && styles.fieldOff]}
        onPress={() => setOpen(true)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={title}
      >
        <ChevronDown size={20} color={colors.textMuted} />
        <Text style={[styles.value, !current && styles.placeholder]} numberOfLines={1}>
          {current?.label ?? placeholder}
        </Text>
      </Pressable>

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            <Text style={styles.title}>{title}</Text>

            <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
              {options.map(option => {
                const active = option.id === value;

                return (
                  <Pressable
                    key={option.id}
                    style={[styles.option, active && styles.optionOn]}
                    onPress={() => {
                      onChange(option.id);
                      setOpen(false);
                    }}
                    accessibilityState={{ selected: active }}
                  >
                    {active ? <Check size={18} color={colors.brandText} /> : <View />}
                    <Text style={[styles.optionText, active && styles.optionTextOn]}>{option.label}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  field: {
    alignSelf: 'stretch',
    minHeight: TOUCH_TARGET + 2,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
  },
  fieldOff: { opacity: 0.5 },
  value: { flex: 1, ...typography.body, color: colors.text, textAlign: 'right' },
  placeholder: { color: colors.textFaint },
  chevron: { fontSize: 18, color: colors.textFaint },

  backdrop: { flex: 1, backgroundColor: 'rgba(43,45,66,0.45)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  title: { ...typography.title, color: colors.text, textAlign: 'right', marginBottom: spacing.xs },
  option: {
    minHeight: 48,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
  },
  optionOn: { backgroundColor: colors.brandSoft },
  optionText: { ...typography.body, color: colors.text },
  optionTextOn: { fontFamily: fonts.bold, color: colors.brandText },
  tick: { color: colors.brandText, fontSize: 16 },
});
