import { Platform } from 'react-native';

export const Colors = {
  // Primary dark theme based on slate-950 and white
  dark: {
    background: '#020617', // slate-950
    surface: '#0f172a', // slate-900
    surfaceElevated: '#1e293b', // slate-800
    surfaceHighlight: '#334155', // slate-700
    backgroundElement: '#0f172a',
    border: '#1e293b',
    borderLight: '#334155',
    text: '#ffffff',
    textSecondary: '#94a3b8', // slate-400
    textMuted: '#64748b', // slate-500
    primary: '#ffffff',
    primaryInverse: '#020617',
    accent: '#60a5fa', // blue-400
    success: '#10b981', // emerald-500
    warning: '#f59e0b', // amber-500
    danger: '#f43f5e', // rose-500
    recording: '#ef4444', // red-500
    card: '#0f172a',
    tabBar: '#020617',
  },
  light: {
    background: '#ffffff',
    surface: '#f8fafc', // slate-50
    surfaceElevated: '#f1f5f9', // slate-100
    surfaceHighlight: '#e2e8f0', // slate-200
    backgroundElement: '#f8fafc',
    border: '#e2e8f0',
    borderLight: '#cbd5e1',
    text: '#020617', // slate-950
    textSecondary: '#475569', // slate-600
    textMuted: '#94a3b8', // slate-400
    primary: '#020617',
    primaryInverse: '#ffffff',
    accent: '#2563eb', // blue-600
    success: '#059669', // emerald-600
    warning: '#d97706', // amber-600
    danger: '#e11d48', // rose-600
    recording: '#dc2626', // red-600
    card: '#ffffff',
    tabBar: '#ffffff',
  },
} as const;

export type ThemeColor = keyof typeof Colors.dark;

export const Palette = Colors.dark;

export const Fonts = {
  display: 'Newsreader_700Bold',
  heading: 'Newsreader_600SemiBold',
  headingMedium: 'Newsreader_500Medium',
  sans: 'PlusJakartaSans_400Regular',
  sansMedium: 'PlusJakartaSans_500Medium',
  sansSemiBold: 'PlusJakartaSans_600SemiBold',
  sansBold: 'PlusJakartaSans_700Bold',
  sansExtraBold: 'PlusJakartaSans_800ExtraBold',
  serif: 'Newsreader_500Medium',
  mono: Platform.select({
    ios: 'ui-monospace',
    default: 'monospace',
  }) ?? 'monospace',
} as const;

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 12,
  four: 16,
  five: 20,
  six: 24,
  seven: 32,
  eight: 40,
  nine: 48,
  ten: 64,
} as const;

export const Typography = {
  display: {
    fontFamily: Fonts.display,
    fontSize: 34,
    lineHeight: 40,
    letterSpacing: -0.6,
  },
  titleLarge: {
    fontFamily: Fonts.heading,
    fontSize: 26,
    lineHeight: 32,
    letterSpacing: -0.3,
  },
  titleMedium: {
    fontFamily: Fonts.heading,
    fontSize: 21,
    lineHeight: 27,
    letterSpacing: -0.2,
  },
  titleSmall: {
    fontFamily: Fonts.sansBold,
    fontSize: 16,
    lineHeight: 22,
  },
  bodyLarge: {
    fontFamily: Fonts.sans,
    fontSize: 16,
    lineHeight: 24,
  },
  bodyMedium: {
    fontFamily: Fonts.sans,
    fontSize: 14,
    lineHeight: 21,
  },
  bodySmall: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    lineHeight: 17,
  },
  labelLarge: {
    fontFamily: Fonts.sansSemiBold,
    fontSize: 14,
    lineHeight: 18,
    letterSpacing: 0.1,
  },
  labelSmall: {
    fontFamily: Fonts.sansSemiBold,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.5,
    textTransform: 'uppercase' as const,
  },
};

export const MinTouchTarget = 48; // Android Material 48x48dp minimum
export const BottomTabInset = Platform.select({ ios: 60, android: 80 }) ?? 70;
export const MaxContentWidth = 640;
