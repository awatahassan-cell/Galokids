import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { catalogue, effectivePrice, formatIQD, type Product, type ProductVariation } from '@galokids/core';
import { useBasket } from '@/state/useBasket';
import { colors, fonts, radius, shadow, spacing, typography } from '@/theme';

/**
 * "Add to basket" from anywhere that is not the product page — the cards in
 * the grid, the wishlist.
 *
 * Always answers, because an add that says nothing looks exactly like one that
 * failed: it adds straight away when there is nothing to choose, asks "which
 * size?" in a sheet when there is, and says so — in a line at the bottom of the
 * screen — when the shop cannot be reached, the piece is gone, or the basket
 * already holds every piece there is. One place, so every card and list
 * behaves the same.
 */
interface QuickAdd {
  /** Pass a product, or just its id when only that is known (it is fetched). */
  add: (product: Product | number) => Promise<void>;
  /** The product an add is in flight for (its size sheet or fetch), or null. */
  addingId: number | null;
}

const QuickAddContext = createContext<QuickAdd | null>(null);

export function QuickAddProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const basket = useBasket();

  const [picking, setPicking] = useState<Product | null>(null);
  const [notice, setNotice] = useState<{ text: string; bad?: boolean; basket?: boolean } | null>(null);
  const busy = useRef(false);
  const [addingId, setAddingId] = useState<number | null>(null);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 3500);
    return () => clearTimeout(timer);
  }, [notice]);

  const put = useCallback(
    (product: Product, variation: ProductVariation | null) => {
      const added = basket.add(product, variation);

      setNotice(
        added > 0
          ? { text: '✓ زیادکرا بۆ سەبەتە', basket: true }
          : { text: 'هەموو ئەو دانانەی لە ستۆکدا ماون پێشتر لە سەبەتەتدان.', bad: true }
      );
    },
    [basket]
  );

  const add = useCallback(
    async (input: Product | number) => {
      if (busy.current) return;
      busy.current = true;
      setAddingId(typeof input === 'number' ? input : input.id);

      try {
        let product: Product;

        // A product from a list carries its sizes; one remembered by id (the
        // wishlist) is read fresh, which also catches a price or stock change.
        if (typeof input === 'number' || !Array.isArray(input.variations)) {
          try {
            product = await catalogue.product(typeof input === 'number' ? input : input.id);
          } catch (error) {
            setNotice({
              text:
                (error as { status?: number })?.status === 404
                  ? 'ئەم بەرهەمە لە فرۆشگا نەماوە.'
                  : 'نەتوانرا بەرهەمەکە بخوێنرێتەوە — هێڵی ئینتەرنێتەکەت بپشکنە.',
              bad: true,
            });
            return;
          }
        } else {
          product = input;
        }

        const options = product.variations ?? [];
        const sellable = options.filter(v => v.stock_quantity > 0);

        if (options.length === 0) put(product, null);
        else if (sellable.length === 0) setNotice({ text: 'بەتەواوی فرۆشراوە.', bad: true });
        // One piece left: nothing to choose.
        else if (sellable.length === 1) put(product, sellable[0]!);
        // Several: ask here, in place, rather than sending the shopper to the
        // product page to find the same buttons.
        else setPicking(product);
      } finally {
        busy.current = false;
        setAddingId(null);
      }
    },
    [put]
  );

  const value = useMemo(() => ({ add, addingId }), [add, addingId]);

  return (
    <QuickAddContext.Provider value={value}>
      {children}

      {notice && (
        <View style={styles.noticeWrap} pointerEvents="box-none">
          <View style={[styles.notice, notice.bad && styles.noticeBad]}>
            {notice.basket ? (
              <Pressable
                onPress={() => {
                  setNotice(null);
                  router.push('/basket');
                }}
                hitSlop={8}
              >
                <Text style={styles.noticeLink}>بینینی سەبەتە</Text>
              </Pressable>
            ) : null}
            <Text style={styles.noticeText}>{notice.text}</Text>
          </View>
        </View>
      )}

      <Modal visible={picking != null} transparent animationType="slide" onRequestClose={() => setPicking(null)}>
        <Pressable style={styles.backdrop} onPress={() => setPicking(null)}>
          {/* The sheet swallows taps so touching it does not close it. */}
          <Pressable style={styles.sheet} onPress={() => {}}>
            <Text style={styles.sheetTitle}>{picking ? picking.name_ku || picking.name : ''}</Text>
            <Text style={styles.sheetHint}>ڕەنگ و قەبارە هەڵبژێرە</Text>

            <ScrollView style={{ maxHeight: 340 }} contentContainerStyle={styles.sheetList}>
              {(picking?.variations ?? [])
                .filter(v => v.stock_quantity > 0)
                .map(v => (
                  <Pressable
                    key={v.id}
                    style={({ pressed }) => [styles.option, pressed && { transform: [{ scale: 0.98 }] }]}
                    onPress={() => {
                      const chosen = picking;
                      setPicking(null);
                      if (chosen) put(chosen, v);
                    }}
                  >
                    <View style={styles.optionInfo}>
                      <Text style={styles.optionLabel}>
                        {[v.color, v.size].filter(Boolean).join(' · ') || 'بەبێ قەبارە'}
                      </Text>
                      {v.stock_quantity <= 3 ? (
                        <Text style={styles.optionLow}>تەنیا {v.stock_quantity} دانە ماوە</Text>
                      ) : null}
                    </View>
                    <Text style={styles.optionPrice}>{formatIQD(effectivePrice(picking!, v))}</Text>
                  </Pressable>
                ))}
            </ScrollView>

            <Pressable style={styles.sheetCancel} onPress={() => setPicking(null)}>
              <Text style={styles.sheetCancelText}>داخستن</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </QuickAddContext.Provider>
  );
}

export function useQuickAdd(): QuickAdd {
  const value = useContext(QuickAddContext);
  if (!value) throw new Error('useQuickAdd must be used inside a QuickAddProvider');

  return value;
}

const styles = StyleSheet.create({
  noticeWrap: { position: 'absolute', left: 0, right: 0, bottom: 96, alignItems: 'center', paddingHorizontal: spacing.lg },
  notice: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: spacing.lg,
    backgroundColor: colors.ink,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    ...shadow.card,
  },
  noticeBad: { backgroundColor: colors.danger },
  noticeText: { ...typography.small, color: '#fff', fontFamily: fonts.bold, flexShrink: 1, textAlign: 'right' },
  noticeLink: { ...typography.small, color: colors.sunny, fontFamily: fonts.bold, textDecorationLine: 'underline' },

  backdrop: { flex: 1, backgroundColor: 'rgba(43,45,66,0.45)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  sheetTitle: { ...typography.title, color: colors.text, textAlign: 'right' },
  sheetHint: { ...typography.small, color: colors.textMuted, textAlign: 'right', marginBottom: spacing.sm },
  sheetList: { gap: spacing.sm },
  option: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 52,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.brandSoft,
  },
  optionInfo: { alignItems: 'flex-end' },
  optionLabel: { ...typography.body, color: colors.text },
  optionLow: { ...typography.tiny, color: colors.sunnyText },
  optionPrice: { ...typography.price, color: colors.brandText },
  sheetCancel: { alignSelf: 'center', paddingVertical: spacing.md },
  sheetCancelText: { ...typography.small, color: colors.textMuted },
});
