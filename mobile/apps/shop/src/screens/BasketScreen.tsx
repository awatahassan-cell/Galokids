import { useEffect, useState } from 'react';
import { Shirt, ShoppingBasket, Trash2, Truck, X } from 'lucide-react-native';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { TextInput } from '@/components/TextInput';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Alert, ApiError, formatIQD, GOVERNORATES, isValidPhone, normalizePhone, orders, shop } from '@galokids/core';
import { Empty, Eyebrow, MediaWash, PageWash, PrimaryButton, TabBar } from '@/components/ui';
import { BackButton } from '@/components/BackButton';
import { Button } from '@/components/Button';
import { Select } from '@/components/Select';
import { useAccount } from '@/state/useAccount';
import { useBasket, type BasketLine } from '@/state/useBasket';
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
 * The basket, and ordering from it.
 *
 * Checkout needs a signed-in customer, because the orders endpoint is behind
 * authentication and because the order has to belong to somebody for them to
 * be able to track it. The app asks here rather than at the door: a shopper
 * who was only looking should never have met a sign-up wall.
 *
 * Totals shown are the app's arithmetic. The server prices every line from the
 * catalogue and works out delivery from the governorate itself, so what the
 * customer is charged is the server's figure — this one is to set expectations,
 * and the confirmation shows what was actually recorded.
 */
export default function BasketScreen() {
  const router = useRouter();
  const basket = useBasket();
  const { user } = useAccount();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  // The canonical English names — what the delivery price list is keyed by —
  // chosen from the list, never typed.
  const [governorate, setGovernorate] = useState('');
  const [district, setDistrict] = useState('');
  const [address, setAddress] = useState('');
  const [placing, setPlacing] = useState(false);

  // A discount code, and what delivery is estimated to cost. Both are the
  // server's figures — the same endpoints the website's basket page asks.
  const [coupon, setCoupon] = useState<{ code: string; percent: number } | null>(null);
  const [couponInput, setCouponInput] = useState('');
  const [couponError, setCouponError] = useState('');
  const [couponBusy, setCouponBusy] = useState(false);
  const [quote, setQuote] = useState({ fee: 0, freeOver: 0 });

  const gov = GOVERNORATES.find(g => g.en === governorate);
  const subtotal = basket.subtotal;
  const discount = coupon ? Math.round((subtotal * coupon.percent) / 100) : 0;
  const goods = subtotal - discount;
  const total = goods + quote.fee;
  const missingForFree = quote.freeOver > 0 ? Math.max(0, quote.freeOver - goods) : 0;

  // The basket is kept on the phone and can be days old: check it against the
  // shop when it opens, and say what had to change.
  useEffect(() => {
    // Only once the saved basket has been read back: opened any sooner it is
    // an empty list and there is nothing to check.
    if (!basket.ready) return;

    basket.refresh().then(({ removed, trimmed }) => {
      if (removed || trimmed) {
        Alert.alert(
          'سەبەتەکەت نوێکرایەوە',
          [
            removed ? `${removed} کاڵا لابرا چونکە نەماوە.` : '',
            trimmed ? `بڕی ${trimmed} کاڵا کەمکرایەوە بەپێی ئەوەی ماوە.` : '',
          ].filter(Boolean).join('\n')
        );
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [basket.ready]);

  // Fill in what the account already knows, so a returning shopper types an
  // address and nothing else.
  useEffect(() => {
    if (!user) return;

    setName(previous => previous || user.name || '');
    setPhone(previous => previous || (user.phone ?? ''));
  }, [user]);

  // Delivery estimate: re-asked when the goods total or the governorate
  // changes, after a short pause so typing a province is one request.
  useEffect(() => {
    if (goods <= 0) {
      setQuote({ fee: 0, freeOver: 0 });
      return;
    }

    let alive = true;
    const timer = setTimeout(() => {
      shop
        .shippingQuote(governorate || undefined, goods)
        .then(result => alive && setQuote({ fee: Number(result.fee) || 0, freeOver: Number(result.free_over) || 0 }))
        // No quote is not a reason to stop anyone: the server charges the real
        // figure when the order is placed.
        .catch(() => {});
    }, 350);

    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [goods, governorate]);

  // A code that was fine for a bigger basket can stop being so (a minimum
  // order): ask again when the basket changes, and drop it with the reason
  // rather than let checkout refuse it.
  useEffect(() => {
    if (!coupon) return;

    let alive = true;
    shop
      .validateCoupon(coupon.code, subtotal, phone ? (normalizePhone(phone) ?? undefined) : undefined)
      .catch(error => {
        if (!alive || !(error instanceof ApiError) || error.isOffline) return;
        setCoupon(null);
        setCouponError(error.message);
      });

    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subtotal]);

  const applyCoupon = async () => {
    const code = couponInput.trim();
    if (!code || couponBusy) return;

    setCouponBusy(true);
    setCouponError('');

    try {
      const result = await shop.validateCoupon(
        code,
        subtotal,
        phone ? (normalizePhone(phone) ?? undefined) : undefined
      );
      setCoupon({ code: result.coupon.code, percent: result.coupon.discountPercentage });
      setCouponInput('');
    } catch (error) {
      setCouponError(
        error instanceof ApiError && error.isOffline
          ? 'هیچ پەیوەندییەک نییە.'
          : (error as Error).message || 'کۆدەکە دروست نییە'
      );
    } finally {
      setCouponBusy(false);
    }
  };

  const signIn = () =>
    // The object form, not '/sign-in?next=/basket': a query string in a pushed
    // path does not reliably reach `useLocalSearchParams`, and when it goes
    // missing the shopper is dropped on their account page instead of back at
    // the checkout.
    router.push({ pathname: '/sign-in', params: { next: '/basket' } });

  const placeOrder = async () => {
    if (basket.lines.length === 0 || placing) return;

    if (!isValidPhone(phone)) {
      Alert.alert('ژمارەی مۆبایل', 'تکایە ژمارەیەکی دروست بنووسە.');
      return;
    }

    if (!gov || !address.trim()) {
      Alert.alert('ناونیشان', 'تکایە پارێزگا هەڵبژێرە و ناونیشانی ورد بنووسە بۆ گەیاندن.');
      return;
    }

    // Governorate - district (street), as the website writes it on the order.
    const districtName = gov.districts.find(d => d.en === district)?.ku;
    const fullAddress =
      `${gov.ku}${districtName ? ` - قەزا: ${districtName}` : ''} (${address.trim()})`;

    setPlacing(true);

    try {
      const order = await orders.create({
        items: basket.lines.map(line => ({
          product_id: line.productId,
          product_variation_id: line.variationId,
          quantity: line.quantity,
        })),
        channel: 'online',
        customer_name: name.trim() || user?.name,
        customer_phone: normalizePhone(phone) ?? undefined,
        governorate: gov.en,
        shipping_address: fullAddress,
        coupon_code: coupon?.code,
      });

      basket.clear();

      // Straight to the order rather than back to the shop: the first thing
      // anybody wants after ordering is to see that it exists, and this is
      // also the screen they will come back to for its status.
      router.replace(`/orders/${order.id}`);

      Alert.alert(
        'داواکارییەکەت تۆمارکرا',
        `ژمارەی داواکاری: ${order.invoice_no ?? order.id}\nکۆی گشتی: ${formatIQD(order.total_amount)}`
      );
    } catch (error) {
      // No idempotency key here on purpose: a shopper's order is placed by a
      // person who sees the result and can decide for themselves whether to
      // try again. The key exists for the till, which retries unattended.
      if (error instanceof ApiError && error.code === 'insufficient_stock') {
        // Someone else bought the last piece first. Bring the basket in line and
        // say so, instead of leaving an English server message on screen.
        const { removed, trimmed } = await basket.refresh();
        Alert.alert(
          'ستۆکی هەندێک کاڵا کەم بووەتەوە',
          [
            error.message,
            removed ? `${removed} کاڵا لە سەبەتە لابرا چونکە نەماوە.` : '',
            trimmed ? `بڕی ${trimmed} کاڵا کەمکرایەوە.` : '',
            'سەبەتەکەت نوێکرایەوە، پێداچوونەوە بکە و دووبارە هەوڵبدەرەوە.',
          ].filter(Boolean).join('\n')
        );
        return;
      }

      Alert.alert(
        'نەتوانرا تۆمار بکرێت',
        error instanceof ApiError && error.isOffline
          ? 'هیچ پەیوەندییەک نییە. تکایە دوای چەند چرکەیەک هەوڵ بدەرەوە.'
          : (error as Error).message
      );
    } finally {
      setPlacing(false);
    }
  };

  if (basket.lines.length === 0) {
    return (
      <View style={styles.screen}>
        <PageWash />
        <Empty
          icon={<ShoppingBasket size={34} color={colors.textMuted} />}
          title="سەبەتەکەت بەتاڵە"
          body="بەرهەمێک هەڵبژێرە بۆ ئەوەی لێرە دەربکەوێت."
          action={{ label: 'بڕۆ بۆ فرۆشگا', onPress: () => router.replace('/') }}
        />
        <TabBar />
      </View>
    );
  }

  // Like the website's basket page, the lines are always shown — a shopper who
  // is not signed in still gets to see, edit and total what they chose. The
  // sign-in is asked for at the one step that needs it, placing the order:
  // the orders endpoint is behind authentication, and the order has to belong
  // to somebody so they can track it.
  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <PageWash />

      <View style={styles.head}>
        <BackButton />
        <View style={styles.headText}>
          <Text style={styles.headLine}>{basket.itemCount} بەرهەم</Text>
          <Text style={styles.headTitle}>سەبەتەی کڕینەکەم</Text>
        </View>
      </View>

      <FlatList
        data={basket.lines}
        keyExtractor={line => line.key}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <Line
            line={item}
            onChange={basket.setQuantity}
            onRemove={basket.remove}
            onOpen={() => router.push(`/product/${item.productId}`)}
          />
        )}
        ListFooterComponent={
          <View style={styles.after}>
            {/* ---------------------------------------------- summary --- */}
            <View style={styles.summary}>
              <Text style={styles.summaryTitle}>کورتەی داواکاری</Text>

              {missingForFree > 0 && (
                <View style={styles.freeBox}>
                  <View style={styles.freeHead}>
                    <Text style={styles.freeText}>
                      {formatIQD(missingForFree)} ماوە بۆ گەیاندنی بێ بەرامبەر
                    </Text>
                    <Truck size={18} color={colors.sunnyText} />
                  </View>
                  <View style={styles.freeTrack}>
                    <View
                      style={[
                        styles.freeFill,
                        { width: `${Math.min(100, Math.round((goods / quote.freeOver) * 100))}%` },
                      ]}
                    />
                  </View>
                </View>
              )}

              <SummaryRow label="کۆی بەرهەمەکان" value={formatIQD(subtotal)} />

              {coupon && (
                <View style={styles.sumRow}>
                  <Text style={[styles.sumValue, { color: colors.mintText }]}>−{formatIQD(discount)}</Text>
                  <View style={styles.couponTag}>
                    <Text style={styles.sumLabel}>داشکاندن ({coupon.code})</Text>
                    <Pressable onPress={() => setCoupon(null)} hitSlop={8} accessibilityLabel="لابردنی کۆد">
                      <X size={16} color={colors.textMuted} />
                    </Pressable>
                  </View>
                </View>
              )}

              <SummaryRow
                label="گەیاندن"
                value={quote.fee > 0 ? formatIQD(quote.fee) : 'بێ بەرامبەر'}
                good={quote.fee <= 0}
              />
              <Text style={styles.sumNote}>
                کۆتا نرخی گەیاندن بەپێی پارێزگا دیاری دەکرێت — پارێزگاکە لە خوارەوە هەڵبژێرە.
              </Text>

              <View style={styles.sumTotal}>
                <Text style={styles.sumTotalValue}>{formatIQD(total)}</Text>
                <Text style={styles.sumTotalLabel}>کۆی گشتی</Text>
              </View>

              {!coupon && (
                <View style={styles.couponBlock}>
                  <View style={styles.couponRow}>
                    <Button
                      size="sm"
                      variant="dark"
                      label="بەکاربێنە"
                      loading={couponBusy}
                      disabled={!couponInput.trim()}
                      onPress={applyCoupon}
                    />
                    <TextInput
                      style={[styles.input, styles.couponInput]}
                      placeholder="کۆدی داشکاندن"
                      placeholderTextColor={colors.textFaint}
                      value={couponInput}
                      onChangeText={text => {
                        setCouponInput(text);
                        setCouponError('');
                      }}
                      onSubmitEditing={applyCoupon}
                      autoCapitalize="characters"
                      autoCorrect={false}
                      textAlign="right"
                    />
                  </View>
                </View>
              )}
              {couponError ? <Text style={styles.couponError}>{couponError}</Text> : null}
            </View>

            {/* ------------------------------------- delivery details --- */}
            {user ? (
              <View style={styles.form}>
                <Eyebrow>زانیاری گەیاندن</Eyebrow>

                <Field placeholder="ناوی تەواو" value={name} onChange={setName} />
                <Field
                  placeholder="ژمارەی مۆبایل"
                  value={phone}
                  onChange={setPhone}
                  keyboard="phone-pad"
                />
                <Select
                  title="پارێزگا"
                  placeholder="پارێزگا هەڵبژێرە"
                  value={governorate}
                  options={GOVERNORATES.map(g => ({ id: g.en, label: g.ku }))}
                  onChange={next => {
                    setGovernorate(next);
                    setDistrict('');
                  }}
                />
                <Select
                  title="قەزا / ناوچە"
                  placeholder="قەزا / ناوچە هەڵبژێرە"
                  value={district}
                  options={(gov?.districts ?? []).map(d => ({ id: d.en, label: d.ku }))}
                  onChange={setDistrict}
                  disabled={!gov || gov.districts.length === 0}
                />
                <Field
                  placeholder="ناونیشانی ورد (گەڕەک، کۆڵان، خاڵی دیار)"
                  value={address}
                  onChange={setAddress}
                  multiline
                />
              </View>
            ) : (
              <View style={styles.guest}>
                <Text style={styles.guestTitle}>بۆ تەواوکردنی داواکاری بچۆ ژوورەوە</Text>
                <Text style={styles.guestBody}>
                  کۆدێک بۆ ژمارەی مۆبایلەکەت دەنێرین. سەبەتەکەت وەک خۆی دەمێنێتەوە.
                </Text>
              </View>
            )}

            <Pressable style={styles.keepLooking} onPress={() => router.replace('/products')}>
              <Text style={styles.keepLookingText}>بەردەوامبە بە کڕین</Text>
            </Pressable>
          </View>
        }
      />

      <View style={styles.footer}>
        <View style={styles.totalRow}>
          <Text style={styles.totalValue}>{formatIQD(total)}</Text>
          <Text style={styles.totalLabel}>کۆی گشتی</Text>
        </View>

        <PrimaryButton
          label={
            user
              ? placing ? 'دەنێردرێت…' : 'جێبەجێکردنی داواکاری'
              : 'بەردەوامبە — چوونەژوورەوە بە مۆبایل'
          }
          onPress={user ? placeOrder : signIn}
          busy={placing}
        />
      </View>

      <TabBar />
    </KeyboardAvoidingView>
  );
}

function SummaryRow({ label, value, good }: { label: string; value: string; good?: boolean }) {
  return (
    <View style={styles.sumRow}>
      <Text style={[styles.sumValue, good && { color: colors.mintText }]}>{value}</Text>
      <Text style={styles.sumLabel}>{label}</Text>
    </View>
  );
}

function Field({
  placeholder,
  value,
  onChange,
  keyboard,
  multiline,
}: {
  placeholder: string;
  value: string;
  onChange: (next: string) => void;
  keyboard?: 'phone-pad';
  multiline?: boolean;
}) {
  return (
    <TextInput
      style={[styles.input, multiline && styles.inputTall]}
      placeholder={placeholder}
      placeholderTextColor={colors.textFaint}
      value={value}
      onChangeText={onChange}
      keyboardType={keyboard}
      multiline={multiline}
      textAlign="right"
    />
  );
}

function Line({
  line,
  onChange,
  onRemove,
  onOpen,
}: {
  line: BasketLine;
  onChange: (key: string, quantity: number) => void;
  onRemove: (key: string) => void;
  onOpen: () => void;
}) {
  const atLimit = line.stock != null && line.quantity >= line.stock;

  return (
    <View style={styles.line}>
      <Pressable onPress={onOpen} accessibilityLabel={line.name}>
        <MediaWash wash={mediaWash(line.productId)} style={styles.thumb}>
          {line.imageUrl ? (
            <Image source={{ uri: line.imageUrl }} style={styles.thumbImage} contentFit="cover" />
          ) : (
            <Shirt size={24} color={colors.textMuted} />
          )}
        </MediaWash>
      </Pressable>

      <View style={styles.lineInfo}>
        <Text style={styles.lineName} numberOfLines={2}>
          {line.name}
        </Text>
        {line.variationLabel ? (
          <Text style={styles.lineVariation}>{line.variationLabel}</Text>
        ) : null}
        <Text style={styles.linePrice}>{formatIQD(line.unitPrice * line.quantity)}</Text>

        <View style={styles.stepperRow}>
          <View style={styles.stepper}>
            <Pressable style={styles.step} onPress={() => onChange(line.key, line.quantity - 1)}>
              <Text style={styles.stepText}>−</Text>
            </Pressable>
            <Text style={styles.quantity}>{line.quantity}</Text>
            <Pressable
              style={[styles.step, atLimit && { opacity: 0.35 }]}
              disabled={atLimit}
              onPress={() => onChange(line.key, line.quantity + 1)}
              accessibilityState={{ disabled: atLimit }}
            >
              <Text style={styles.stepText}>+</Text>
            </Pressable>
          </View>

        </View>

        {atLimit ? <Text style={styles.limitNote}>تەنیا {line.stock} دانە ماوە</Text> : null}
      </View>

      {/* A bin in the card's corner rather than a word beside the stepper: the
          word and the stock note did not both fit on a narrow phone. */}
      <Pressable
        style={({ pressed }) => [styles.trash, pressed && { opacity: 0.6 }]}
        onPress={() => onRemove(line.key)}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel="سڕینەوە لە سەبەتە"
      >
        <Trash2 size={18} color={colors.danger} strokeWidth={2} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  limitNote: { ...typography.tiny, color: colors.sunnyText, textAlign: 'right' },
  screen: { flex: 1, backgroundColor: colors.background },

  head: { flexDirection: 'row-reverse', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingTop: spacing.lg },
  headText: { flex: 1, alignItems: 'flex-end' },
  headTitle: { ...typography.display, color: colors.text },
  headLine: { ...typography.tiny, color: colors.textMuted },

  list: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl },

  line: {
    flexDirection: 'row-reverse',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    ...shadow.card,
  },
  thumb: { width: 76, height: 92, borderRadius: radius.md },
  thumbImage: { width: '100%', height: '100%' },
  thumbMark: { fontSize: 26 },
  lineInfo: { flex: 1, alignItems: 'flex-end', gap: 2 },
  // Clear of the bin in the corner.
  lineName: { ...typography.body, color: colors.text, textAlign: 'right', alignSelf: 'stretch', paddingLeft: 44 },
  lineVariation: { ...typography.tiny, color: colors.textMuted },
  linePrice: { ...typography.price, color: colors.brandText, marginTop: 2 },

  stepperRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.xs,
    alignSelf: 'stretch',
    justifyContent: 'flex-start',
  },
  stepper: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.brandSoft,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.brandLine,
    padding: 2,
  },
  step: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: { fontSize: 17, fontFamily: fonts.bold, color: colors.brandText, lineHeight: 22 },
  quantity: { minWidth: 22, textAlign: 'center', ...typography.heading, color: colors.text },
  trash: {
    position: 'absolute',
    top: spacing.sm,
    left: spacing.sm,
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },

  form: { gap: spacing.sm, marginTop: spacing.lg, alignItems: 'flex-end' },
  input: {
    alignSelf: 'stretch',
    minHeight: TOUCH_TARGET + 2,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    ...typography.body,
    color: colors.text,
  },
  inputTall: { minHeight: 92, paddingTop: spacing.md, textAlignVertical: 'top' },

  footer: {
    padding: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.borderStrong,
    backgroundColor: colors.surface,
    gap: spacing.sm,
  },
  totalRow: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'baseline' },
  totalLabel: { ...typography.heading, color: colors.textMuted },
  totalValue: { fontSize: 24, fontFamily: fonts.bold, color: colors.text, lineHeight: 34 },

  after: { gap: spacing.lg, marginTop: spacing.xs },

  summary: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.xs,
    ...shadow.card,
  },
  summaryTitle: { ...typography.heading, color: colors.text, textAlign: 'right', marginBottom: spacing.xs },
  freeBox: {
    backgroundColor: colors.sunnySoft,
    borderWidth: 1,
    borderColor: colors.sunnyLine,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  freeHead: { flexDirection: 'row-reverse', alignItems: 'center', gap: spacing.sm },
  freeText: { ...typography.small, color: colors.text, textAlign: 'right', flex: 1 },
  freeTrack: { height: 8, borderRadius: radius.pill, backgroundColor: colors.sunnyLine, overflow: 'hidden' },
  freeFill: { height: '100%', borderRadius: radius.pill, backgroundColor: colors.mint },
  sumRow: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 3 },
  sumLabel: { ...typography.small, color: colors.textMuted },
  sumValue: { ...typography.small, fontFamily: fonts.bold, color: colors.text },
  sumNote: { ...typography.tiny, color: colors.textFaint, textAlign: 'right' },
  couponTag: { flexDirection: 'row-reverse', alignItems: 'center', gap: spacing.sm },
  couponX: { fontSize: 13, color: colors.textFaint },
  sumTotal: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    borderTopWidth: 2,
    borderTopColor: colors.borderStrong,
    borderStyle: 'dashed',
    marginTop: spacing.sm,
    paddingTop: spacing.md,
  },
  sumTotalLabel: { ...typography.heading, color: colors.text },
  sumTotalValue: { fontSize: 22, fontFamily: fonts.bold, color: colors.brandText, lineHeight: 32 },
  couponBlock: { marginTop: spacing.md },
  couponRow: { flexDirection: 'row-reverse', gap: spacing.sm, alignItems: 'center' },
  couponInput: { flex: 1, alignSelf: 'auto' },
  couponBtn: {
    minHeight: TOUCH_TARGET + 2,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  couponBtnText: { ...typography.small, color: '#fff', fontFamily: fonts.bold },
  couponError: { ...typography.tiny, color: colors.danger, textAlign: 'right', marginTop: spacing.xs },

  guest: {
    backgroundColor: colors.brandSoft,
    borderWidth: 1,
    borderColor: colors.brandLine,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.xs,
    alignItems: 'flex-end',
  },
  guestTitle: { ...typography.heading, color: colors.text, textAlign: 'right' },
  guestBody: { ...typography.small, color: colors.textMuted, textAlign: 'right' },
  keepLooking: { alignSelf: 'center', paddingVertical: spacing.sm },
  keepLookingText: { ...typography.small, color: colors.textMuted },
});
