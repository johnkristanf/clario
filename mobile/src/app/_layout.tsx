import { DarkTheme, ThemeProvider, Stack, router, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import {
  Newsreader_500Medium,
  Newsreader_600SemiBold,
  Newsreader_700Bold,
} from '@expo-google-fonts/newsreader';
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { Colors, Fonts } from '@/constants/theme';
import { AuthProvider, useAuth } from '@/context/auth-context';
import { hasCompletedOnboarding } from '@/services/onboarding';

SplashScreen.preventAutoHideAsync();

// Inner layout that has access to AuthContext
function RootNavigator() {
  const { isAuthenticated, isLoading, user } = useAuth();
  const segments = useSegments();
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    let isMounted = true;

    async function evaluateNavigation() {
      if (isLoading) return;

      const currentSegment = segments[0] as string | undefined;
      const inLogin = currentSegment === 'login';
      const inOnboarding = currentSegment === 'onboarding';
      const inAuth = currentSegment === 'auth';

      if (!isAuthenticated) {
        if (!inLogin && !inAuth) {
          router.replace('/login');
        }
        if (isMounted) setIsReady(true);
      } else {
        // Authenticated: check if user has already completed welcome onboarding
        const completed = await hasCompletedOnboarding(user?.id);
        if (!isMounted) return;

        if (!completed) {
          if (!inOnboarding) {
            router.replace('/onboarding');
          }
        } else {
          // Already logged in before or onboarding finished: allow access to app tabs
          if (inLogin || inOnboarding || inAuth) {
            router.replace('/(tabs)');
          }
        }
        setIsReady(true);
      }
    }

    evaluateNavigation();

    return () => {
      isMounted = false;
    };
  }, [isAuthenticated, isLoading, user?.id, segments]);

  const customDarkTheme = {
    ...DarkTheme,
    colors: {
      ...DarkTheme.colors,
      background: Colors.dark.background,
      card: Colors.dark.surface,
      text: Colors.dark.text,
      border: Colors.dark.border,
      primary: Colors.dark.accent,
    },
  };

  return (
    <ThemeProvider value={customDarkTheme}>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: {
            backgroundColor: Colors.dark.background,
          },
          headerTintColor: Colors.dark.text,
          headerTitleStyle: {
            fontFamily: Fonts.heading,
          },
          headerShadowVisible: false,
          contentStyle: {
            backgroundColor: Colors.dark.background,
          },
        }}
      >
        {/* Auth gate */}
        <Stack.Screen name="login" options={{ headerShown: false }} />

        {/* OAuth redirect callback */}
        <Stack.Screen name="auth/callback" options={{ headerShown: false }} />

        {/* First-time onboarding welcome walkthrough */}
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />

        {/* Main app */}
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="session/[topicId]"
          options={{
            title: 'Speaking Session',
            headerBackTitle: 'Cancel',
            presentation: 'card',
          }}
        />
        <Stack.Screen
          name="evaluation/[sessionId]"
          options={{
            title: 'Speech Evaluation',
            headerBackTitle: 'Home',
            presentation: 'card',
          }}
        />
      </Stack>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Newsreader_500Medium,
    Newsreader_600SemiBold,
    Newsreader_700Bold,
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <AuthProvider>
      <RootNavigator />
    </AuthProvider>
  );
}
