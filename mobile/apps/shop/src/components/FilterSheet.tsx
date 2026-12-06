import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { TextInput } from '@/components/TextInput';
import { colorHex } from '@galokids/core';
import { colors, fonts, radius, spacing, TOUCH_TARGET, typography } from '@/theme';

/**
 * What the shop list can be narrowed by — the same set the website's filter
 * panel offers: sort, gender, in stock, price, size and colour.
 */
export interface ShopFilters {
  sort: 'newest' | 'price_asc' | 'price_desc' | 'name_asc';
  gender: number | null;
  inStock: boolean;
  sizes: string[];
  colors: string[];
  minPrice: string;
  maxPrice: string;
}

export const NO_FILTERS: ShopFilters = {
  sort: 'newest',
  gender: null,
  inStock: false,
  sizes: [],
  colors: [],
  minPrice: '',
  maxPrice: '',
};

/** How many things are narrowing the list (sort is not a filter). */
export function activeFilterCount(f: ShopFilters): number {
  return (
    (f.gender !== null ? 1 : 0) +
    (f.inStock ? 1 : 0) +
    f.sizes.length +
    f.colors.length +
    (f.minPrice.trim() ? 1 : 0) +
    (f.maxPrice.trim() ? 1 : 0)
  );
}

export const SORTS: { value: ShopFilters['sort']; label: string }[] = [
  { value: 'newest', label: 'نوێترین' },
  { value: 'price_asc', label: 'هەرزانترین' },
  { value: 'price_desc', label: 'گرانترین' },
  { value: 'name_asc', label: 'بەپێی ناو' },
];

const GENDERS: { value: number; label: string }[] = [
  { value: 0, label: 'هەردووکیان' },
  { value: 1, label: 'کوڕ' },
  { value: 2, label: 'کچ' },
];

export function FilterSheet({
  open,
  value,
  sizes,
  colorNames,
  onClose,
  onApply,
}: {
  open: boolean;
  value: ShopFilters;
  /** The sizes and colours the shop actually has, so every chip finds something. */
  sizes: string[];
  colorNames: string[];
  onClose: () => void;
  onApply: (next: ShopFilters) => void;
}) {
  // Edited as a draft and applied together: each tap that reloaded the list
  // would be a request per chip.
  const [draft, setDraft] = useState<ShopFilters>(value);

  useEffect(() => {
    if (open) setDraft(value);
  }, [open, value]);

  const toggle = (key: 'sizes' | 'colors', item: string) =>
    setDraft(previous => ({
      ...previous,
      [key]: previous[key].includes(item)
        ? previous[key].filter(existing => existing !== item)
        : [...previous[key], item],
    }));

  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={() => {}}>
          <View style={styles.head}>
            <Pressable onPress={() => setDraft({ ...NO_FILTERS })} hitSlop={8}>
              <Text style={styles.reset}>سڕینەوەی هەموو</Text>
            </Pressable>
            <Text style={styles.title}>فلتەر و ڕیزکردن</Text>
          </View>

          <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            <Group title="ڕیزکردن">
              {SORTS.map(sort => (
                <Chip
                  key={sort.value}
                  label={sort.label}
                  on={draft.sort === sort.value}
                  onPress={() => setDraft(previous => ({ ...previous, sort: sort.value }))}
                />
              ))}
            </Group>

            <Group title="بۆ کێ">
              {GENDERS.map(gender => (
                <Chip
                  key={gender.value}
                  label={gender.label}
                  on={draft.gender === gender.value}
                  onPress={() =>
                    setDraft(previous => ({
                      ...previous,
                      gender: previous.gender === gender.value ? null : gender.value,
                    }))
                  }
                />
              ))}
            </Group>

            <Group title="بەردەستبوون">
              <Chip
                label="تەنها ئەوانەی ماون"
                on={draft.inStock}
                onPress={() => setDraft(previous => ({ ...previous, inStock: !previous.inStock }))}
              />
            </Group>

            <Group title="نرخ (دینار)">
              <View style={styles.priceRow}>
                <TextInput
                  style={styles.priceInput}
                  placeholder="بۆ"
                  placeholderTextColor={colors.textFaint}
                  value={draft.maxPrice}
                  onChangeText={text => setDraft(previous => ({ ...previous, maxPrice: text.replace(/[^0-9]/g, '') }))}
                  keyboardType="number-pad"
                  textAlign="center"
                />
                <Text style={styles.dash}>—</Text>
                <TextInput
                  style={styles.priceInput}
                  placeholder="لە"
                  placeholderTextColor={colors.textFaint}
                  value={draft.minPrice}
                  onChangeText={text => setDraft(previous => ({ ...previous, minPrice: text.replace(/[^0-9]/g, '') }))}
                  keyboardType="number-pad"
                  textAlign="center"
                />
              </View>
            </Group>

            {sizes.length > 0 && (
              <Group title="قەبارە">
                {sizes.map(size => (
                  <Chip key={size} label={size} on={draft.sizes.includes(size)} onPress={() => toggle('sizes', size)} />
                ))}
              </Group>
            )}

            {colorNames.length > 0 && (
              <Group title="ڕەنگ">
                {colorNames.map(name => (
                  <Chip
                    key={name}
                    label={name}
                    swatch={colorHex(name)}
                    on={draft.colors.includes(name)}
                    onPress={() => toggle('colors', name)}
                  />
                ))}
              </Group>
            )}
          </ScrollView>

          <Pressable
            style={styles.apply}
            onPress={() => {
              onApply(draft);
              onClose();
            }}
            accessibilityRole="button"
          >
            <Text style={styles.applyText}>پیشاندانی بەرهەمەکان</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.group}>
      <Text style={styles.groupTitle}>{title}</Text>
      <View style={styles.chips}>{children}</View>
    </View>
  );
}

function Chip({
  label,
  on,
  onPress,
  swatch,
}: {
  label: string;
  on: boolean;
  onPress: () => void;
  swatch?: string;
}) {
  return (
    <Pressable style={[styles.chip, on && styles.chipOn]} onPress={onPress} accessibilityState={{ selected: on }}>
      {swatch ? <View style={[styles.swatch, { backgroundColor: swatch }]} /> : null}
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(43,45,66,0.45)', justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '88%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingTop: spacing.lg,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
  },
  head: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  title: { ...typography.title, color: colors.text },
  reset: { ...typography.small, color: colors.danger },
  body: { gap: spacing.lg, paddingVertical: spacing.sm },
  group: { gap: spacing.sm, alignItems: 'flex-end' },
  groupTitle: { ...typography.small, fontFamily: fonts.bold, color: colors.textMuted },
  chips: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: 38,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  chipOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { ...typography.small, color: colors.textMuted },
  chipTextOn: { color: '#fff', fontFamily: fonts.bold },
  swatch: { width: 14, height: 14, borderRadius: 7, borderWidth: 1, borderColor: colors.borderStrong },
  priceRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: spacing.sm, alignSelf: 'stretch' },
  priceInput: {
    flex: 1,
    minWidth: 0,
    minHeight: TOUCH_TARGET,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    ...typography.body,
    color: colors.text,
  },
  dash: { color: colors.textFaint },
  apply: {
    marginTop: spacing.md,
    minHeight: 52,
    borderRadius: radius.pill,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyText: { ...typography.heading, color: '#fff' },
});
