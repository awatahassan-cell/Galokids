import { useCallback, useEffect, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react-native';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { TextInput } from '@/components/TextInput';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { catalogue, type Category, type Product } from '@galokids/core';
import { Drawer, Header } from '@/components/Header';
import { ProductCard } from '@/components/ProductCard';
import { activeFilterCount, FilterSheet, NO_FILTERS, SORTS, type ShopFilters } from '@/components/FilterSheet';
import { KidsIcon } from '@/components/KidsIcon';
import { Empty, Loading, PageWash, Problem, TabBar } from '@/components/ui';
import { colors, fonts, radius, shadow, spacing, TOUCH_TARGET, typography } from '@/theme';

/**
 * The whole catalogue, searched and filtered.
 *
 * Pages as the shopper scrolls rather than fetching the lot: a catalogue of a
 * few thousand garments over mobile data is a long wait before anything
 * appears, and most shoppers never reach the second screen.
 */
export default function ProductsScreen() {
  const router = useRouter();
  // Arrives set when a department was tapped on the home strip or in the menu.
  const { category: fromLink } = useLocalSearchParams<{ category?: string }>();
  const [menuOpen, setMenuOpen] = useState(false);

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [category, setCategory] = useState<number | null>(
    fromLink ? Number(fromLink) || null : null
  );
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<ShopFilters>(NO_FILTERS);
  const [filterOpen, setFilterOpen] = useState(false);
  // The sizes and colours the shop really stocks, read once, so the filter's
  // chips are the words the products carry (the shop writes colours in more
  // than one language) rather than a fixed list that matches nothing.
  const [options, setOptions] = useState<{ sizes: string[]; colors: string[] }>({ sizes: [], colors: [] });
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(
    async (nextPage: number, replace: boolean) => {
      try {
        setError(null);

        const response = await catalogue.products({
          page: nextPage,
          limit: 20,
          search: search.trim() || undefined,
          categoryId: category ?? undefined,
          sort: filters.sort,
          gender: filters.gender ?? undefined,
          inStock: filters.inStock || undefined,
          sizes: filters.sizes,
          colors: filters.colors,
          minPrice: filters.minPrice ? Number(filters.minPrice) : undefined,
          maxPrice: filters.maxPrice ? Number(filters.maxPrice) : undefined,
        });

        setProducts(previous => (replace ? response.data : [...previous, ...response.data]));
        setPage(response.current_page);
        setLastPage(response.last_page);
      } catch (caught) {
        setError(caught);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [category, search, filters]
  );

  useEffect(() => {
    catalogue.categories().then(setCategories).catch(() => {});

    catalogue
      .products({ page: 1, limit: 100 })
      .then(response => {
        const sizes = new Set<string>();
        const colorNames = new Set<string>();

        for (const product of response.data) {
          for (const variation of product.variations ?? []) {
            if (variation.size) sizes.add(variation.size);
            if (variation.color) colorNames.add(variation.color);
          }
        }

        // Numeric sizes in numeric order, the "2-3" ranges by their first number.
        const byNumber = (a: string, b: string) =>
          (parseFloat(a) || 0) - (parseFloat(b) || 0) || a.localeCompare(b);

        setOptions({ sizes: [...sizes].sort(byNumber), colors: [...colorNames].sort() });
      })
      .catch(() => {});
  }, []);

  // Wait for a pause in typing. Firing on every keystroke would send a request
  // per letter and the answers would arrive out of order.
  useEffect(() => {
    setLoading(true);
    const timer = setTimeout(() => load(1, true), 350);

    return () => clearTimeout(timer);
  }, [load]);

  const chips = [{ id: 0, name: 'هەموو' } as Category, ...categories];

  return (
    <View style={styles.screen}>
      <PageWash />

      <Header onMenu={() => setMenuOpen(true)} />

      <View style={styles.searchRow}>
      <Pressable
        style={[styles.filterBtn, activeFilterCount(filters) > 0 && styles.filterBtnOn]}
        onPress={() => setFilterOpen(true)}
        accessibilityRole="button"
        accessibilityLabel="فلتەر و ڕیزکردن"
      >
        <SlidersHorizontal size={20} color={activeFilterCount(filters) > 0 ? '#fff' : colors.text} />
        {activeFilterCount(filters) > 0 ? (
          <View style={styles.filterCount}>
            <Text style={styles.filterCountText}>{activeFilterCount(filters)}</Text>
          </View>
        ) : null}
      </Pressable>

      <View style={styles.searchWrap}>
        <KidsIcon name="search" size={19} color={colors.textMuted} />
        <TextInput
          style={styles.search}
          placeholder="گەڕان بۆ پۆشاک، جانتا…"
          placeholderTextColor={colors.textFaint}
          value={search}
          onChangeText={setSearch}
          textAlign="right"
          returnKeyType="search"
        />
      </View>
      </View>

      {filters.sort !== 'newest' || activeFilterCount(filters) > 0 ? (
        <View style={styles.activeRow}>
          <Pressable onPress={() => setFilters(NO_FILTERS)} hitSlop={8}>
            <Text style={styles.clearAll}>سڕینەوەی فلتەرەکان</Text>
          </Pressable>
          <Text style={styles.activeText}>
            {SORTS.find(item => item.value === filters.sort)?.label}
          </Text>
        </View>
      ) : null}

      {categories.length > 0 && (
        <FlatList
          horizontal
          inverted
          data={chips}
          keyExtractor={item => String(item.id)}
          showsHorizontalScrollIndicator={false}
          style={styles.chipStrip}
          contentContainerStyle={styles.chips}
          renderItem={({ item }) => {
            const active = item.id === 0 ? category === null : category === item.id;

            return (
              <Pressable
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setCategory(item.id === 0 ? null : item.id)}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {item.name_ku || item.name}
                </Text>
              </Pressable>
            );
          }}
        />
      )}

      {loading && products.length === 0 ? (
        <Loading />
      ) : error && products.length === 0 ? (
        <Problem error={error} onRetry={() => load(1, true)} />
      ) : (
        <FlatList
          data={products}
          keyExtractor={item => String(item.id)}
          numColumns={2}
          columnWrapperStyle={styles.column}
          contentContainerStyle={styles.grid}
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
          onEndReachedThreshold={0.5}
          onEndReached={() => {
            if (!loading && page < lastPage) load(page + 1, false);
          }}
          ListEmptyComponent={
            <Empty
              icon={<KidsIcon name="search" size={34} color={colors.textMuted} />}
              title="هیچ بەرهەمێک نەدۆزرایەوە"
              body="ناوێکی تر تاقی بکەرەوە، یان بەشێکی تر هەڵبژێرە."
            />
          }
          renderItem={({ item }) => (
            <ProductCard product={item} onPress={() => router.push(`/product/${item.id}`)} />
          )}
        />
      )}

      <TabBar />

      <FilterSheet
        open={filterOpen}
        value={filters}
        sizes={options.sizes}
        colorNames={options.colors}
        onClose={() => setFilterOpen(false)}
        onApply={setFilters}
      />

      {/* After the tab bar, so the scrim covers it: a drawer that leaves the
          tabs live lets a shopper navigate from behind its own dimming. */}
      <Drawer open={menuOpen} onClose={() => setMenuOpen(false)} categories={categories} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },

  searchRow: {
    marginHorizontal: spacing.md,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: spacing.sm,
  },
  filterBtn: {
    width: TOUCH_TARGET + 2,
    height: TOUCH_TARGET + 2,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.card,
  },
  filterBtnOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  filterCount: {
    position: 'absolute',
    top: -6,
    insetInlineEnd: -4,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.brandText,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 2,
    borderColor: colors.background,
  },
  filterCountText: { color: '#fff', fontSize: 11, fontFamily: fonts.bold, lineHeight: 15 },
  activeRow: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  activeText: { ...typography.tiny, color: colors.textMuted },
  clearAll: { ...typography.tiny, color: colors.danger },

  searchWrap: {
    flex: 1,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: TOUCH_TARGET + 2,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.lg,
    ...shadow.card,
  },
  searchMark: { fontSize: 18, color: colors.textFaint },
  search: { flex: 1, ...typography.body, color: colors.text },

  // An explicit height. A horizontal list inside a flex column takes its
  // height from the content, which here resolved to about half a chip — the
  // strip was sliced through the middle of the words.
  chipStrip: { flexGrow: 0, flexShrink: 0, height: 60, marginTop: spacing.md },
  chips: { paddingHorizontal: spacing.lg, gap: spacing.sm, alignItems: 'center' },
  chip: {
    paddingHorizontal: spacing.lg,
    height: 36,
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { ...typography.small, color: colors.textMuted },
  chipTextActive: { color: '#fff', fontFamily: fonts.bold },

  grid: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl },
  column: { gap: spacing.md },
});
