import { useEffect, useRef, useState } from 'react';
import { Heart, ShoppingBasket, Share2, Shirt } from 'lucide-react-native';
import { Animated, FlatList, Pressable, Share, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { TextInput } from '@/components/TextInput';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  Alert,
  ApiError,
  catalogue,
  colorHex,
  effectivePrice,
  formatIQD,
  type Product,
  type ProductReview,
  type ProductVariation,
} from '@galokids/core';
import { BackButton } from '@/components/BackButton';
import { Button } from '@/components/Button';
import { ProductCard } from '@/components/ProductCard';
import { Eyebrow, Loading, MediaWash, PageWash, Problem } from '@/components/ui';
import { useAccount } from '@/state/useAccount';
import { useBasket } from '@/state/useBasket';
import { useWishlist } from '@/state/useWishlist';
import {
  colors,
  fonts,
  mediaWash,
  radius,
  shadow,
  spacing,
  TOUCH_TARGET,
  typography,
} from '@/theme';

/**
 * One garment.
 *
 * The colour and size have to be chosen before it can go in the basket. A
 * basket line without a variation cannot tell the shop which piece to pick,
 * and the order would arrive needing a phone call to resolve.
 */
export default function ProductScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const basket = useBasket();
  const wishlist = useWishlist();
  const { user } = useAccount();

  // The photo is a header that folds as the page scrolls: from nearly square
  // down to a strip that stays pinned under the buttons, so the garment is
  // never scrolled out of sight while its sizes and details are read.
  const { width } = useWindowDimensions();
  const heroMax = Math.min(Math.round(width), 460);
  const heroMin = 220;
  const range = heroMax - heroMin;
  const scrollY = useRef(new Animated.Value(0)).current;

  const [product, setProduct] = useState<Product | null>(null);
  // Colour and size are picked separately, the way the website asks, and the
  // variation is whichever piece that pair names.
  const [color, setColor] = useState<string | null>(null);
  const [size, setSize] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [photo, setPhoto] = useState(0);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [related, setRelated] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    const productId = Number(id);

    if (!Number.isFinite(productId)) {
      setError(new Error('ئەم بەرهەمە نەدۆزرایەوە.'));
      setLoading(false);
      return;
    }

    setProduct(null);
    setColor(null);
    setSize(null);
    setPhoto(0);
    setRelated([]);

    catalogue
      .product(productId)
      .then(found => {
        setProduct(found);
        setReviews(found.reviews ?? []);

        // Opens on a colour and size that can actually be bought, not simply
        // the first listed — a page that opens on a sold-out piece reads as a
        // sold-out product.
        const options = found.variations ?? [];
        const open = options.find(v => v.stock_quantity > 0) ?? options[0];
        if (open) {
          setColor(open.color ?? null);
          setSize(open.size ?? null);
        }

        if (found.category_id) {
          catalogue
            .products({ categoryId: found.category_id, limit: 10 })
            .then(list => setRelated(list.data.filter(item => item.id !== found.id).slice(0, 8)))
            .catch(() => {});
        }
      })
      .catch(setError)
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <View style={styles.screen}>
        <PageWash />
        <Loading />
      </View>
    );
  }

  if (error || !product) {
    return (
      <View style={styles.screen}>
        <PageWash />
        <Problem error={error} onRetry={() => router.back()} />
      </View>
    );
  }

  const options = product.variations ?? [];
  const colorsList = [...new Set(options.map(v => v.color).filter((c): c is string => !!c))];
  // Sizes in order of size ("1-2" before "10-11"), not the order they were typed in.
  const bySize = (a: string, b: string) => (parseFloat(a) || 0) - (parseFloat(b) || 0) || a.localeCompare(b);
  const sizesList = [
    ...new Set(
      (colorsList.length > 0 && color ? options.filter(v => v.color === color) : options)
        .map(v => v.size)
        .filter((z): z is string => !!z)
    ),
  ].sort(bySize);

  // The piece the two choices name. A product with no colours (or no sizes)
  // is matched on the one that exists; one with a single variation is that.
  const chosen: ProductVariation | null =
    options.length === 1
      ? options[0]!
      : (options.find(
          v =>
            (colorsList.length === 0 || (v.color ?? null) === color) &&
            (sizesList.length === 0 || (v.size ?? null) === size)
        ) ?? null);

  const sizesAll = [...new Set(options.map(v => v.size).filter((z): z is string => !!z))].sort(bySize);
  const stockOf = (c: string | null, z: string | null) =>
    options.find(v => (colorsList.length === 0 || v.color === c) && (v.size ?? null) === z)?.stock_quantity ?? 0;

  const price = effectivePrice(product, chosen);
  const discounted = product.discount_price != null && product.discount_price > 0;
  const off = discounted
    ? Math.round((1 - Number(product.discount_price) / Number(product.price)) * 100)
    : 0;

  const needsChoice = options.length > 1 && !chosen;
  const soldOut = chosen
    ? chosen.stock_quantity <= 0
    : options.length > 0 && options.every(v => v.stock_quantity <= 0);

  // Every piece the shop has of this size may already be in the basket.
  const inBasket = chosen ? (basket.lines.find(line => line.key === `v${chosen.id}`)?.quantity ?? 0) : 0;
  const allInBasket = !!chosen && chosen.stock_quantity > 0 && inBasket >= chosen.stock_quantity;
  const lowStock = !!chosen && chosen.stock_quantity > 0 && chosen.stock_quantity <= 5;

  const photos = [
    ...new Set([product.image_url, ...(Array.isArray(product.images) ? product.images : [])].filter((u): u is string => !!u)),
  ];

  const average = reviews.length ? reviews.reduce((sum, r) => sum + (r.rating || 0), 0) / reviews.length : 0;

  const share = () =>
    Share.share({
      message: `${product.name_ku || product.name} — ${formatIQD(price)}\nhttps://galokids.com/product/${product.id}`,
    }).catch(() => {});

  const saved = wishlist.has(product.id);

  return (
    <View style={styles.screen}>
      <PageWash />

      <Animated.ScrollView
        contentContainerStyle={[styles.content, { paddingTop: heroMax - 28 }]}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: false })}
      >
        <View style={styles.sheet}>
          <View style={styles.grabber} />
          <Text style={styles.name}>{product.name_ku || product.name}</Text>

          <View style={styles.priceRow}>
            <Text style={styles.price}>{formatIQD(price)}</Text>
            {discounted && <Text style={styles.wasPrice}>{formatIQD(product.price)}</Text>}
          </View>

          <View
            style={[
              styles.pill,
              soldOut ? styles.pillBad : lowStock ? styles.pillWarn : styles.pillGood,
            ]}
          >
            <Text
              style={[
                styles.pillText,
                { color: soldOut ? colors.danger : lowStock ? colors.sunnyText : colors.mintText },
              ]}
            >
              {soldOut
                ? 'بەتەواوی فرۆشراوە'
                : lowStock
                  ? `تەنیا ${chosen!.stock_quantity} دانە ماوە`
                  : needsChoice
                    ? 'ڕەنگ و قەبارە هەڵبژێرە'
                    : 'بەردەستە'}
            </Text>
          </View>

          {colorsList.length > 0 ? (
            <View style={styles.optionsBlock}>
              <View style={styles.optionHead}>
                <Eyebrow>ڕەنگ</Eyebrow>
                {color ? <Text style={styles.optionValue}>{color}</Text> : null}
              </View>

              <View style={styles.options}>
                {colorsList.map(c => {
                  const active = color === c;
                  const out = !options.some(v => v.color === c && v.stock_quantity > 0);

                  return (
                    <Pressable
                      key={c}
                      style={[styles.swatchWrap, active && styles.swatchWrapOn, out && styles.optionOut]}
                      onPress={() => {
                        setColor(c);
                        // Keep the size if this colour has it, else the first
                        // size of the colour that is in stock.
                        const here = options.filter(v => v.color === c);
                        const same = here.find(v => v.size === size && v.stock_quantity > 0);
                        const next = same ?? here.find(v => v.stock_quantity > 0) ?? here[0];
                        setSize(next?.size ?? null);
                      }}
                      accessibilityLabel={c}
                      accessibilityState={{ selected: active }}
                    >
                      <View style={[styles.swatchDot, { backgroundColor: colorHex(c) }]} />
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}

          {sizesList.length > 0 ? (
            <View style={styles.optionsBlock}>
              <Eyebrow>قەبارە</Eyebrow>

              <View style={styles.options}>
                {sizesList.map(z => {
                  const active = size === z;
                  const out = stockOf(color, z) <= 0;

                  return (
                    <Pressable
                      key={z}
                      style={[styles.option, active && styles.optionActive, out && styles.optionOut]}
                      onPress={() => setSize(z)}
                      accessibilityState={{ selected: active }}
                    >
                      <Text style={[styles.optionText, active && styles.optionTextActive, out && styles.optionTextOut]}>
                        {z}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

            </View>
          ) : null}

          <View style={styles.details}>
            <Text style={styles.detailsTitle}>وردەکاری بەرهەم</Text>

            {product.description_ku || product.description ? (
              <Text style={styles.description}>{product.description_ku || product.description}</Text>
            ) : null}

            <View style={styles.facts}>
              <Fact label="بۆ کێ" value={product.gender === 1 ? 'کوڕ' : product.gender === 2 ? 'کچ' : 'کوڕ و کچ'} />
              {colorsList.length > 0 ? <Fact label="ڕەنگەکان" value={colorsList.join('، ')} /> : null}
              {sizesAll.length > 0 ? <Fact label="قەبارەکان" value={sizesAll.join('، ')} /> : null}
              {product.sku ? <Fact label="کۆدی بەرهەم" value={product.sku} ltr /> : null}
            </View>
          </View>

          <ReviewsBlock
            productId={product.id}
            reviews={reviews}
            average={average}
            signedInName={user?.name ?? null}
            onAdded={review => setReviews(previous => [review, ...previous])}
          />
        </View>

        {related.length > 0 && (
          <View style={styles.related}>
            <Text style={styles.relatedTitle}>بەرهەمی هاوشێوە</Text>
            <FlatList
              data={related}
              horizontal
              inverted
              keyExtractor={item => String(item.id)}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.relatedList}
              renderItem={({ item }) => (
                <View style={{ width: 168 }}>
                  <ProductCard product={item} onPress={() => router.push(`/product/${item.id}`)} />
                </View>
              )}
            />
          </View>
        )}
      </Animated.ScrollView>

      {/* The folding photo. Above the scroll content so the page slides under
          it; its bottom corners are rounded so it reads as a card, not a cut. */}
      <Animated.View
        style={[
          styles.hero,
          { height: scrollY.interpolate({ inputRange: [0, range], outputRange: [heroMax, heroMin], extrapolate: 'clamp' }) },
        ]}
      >
        <MediaWash wash={mediaWash(product.id)} style={StyleSheet.absoluteFill}>
          <Animated.View
            style={{
              width,
              height: heroMax,
              transform: [
                {
                  translateY: scrollY.interpolate({
                    inputRange: [-200, 0, range],
                    outputRange: [0, 0, -range * 0.4],
                    extrapolate: 'clamp',
                  }),
                },
                // Pulled down past the top, the photo grows instead of leaving a gap.
                {
                  scale: scrollY.interpolate({ inputRange: [-200, 0], outputRange: [1.25, 1], extrapolate: 'clamp' }),
                },
              ],
            }}
          >
            {photos.length > 0 ? (
              <FlatList
                data={photos}
                horizontal
                pagingEnabled
                inverted
                keyExtractor={uri => uri}
                showsHorizontalScrollIndicator={false}
                onMomentumScrollEnd={e => setPhoto(Math.round(e.nativeEvent.contentOffset.x / width))}
                getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
                renderItem={({ item }) => (
                  <Image source={{ uri: item }} style={{ width, height: heroMax }} contentFit="cover" />
                )}
              />
            ) : (
              <View style={styles.placeholder}>
                <Shirt size={56} color={colors.textMuted} strokeWidth={1.4} />
              </View>
            )}
          </Animated.View>
        </MediaWash>

        {/* Name and price come up over the strip once the big photo has folded. */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.heroTitleWrap,
            { opacity: scrollY.interpolate({ inputRange: [range * 0.55, range], outputRange: [0, 1], extrapolate: 'clamp' }) },
          ]}
        >
          <LinearGradient colors={['rgba(43,45,66,0)', 'rgba(43,45,66,0.78)']} style={StyleSheet.absoluteFill} />
          <Text style={styles.heroName} numberOfLines={1}>
            {product.name_ku || product.name}
          </Text>
          <Text style={styles.heroPrice}>{formatIQD(price)}</Text>
        </Animated.View>

        {photos.length > 1 && (
          <Animated.View
            style={[
              styles.dots,
              { opacity: scrollY.interpolate({ inputRange: [0, range * 0.4], outputRange: [1, 0], extrapolate: 'clamp' }) },
            ]}
            pointerEvents="none"
          >
            {photos.map((uri, index) => (
              <View key={uri} style={[styles.dot, index === photo && styles.dotOn]} />
            ))}
          </Animated.View>
        )}

        {discounted && (
          <Animated.View
            style={[
              styles.badge,
              { opacity: scrollY.interpolate({ inputRange: [0, range * 0.4], outputRange: [1, 0], extrapolate: 'clamp' }) },
            ]}
          >
            <Text style={styles.badgeText}>-{off}%</Text>
          </Animated.View>
        )}
      </Animated.View>

      {/* The three buttons stay put over the photo, folded or not. */}
      <View style={styles.topBar} pointerEvents="box-none">
        <BackButton onDark />

        <View style={styles.topActions}>
          <Pressable
            style={styles.roundButton}
            onPress={() => wishlist.toggle(product)}
            accessibilityRole="button"
            accessibilityLabel={saved ? 'لابردن لە دڵخوازەکان' : 'زیادکردن بۆ دڵخوازەکان'}
          >
            <Heart size={21} strokeWidth={2} color={saved ? colors.brandDeep : colors.text} fill={saved ? colors.brandDeep : 'none'} />
          </Pressable>

          <Pressable style={styles.roundButton} onPress={share} accessibilityRole="button" accessibilityLabel="هاوبەشکردن">
            <Share2 size={20} strokeWidth={2} color={colors.text} />
          </Pressable>
        </View>
      </View>

      <View style={styles.footer}>
        <View style={styles.footerPrice}>
          <Text style={styles.footerLabel}>نرخ</Text>
          <Text style={styles.footerValue}>{formatIQD(price)}</Text>
        </View>

        <Button
          style={styles.addButton}
          variant="primary"
          loading={adding}
          icon={soldOut || allInBasket || needsChoice ? undefined : <ShoppingBasket size={20} color="#fff" />}
          disabled={needsChoice || soldOut || allInBasket}
          label={
            adding
              ? 'زیاد دەکرێت…'
              : soldOut
                ? 'بەتەواوی فرۆشراوە'
                : allInBasket
                  ? 'هەموویان لە سەبەتەدان'
                  : needsChoice
                    ? 'ڕەنگ و قەبارە هەڵبژێرە'
                    : 'زیادکردن بۆ سەبەتە'
          }
          onPress={() => {
            // Nothing added means the basket already holds every piece the shop
            // has of this size; the label says so. Going on to the basket would
            // look like it worked.
            if (basket.add(product, chosen) > 0) {
              // A beat of "adding…" before the basket opens, so the tap is seen
              // to have done something.
              setAdding(true);
              setTimeout(() => {
                setAdding(false);
                router.push('/basket');
              }, 450);
            }
          }}
        />
      </View>
    </View>
  );
}

function Fact({ label, value, ltr }: { label: string; value: string; ltr?: boolean }) {
  return (
    <View style={styles.fact}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={styles.factValue}>
        {ltr ? `\u200E${value}` : value}
      </Text>
    </View>
  );
}

function Stars({ value, size = 15 }: { value: number; size?: number }) {
  return (
    <Text style={{ fontSize: size, color: '#F5A524', letterSpacing: 1 }}>
      {'★'.repeat(Math.round(value))}
      <Text style={{ color: colors.borderStrong }}>{'★'.repeat(5 - Math.round(value))}</Text>
    </Text>
  );
}

/**
 * What other customers said, and a way to add to it. Reviews go straight to
 * the shop's API, the same as on the website: signed in, the review is the
 * customer's own (and "verified" if they bought it); not signed in, it is
 * posted under the name they type.
 */
function ReviewsBlock({
  productId,
  reviews,
  average,
  signedInName,
  onAdded,
}: {
  productId: number;
  reviews: ProductReview[];
  average: number;
  signedInName: string | null;
  onAdded: (review: ProductReview) => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);

  const send = async () => {
    if (busy) return;

    if (!signedInName && !name.trim()) {
      Alert.alert('ناو', 'تکایە ناوەکەت بنووسە.');
      return;
    }

    setBusy(true);

    try {
      await catalogue.addReview({
        product_id: productId,
        rating,
        comment: comment.trim() || undefined,
        customer_name: signedInName ?? name.trim(),
      });

      onAdded({
        id: Date.now(),
        customer_name: signedInName ?? name.trim(),
        rating,
        comment: comment.trim() || null,
        created_at: new Date().toISOString(),
      });
      setOpen(false);
      setComment('');
      Alert.alert('سوپاس', 'هەڵسەنگاندنەکەت تۆمارکرا.');
    } catch (error) {
      Alert.alert(
        'نەتوانرا بنێردرێت',
        error instanceof ApiError && error.isOffline ? 'هیچ پەیوەندییەک نییە.' : (error as Error).message
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.reviews}>
      <View style={styles.reviewsHead}>
        <Pressable onPress={() => setOpen(previous => !previous)} hitSlop={8}>
          <Text style={styles.reviewWrite}>{open ? 'داخستن' : 'نووسینی هەڵسەنگاندن'}</Text>
        </Pressable>

        <View style={{ alignItems: 'flex-end' }}>
          <Text style={styles.reviewsTitle}>هەڵسەنگاندنەکان</Text>
          {reviews.length > 0 ? (
            <View style={styles.avgRow}>
              <Text style={styles.avgText}>
                {average.toFixed(1)} ({reviews.length})
              </Text>
              <Stars value={average} />
            </View>
          ) : (
            <Text style={styles.noReviews}>هێشتا هیچ هەڵسەنگاندنێک نییە</Text>
          )}
        </View>
      </View>

      {open && (
        <View style={styles.reviewForm}>
          <View style={styles.rateRow}>
            {[1, 2, 3, 4, 5].map(n => (
              <Pressable key={n} onPress={() => setRating(n)} hitSlop={4} accessibilityLabel={`${n}`}>
                <Text style={[styles.rateStar, n <= rating && styles.rateStarOn]}>★</Text>
              </Pressable>
            ))}
          </View>

          {!signedInName && (
            <TextInput
              style={styles.reviewInput}
              placeholder="ناوت"
              placeholderTextColor={colors.textFaint}
              value={name}
              onChangeText={setName}
              textAlign="right"
            />
          )}

          <TextInput
            style={[styles.reviewInput, { minHeight: 88, textAlignVertical: 'top', paddingTop: spacing.md }]}
            placeholder="هەڵسەنگاندنەکەت…"
            placeholderTextColor={colors.textFaint}
            value={comment}
            onChangeText={setComment}
            multiline
            textAlign="right"
          />

          <Button label={busy ? 'دەنێردرێت…' : 'ناردن'} onPress={send} loading={busy} variant="primary" />
        </View>
      )}

      {reviews.slice(0, 6).map(review => (
        <View key={review.id} style={styles.review}>
          <View style={styles.reviewTop}>
            <Stars value={review.rating} size={13} />
            <Text style={styles.reviewName}>
              {review.customer_name || 'میوان'}
              {review.verified_purchase ? '  ✓ کڕیویەتی' : ''}
            </Text>
          </View>
          {review.comment ? <Text style={styles.reviewComment}>{review.comment}</Text> : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  // flexGrow so the white panel reaches the footer on a short product;
  // otherwise it stopped at its own height and the page showed beneath it.
  content: { flexGrow: 1 },

  image: { width: '100%', height: '100%' },

  // The folding photo, pinned to the top; the page scrolls beneath it.
  hero: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    overflow: 'hidden',
    borderBottomLeftRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
    backgroundColor: colors.background,
  },
  heroTitleWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xxl,
    paddingBottom: spacing.md,
    alignItems: 'flex-end',
  },
  heroName: { ...typography.title, color: '#fff', textAlign: 'right' },
  heroPrice: { ...typography.price, color: '#fff', textAlign: 'right' },

  topBar: {
    position: 'absolute',
    top: spacing.md,
    left: spacing.lg,
    right: spacing.lg,
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  topActions: { flexDirection: 'row', gap: spacing.sm },
  roundButton: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.95)',
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.card,
  },

  badge: {
    position: 'absolute',
    bottom: spacing.xl + spacing.sm,
    insetInlineStart: spacing.lg,
    backgroundColor: colors.brandText,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 3,
  },
  badgeText: { color: '#fff', fontSize: 13, fontFamily: fonts.bold, lineHeight: 19 },

  grabber: {
    alignSelf: 'center',
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.borderStrong,
    marginBottom: spacing.sm,
  },
  optionHead: { flexDirection: 'row-reverse', alignItems: 'center', gap: spacing.sm },
  optionValue: { ...typography.small, color: colors.text, fontFamily: fonts.bold },

  // Lifted over the photo, the way the website's product panel sits.
  sheet: {
    backgroundColor: colors.surface,
    borderTopStartRadius: radius.xl,
    borderTopEndRadius: radius.xl,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: colors.border,
    padding: spacing.xl,
    paddingBottom: spacing.xxl,
    gap: spacing.sm,
    flexGrow: 1,
  },
  name: { ...typography.display, color: colors.text, textAlign: 'right' },
  priceRow: {
    flexDirection: 'row-reverse',
    alignItems: 'baseline',
    gap: spacing.md,
    marginTop: spacing.xs,
  },
  price: { fontSize: 24, fontFamily: fonts.bold, color: colors.brandText, lineHeight: 34 },
  wasPrice: {
    ...typography.small,
    color: colors.textFaint,
    textDecorationLine: 'line-through',
  },
  description: {
    ...typography.body,
    color: colors.textMuted,
    textAlign: 'right',
    marginTop: spacing.sm,
  },

  optionsBlock: { gap: spacing.md, marginTop: spacing.lg, alignItems: 'flex-end' },
  options: {
    flexDirection: 'row-reverse',
    flexWrap: 'wrap',
    gap: spacing.sm,
    alignSelf: 'stretch',
  },
  option: {
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
  },
  optionActive: { borderColor: colors.ink, backgroundColor: colors.ink },
  optionOut: { opacity: 0.45 },
  optionText: { ...typography.small, color: colors.text },
  optionTextActive: { color: '#fff', fontFamily: fonts.bold },
  optionOutText: { ...typography.tiny, color: colors.danger },

  footer: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  footerPrice: { alignItems: 'flex-end' },
  footerLow: { ...typography.tiny, color: colors.sunnyText },
  footerLabel: { ...typography.tiny, color: colors.textMuted },
  footerValue: { ...typography.title, color: colors.text },
  addButton: { flex: 1 },

  placeholder: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  dots: {
    position: 'absolute',
    bottom: spacing.xl,
    left: 0,
    right: 0,
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.6)' },
  dotOn: { width: 18, backgroundColor: '#fff' },
  swatchWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchWrapOn: { borderColor: colors.ink },
  swatchDot: { width: 28, height: 28, borderRadius: 14, borderWidth: 1, borderColor: colors.borderStrong },
  optionTextOut: { textDecorationLine: 'line-through', color: colors.textFaint },
  stockLine: { ...typography.tiny, color: colors.mintText, fontFamily: fonts.bold },

  reviews: { marginTop: spacing.xl, gap: spacing.md },
  reviewsHead: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'flex-start' },
  reviewsTitle: { ...typography.title, color: colors.text },
  avgRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: spacing.sm },
  avgText: { ...typography.small, color: colors.textMuted },
  noReviews: { ...typography.tiny, color: colors.textFaint },
  reviewWrite: { ...typography.small, color: colors.brandText, fontFamily: fonts.bold, textDecorationLine: 'underline' },
  reviewForm: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.brandSoft,
    borderWidth: 1,
    borderColor: colors.brandLine,
  },
  rateRow: { flexDirection: 'row-reverse', gap: spacing.xs, justifyContent: 'center' },
  rateStar: { fontSize: 30, color: colors.borderStrong },
  rateStarOn: { color: '#F5A524' },
  reviewInput: {
    minHeight: TOUCH_TARGET,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    ...typography.body,
    color: colors.text,
  },
  reviewSend: {
    minHeight: TOUCH_TARGET,
    borderRadius: radius.md,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reviewSendText: { ...typography.heading, color: '#fff' },
  review: {
    gap: 4,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  reviewTop: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' },
  reviewName: { ...typography.small, color: colors.text, fontFamily: fonts.bold },
  reviewComment: { ...typography.small, color: colors.textMuted, textAlign: 'right' },

  related: { paddingVertical: spacing.xl, gap: spacing.md, backgroundColor: colors.background },
  relatedTitle: { ...typography.title, color: colors.text, textAlign: 'right', paddingHorizontal: spacing.xl },
  relatedList: { paddingHorizontal: spacing.lg, gap: spacing.md },

  pill: {
    alignSelf: 'flex-end',
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
    marginTop: spacing.xs,
  },
  pillGood: { backgroundColor: colors.mintSoft, borderColor: '#C6F2E3' },
  pillWarn: { backgroundColor: colors.sunnySoft, borderColor: colors.sunnyLine },
  pillBad: { backgroundColor: colors.dangerSoft, borderColor: '#FECDD3' },
  pillText: { ...typography.small, fontFamily: fonts.bold },

  details: {
    marginTop: spacing.xl,
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  detailsTitle: { ...typography.title, color: colors.text, textAlign: 'right' },
  facts: { gap: 2 },
  fact: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.lg,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  factLabel: { ...typography.small, color: colors.textMuted, flexShrink: 0 },
  factValue: { ...typography.small, color: colors.text, fontFamily: fonts.bold, flex: 1, textAlign: 'left' },
});
