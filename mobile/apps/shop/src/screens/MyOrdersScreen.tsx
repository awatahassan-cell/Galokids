import { useCallback, useEffect, useState } from 'react';
import { KeyRound, PackageSearch, ShoppingBag } from 'lucide-react-native';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { formatDateTime, formatIQD, orders, type Order } from '@galokids/core';
import { BackButton } from '@/components/BackButton';
import { Empty, Loading, PageWash, Problem, StatusPill, TabBar } from '@/components/ui';
import { useAccount } from '@/state/useAccount';
import { colors, radius, shadow, spacing, typography } from '@/theme';

/**
 * Everything this customer has ordered.
 *
 * `mine` is the whole point of the parameter: the orders endpoint serves the
 * back office too, and without it a customer's request would be answered with
 * whatever their role is allowed to see. The server decides what `mine` means
 * from the token, not from anything the app sends, so there is nothing here a
 * shopper could change to see somebody else's orders.
 */
export default function MyOrdersScreen() {
  const router = useRouter();
  const { user, loading: accountLoading } = useAccount();

  const [list, setList] = useState<Order[]>([]);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async (nextPage: number, replace: boolean) => {
    try {
      setError(null);

      const response = await orders.list({ mine: true, page: nextPage, limit: 20 });

      setList(previous => (replace ? response.data : [...previous, ...response.data]));
      setPage(response.current_page);
      setLastPage(response.last_page);
    } catch (caught) {
      setError(caught);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (user) load(1, true);
    else if (!accountLoading) setLoading(false);
  }, [user, accountLoading, load]);

  // Not signed in: there is no list to show and no point pretending otherwise.
  if (!user && !accountLoading) {
    return (
      <View style={styles.screen}>
        <PageWash />
        <Header title="داواکارییەکانم" />

        <Empty
          icon={<KeyRound size={34} color={colors.textMuted} />}
          title="بۆ بینینی داواکارییەکانت بچۆ ژوورەوە"
          body="یان ئەگەر بەبێ هەژمار داوات کردووە، بە ژمارەی داواکاری شوێنی بکەوە."
          action={{
            label: 'چوونەژوورەوە',
            onPress: () => router.push({ pathname: '/sign-in', params: { next: '/orders' } }),
          }}
        />

        <Pressable style={styles.secondary} onPress={() => router.push('/track')}>
          <Text style={styles.secondaryText}>شوێنکەوتنی داواکاری بە ژمارە</Text>
        </Pressable>

        <TabBar />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <PageWash />
      <Header title="داواکارییەکانم" subtitle={user?.name ?? undefined} />

      {loading || accountLoading ? (
        <Loading />
      ) : error && list.length === 0 ? (
        <Problem error={error} onRetry={() => load(1, true)} />
      ) : (
        <FlatList
          data={list}
          keyExtractor={order => String(order.id)}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load(1, true);
              }}
              tintColor={colors.brandDeep}
            />
          }
          onEndReachedThreshold={0.4}
          onEndReached={() => {
            if (!loading && page < lastPage) load(page + 1, false);
          }}
          ListEmptyComponent={
            <Empty
              icon={<ShoppingBag size={34} color={colors.textMuted} />}
              title="هێشتا هیچ داواکارییەک نییە"
              body="هەرچی داوا بکەیت لێرە دەردەکەوێت."
              action={{ label: 'بڕۆ بۆ فرۆشگا', onPress: () => router.replace('/') }}
            />
          }
          renderItem={({ item }) => (
            <Pressable
              style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
              onPress={() => router.push(`/orders/${item.id}`)}
            >
              <View style={styles.cardTop}>
                <Text style={styles.number}>#{item.invoice_no ?? item.id}</Text>
                <StatusPill status={item.status} />
              </View>

              <Text style={styles.when}>{formatDateTime(item.created_at)}</Text>

              <View style={styles.cardBottom}>
                <Text style={styles.items}>{item.items?.length ?? 0} بەرهەم</Text>
                <Text style={styles.total}>{formatIQD(item.total_amount)}</Text>
              </View>
            </Pressable>
          )}
        />
      )}

      <TabBar />
    </View>
  );
}

function Header({ title, subtitle }: { title: string; subtitle?: string }) {
  const router = useRouter();

  return (
    <View style={styles.header}>
      <BackButton />

      <View style={styles.headerText}>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>

      <Pressable
        style={styles.track}
        onPress={() => router.push('/track')}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="شوێنکەوتنی داواکاری"
      >
        <PackageSearch size={20} color={colors.brandText} />
      </Pressable>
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
  track: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: colors.brandSoft,
    borderWidth: 1,
    borderColor: colors.brandLine,
  },
  trackText: { ...typography.tiny, color: colors.brandText },

  list: { padding: spacing.lg, gap: spacing.md, flexGrow: 1, paddingBottom: spacing.xxl },
  card: {
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.xs,
    ...shadow.card,
  },
  cardPressed: { opacity: 0.92, transform: [{ scale: 0.995 }] },
  cardTop: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between' },
  number: { ...typography.title, color: colors.text },
  when: { ...typography.tiny, color: colors.textFaint, textAlign: 'right' },
  cardBottom: {
    flexDirection: 'row-reverse',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  items: { ...typography.small, color: colors.textMuted },
  total: { ...typography.title, color: colors.brandText },

  secondary: {
    marginHorizontal: spacing.xl,
    marginBottom: spacing.lg,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  secondaryText: { ...typography.small, color: colors.brandText },
});
