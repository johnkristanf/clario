import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Modal,
  Pressable,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import {
  LayoutDashboard,
  Flame,
  Mic,
  Target,
  ArrowRight,
  RefreshCw,
  Star,
  Gauge,
  AlertCircle,
  ChevronDown,
  Check,
  X,
} from 'lucide-react-native';
import {
  Colors,
  Fonts,
  Spacing,
  Typography,
  MinTouchTarget,
  MaxContentWidth,
} from '@/constants/theme';
import { SidebarMenuButton } from '@/components/AppSidebar';
import { MetricChartCard } from '@/components/MetricChartCard';
import { DimensionRadarCard } from '@/components/DimensionRadarCard';
import { EXERCISES } from '@/constants/exercises';
import { sessionsService } from '@/services/api';
import { ExerciseFilter } from '@/services/api/sessions';
import { UserHistory, UserMetrics } from '@/types';
import { getOrCreateUserId } from '@/services/supabase';
import { formatDuration } from '@/utils/format';

type RangeKey = '7d' | '30d' | 'all';

const EXERCISE_FILTER_OPTIONS: { key: ExerciseFilter; label: string; description: string }[] = [
  { key: 'all', label: 'All Exercises', description: 'Combined progress across every speaking mode' },
  ...EXERCISES.map((ex) => ({
    key: ex.id as ExerciseFilter,
    label: ex.title,
    description: ex.description,
  })),
];

const RANGE_OPTIONS: { key: RangeKey; label: string; days: number | null }[] = [
  { key: '7d', label: '7d', days: 7 },
  { key: '30d', label: '30d', days: 30 },
  { key: 'all', label: 'All', days: null },
];

export default function HistoryScreen() {
  const [history, setHistory] = useState<UserHistory | null>(null);
  const [metrics, setMetrics] = useState<UserMetrics | null>(null);
  const [selectedRange, setSelectedRange] = useState<RangeKey>('30d');
  const [selectedExercise, setSelectedExercise] = useState<ExerciseFilter>('all');
  const [exercisePickerVisible, setExercisePickerVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [metricsLoading, setMetricsLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const rangeDays = useMemo(
    () => RANGE_OPTIONS.find((r) => r.key === selectedRange)?.days ?? 30,
    [selectedRange]
  );

  const loadDashboard = useCallback(
    async (
      silent = false,
      daysOverride?: number | null,
      exerciseOverride?: ExerciseFilter
    ) => {
      const targetDays = daysOverride !== undefined ? daysOverride : rangeDays;
      const targetExercise = exerciseOverride ?? selectedExercise;
      try {
        const uid = await getOrCreateUserId();
        if (!silent) setLoadError(false);
        const [histRes, metricsRes] = await Promise.all([
          sessionsService.getUserHistory(uid, targetExercise),
          sessionsService.getUserMetrics(uid, targetDays, targetExercise),
        ]);
        setHistory(histRes);
        setMetrics(metricsRes);
        setLoadError(false);
      } catch (err) {
        console.error('Failed to load dashboard:', err);
        if (!silent) setLoadError(true);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [rangeDays, selectedExercise]
  );

  useEffect(() => {
    void Promise.resolve().then(() => loadDashboard());
  }, [loadDashboard]);

  useFocusEffect(
    useCallback(() => {
      loadDashboard(true);
    }, [loadDashboard])
  );

  const onRefresh = () => {
    setRefreshing(true);
    loadDashboard();
  };

  const handleRangeChange = async (option: (typeof RANGE_OPTIONS)[number]) => {
    if (option.key === selectedRange) return;
    setSelectedRange(option.key);
    setMetricsLoading(true);
    try {
      const uid = await getOrCreateUserId();
      const metricsRes = await sessionsService.getUserMetrics(uid, option.days, selectedExercise);
      setMetrics(metricsRes);
    } catch (err) {
      console.error('Failed to load range metrics:', err);
    } finally {
      setMetricsLoading(false);
    }
  };

  const selectedExerciseLabel =
    EXERCISE_FILTER_OPTIONS.find((opt) => opt.key === selectedExercise)?.label ?? 'All Exercises';

  const handleExerciseFilterChange = async (filterKey: ExerciseFilter) => {
    setExercisePickerVisible(false);
    if (filterKey === selectedExercise) return;
    setSelectedExercise(filterKey);
    setMetricsLoading(true);
    try {
      const uid = await getOrCreateUserId();
      const [histRes, metricsRes] = await Promise.all([
        sessionsService.getUserHistory(uid, filterKey),
        sessionsService.getUserMetrics(uid, rangeDays, filterKey),
      ]);
      setHistory(histRes);
      setMetrics(metricsRes);
    } catch (err) {
      console.error('Failed to filter dashboard:', err);
    } finally {
      setMetricsLoading(false);
    }
  };

  const totalSpeakingSeconds = useMemo(() => {
    if (!history?.recent_sessions) return 0;
    return history.recent_sessions.reduce((acc, s) => acc + (s.duration_seconds || 0), 0);
  }, [history]);

  const avgFillers = useMemo(() => {
    if (!history?.recent_sessions || history.recent_sessions.length === 0) return 0;
    const evaluated = history.recent_sessions.filter((s) => s.evaluation);
    if (evaluated.length === 0) return 0;
    const total = evaluated.reduce(
      (acc, s) => acc + (s.evaluation?.filler_words_count || 0),
      0
    );
    return Math.round((total / evaluated.length) * 10) / 10;
  }, [history]);

  const practiceMinutesSeries = useMemo(
    () => (metrics?.practice_minutes || []).map((p) => ({ date: p.date, value: p.minutes })),
    [metrics]
  );
  const wpmSeries = useMemo(
    () => (metrics?.trends || []).map((t) => ({ date: t.date, value: t.words_per_minute })),
    [metrics]
  );
  const overallScoreSeries = useMemo(
    () => (metrics?.trends || []).map((t) => ({ date: t.date, value: t.overall_score })),
    [metrics]
  );
  const clarityScoreSeries = useMemo(
    () => (metrics?.trends || []).map((t) => ({ date: t.date, value: t.clarity_score })),
    [metrics]
  );
  const fillerWordsSeries = useMemo(
    () => (metrics?.trends || []).map((t) => ({ date: t.date, value: t.filler_words })),
    [metrics]
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={Colors.dark.text}
          />
        }
      >
        {/* Dashboard Top Header */}
        <View style={styles.header}>
          <View style={styles.headerLeftGroup}>
            <SidebarMenuButton />
            <View style={styles.headerLeft}>
              <Text style={styles.headerTitle}>Dashboard</Text>
              <Text style={styles.headerSubtitle} numberOfLines={1}>
                Speech progression & dimension trends
              </Text>
            </View>
          </View>
          {history && history.streak_days > 0 && (
            <View style={styles.streakBadge}>
              <Flame size={14} color={Colors.dark.warning} />
              <Text style={styles.streakBadgeText}>{history.streak_days}d streak</Text>
            </View>
          )}
        </View>

        {/* Exercise Type Selector */}
        <TouchableOpacity
          activeOpacity={0.78}
          onPress={() => setExercisePickerVisible(true)}
          style={styles.exerciseSelector}
          accessibilityRole="button"
          accessibilityLabel={`Filter by exercise type: ${selectedExerciseLabel}`}
        >
          <View style={styles.exerciseSelectorLeft}>
            <Text style={styles.exerciseSelectorCaption}>Exercise</Text>
            <Text style={styles.exerciseSelectorValue} numberOfLines={1}>
              {selectedExerciseLabel}
            </Text>
          </View>
          <ChevronDown size={18} color={Colors.dark.textSecondary} />
        </TouchableOpacity>

        {loading && !refreshing ? (
          <View style={styles.loaderContainer}>
            <ActivityIndicator size="large" color={Colors.dark.accent} />
            <Text style={styles.loaderText}>Loading dashboard...</Text>
          </View>
        ) : loadError && !history ? (
          <View style={styles.emptyStateCard}>
            <Text style={styles.emptyStateTitle}>Could not load dashboard</Text>
            <Text style={styles.emptyStateDesc}>
              Check your connection and try again.
            </Text>
            <TouchableOpacity
              style={styles.emptyStateButton}
              activeOpacity={0.8}
              onPress={() => {
                setLoading(true);
                loadDashboard();
              }}
            >
              <RefreshCw size={16} color={Colors.dark.primaryInverse} />
              <Text style={styles.emptyStateButtonText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : history ? (
          history.total_sessions === 0 ? (
            <View style={styles.emptyStateCard}>
              <View style={styles.emptyIconCircle}>
                <LayoutDashboard size={26} color={Colors.dark.accent} />
              </View>
              <Text style={styles.emptyStateTitle}>No Practice Sessions Yet</Text>
              <Text style={styles.emptyStateDesc}>
                Complete your first 60-second speech challenge to baseline your fluency, filler habits, and articulation score.
              </Text>
              <TouchableOpacity
                style={styles.emptyStateButton}
                activeOpacity={0.8}
                onPress={() => router.push('/(tabs)')}
              >
                <Mic size={18} color={Colors.dark.primaryInverse} />
                <Text style={styles.emptyStateButtonText}>Start First Exercise</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              {/* Summary Stat Cards */}
              <View style={styles.vitalsRow}>
                <View style={[styles.vitalCard, styles.vitalCardSessions]}>
                  <View style={[styles.vitalAccentBar, { backgroundColor: Colors.dark.accent }]} />
                  <Text style={[styles.vitalValue, { color: Colors.dark.accent }]}>
                    {history.total_sessions}
                  </Text>
                  <Text style={styles.vitalLabel}>Sessions</Text>
                </View>
                <View style={[styles.vitalCard, styles.vitalCardFillers]}>
                  <View style={[styles.vitalAccentBar, { backgroundColor: '#f97316' }]} />
                  <Text style={[styles.vitalValue, { color: '#f97316' }]}>{avgFillers}</Text>
                  <Text style={styles.vitalLabel}>Avg Fillers</Text>
                </View>
                <View style={[styles.vitalCard, styles.vitalCardTime]}>
                  <View style={[styles.vitalAccentBar, { backgroundColor: Colors.dark.success }]} />
                  <Text style={[styles.vitalValue, { color: Colors.dark.success }]}>
                    {formatDuration(totalSpeakingSeconds)}
                  </Text>
                  <Text style={styles.vitalLabel}>Spoken Time</Text>
                </View>
              </View>

              {/* Coaching Focus & Patterns */}
              {history.persistent_weaknesses.length > 0 && (
                <View style={styles.coachingCard}>
                  <View style={styles.coachingHeader}>
                    <Target size={18} color={Colors.dark.accent} />
                    <View style={styles.coachingTitleGroup}>
                      <Text style={styles.coachingTitle}>Diagnostic Focus</Text>
                      <Text style={styles.coachingSub}>Recurring patterns across your sessions</Text>
                    </View>
                  </View>

                  <View style={styles.coachingList}>
                    {history.persistent_weaknesses.map((item, idx) => (
                      <View key={idx} style={styles.coachingItem}>
                        <View style={styles.coachingDot} />
                        <Text style={styles.coachingItemText}>{item}</Text>
                      </View>
                    ))}
                  </View>

                  <TouchableOpacity
                    style={styles.coachingActionButton}
                    activeOpacity={0.8}
                    onPress={() => router.push('/(tabs)')}
                  >
                    <Text style={styles.coachingActionText}>Practice an Exercise</Text>
                    <ArrowRight size={16} color={Colors.dark.accent} />
                  </TouchableOpacity>
                </View>
              )}

              {/* Charts Section */}
              <View style={styles.sectionContainer}>
                <View style={styles.trendsHeader}>
                  <Text style={styles.sectionTitle}>Performance Trends</Text>
                  <View style={styles.rangePill}>
                    {RANGE_OPTIONS.map((option) => {
                      const active = selectedRange === option.key;
                      return (
                        <TouchableOpacity
                          key={option.key}
                          activeOpacity={0.8}
                          onPress={() => handleRangeChange(option)}
                          hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
                          style={[
                            styles.rangeButton,
                            active && styles.rangeButtonActive,
                          ]}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          accessibilityLabel={`Show ${option.label} trends`}
                        >
                          <Text
                            style={[
                              styles.rangeButtonText,
                              active && styles.rangeButtonTextActive,
                            ]}
                          >
                            {option.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                <View style={[styles.chartsStack, metricsLoading && styles.chartsLoading]}>
                  <MetricChartCard
                    title="Overall Score"
                    icon={<Star size={16} color={Colors.dark.warning} />}
                    variant="line"
                    color={Colors.dark.warning}
                    data={overallScoreSeries}
                    fixedMax={100}
                    formatValue={(v) => `${Math.round(v)} / 100`}
                    emptyMessage="No evaluated sessions in this range."
                  />
                  <MetricChartCard
                    title="Practice Minutes"
                    variant="bar"
                    color={Colors.dark.accent}
                    data={practiceMinutesSeries}
                    ySuffix="m"
                    formatValue={(v) => `${v}m`}
                    emptyMessage="No practice minutes logged in this range."
                  />
                  <MetricChartCard
                    title="Words Per Minute"
                    variant="line"
                    color={Colors.dark.accent}
                    data={wpmSeries}
                    formatValue={(v) => `${Math.round(v)} WPM`}
                    emptyMessage="No speaking pace evaluations in this range."
                  />
                  <MetricChartCard
                    title="Clarity Score"
                    icon={<Gauge size={16} color={Colors.dark.success} />}
                    variant="line"
                    color={Colors.dark.success}
                    data={clarityScoreSeries}
                    fixedMax={100}
                    formatValue={(v) => `${Math.round(v)} / 100`}
                    emptyMessage="No clarity evaluations in this range."
                  />
                  <MetricChartCard
                    title="Filler Words"
                    icon={<AlertCircle size={16} color="#f97316" />}
                    variant="line"
                    color="#f97316"
                    data={fillerWordsSeries}
                    formatValue={(v) => `${v} ${v === 1 ? 'filler' : 'fillers'}`}
                    emptyMessage="No filler word data in this range."
                  />
                </View>
              </View>

              {/* 7-Dimension Progression Breakdown */}
              <View style={styles.sectionContainer}>
                {history.dimension_progression.length === 0 ? (
                  <View style={styles.dimensionEmptyCard}>
                    <Text style={styles.dimensionEmptyText}>
                      Complete 2+ sessions to track dimension progression.
                    </Text>
                  </View>
                ) : (
                  <DimensionRadarCard dimensions={history.dimension_progression} />
                )}
              </View>
            </>
          )
        ) : null}
      </ScrollView>

      {/* Exercise Type Selector Modal */}
      <Modal
        visible={exercisePickerVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setExercisePickerVisible(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setExercisePickerVisible(false)}
        >
          <Pressable style={styles.modalSheet} onPress={() => {}}>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <View style={styles.modalHeaderText}>
                <Text style={styles.modalTitle}>Filter by Exercise</Text>
                <Text style={styles.modalSub}>Choose which practice mode to inspect</Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => setExercisePickerVisible(false)}
                accessibilityRole="button"
                accessibilityLabel="Close exercise filter"
              >
                <X size={18} color={Colors.dark.text} />
              </TouchableOpacity>
            </View>
            <View style={styles.selectorOptionsList}>
              {EXERCISE_FILTER_OPTIONS.map((opt, idx) => {
                const active = selectedExercise === opt.key;
                return (
                  <TouchableOpacity
                    key={opt.key}
                    style={[
                      styles.selectorOptionRow,
                      idx !== EXERCISE_FILTER_OPTIONS.length - 1 && styles.selectorOptionDivider,
                      active && styles.selectorOptionActive,
                    ]}
                    activeOpacity={0.75}
                    onPress={() => handleExerciseFilterChange(opt.key)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                  >
                    <View style={styles.selectorOptionTextCol}>
                      <Text
                        style={[
                          styles.selectorOptionLabel,
                          active && styles.selectorOptionLabelActive,
                        ]}
                      >
                        {opt.label}
                      </Text>
                      <Text style={styles.selectorOptionDesc} numberOfLines={2}>
                        {opt.description}
                      </Text>
                    </View>
                    {active && <Check size={18} color={Colors.dark.accent} />}
                  </TouchableOpacity>
                );
              })}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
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
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.five,
    paddingTop: Spacing.two,
    gap: Spacing.two,
  },
  headerLeftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    flex: 1,
  },
  headerLeft: {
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
  streakBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.dark.surface,
    paddingHorizontal: Spacing.three,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  streakBadgeText: {
    ...Typography.bodySmall,
    color: Colors.dark.warning,
    fontFamily: Fonts.sansBold,
    fontVariant: ['tabular-nums'],
  },
  exerciseSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: MinTouchTarget,
    backgroundColor: Colors.dark.surface,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    borderRadius: 12,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two + 2,
    marginBottom: Spacing.four,
    gap: Spacing.three,
  },
  exerciseSelectorLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    flex: 1,
  },
  exerciseSelectorCaption: {
    ...Typography.bodySmall,
    color: Colors.dark.textMuted,
    fontFamily: Fonts.sansSemiBold,
  },
  exerciseSelectorValue: {
    ...Typography.labelLarge,
    color: Colors.dark.text,
    flex: 1,
  },
  loaderContainer: {
    paddingVertical: Spacing.nine,
    alignItems: 'center',
  },
  loaderText: {
    ...Typography.bodyMedium,
    color: Colors.dark.textSecondary,
    marginTop: Spacing.three,
    textAlign: 'center',
  },

  /* Empty & Error States */
  emptyStateCard: {
    backgroundColor: Colors.dark.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    padding: Spacing.six,
    alignItems: 'center',
    marginTop: Spacing.four,
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.dark.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.four,
  },
  emptyStateTitle: {
    ...Typography.titleSmall,
    color: Colors.dark.text,
    marginBottom: Spacing.two,
  },
  emptyStateDesc: {
    ...Typography.bodyMedium,
    color: Colors.dark.textSecondary,
    textAlign: 'center',
    marginBottom: Spacing.six,
  },
  emptyStateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    backgroundColor: Colors.dark.primary,
    paddingHorizontal: Spacing.five,
    height: MinTouchTarget,
    borderRadius: 12,
  },
  emptyStateButtonText: {
    ...Typography.labelLarge,
    color: Colors.dark.primaryInverse,
    fontFamily: Fonts.sansBold,
  },

  /* Stat Cards + Charts */
  trendsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.two,
    marginBottom: Spacing.three,
  },
  rangePill: {
    flexDirection: 'row',
    backgroundColor: Colors.dark.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    padding: 3,
    gap: 2,
  },
  rangeButton: {
    minWidth: 40,
    minHeight: 34,
    paddingHorizontal: Spacing.three,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rangeButtonActive: {
    backgroundColor: Colors.dark.surfaceElevated,
  },
  rangeButtonText: {
    ...Typography.bodySmall,
    fontFamily: Fonts.sansSemiBold,
    color: Colors.dark.textSecondary,
  },
  rangeButtonTextActive: {
    color: Colors.dark.text,
  },
  chartsStack: {
    gap: Spacing.three,
  },
  chartsLoading: {
    opacity: 0.65,
  },
  vitalsRow: {
    flexDirection: 'row',
    gap: Spacing.two,
    marginBottom: Spacing.four,
  },
  vitalCard: {
    flex: 1,
    backgroundColor: Colors.dark.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    paddingTop: 0,
    paddingBottom: Spacing.three,
    paddingHorizontal: Spacing.two,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    overflow: 'hidden',
  },
  vitalCardSessions: {
    borderColor: `${Colors.dark.accent}44`,
  },
  vitalCardFillers: {
    borderColor: 'rgba(249,115,22,0.3)',
  },
  vitalCardTime: {
    borderColor: `${Colors.dark.success}44`,
  },
  vitalAccentBar: {
    width: '100%',
    height: 3,
    borderRadius: 0,
    marginBottom: Spacing.two + 2,
  },
  vitalValue: {
    fontFamily: Fonts.sansBold,
    fontSize: 20,
    lineHeight: 26,
    fontVariant: ['tabular-nums'],
  },
  vitalLabel: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
    textAlign: 'center',
  },

  /* Coaching Focus Card */
  coachingCard: {
    backgroundColor: Colors.dark.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    padding: Spacing.five,
    marginBottom: Spacing.five,
  },
  coachingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    marginBottom: Spacing.three,
  },
  coachingTitleGroup: {
    flex: 1,
  },
  coachingTitle: {
    ...Typography.titleSmall,
    color: Colors.dark.text,
  },
  coachingSub: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
    marginTop: 1,
  },
  coachingList: {
    gap: Spacing.two,
    marginBottom: Spacing.four,
  },
  coachingItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
  },
  coachingDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: Colors.dark.accent,
    marginTop: 8,
  },
  coachingItemText: {
    ...Typography.bodyMedium,
    color: Colors.dark.textSecondary,
    flex: 1,
  },
  coachingActionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.dark.surfaceElevated,
    borderRadius: 12,
    paddingHorizontal: Spacing.four,
    height: MinTouchTarget,
    borderWidth: 1,
    borderColor: Colors.dark.borderLight,
  },
  coachingActionText: {
    ...Typography.labelLarge,
    color: Colors.dark.accent,
  },

  /* Sections General */
  sectionContainer: {
    marginBottom: Spacing.five,
  },
  sectionTitle: {
    ...Typography.titleMedium,
    color: Colors.dark.text,
  },

  /* Dimension Breakdown */
  dimensionEmptyCard: {
    backgroundColor: Colors.dark.surface,
    padding: Spacing.five,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    alignItems: 'center',
  },
  dimensionEmptyText: {
    ...Typography.bodyMedium,
    color: Colors.dark.textSecondary,
    textAlign: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.72)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: Colors.dark.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: Colors.dark.border,
    paddingBottom: Spacing.six,
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.dark.surfaceHighlight,
    alignSelf: 'center',
    marginTop: Spacing.three,
    marginBottom: Spacing.two,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.five,
    paddingVertical: Spacing.three,
    borderBottomWidth: 1,
    borderBottomColor: Colors.dark.border,
  },
  modalHeaderText: {
    flex: 1,
    gap: 2,
  },
  modalTitle: {
    ...Typography.titleMedium,
    color: Colors.dark.text,
  },
  modalSub: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
  },
  modalCloseBtn: {
    width: MinTouchTarget,
    height: MinTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectorOptionsList: {
    paddingHorizontal: Spacing.five,
    paddingTop: Spacing.two,
  },
  selectorOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: MinTouchTarget + 12,
    paddingVertical: Spacing.three,
    gap: Spacing.three,
  },
  selectorOptionDivider: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.dark.border,
  },
  selectorOptionActive: {
    opacity: 1,
  },
  selectorOptionTextCol: {
    flex: 1,
    gap: 2,
  },
  selectorOptionLabel: {
    ...Typography.titleSmall,
    color: Colors.dark.text,
  },
  selectorOptionLabelActive: {
    color: Colors.dark.accent,
  },
  selectorOptionDesc: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
  },
});
