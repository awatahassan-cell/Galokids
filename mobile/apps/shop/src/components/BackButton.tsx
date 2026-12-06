import { ArrowRight } from 'lucide-react-native';
import { Pressable, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { colors, radius, shadow } from '@/theme';

/**
 * The way back, the same on every page.
 *
 * Goes to the previous screen; when there is none (the app was opened straight
 * onto this page, or a tab was switched to with `replace`) it goes to the
 * shop's front page rather than doing nothing. The arrow points the way the
 * language reads — right — as the website's does.
 */
export function BackButton({ onDark }: { onDark?: boolean }) {
  const router = useRouter();

  return (
    <Pressable
      style={({ pressed }) => [styles.button, onDark && styles.onDark, pressed && { opacity: 0.7 }]}
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel="گەڕانەوە"
    >
      <ArrowRight size={21} strokeWidth={2.2} color={colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.card,
  },
  onDark: { backgroundColor: 'rgba(255,255,255,0.95)', borderWidth: 0 },
});
