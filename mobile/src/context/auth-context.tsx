import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { Platform } from 'react-native';
import { isRunningInExpoGo } from 'expo';
import { Session, User } from '@supabase/supabase-js';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { supabase } from '@/services/supabase';
import { authService } from '@/services/api';

type GoogleSigninModule = typeof import('@react-native-google-signin/google-signin');

// Native Google Sign-In throws at import time in Expo Go (RNGoogleSignin TurboModule missing)
function getGoogleSignin(): GoogleSigninModule | null {
  if (Platform.OS === 'web' || isRunningInExpoGo()) {
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('@react-native-google-signin/google-signin') as GoogleSigninModule;
  } catch {
    return null;
  }
}

// Ensures any in-app browser auth session completes smoothly
WebBrowser.maybeCompleteAuthSession();

interface AuthState {
  user: User | null;
  session: Session | null;
  /** true while the initial session check is in-flight */
  isLoading: boolean;
  isAuthenticated: boolean;
  signInWithGoogle: () => Promise<{ success: boolean; error: string | null }>;
  signOut: () => Promise<void>;
  handleOAuthCallback: (
    input:
      | string
      | {
          code?: string;
          accessToken?: string;
          refreshToken?: string;
          error?: string;
          errorDescription?: string;
        }
  ) => Promise<{ success: boolean; error: string | null }>;
}

// RN's built-in URL.hash truncates at '/' and struggles with custom schemes (exp://, clario://)
export function parseOAuthUrl(url: string) {
  const [withoutHash, hashPart = ''] = url.split('#');
  const queryPart = withoutHash.includes('?') ? withoutHash.split('?').slice(1).join('?') : '';
  const searchParams = new URLSearchParams(queryPart);
  const hashParams = new URLSearchParams(hashPart);

  const code = searchParams.get('code') || hashParams.get('code');
  const accessToken = searchParams.get('access_token') || hashParams.get('access_token');
  const refreshToken = searchParams.get('refresh_token') || hashParams.get('refresh_token');
  const error = searchParams.get('error') || hashParams.get('error');
  const errorDescription =
    searchParams.get('error_description') || hashParams.get('error_description');

  return { code, accessToken, refreshToken, error, errorDescription };
}

const AuthContext = createContext<AuthState | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const oauthCodePromises = React.useRef<
    Map<string, Promise<{ success: boolean; error: string | null }>>
  >(new Map());

  // Sync the authenticated user to the backend
  const syncUser = useCallback(async (s: Session) => {
    try {
      await authService.syncGoogleUser({
        user_id: s.user.id,
        email: s.user.email ?? undefined,
        full_name: s.user.user_metadata?.full_name ?? s.user.user_metadata?.name ?? undefined,
        avatar_url: s.user.user_metadata?.avatar_url ?? s.user.user_metadata?.picture ?? undefined,
        access_token: s.access_token,
      });
    } catch {
      // non-fatal — backend may be unreachable in dev
    }
  }, []);

  const handleOAuthCallback = useCallback(
    async (
      input:
        | string
        | {
            code?: string;
            accessToken?: string;
            refreshToken?: string;
            error?: string;
            errorDescription?: string;
          }
    ): Promise<{ success: boolean; error: string | null }> => {
      try {
        const { code, accessToken, refreshToken, error, errorDescription } =
          typeof input === 'string' ? parseOAuthUrl(input) : input;

        if (error || errorDescription) {
          return {
            success: false,
            error: errorDescription || error || 'OAuth authentication failed',
          };
        }

        // 1. PKCE Flow (Exchange authorization code for session)
        if (code) {
          const existing = oauthCodePromises.current.get(code);
          if (existing) {
            return await existing;
          }

          const exchangePromise = (async (): Promise<{
            success: boolean;
            error: string | null;
          }> => {
            const { data, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);

            if (exchangeError) {
              // Check if already active
              const { data: currentSession } = await supabase.auth.getSession();
              if (currentSession.session) {
                setSession(currentSession.session);
                setUser(currentSession.session.user);
                await syncUser(currentSession.session);
                return { success: true, error: null };
              }
              return { success: false, error: exchangeError.message };
            }

            if (data.session) {
              setSession(data.session);
              setUser(data.session.user);
              await syncUser(data.session);
              return { success: true, error: null };
            }

            return { success: false, error: 'Failed to establish session from authorization code' };
          })();

          oauthCodePromises.current.set(code, exchangePromise);
          const result = await exchangePromise;
          if (!result.success) {
            oauthCodePromises.current.delete(code);
          }
          return result;
        }

        // 2. Implicit Flow (Tokens in fragment)
        if (accessToken && refreshToken) {
          const { data: sessionData, error: sessionError } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });

          if (sessionError) return { success: false, error: sessionError.message };

          if (sessionData.session) {
            setSession(sessionData.session);
            setUser(sessionData.session.user);
            await syncUser(sessionData.session);
            return { success: true, error: null };
          }
        }

        // Fallback check: verify active session
        const { data: checkSession } = await supabase.auth.getSession();
        if (checkSession.session) {
          setSession(checkSession.session);
          setUser(checkSession.session.user);
          return { success: true, error: null };
        }

        return { success: false, error: 'No authentication parameters found in redirect URL' };
      } catch (err: any) {
        return {
          success: false,
          error: err?.message ?? 'Failed to complete authentication',
        };
      }
    },
    [syncUser]
  );

  useEffect(() => {
    // Configure native Google Sign-In only in native builds (unavailable in Expo Go / Web)
    const googleSignin = getGoogleSignin();
    if (googleSignin) {
      const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
      const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
      try {
        googleSignin.GoogleSignin.configure({
          scopes: ['email', 'profile'],
          webClientId: webClientId || undefined,
          iosClientId: iosClientId || undefined,
        });
      } catch (err) {
        console.warn('GoogleSignin.configure error:', err);
      }
    }

    // Restore persisted session on mount
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setUser(data.session?.user ?? null);
      setIsLoading(false);
    });

    // Subscribe to future auth changes (OAuth callback, sign-out, token refresh)
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      setUser(s?.user ?? null);
      setIsLoading(false);
      if (s) syncUser(s);
    });

    // Catch OAuth deep links directly (Android openAuthSessionAsync can return 'dismiss' before 'url' fires)
    const processIncomingOAuthUrl = (url: string | null) => {
      if (!url) return;
      const parsed = parseOAuthUrl(url);
      if (parsed.code || (parsed.accessToken && parsed.refreshToken)) {
        void handleOAuthCallback(url);
      }
    };

    Linking.getInitialURL().then(processIncomingOAuthUrl).catch(() => {});
    const linkingSub = Linking.addEventListener('url', ({ url }) => {
      processIncomingOAuthUrl(url);
    });

    return () => {
      sub.subscription.unsubscribe();
      linkingSub.remove();
    };
  }, [handleOAuthCallback, syncUser]);

  const signInWithGoogle = useCallback(async (): Promise<{ success: boolean; error: string | null }> => {
    try {
      // 1. Primary (preview/dev/prod native builds): Native Google Account Picker
      const googleSignin = getGoogleSignin();
      if (googleSignin) {
        try {
          await googleSignin.GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
          const signinResult = await googleSignin.GoogleSignin.signIn();
          if (signinResult.type === 'cancelled') {
            return { success: false, error: null };
          }

          const idToken = signinResult.data?.idToken || (signinResult as any)?.idToken;
          if (idToken) {
            const { data, error: idTokenError } = await supabase.auth.signInWithIdToken({
              provider: 'google',
              token: idToken,
            });

            if (idTokenError) throw idTokenError;

            if (data.session) {
              setSession(data.session);
              setUser(data.session.user);
              await syncUser(data.session);
              return { success: true, error: null };
            }
          }
        } catch (nativeErr: any) {
          if (nativeErr?.code === googleSignin.statusCodes.SIGN_IN_CANCELLED) {
            return { success: false, error: null };
          }
          if (nativeErr?.code === googleSignin.statusCodes.IN_PROGRESS) {
            return { success: false, error: 'Sign in is already in progress' };
          }
          console.warn(
            'Native Google Sign-In bypassed or unavailable, trying In-App Session fallback:',
            nativeErr
          );
        }
      }

      // 2. In-App Sheet Fallback: Uses an in-app overlay (not an external browser application)
      const redirectUrl = Linking.createURL('auth/callback');
      const { data: oauthData, error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: redirectUrl,
          skipBrowserRedirect: true,
        },
      });

      if (oauthError) return { success: false, error: oauthError.message };
      if (!oauthData?.url) return { success: false, error: 'Failed to retrieve authentication session URL' };

      // Open inside the app via system Custom Tab / ASWebAuthenticationSession
      const result = await WebBrowser.openAuthSessionAsync(oauthData.url, redirectUrl);

      if (result.type === 'success' && result.url) {
        return await handleOAuthCallback(result.url);
      }

      // If dismissed/cancelled or handled concurrently by incoming deep link:
      const { data: checkSession } = await supabase.auth.getSession();
      if (checkSession.session) {
        setSession(checkSession.session);
        setUser(checkSession.session.user);
        await syncUser(checkSession.session);
        return { success: true, error: null };
      }

      return { success: false, error: null };
    } catch (err: any) {
      return { success: false, error: err?.message ?? 'Google Sign-In failed' };
    }
  }, [handleOAuthCallback, syncUser]);

  const signOut = useCallback(async () => {
    const googleSignin = getGoogleSignin();
    if (googleSignin) {
      try {
        await googleSignin.GoogleSignin.signOut();
      } catch {
        // ignore
      }
    }
    await supabase.auth.signOut();
    setUser(null);
    setSession(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        isLoading,
        isAuthenticated: !!user,
        signInWithGoogle,
        signOut,
        handleOAuthCallback,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
