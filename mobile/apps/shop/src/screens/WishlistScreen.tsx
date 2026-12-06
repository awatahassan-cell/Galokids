import { useCallback, useEffect, useState } from 'react';
import { Heart, Shirt, ShoppingBasket, Trash2 } from 'lucide-react-native';
import { Image } from 'expo-image';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Alert, catalogue, effectivePrice, formatIQD, type Product } from '@galokids/core';
import { Empty, MediaWash, PageWash, TabBar } from '@/components/ui';
import { BackButton } from '@/components/BackButton';
import { useQuickAdd } from '@/state/useQuickAdd';
import { useWishlist, type WishlistEntry } from '@/state/useWishlist';
import { colors, mediaWash, radius, shadow, spacing, typography } from '@/theme';

/**
 * The things a shopper saved.
 *
 * Draws from the saved snapshot first so the list is there the instant the tab
 * is tapped and is there with no signal, then refreshes each one from the
 * catalogue. The refresh matters: a price or a size that sold out since it was
 * saved is exactly what a shopper is coming back to check, and showing them a
 * months-old price is how an argument starts at the counter.
 */
export default function WishlistScreen() {
  const router = useRouter();
  const wishlist = useWishlist();
  const quickAdd = useQuickAdd();

  const [fresh, setFresh] = useState<Record<number, Product>>({});
  const [gone, setGone] = useState<number[]>([]);

  const refresh = useCallback(async (entries: WishlistEntry[]) => {
    if (entries.length === 0) return;

    // One request each, because the catalogue has no "these ids" endpoint. A
    // wishlist is a handful of things, so this is a handful of requests — and
    // every one that fails simply leaves the saved snapshot on screen.
    const results = await Promise.allSettled(
      entries.map(entry => catalogue.product(entry.productId))
    );

    const loaded: Record<number, Product> = {};
    const missing: number[] = [];

    results.forEach((result, index) => {
      const id = entries[index]!.productId;

      if (result.status === 'fulfilled') loaded[id] = result.value;
      // A 404 means the shop took it down. Say so rather than letting a
      // shopper tap through to an error.
      else if ((result.reason as { status?: number })?.status === 404) missing.push(id);
    });

    setFresh(previous => ({ ...previous, ...loaded }));
    setGone(previous => [...new Set([...previous, ...missing])]);
  }, []);

  useEffect(() => {
    if (wishlist.ready) refresh(wishlist.entries);
    // Only on opening the screen, and when the saved list changes length —
    // refetching on every render would hammer the API.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wishlist.ready, wishlist.entries.length]);

  return (
    <View style={styles.screen}>
      <PageWash />

      <View style={styles.header}>
        <BackButton />

        <View style={styles.headerText}>
          <Text style={styles.title}>دڵخوازەکان</Text>
          <Text style={styles.subtitle}>
            {wishlist.count > 0
              ? `${wishlist.count} بەرهەم · لەسەر ئەم مۆبایلە پارێزراوە`
              : 'لەسەر ئەم مۆبایلە پارێزراوە'}
          </Text>
        </View>

        {wishlist.count > 0 && (
          <Pressable
            onPress={() =>
              Alert.alert('سڕینەوەی هەموو دڵخوازەکان؟', 'هەموو ئەو بەرهەمانەی پاشەکەوتت کردووە لادەبرێن.', [
                { text: 'نەخێر', style: 'cancel' },
                { text: 'سڕینەوە', style: 'destructive', onPress: wishlist.clear },
              ])
            }
            hitSlop={6}
            style={({ pressed }) => [styles.clear, pressed && { opacity: 0.6 }]}
            accessibilityRole="button"
            accessibilityLabel="سڕینەوەی هەموو دڵخوازەکان"
          >
            <Trash2 size={19} color={colors.danger} />
          </Pressable>
        )}
      </View>

      {wishlist.count === 0 ? (
        <Empty
          icon={<Heart size={34} color={colors.brandDeep} />}
          title="هێشتا هیچ دڵخوازێک نییە"
          body="لەسەر هەر بەرهەمێک دڵەکە دابگرە بۆ ئەوەی لێرە پاشەکەوت بکرێت."
          action={{ label: 'بڕۆ بۆ فرۆشگا', onPress: () => router.replace('/') }}
        />
      ) : (
        <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
          {wishlist.entries.map(entry => {
            const product = fresh[entry.productId];
            const removed = gone.includes(entry.productId);

            const price = product ? effectivePrice(product) : entry.price;
            const changed = product != null && Math.round(price) !== Math.round(entry.price);
            const variations = product?.variations ?? [];
            const inStock = product
              ? variations.length === 0 || variations.some(v => v.stock_quantity > 0)
              : true;

            return (
              <View key={entry.productId} style={styles.row}>
                <Pressable
                  style={styles.rowMain}
                  onPress={() => router.push(`/product/${entry.productId}`)}
                  disabled={removed}
                >
                  <MediaWash wash={mediaWash(entry.productId)} style={styles.thumb}>
                    {entry.imageUrl || product?.image_url ? (
                      <Image
                        source={{ uri: product?.image_url ?? entry.imageUrl ?? undefined }}
                        style={styles.thumbImage}
                        contentFit="cover"
                      />
                    ) : (
                      <Shirt size={26} color={colors.textMuted} />
                    )}
                  </MediaWash>

                  <View style={styles.info}>
                    <Text style={styles.name} numberOfLines={2}>
                      {product ? product.name_ku || product.name : entry.name}
                    </Text>

                    <View style={styles.priceRow}>
                      <Text style={styles.price}>{formatIQD(price)}</Text>
                      {changed && <Text style={styles.wasPrice}>{formatIQD(entry.price)}</Text>}
                    </View>

                    {removed ? (
                      <Text style={styles.bad}>ئەم بەرهەمە لە فرۆشگا نەماوە</Text>
                    ) : !inStock ? (
                      <Text style={styles.bad}>بەتەواوی فرۆشراوە</Text>
                    ) : changed ? (
                      <Text style={styles.changed}>نرخەکە گۆڕاوە</Text>
                    ) : null}
                  </View>
                </Pressable>

                <View style={styles.actions}>
                  <Pressable
                    style={({ pressed }) => [styles.drop, pressed && { opacity: 0.6 }]}
                    onPress={() => wishlist.remove(entry.productId)}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityLabel="لابردن لە دڵخوازەکان"
                  >
                    <Trash2 size={18} color={colors.danger} />
                  </Pressable>

                  <Pressable
                    style={({ pressed }) => [
                      styles.addRound,
                      (!inStock || removed) && styles.addRoundOff,
                      pressed && { opacity: 0.8 },
                    ]}
                    disabled={!inStock || removed || quickAdd.addingId != null}
                    onPress={() => quickAdd.add(product ?? entry.productId)}
                    accessibilityRole="button"
                    accessibilityLabel="زیادکردن بۆ سەبەتە"
                    accessibilityState={{ busy: quickAdd.addingId === entry.productId }}
                  >
                    {quickAdd.addingId === entry.productId ? (
                      <ActivityIndicator size="small" color="#fff" />
                    ) : (
                      <ShoppingBasket size={21} color="#fff" />
                    )}
                  </Pressable>
                </View>
              </View>
            );
          })}
        </ScrollView>
      )}

      <TabBar />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },

  header: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
  },
  headerText: { flex: 1, alignItems: 'flex-end' },
  title: { ...typography.display, color: colors.text, textAlign: 'right' },
  subtitle: { ...typography.tiny, color: colors.textMuted, textAlign: 'right' },
  clear: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },

  list: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl },
  row: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow.card,
  },
  rowMain: { flex: 1, flexDirection: 'row-reverse', gap: spacing.md, alignItems: 'center' },
  thumb: { width: 76, height: 92, borderRadius: radius.md },
  thumbImage: { width: '100%', height: '100%' },
  thumbMark: { fontSize: 26 },
  info: { flex: 1, alignItems: 'flex-end', gap: 2 },
  name: { ...typography.body, color: colors.text, textAlign: 'right' },
  priceRow: { flexDirection: 'row-reverse', alignItems: 'baseline', gap: spacing.sm },
  price: { ...typography.price, color: colors.brandText },
  wasPrice: { ...typography.tiny, color: colors.textFaint, textDecorationLine: 'line-through' },
  bad: { ...typography.tiny, color: colors.danger },
  changed: { ...typography.tiny, color: colors.grapeText },

  // Two round icon buttons stacked: the bin, and the basket.
  actions: { alignItems: 'center', gap: spacing.sm },
  drop: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addRound: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: '#D4557A',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#D4557A',
    shadowOpacity: 0.3,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 4,
  },
  addRoundOff: { opacity: 0.4 },
});
