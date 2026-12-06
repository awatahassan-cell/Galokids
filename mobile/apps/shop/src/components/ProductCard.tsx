import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Heart, Plus, Shirt } from 'lucide-react-native';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { colorHex, effectivePrice, formatIQD, type Product } from '@galokids/core';
import { MediaWash } from '@/components/ui';
import { useQuickAdd } from '@/state/useQuickAdd';
import { useWishlist } from '@/state/useWishlist';
import { CARD_STYLE, colors, fonts, mediaWash, radius, shadow, spacing, typography } from '@/theme';

/**
 * One product in the grid, in the shop's chosen card style (`CARD_STYLE` in
 * the theme):
 *
 *  - `soft`     — pastel photo, round "+" button riding the photo's corner,
 *                 colour dots under the name. Compact; the photo leads.
 *  - `boutique` — white card with the photo inset in a frame, a clear price
 *                 and an outlined add button. Calm and easy to scan.
 *  - `overlay`  — the photo fills the card, name and price sit on a gradient
 *                 at the bottom. The boldest, magazine-like.
 *
 * All three share the same behaviour: tap opens the product, the heart saves
 * it, the add button puts it in the basket (asking for a size when it has
 * several) without leaving the list.
 *
 * `image_url` arrives from the API as a whole URL — it is made absolute there
 * precisely so a phone, which has no page to resolve a path against, can load
 * it. A product with no picture gets the wash and a placeholder rather than a
 * broken frame.
 */
export function ProductCard({
  product,
  onPress,
  variant = CARD_STYLE,
}: {
  product: Product;
  onPress: () => void;
  variant?: 'soft' | 'boutique' | 'overlay';
}) {
  const wishlist = useWishlist();
  const quickAdd = useQuickAdd();
  const saved = wishlist.has(product.id);

  const price = effectivePrice(product);
  const discounted = product.discount_price != null && product.discount_price > 0;
  const off = discounted ? Math.round((1 - Number(product.discount_price) / Number(product.price)) * 100) : 0;

  const variations = product.variations ?? [];
  // No variations at all is a product sold as itself, not one that is sold
  // out: saying "تەواو بووە" over it would hide a perfectly sellable line.
  const inStock = variations.length === 0 || variations.some(v => v.stock_quantity > 0);

  const swatches = [...new Set(variations.filter(v => v.color && v.stock_quantity > 0).map(v => v.color as string))];
  const name = product.name_ku || product.name;

  const photo = (
    <>
      {product.image_url ? (
        <Image source={{ uri: product.image_url }} style={styles.image} contentFit="cover" transition={160} />
      ) : (
        <Shirt size={34} color={colors.textMuted} strokeWidth={1.6} />
      )}
    </>
  );

  const badge = !inStock ? (
    <View style={[styles.badge, styles.badgeOut]}>
      <Text style={styles.badgeText}>بەتەواوی فرۆشراوە</Text>
    </View>
  ) : discounted ? (
    <View style={styles.badge}>
      <Text style={styles.badgeText}>-{off}%</Text>
    </View>
  ) : null;

  // Over the sold-out badge on purpose: saving something that is out of stock
  // is exactly when a shopper wants to come back to it.
  const heart = (
    <Pressable
      style={({ pressed }) => [styles.heart, pressed && styles.pressedSoft]}
      onPress={() => wishlist.toggle(product)}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={saved ? 'لابردن لە دڵخوازەکان' : 'زیادکردن بۆ دڵخوازەکان'}
    >
      <Heart
        size={19}
        strokeWidth={2}
        color={saved ? colors.brandDeep : colors.textMuted}
        fill={saved ? colors.brandDeep : 'none'}
      />
    </Pressable>
  );

  const addRound = (onDark = false) => (
    <Pressable
      style={({ pressed }) => [
        styles.fab,
        onDark && styles.fabLight,
        !inStock && styles.fabOff,
        pressed && styles.pressedSoft,
      ]}
      disabled={!inStock || quickAdd.addingId != null}
      onPress={() => quickAdd.add(product)}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel="زیادکردن بۆ سەبەتە"
      accessibilityState={{ busy: quickAdd.addingId === product.id }}
    >
      {quickAdd.addingId === product.id ? (
        <ActivityIndicator size="small" color={onDark ? colors.ink : '#fff'} />
      ) : (
        <Plus size={22} color={onDark ? colors.ink : '#fff'} strokeWidth={2.6} />
      )}
    </Pressable>
  );

  const dots =
    swatches.length > 0 ? (
      <View style={styles.dots}>
        {swatches.length > 4 ? <Text style={styles.dotsMore}>+{swatches.length - 4}</Text> : null}
        {swatches.slice(0, 4).map(c => (
          <View key={c} style={[styles.dot, { backgroundColor: colorHex(c) }]} />
        ))}
      </View>
    ) : null;

  const priceBlock = (light = false) => (
    <View style={styles.priceRow}>
      <Text style={[styles.price, light && styles.textLight]}>{formatIQD(price)}</Text>
      {discounted ? (
        <Text style={[styles.wasPrice, light && styles.textLightSoft]}>{formatIQD(product.price)}</Text>
      ) : null}
    </View>
  );

  /* ---------------------------------------------------------- overlay --- */
  if (variant === 'overlay') {
    return (
      <Pressable
        style={({ pressed }) => [styles.card, styles.cardBare, pressed && styles.pressed]}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={name}
      >
        <MediaWash wash={mediaWash(product.id)} style={styles.mediaTall}>
          {photo}
          <LinearGradient
            colors={['rgba(43,45,66,0)', 'rgba(43,45,66,0.55)', 'rgba(43,45,66,0.9)']}
            style={styles.scrim}
            pointerEvents="none"
          />
          {badge}
          {heart}

          <View style={styles.overlayInfo}>
            <View style={styles.overlayText}>
              <Text style={[styles.name, styles.nameOverlay]} numberOfLines={2}>
                {name}
              </Text>
              {priceBlock(true)}
            </View>
            {addRound(true)}
          </View>
        </MediaWash>
      </Pressable>
    );
  }

  /* --------------------------------------------------------- boutique --- */
  if (variant === 'boutique') {
    return (
      <Pressable
        style={({ pressed }) => [styles.card, styles.cardFramed, pressed && styles.pressed]}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={name}
      >
        <MediaWash wash={mediaWash(product.id)} style={styles.mediaFramed}>
          {photo}
          {badge}
          {heart}
        </MediaWash>

        <View style={styles.infoFramed}>
          <Text style={styles.name} numberOfLines={2}>
            {name}
          </Text>
          {dots}
          {priceBlock()}

          <Pressable
            style={({ pressed }) => [styles.outlineAdd, !inStock && styles.outlineAddOff, pressed && styles.pressedSoft]}
            disabled={!inStock}
            onPress={() => quickAdd.add(product)}
            accessibilityRole="button"
            accessibilityLabel="زیادکردن بۆ سەبەتە"
          >
            {inStock ? <Plus size={17} color={colors.ink} strokeWidth={2.4} /> : null}
            <Text style={[styles.outlineAddText, !inStock && { color: colors.textMuted }]}>
              {inStock ? 'بۆ سەبەتە' : 'بەتەواوی فرۆشراوە'}
            </Text>
          </Pressable>
        </View>
      </Pressable>
    );
  }

  /* ------------------------------------------------------------- soft --- */
  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={name}
    >
      <View>
        <MediaWash wash={mediaWash(product.id)} style={styles.media}>
          {photo}
          {badge}
          {heart}
        </MediaWash>

        {/* The round button straddles the photo's edge: it is the card's one
            action, close to the thumb, and costs no row of its own. */}
        <View style={styles.fabSlot} pointerEvents="box-none">
          {addRound()}
        </View>
      </View>

      <View style={styles.info}>
        <Text style={styles.name} numberOfLines={2}>
          {name}
        </Text>
        {dots}
        {priceBlock()}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow.card,
  },
  cardBare: { overflow: 'hidden', borderWidth: 0 },
  cardFramed: { padding: spacing.sm },
  pressed: { opacity: 0.94 },
  pressedSoft: { opacity: 0.75 },

  // The photo clips its own corners; the card itself does not, so the round
  // button can sit across the edge.
  media: {
    aspectRatio: 0.88,
    width: '100%',
    borderTopLeftRadius: radius.xl - 1,
    borderTopRightRadius: radius.xl - 1,
    overflow: 'hidden',
  },
  mediaTall: { aspectRatio: 0.74, width: '100%', overflow: 'hidden' },
  mediaFramed: { aspectRatio: 0.92, width: '100%', borderRadius: radius.lg, overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
  scrim: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '62%' },

  badge: {
    position: 'absolute',
    top: spacing.sm,
    insetInlineStart: spacing.sm,
    backgroundColor: colors.brandText,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 2,
  },
  badgeOut: { backgroundColor: colors.ink },
  badgeText: { color: '#fff', fontSize: 12, fontFamily: fonts.bold, lineHeight: 19 },

  heart: {
    position: 'absolute',
    top: spacing.sm,
    insetInlineEnd: spacing.sm,
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.95)',
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.card,
  },

  // Round add button.
  fab: {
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
  fabLight: { backgroundColor: '#fff' },
  fabOff: { opacity: 0.4 },
  fabSlot: { position: 'absolute', insetInlineStart: spacing.md, bottom: -22 },

  info: { padding: spacing.md, paddingTop: spacing.lg + spacing.xs, gap: 4 },
  infoFramed: { paddingHorizontal: spacing.xs, paddingTop: spacing.md, paddingBottom: spacing.xs, gap: 6 },
  name: { ...typography.small, color: colors.text, textAlign: 'right', minHeight: 42 },

  dots: { flexDirection: 'row-reverse', alignItems: 'center', gap: 5 },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 1, borderColor: colors.borderStrong },
  dotsMore: { ...typography.tiny, color: colors.textMuted },

  priceRow: { flexDirection: 'row-reverse', alignItems: 'baseline', flexWrap: 'wrap', columnGap: spacing.sm },
  price: { ...typography.price, color: colors.text },
  wasPrice: { ...typography.tiny, color: colors.textMuted, textDecorationLine: 'line-through' },
  nameOverlay: { color: '#fff', minHeight: 0 },
  textLight: { color: '#fff' },
  textLightSoft: { color: 'rgba(255,255,255,0.8)' },

  overlayInfo: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    bottom: spacing.md,
    flexDirection: 'row-reverse',
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  overlayText: { flex: 1, gap: 2 },

  outlineAdd: {
    marginTop: spacing.xs,
    minHeight: 44,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.ink,
    flexDirection: 'row-reverse',
    gap: spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineAddOff: { borderColor: colors.borderStrong },
  outlineAddText: { ...typography.small, color: colors.ink, fontFamily: fonts.bold },
});
