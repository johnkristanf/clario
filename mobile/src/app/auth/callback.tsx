import React, { useEffect, useState, useRef } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Colors, Fonts, Spacing, Typography, MinTouchTarget } from '@/constants/theme';
import { useAuth, parseOAuthUrl } from '@/context/auth-context';
import { hasCompletedOnboarding } from '@/services/onboarding';

// Complete any pending in-app browser session
WebBrowser.maybeCompleteAuthSession();

export default function AuthCallbackScreen() {
  const { isAuthenticated, user, handleOAuthCallback } = useAuth();
  const searchParams = useLocalSearchParams<{
    code?: string;
    error?: string;
    error_description?: string;
  }>();
  const incomingUrl = Linking.useURL();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const isProcessingRef = useRef(false);

  useEffect(() => {
    let isMounted = true;

    async function handleAuth() {
      // If already authenticated, redirect to app or onboarding
      if (isAuthenticated) {
        const completed = await hasCompletedOnboarding(user?.id);
        if (!isMounted) return;
        router.replace(completed ? '/(tabs)' : '/onboarding');
        return;
      }

      // Check for OAuth error in search parameters
      if (searchParams.error || searchParams.error_description) {
        if (!isMounted) return;
        setErrorMsg(searchParams.error_description || searchParams.error || 'Authentication failed');
        return;
      }

      if (isProcessingRef.current) return;

      // Extract authorization code or target URL (ignore bare app-launch initial URLs without OAuth params)
      const candidateUrl = incomingUrl || (await Linking.getInitialURL());
      const parsed = candidateUrl ? parseOAuthUrl(candidateUrl) : null;
      const hasOAuthParams = Boolean(
        parsed && (parsed.code || parsed.accessToken || parsed.error || parsed.errorDescription)
      );

      if (candidateUrl && hasOAuthParams) {
        isProcessingRef.current = true;
        const result = await handleOAuthCallback(candidateUrl);
        if (!isMounted) return;

        if (!result.success && result.error) {
          setErrorMsg(result.error);
        }
      } else if (searchParams.code) {
        isProcessingRef.current = true;
        const result = await handleOAuthCallback({ code: searchParams.code });
        if (!isMounted) return;

        if (!result.success && result.error) {
          setErrorMsg(result.error);
        }
      }
    }

    handleAuth();

    return () => {
      isMounted = false;
    };
  }, [incomingUrl, searchParams, isAuthenticated, user?.id, handleOAuthCallback]);

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        {errorMsg ? (
          <View style={styles.card}>
            <Text style={styles.title}>Sign-In Problem</Text>
            <Text style={styles.description}>{errorMsg}</Text>
            <TouchableOpacity
              style={styles.button}
              activeOpacity={0.8}
              onPress={() => router.replace('/login')}
              accessibilityRole="button"
              accessibilityLabel="Return to Sign In"
            >
              <Text style={styles.buttonText}>Return to Sign In</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={Colors.dark.accent} />
            <Text style={styles.loadingTitle}>Completing sign-in...</Text>
            <Text style={styles.loadingSubtitle}>Securing your session, please wait</Text>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Colors.dark.background,
  },
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing.six,
  },
  loadingContainer: {
    alignItems: 'center',
    gap: Spacing.three,
  },
  loadingTitle: {
    ...Typography.titleMedium,
    color: Colors.dark.text,
    marginTop: Spacing.two,
  },
  loadingSubtitle: {
    ...Typography.bodyMedium,
    color: Colors.dark.textSecondary,
    textAlign: 'center',
  },
  card: {
    width: '100%',
    backgroundColor: Colors.dark.surface,
    borderRadius: 20,
    padding: Spacing.six,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    alignItems: 'center',
    gap: Spacing.three,
  },
  title: {
    ...Typography.titleLarge,
    color: Colors.dark.text,
    textAlign: 'center',
  },
  description: {
    ...Typography.bodyMedium,
    color: Colors.dark.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: Spacing.two,
  },
  button: {
    backgroundColor: Colors.dark.primary,
    height: MinTouchTarget,
    borderRadius: 14,
    paddingHorizontal: Spacing.six,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  buttonText: {
    ...Typography.titleSmall,
    color: Colors.dark.primaryInverse,
    fontFamily: Fonts.sansBold,
  },
});
