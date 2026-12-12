import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  RefreshControl,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import Constants from 'expo-constants';
import { router, useFocusEffect } from 'expo-router';
import {
  User,
  LogOut,
  CheckCircle,
  ChevronRight,
  RefreshCw,
  Mic,
  Sparkles,
  Users,
  BookOpen,
  RotateCcw,
} from 'lucide-react-native';
import {
  Colors,
  Fonts,
  Spacing,
  Typography,
  MinTouchTarget,
  MaxContentWidth,
} from '@/constants/theme';
import { EXERCISES } from '@/constants/exercises';
import { useAuth } from '@/context/auth-context';
import { SidebarMenuButton } from '@/components/AppSidebar';
import { authService, sessionsService } from '@/services/api';
import {
  ExerciseTimingsMap,
  MAX_PREP_SECONDS,
  MAX_SPEAKING_SECONDS,
  MIN_PREP_SECONDS,
  MIN_SPEAKING_SECONDS,
  clampTiming,
  getDefaultExerciseTimings,
  getExerciseTimings,
  resetExerciseTimings,
  saveExerciseTimings,
} from '@/services/exerciseSettings';
import { getOrCreateUserId } from '@/services/supabase';
import { ExerciseType, UserHistory, UserResponse } from '@/types';
import { formatDuration, getInitials, getScoreColor } from '@/utils/format';

type SettingsTab = 'profile' | 'time_controls';
type TimeField = 'prepSeconds' | 'speakingSeconds';
type TimeUnit = 'secs' | 'mins';

interface FieldDraft {
  text: string;
  unit: TimeUnit;
}

type DraftsMap = Record<ExerciseType, Record<TimeField, FieldDraft>>;

function preferredUnit(seconds: number): TimeUnit {
  return seconds >= 60 && seconds % 60 === 0 ? 'mins' : 'secs';
}

function secondsToInputText(seconds: number, unit: TimeUnit): string {
  if (unit === 'mins') {
    const mins = seconds / 60;
    return Number.isInteger(mins) ? String(mins) : String(Math.round(mins * 100) / 100);
  }
  return String(seconds);
}

function buildDrafts(timings: ExerciseTimingsMap): DraftsMap {
  return EXERCISES.reduce((acc, ex) => {
    const t = timings[ex.id];
    const prepUnit = preferredUnit(t.prepSeconds);
    const speakUnit = preferredUnit(t.speakingSeconds);
    acc[ex.id] = {
      prepSeconds: { text: secondsToInputText(t.prepSeconds, prepUnit), unit: prepUnit },
      speakingSeconds: { text: secondsToInputText(t.speakingSeconds, speakUnit), unit: speakUnit },
    };
    return acc;
  }, {} as DraftsMap);
}

function formatShortDate(iso?: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatPracticeDate(iso?: string | null): string {
  if (!iso) return 'No sessions yet';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round(
    (startOfToday.getTime() - startOfDate.getTime()) / (1000 * 60 * 60 * 24)
  );

  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  });
}

function renderExerciseIcon(id: ExerciseType, color: string) {
  switch (id) {
    case 'speech_enhancer':
      return <Sparkles size={18} color={color} />;
    case 'introduction_builder':
      return <Users size={18} color={color} />;
    case 'story_builder':
      return <BookOpen size={18} color={color} />;
    case 'timed_speaking':
    default:
      return <Mic size={18} color={color} />;
  }
}

export default function SettingsScreen() {
  const { user, isAuthenticated, signInWithGoogle, signOut } = useAuth();
  const [activeTab, setActiveTab] = useState<SettingsTab>('profile');

  // Profile state
  const [history, setHistory] = useState<UserHistory | null>(null);
  const [dbUser, setDbUser] = useState<UserResponse | null>(null);
  const [loadingStats, setLoadingStats] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [statsError, setStatsError] = useState(false);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  // Time Controls state
  const [timings, setTimings] = useState<ExerciseTimingsMap>(() => getDefaultExerciseTimings());
  const [drafts, setDrafts] = useState<DraftsMap>(() => buildDrafts(getDefaultExerciseTimings()));

  const userName =
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    dbUser?.full_name ||
    'Clario Speaker';
  const userEmail = user?.email ?? dbUser?.email ?? null;
  const avatarUrl: string | null =
    user?.user_metadata?.avatar_url ||
    user?.user_metadata?.picture ||
    dbUser?.avatar_url ||
    null;
  const avatarError = !!avatarUrl && failedAvatarUrl === avatarUrl;

  const loadProfileData = useCallback(async (silent = false) => {
    try {
      const uid = await getOrCreateUserId();
      if (!silent) setStatsError(false);
      const [historyRes, meRes] = await Promise.allSettled([
        sessionsService.getUserHistory(uid),
        authService.getMe(uid),
      ]);

      if (historyRes.status === 'fulfilled') {
        setHistory(historyRes.value);
        setStatsError(false);
      } else if (!silent) {
        setStatsError(true);
      }

      if (meRes.status === 'fulfilled') {
        setDbUser(meRes.value);
      }
    } catch {
      if (!silent) setStatsError(true);
    } finally {
      setLoadingStats(false);
      setRefreshing(false);
    }
  }, []);

  const loadTimings = useCallback(async () => {
    const loaded = await getExerciseTimings();
    setTimings(loaded);
    setDrafts(buildDrafts(loaded));
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => {
      loadProfileData();
      loadTimings();
    });
  }, [loadProfileData, loadTimings]);

  useFocusEffect(
    useCallback(() => {
      loadProfileData(true);
      loadTimings();
    }, [loadProfileData, loadTimings])
  );

  const onRefresh = () => {
    setRefreshing(true);
    loadProfileData();
  };

  const handleTimeTextChange = (exerciseId: ExerciseType, field: TimeField, raw: string) => {
    const unit = drafts[exerciseId][field].unit;
    const cleaned =
      unit === 'mins'
        ? raw.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1')
        : raw.replace(/[^0-9]/g, '');

    setDrafts((prev) => ({
      ...prev,
      [exerciseId]: {
        ...prev[exerciseId],
        [field]: { ...prev[exerciseId][field], text: cleaned },
      },
    }));

    if (cleaned === '' || cleaned === '.') return;
    const numeric = Number(cleaned);
    if (!Number.isFinite(numeric)) return;

    const seconds = unit === 'mins' ? Math.round(numeric * 60) : Math.round(numeric);
    const min = field === 'prepSeconds' ? MIN_PREP_SECONDS : MIN_SPEAKING_SECONDS;
    const max = field === 'prepSeconds' ? MAX_PREP_SECONDS : MAX_SPEAKING_SECONDS;
    if (seconds >= min && seconds <= max) {
      const next: ExerciseTimingsMap = {
        ...timings,
        [exerciseId]: {
          ...timings[exerciseId],
          [field]: seconds,
        },
      };
      setTimings(next);
      void saveExerciseTimings(next);
    }
  };

  const commitFieldDraft = (exerciseId: ExerciseType, field: TimeField) => {
    const draft = drafts[exerciseId][field];
    const parsed = Number(draft.text);
    const rawSeconds =
      draft.text.trim() !== '' && Number.isFinite(parsed)
        ? draft.unit === 'mins'
          ? Math.round(parsed * 60)
          : Math.round(parsed)
        : timings[exerciseId][field];

    const clamped = clampTiming({ [field]: rawSeconds }, timings[exerciseId]);
    const finalSeconds = clamped[field];

    const next: ExerciseTimingsMap = {
      ...timings,
      [exerciseId]: {
        ...timings[exerciseId],
        [field]: finalSeconds,
      },
    };
    setTimings(next);
    setDrafts((prev) => ({
      ...prev,
      [exerciseId]: {
        ...prev[exerciseId],
        [field]: {
          ...prev[exerciseId][field],
          text: secondsToInputText(finalSeconds, draft.unit),
        },
      },
    }));
    void saveExerciseTimings(next);
  };

  const handleUnitChange = (exerciseId: ExerciseType, field: TimeField, nextUnit: TimeUnit) => {
    const currentDraft = drafts[exerciseId][field];
    if (currentDraft.unit === nextUnit) return;

    const parsed = Number(currentDraft.text);
    const currentSeconds =
      currentDraft.text.trim() !== '' && Number.isFinite(parsed)
        ? currentDraft.unit === 'mins'
          ? Math.round(parsed * 60)
          : Math.round(parsed)
        : timings[exerciseId][field];

    const clampedSeconds = clampTiming({ [field]: currentSeconds }, timings[exerciseId])[field];
    const next: ExerciseTimingsMap = {
      ...timings,
      [exerciseId]: {
        ...timings[exerciseId],
        [field]: clampedSeconds,
      },
    };
    setTimings(next);
    setDrafts((prev) => ({
      ...prev,
      [exerciseId]: {
        ...prev[exerciseId],
        [field]: {
          text: secondsToInputText(clampedSeconds, nextUnit),
          unit: nextUnit,
        },
      },
    }));
    void saveExerciseTimings(next);
  };

  const handleResetDefaults = async () => {
    const defaults = await resetExerciseTimings();
    setTimings(defaults);
    setDrafts(buildDrafts(defaults));
  };

  const stats = useMemo(() => {
    if (!history) {
      return {
        overallScore: 0,
        totalSeconds: 0,
        avgWpm: 0,
        avgFillers: 0,
        topDimension: null as { dimension: string; score: number } | null,
        focusDimension: null as { dimension: string; score: number } | null,
        lastPracticeIso: null as string | null,
      };
    }

    let overallScore = 0;
    if (history.dimension_progression.length > 0) {
      const sum = history.dimension_progression.reduce(
        (acc, d) => acc + d.current_average,
        0
      );
      overallScore = Math.round(sum / history.dimension_progression.length);
    } else {
      const evaluated = history.recent_sessions.filter((s) => s.evaluation?.overall_score);
      if (evaluated.length > 0) {
        overallScore = Math.round(
          evaluated.reduce((acc, s) => acc + (s.evaluation?.overall_score || 0), 0) /
            evaluated.length
        );
      }
    }

    const totalSeconds = history.recent_sessions.reduce(
      (acc, s) => acc + (s.duration_seconds || 0),
      0
    );

    const evaluated = history.recent_sessions.filter((s) => s.evaluation);
    const wpmSessions = evaluated.filter((s) => (s.evaluation?.speaking_rate_wpm ?? 0) > 0);
    const avgWpm =
      wpmSessions.length > 0
        ? Math.round(
            wpmSessions.reduce((acc, s) => acc + (s.evaluation?.speaking_rate_wpm || 0), 0) /
              wpmSessions.length
          )
        : 0;

    const avgFillers =
      evaluated.length > 0
        ? Math.round(
            (evaluated.reduce((acc, s) => acc + (s.evaluation?.filler_words_count || 0), 0) /
              evaluated.length) *
              10
          ) / 10
        : 0;

    let topDimension: { dimension: string; score: number } | null = null;
    let focusDimension: { dimension: string; score: number } | null = null;
    if (history.dimension_progression.length > 0) {
      const sorted = [...history.dimension_progression].sort(
        (a, b) => b.current_average - a.current_average
      );
      topDimension = {
        dimension: sorted[0].dimension,
        score: Math.round(sorted[0].current_average),
      };
      const lowest = sorted[sorted.length - 1];
      if (lowest.dimension !== sorted[0].dimension) {
        focusDimension = {
          dimension: lowest.dimension,
          score: Math.round(lowest.current_average),
        };
      }
    }

    return {
      overallScore,
      totalSeconds,
      avgWpm,
      avgFillers,
      topDimension,
      focusDimension,
      lastPracticeIso: history.recent_sessions[0]?.created_at ?? null,
    };
  }, [history]);

  const handleSignOut = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          await signOut();
          router.replace('/login');
        },
      },
    ]);
  };

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    try {
      const { error } = await signInWithGoogle();
      if (error) {
        Alert.alert('Sign-In Error', error);
      }
    } finally {
      setSigningIn(false);
    }
  };

  const initials = getInitials(userName);
  const appVersion = Constants.expoConfig?.version ?? '1.0.0';
  const memberSince = formatShortDate(user?.created_at ?? dbUser?.created_at);
  const lastSignIn = formatShortDate(user?.last_sign_in_at);
  const authMethodLabel = isAuthenticated ? 'Google Account' : 'Guest Device';

  const hasCustomTimings = EXERCISES.some(
    (ex) =>
      timings[ex.id].prepSeconds !== ex.prepSeconds ||
      timings[ex.id].speakingSeconds !== ex.speakingSeconds
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView
        style={styles.flexOne}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={styles.container}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            activeTab === 'profile' ? (
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                tintColor={Colors.dark.text}
              />
            ) : undefined
          }
        >
          <View style={styles.header}>
            <SidebarMenuButton />
            <View style={styles.headerTextWrap}>
              <Text style={styles.headerTitle}>Settings</Text>
              <Text style={styles.headerSubtitle} numberOfLines={1}>
                {activeTab === 'profile'
                  ? 'Identity, speaking stats, and account details'
                  : 'Adjust preparation and speaking time per exercise'}
              </Text>
            </View>
          </View>

          {/* Tab Filter: Profile & Time Controls */}
          <View style={styles.tabSegment}>
            {(
              [
                { id: 'profile', label: 'Profile' },
                { id: 'time_controls', label: 'Time Controls' },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <TouchableOpacity
                  key={tab.id}
                  style={[styles.tabButton, active && styles.tabButtonActive]}
                  activeOpacity={0.75}
                  onPress={() => setActiveTab(tab.id)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                >
                  <Text style={[styles.tabLabel, active && styles.tabLabelActive]} numberOfLines={1}>
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {activeTab === 'profile' ? (
            <>
              {/* Identity Card */}
              <View style={styles.profileCard}>
                <View style={styles.avatarFrame}>
                  {avatarUrl && !avatarError ? (
                    <Image
                      source={{ uri: avatarUrl }}
                      style={styles.avatarImage}
                      contentFit="cover"
                      transition={200}
                      accessibilityLabel={`${userName} profile photo`}
                      onError={() => setFailedAvatarUrl(avatarUrl)}
                    />
                  ) : initials ? (
                    <Text style={styles.avatarInitials}>{initials}</Text>
                  ) : (
                    <User size={28} color={Colors.dark.text} />
                  )}
                </View>

                <View style={styles.identityMeta}>
                  <Text style={styles.profileName} numberOfLines={1}>
                    {userName}
                  </Text>
                  <Text style={styles.profileEmail} numberOfLines={1} ellipsizeMode="middle">
                    {userEmail ?? 'Local guest profile'}
                  </Text>

                  <View style={styles.badgeRow}>
                    <View style={isAuthenticated ? styles.verifiedBadge : styles.guestBadge}>
                      {isAuthenticated && (
                        <CheckCircle size={12} color={Colors.dark.success} />
                      )}
                      <Text
                        style={isAuthenticated ? styles.verifiedText : styles.guestBadgeText}
                      >
                        {isAuthenticated ? 'Google Synced' : 'Guest Mode'}
                      </Text>
                    </View>
                    {memberSince !== '—' && (
                      <Text style={styles.memberSinceText}>Since {memberSince}</Text>
                    )}
                  </View>
                </View>
              </View>

              {/* Speaking Snapshot */}
              <View style={styles.sectionCard}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.sectionTitle}>Speaking Snapshot</Text>
                  <TouchableOpacity
                    style={styles.sectionAction}
                    onPress={() => router.push('/(tabs)/history')}
                    activeOpacity={0.75}
                    accessibilityRole="button"
                    accessibilityLabel="Open full dashboard"
                  >
                    <Text style={styles.sectionActionText}>Dashboard</Text>
                    <ChevronRight size={15} color={Colors.dark.accent} />
                  </TouchableOpacity>
                </View>

                {loadingStats && !history ? (
                  <View style={styles.statsLoadingRow}>
                    <ActivityIndicator size="small" color={Colors.dark.accent} />
                    <Text style={styles.statsLoadingText}>Loading speaking data...</Text>
                  </View>
                ) : statsError && !history ? (
                  <View style={styles.statsErrorRow}>
                    <Text style={styles.statsErrorText}>Could not load speaking stats.</Text>
                    <TouchableOpacity
                      style={styles.retryChip}
                      onPress={() => {
                        setLoadingStats(true);
                        loadProfileData();
                      }}
                      activeOpacity={0.75}
                      accessibilityRole="button"
                      accessibilityLabel="Retry loading speaking stats"
                    >
                      <RefreshCw size={13} color={Colors.dark.text} />
                      <Text style={styles.retryChipText}>Retry</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <>
                    <View style={styles.vitalsGrid}>
                      <View style={styles.vitalItem}>
                        <Text style={styles.vitalValue}>{history?.total_sessions ?? 0}</Text>
                        <Text style={styles.vitalLabel}>Sessions</Text>
                      </View>
                      <View style={styles.vitalDivider} />
                      <View style={styles.vitalItem}>
                        <Text style={styles.vitalValue}>{history?.streak_days ?? 0}d</Text>
                        <Text style={styles.vitalLabel}>Streak</Text>
                      </View>
                      <View style={styles.vitalDivider} />
                      <View style={styles.vitalItem}>
                        <Text
                          style={[
                            styles.vitalValue,
                            stats.overallScore > 0 && {
                              color: getScoreColor(stats.overallScore),
                            },
                          ]}
                        >
                          {stats.overallScore > 0 ? `${stats.overallScore}%` : '—'}
                        </Text>
                        <Text style={styles.vitalLabel}>Avg Score</Text>
                      </View>
                    </View>

                    <View style={styles.sectionDivider} />

                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>Last Practice</Text>
                      <Text style={styles.detailValue}>
                        {formatPracticeDate(stats.lastPracticeIso)}
                      </Text>
                    </View>
                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>Spoken Time</Text>
                      <Text style={styles.detailValue}>
                        {formatDuration(stats.totalSeconds)}
                      </Text>
                    </View>
                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>Avg Pace</Text>
                      <Text style={styles.detailValue}>
                        {stats.avgWpm > 0 ? `${stats.avgWpm} WPM` : '—'}
                      </Text>
                    </View>
                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>Avg Fillers</Text>
                      <Text style={styles.detailValue}>
                        {history && history.total_sessions > 0
                          ? `${stats.avgFillers} / session`
                          : '—'}
                      </Text>
                    </View>
                    {stats.topDimension && (
                      <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>Strongest Pillar</Text>
                        <Text style={[styles.detailValue, { color: Colors.dark.success }]}>
                          {stats.topDimension.dimension} · {stats.topDimension.score}%
                        </Text>
                      </View>
                    )}
                    {stats.focusDimension && (
                      <View style={[styles.detailRow, styles.detailRowLast]}>
                        <Text style={styles.detailLabel}>Focus Pillar</Text>
                        <Text style={[styles.detailValue, { color: Colors.dark.warning }]}>
                          {stats.focusDimension.dimension} · {stats.focusDimension.score}%
                        </Text>
                      </View>
                    )}
                  </>
                )}
              </View>

              {/* Account Details */}
              <View style={styles.sectionCard}>
                <Text style={[styles.sectionTitle, styles.accountSectionTitle]}>Account</Text>

                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Sign-In Method</Text>
                  <Text style={styles.detailValue}>{authMethodLabel}</Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Email Verification</Text>
                  <Text style={styles.detailValue}>
                    {user?.email_confirmed_at || user?.email ? 'Verified' : 'Not linked'}
                  </Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Member Since</Text>
                  <Text style={styles.detailValue}>{memberSince}</Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Last Sign-In</Text>
                  <Text style={styles.detailValue}>{lastSignIn}</Text>
                </View>
                <View style={[styles.detailRow, styles.detailRowLast]}>
                  <Text style={styles.detailLabel}>App Version</Text>
                  <Text style={styles.detailValue}>v{appVersion}</Text>
                </View>
              </View>

              {/* Primary Auth Action */}
              {isAuthenticated ? (
                <TouchableOpacity
                  style={styles.signOutButton}
                  activeOpacity={0.8}
                  onPress={handleSignOut}
                  accessibilityRole="button"
                  accessibilityLabel="Sign out"
                >
                  <LogOut size={18} color={Colors.dark.danger} />
                  <Text style={styles.signOutText}>Sign Out</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={[styles.signInButton, signingIn && styles.buttonDisabled]}
                  activeOpacity={0.85}
                  onPress={handleGoogleSignIn}
                  disabled={signingIn}
                  accessibilityRole="button"
                  accessibilityLabel="Continue with Google"
                >
                  {signingIn ? (
                    <ActivityIndicator size="small" color={Colors.dark.primaryInverse} />
                  ) : (
                    <Text style={styles.signInButtonText}>Continue with Google</Text>
                  )}
                </TouchableOpacity>
              )}
            </>
          ) : (
            <>
              <Text style={styles.timeBoundsNote}>
                Prep allows 0s–10m (0s skips prep). Speaking allows 10s–30m. Changes save automatically.
              </Text>

              {EXERCISES.map((ex) => {
                const current = timings[ex.id];
                const exDrafts = drafts[ex.id];
                return (
                  <View key={ex.id} style={styles.exerciseTimeCard}>
                    <View style={styles.exerciseTimeHeader}>
                      <View style={styles.exerciseTimeIconSlot}>
                        {renderExerciseIcon(ex.id, ex.accentColor)}
                      </View>
                      <View style={styles.exerciseTimeTitleWrap}>
                        <Text style={styles.exerciseTimeTitle}>{ex.title}</Text>
                        <Text style={styles.exerciseTimeSummary}>
                          {current.prepSeconds > 0
                            ? `${formatDuration(current.prepSeconds)} prep`
                            : 'No prep'}{' '}
                          · {formatDuration(current.speakingSeconds)} speak
                        </Text>
                      </View>
                    </View>

                    {(
                      [
                        { field: 'prepSeconds' as const, label: 'Preparation' },
                        { field: 'speakingSeconds' as const, label: 'Speaking' },
                      ]
                    ).map(({ field, label }, idx) => {
                      const draft = exDrafts[field];
                      return (
                        <View
                          key={field}
                          style={[
                            styles.timeRow,
                            idx === 0 && styles.timeRowDivider,
                          ]}
                        >
                          <Text style={styles.timeFieldLabel}>{label}</Text>
                          <View style={styles.timeControlGroup}>
                            <TextInput
                              style={styles.timeInput}
                              value={draft.text}
                              onChangeText={(text) => handleTimeTextChange(ex.id, field, text)}
                              onBlur={() => commitFieldDraft(ex.id, field)}
                              keyboardType={draft.unit === 'mins' ? 'decimal-pad' : 'number-pad'}
                              maxLength={5}
                              selectTextOnFocus
                              accessibilityLabel={`${ex.title} ${label} duration`}
                            />
                            <View style={styles.unitSegment}>
                              {(['secs', 'mins'] as const).map((unit) => {
                                const unitActive = draft.unit === unit;
                                return (
                                  <TouchableOpacity
                                    key={unit}
                                    style={[
                                      styles.unitPill,
                                      unitActive && styles.unitPillActive,
                                    ]}
                                    activeOpacity={0.75}
                                    onPress={() => handleUnitChange(ex.id, field, unit)}
                                    accessibilityRole="button"
                                    accessibilityState={{ selected: unitActive }}
                                    accessibilityLabel={`${ex.title} ${label} in ${unit}`}
                                  >
                                    <Text
                                      style={[
                                        styles.unitPillText,
                                        unitActive && styles.unitPillTextActive,
                                      ]}
                                    >
                                      {unit}
                                    </Text>
                                  </TouchableOpacity>
                                );
                              })}
                            </View>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                );
              })}

              <TouchableOpacity
                style={[styles.resetButton, !hasCustomTimings && styles.resetButtonDisabled]}
                activeOpacity={0.8}
                onPress={handleResetDefaults}
                disabled={!hasCustomTimings}
                accessibilityRole="button"
                accessibilityLabel="Reset all exercise timings to defaults"
              >
                <RotateCcw
                  size={16}
                  color={hasCustomTimings ? Colors.dark.text : Colors.dark.textMuted}
                />
                <Text
                  style={[
                    styles.resetButtonText,
                    !hasCustomTimings && styles.resetButtonTextDisabled,
                  ]}
                >
                  Reset to Defaults
                </Text>
              </TouchableOpacity>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flexOne: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    backgroundColor: Colors.dark.background,
  },
  container: {
    flex: 1,
  },
  content: {
    padding: Spacing.four,
    paddingBottom: Spacing.eight,
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    width: '100%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    marginBottom: Spacing.four,
    paddingTop: Spacing.two,
  },
  headerTextWrap: {
    flex: 1,
  },
  headerTitle: {
    ...Typography.titleLarge,
    color: Colors.dark.text,
  },
  headerSubtitle: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
    marginTop: 2,
  },
  tabSegment: {
    flexDirection: 'row',
    backgroundColor: Colors.dark.surface,
    padding: Spacing.one,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    gap: Spacing.one,
    marginBottom: Spacing.four,
  },
  tabButton: {
    flex: 1,
    minHeight: MinTouchTarget - 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9,
    paddingHorizontal: Spacing.three,
  },
  tabButtonActive: {
    backgroundColor: Colors.dark.surfaceElevated,
  },
  tabLabel: {
    ...Typography.bodySmall,
    fontFamily: Fonts.sansSemiBold,
    color: Colors.dark.textSecondary,
  },
  tabLabelActive: {
    color: Colors.dark.text,
  },
  profileCard: {
    backgroundColor: Colors.dark.surface,
    borderRadius: 20,
    padding: Spacing.five,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.four,
    marginBottom: Spacing.four,
  },
  avatarFrame: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: Colors.dark.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.dark.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  avatarInitials: {
    ...Typography.titleMedium,
    fontFamily: Fonts.sansBold,
    color: Colors.dark.text,
  },
  identityMeta: {
    flex: 1,
    minWidth: 0,
  },
  profileName: {
    ...Typography.titleMedium,
    color: Colors.dark.text,
  },
  profileEmail: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
    marginTop: 2,
    marginBottom: Spacing.two,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.45)',
  },
  verifiedText: {
    ...Typography.labelSmall,
    color: Colors.dark.success,
    fontSize: 10,
  },
  guestBadge: {
    backgroundColor: Colors.dark.surfaceElevated,
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.dark.borderLight,
  },
  guestBadgeText: {
    ...Typography.labelSmall,
    color: Colors.dark.textSecondary,
    fontSize: 10,
  },
  memberSinceText: {
    ...Typography.bodySmall,
    color: Colors.dark.textMuted,
  },
  sectionCard: {
    backgroundColor: Colors.dark.surface,
    borderRadius: 18,
    padding: Spacing.four,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    marginBottom: Spacing.four,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.three,
  },
  sectionTitle: {
    ...Typography.titleSmall,
    color: Colors.dark.text,
  },
  accountSectionTitle: {
    marginBottom: Spacing.two,
  },
  sectionAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    minHeight: MinTouchTarget,
    paddingLeft: Spacing.two,
    marginVertical: -Spacing.three,
  },
  sectionActionText: {
    ...Typography.labelLarge,
    color: Colors.dark.accent,
    fontSize: 13,
  },
  statsLoadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.three,
  },
  statsLoadingText: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
  },
  statsErrorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
    paddingVertical: Spacing.two,
  },
  statsErrorText: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
    flex: 1,
  },
  retryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: MinTouchTarget,
    paddingHorizontal: Spacing.three,
    borderRadius: 10,
    backgroundColor: Colors.dark.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.dark.borderLight,
  },
  retryChipText: {
    ...Typography.labelLarge,
    color: Colors.dark.text,
    fontSize: 12,
  },
  vitalsGrid: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.one,
  },
  vitalItem: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  vitalDivider: {
    width: 1,
    height: 28,
    backgroundColor: Colors.dark.border,
  },
  vitalValue: {
    fontFamily: Fonts.sansBold,
    fontSize: 20,
    lineHeight: 26,
    color: Colors.dark.text,
    fontVariant: ['tabular-nums'],
  },
  vitalLabel: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
  },
  sectionDivider: {
    height: 1,
    backgroundColor: Colors.dark.border,
    marginTop: Spacing.three,
    marginBottom: Spacing.one,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.two + 2,
    borderBottomWidth: 1,
    borderBottomColor: Colors.dark.surfaceElevated,
  },
  detailRowLast: {
    borderBottomWidth: 0,
    paddingBottom: Spacing.one,
  },
  detailLabel: {
    ...Typography.bodyMedium,
    color: Colors.dark.textSecondary,
  },
  detailValue: {
    ...Typography.bodyMedium,
    color: Colors.dark.text,
    fontFamily: Fonts.sansSemiBold,
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
    textAlign: 'right',
  },
  signOutButton: {
    backgroundColor: Colors.dark.surface,
    borderWidth: 1,
    borderColor: Colors.dark.danger,
    height: MinTouchTarget + 4,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    marginTop: Spacing.one,
  },
  signOutText: {
    ...Typography.bodyMedium,
    color: Colors.dark.danger,
    fontFamily: Fonts.sansBold,
  },
  signInButton: {
    backgroundColor: Colors.dark.primary,
    height: MinTouchTarget + 4,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.one,
  },
  signInButtonText: {
    ...Typography.titleSmall,
    color: Colors.dark.primaryInverse,
    fontFamily: Fonts.sansBold,
  },
  buttonDisabled: {
    opacity: 0.65,
  },
  timeBoundsNote: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
    marginBottom: Spacing.four,
  },
  exerciseTimeCard: {
    backgroundColor: Colors.dark.surface,
    borderRadius: 18,
    padding: Spacing.four,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    marginBottom: Spacing.three + 2,
  },
  exerciseTimeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    marginBottom: Spacing.three,
  },
  exerciseTimeIconSlot: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: Colors.dark.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.dark.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exerciseTimeTitleWrap: {
    flex: 1,
    minWidth: 0,
  },
  exerciseTimeTitle: {
    ...Typography.titleSmall,
    color: Colors.dark.text,
  },
  exerciseTimeSummary: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
    paddingVertical: Spacing.two + 2,
  },
  timeRowDivider: {
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: Colors.dark.surfaceElevated,
  },
  timeFieldLabel: {
    ...Typography.bodyMedium,
    color: Colors.dark.textSecondary,
  },
  timeControlGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  timeInput: {
    minWidth: 68,
    minHeight: MinTouchTarget,
    paddingHorizontal: Spacing.three,
    borderRadius: 10,
    backgroundColor: Colors.dark.background,
    borderWidth: 1,
    borderColor: Colors.dark.borderLight,
    color: Colors.dark.text,
    fontFamily: Fonts.sansSemiBold,
    fontSize: 15,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  unitSegment: {
    flexDirection: 'row',
    backgroundColor: Colors.dark.background,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    padding: 3,
    gap: 2,
  },
  unitPill: {
    minHeight: MinTouchTarget - 8,
    paddingHorizontal: Spacing.three,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unitPillActive: {
    backgroundColor: Colors.dark.surfaceElevated,
  },
  unitPillText: {
    ...Typography.labelLarge,
    fontSize: 12,
    color: Colors.dark.textSecondary,
  },
  unitPillTextActive: {
    color: Colors.dark.text,
  },
  resetButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    minHeight: MinTouchTarget + 4,
    borderRadius: 14,
    backgroundColor: Colors.dark.surface,
    borderWidth: 1,
    borderColor: Colors.dark.borderLight,
    marginTop: Spacing.one,
  },
  resetButtonDisabled: {
    opacity: 0.5,
  },
  resetButtonText: {
    ...Typography.labelLarge,
    color: Colors.dark.text,
  },
  resetButtonTextDisabled: {
    color: Colors.dark.textMuted,
  },
});
