import { useRef, type ReactNode } from 'react';
import { ActivityIndicator, Animated, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, fonts, radius, TOUCH_TARGET } from '@/theme';

/**
 * The shop's button, in three soft voices:
 *
 *  - `primary` — candy-pink gradient, the one thing to do on a screen
 *  - `dark`    — soft navy gradient, for neutral confirmations
 *  - `soft`    — a pastel tint with coloured text, for everything secondary
 *
 * Every one is a pill, eases down when pressed (a short spring, not a jump),
 * and has a loading state: while `loading` is set it shows a spinner beside the
 * label and ignores taps, so a slow network reads as "working", never as "dead".
 */
export type ButtonVariant = 'primary' | 'dark' | 'soft';

const FILLS: Record<Exclude<ButtonVariant, 'soft'>, [string, string]> = {
  primary: ['#EB7595', '#D4557A'],
  dark: ['#3C3F5E', '#2B2D42'],
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  loading,
  disabled,
  icon,
  style,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: 'sm' | 'md';
  loading?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const off = !!disabled || !!loading;
  const small = size === 'sm';
  const tint = variant === 'soft' ? colors.brandText : '#fff';

  const to = (value: number) =>
    Animated.spring(scale, { toValue: value, useNativeDriver: true, speed: 40, bounciness: 4 }).start();

  const content = (
    <View style={styles.row}>
      {loading ? <ActivityIndicator size="small" color={tint} /> : icon}
      <Text style={[styles.label, small && styles.labelSmall, { color: tint }]}>{label}</Text>
    </View>
  );

  return (
    <Animated.View style={[{ transform: [{ scale }] }, off && !loading && styles.disabled, style]}>
      <Pressable
        onPress={onPress}
        disabled={off}
        onPressIn={() => to(0.97)}
        onPressOut={() => to(1)}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{ disabled: off, busy: !!loading }}
        style={[styles.base, small ? styles.small : styles.medium, variant !== 'soft' && styles.glow]}
      >
        {variant === 'soft' ? (
          <View style={[StyleSheet.absoluteFill, styles.softFill]} />
        ) : (
          <LinearGradient
            colors={FILLS[variant]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
        )}
        {content}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  base: {
    overflow: 'hidden',
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  medium: { minHeight: TOUCH_TARGET + 6 },
  small: { minHeight: TOUCH_TARGET, paddingHorizontal: 18 },
  glow: {
    shadowColor: '#D4557A',
    shadowOpacity: 0.22,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  softFill: { backgroundColor: colors.brandSoft, borderWidth: 1.5, borderColor: colors.brandLine, borderRadius: radius.pill },
  row: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 8 },
  label: { fontSize: 16, fontFamily: fonts.bold, lineHeight: 24 },
  labelSmall: { fontSize: 14 },
  disabled: { opacity: 0.45 },
});
