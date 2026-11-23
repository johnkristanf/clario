import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import {
  LayoutDashboard,
  Flame,
  Mic,
  Sparkles,
  Clock,
  Target,
  ChevronRight,
  ArrowUpRight,
  ArrowDownRight,
  AlertCircle,
  ArrowRight,
} from 'lucide-react-native';
import {
  Colors,
  Spacing,
  Typography,
  MinTouchTarget,
  MaxContentWidth,
  BottomTabInset,
} from '@/constants/theme';
import { sessionsService } from '@/services/api';
import { UserHistory, PracticeSession } from '@/types';
import { getOrCreateUserId } from '@/services/supabase';

function getScoreColor(score: number): string {
  if (score >= 80) return Colors.dark.success;
  if (score >= 65) return Colors.dark.accent;
  if (score >= 50) return Colors.dark.warning;
  return Colors.dark.danger;
}

function getRankTier(score: number): { label: string; color: string } {
  if (score >= 85) return { label: 'Mastery', color: Colors.dark.success };
  if (score >= 75) return { label: 'Proficient', color: Colors.dark.accent };
  if (score >= 60) return { label: 'Developing', color: Colors.dark.warning };
  if (score > 0) return { label: 'Foundational', color: Colors.dark.danger };
  return { label: 'Unranked', color: Colors.dark.textMuted };
}

function formatDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return '0s';
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const mins = Math.floor(seconds / 60);
  const remainingSecs = Math.round(seconds % 60);
  return remainingSecs > 0 ? `${mins}m ${remainingSecs}s` : `${mins}m`;
}

export default function HistoryScreen() {
  const [history, setHistory] = useState<UserHistory | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadHistory = useCallback(async () => {
    try {
      const uid = await getOrCreateUserId();
      const res = await sessionsService.getUserHistory(uid);
      setHistory(res);
    } catch (err) {
      console.error('Failed to load history:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const onRefresh = () => {
    setRefreshing(true);
    loadHistory();
  };

  const overallScore = useMemo(() => {
    if (!history) return 0;
    if (history.dimension_progression.length > 0) {
      const sum = history.dimension_progression.reduce(
        (acc, d) => acc + d.current_average,
        0
      );
      return Math.round(sum / history.dimension_progression.length);
    }
    if (history.recent_sessions.length > 0) {
      const evaluated = history.recent_sessions.filter((s) => s.evaluation?.overall_score);
      if (evaluated.length > 0) {
        const sum = evaluated.reduce(
          (acc, s) => acc + (s.evaluation?.overall_score || 0),
          0
        );
        return Math.round(sum / evaluated.length);
      }
    }
    return 0;
  }, [history]);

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

  const rankTier = getRankTier(overallScore);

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
          <View style={styles.headerLeft}>
            <Text style={styles.headerTitle}>Dashboard</Text>
            <Text style={styles.headerSubtitle}>Articulation intelligence & speech progression</Text>
          </View>
          {history && history.streak_days > 0 && (
            <View style={styles.streakBadge}>
              <Flame size={15} color="#f59e0b" />
              <Text style={styles.streakBadgeText}>{history.streak_days}d streak</Text>
            </View>
          )}
        </View>

        {loading && !refreshing ? (
          <View style={styles.loaderContainer}>
            <ActivityIndicator size="large" color={Colors.dark.accent} />
            <Text style={styles.loaderText}>Synthesizing speech history & acoustic benchmarks...</Text>
          </View>
        ) : history ? (
          history.total_sessions === 0 ? (
            /* Empty State for brand new users */
            <View style={styles.emptyStateCard}>
              <View style={styles.emptyIconCircle}>
                <LayoutDashboard size={28} color={Colors.dark.accent} />
              </View>
              <Text style={styles.emptyStateTitle}>No Practice Sessions Yet</Text>
              <Text style={styles.emptyStateDesc}>
                Complete your first 60-second speech challenge to baseline your fluency, filler word habits, and articulation growth.
              </Text>
              <TouchableOpacity
                style={styles.emptyStateButton}
                activeOpacity={0.8}
                onPress={() => router.push('/(tabs)')}
              >
                <Mic size={18} color={Colors.dark.primaryInverse} />
                <Text style={styles.emptyStateButtonText}>Start First Challenge</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              {/* SECTION 1: Overall Articulation Hero KPI Card */}
              <View style={styles.heroCard}>
                <View style={styles.heroTopRow}>
                  <View>
                    <Text style={styles.heroLabel}>ARTICULATION INDEX</Text>
                    <View style={styles.heroScoreRow}>
                      <Text style={styles.heroScoreText}>{overallScore}</Text>
                      <Text style={styles.heroScoreMax}>/100</Text>
                    </View>
                  </View>

                  <View style={styles.heroTierContainer}>
                    <View
                      style={[
                        styles.heroTierBadge,
                        { borderColor: rankTier.color, backgroundColor: `${rankTier.color}15` },
                      ]}
                    >
                      <Text style={[styles.heroTierText, { color: rankTier.color }]}>
                        {rankTier.label}
                      </Text>
                    </View>
                    <Text style={styles.heroTierSub}>Rolling composite</Text>
                  </View>
                </View>

                {/* Vitals Divider */}
                <View style={styles.heroDivider} />

                {/* Vitals Row */}
                <View style={styles.vitalsGrid}>
                  <View style={styles.vitalItem}>
                    <View style={styles.vitalIconWrap}>
                      <Target size={14} color={Colors.dark.accent} />
                    </View>
                    <Text style={styles.vitalValue}>{history.total_sessions}</Text>
                    <Text style={styles.vitalLabel}>Sessions</Text>
                  </View>

                  <View style={styles.vitalItem}>
                    <View style={styles.vitalIconWrap}>
                      <AlertCircle size={14} color={Colors.dark.warning} />
                    </View>
                    <Text style={styles.vitalValue}>{avgFillers}</Text>
                    <Text style={styles.vitalLabel}>Avg Fillers</Text>
                  </View>

                  <View style={styles.vitalItem}>
                    <View style={styles.vitalIconWrap}>
                      <Clock size={14} color={Colors.dark.success} />
                    </View>
                    <Text style={styles.vitalValue}>{formatDuration(totalSpeakingSeconds)}</Text>
                    <Text style={styles.vitalLabel}>Spoken Time</Text>
                  </View>
                </View>
              </View>

              {/* SECTION 2: Coaching Focus & Patterns */}
              {history.persistent_weaknesses.length > 0 && (
                <View style={styles.coachingCard}>
                  <View style={styles.coachingHeader}>
                    <View style={styles.coachingIconCircle}>
                      <Sparkles size={16} color={Colors.dark.accent} />
                    </View>
                    <View style={styles.coachingTitleGroup}>
                      <Text style={styles.coachingTitle}>Diagnostic Focus</Text>
                      <Text style={styles.coachingSub}>AI identified patterns from acoustic and structural analysis</Text>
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
                    <Text style={styles.coachingActionText}>Practice Targeted Challenge</Text>
                    <ArrowRight size={15} color={Colors.dark.accent} />
                  </TouchableOpacity>
                </View>
              )}

              {/* SECTION 3: 7-Dimension Progression Breakdown */}
              <View style={styles.sectionContainer}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>Dimension Breakdown</Text>
                  <Text style={styles.sectionBadge}>
                    {history.dimension_progression.length} Pillars
                  </Text>
                </View>
                <Text style={styles.sectionSub}>
                  Initial baseline compared to rolling practice performance
                </Text>

                {history.dimension_progression.length === 0 ? (
                  <View style={styles.dimensionEmptyCard}>
                    <Text style={styles.dimensionEmptyText}>
                      Complete 2+ sessions to plot longitudinal growth trajectories.
                    </Text>
                  </View>
                ) : (
                  <View style={styles.dimensionCard}>
                    {history.dimension_progression.map((dim, idx) => {
                      const isPositive = dim.change > 0;
                      const isNegative = dim.change < 0;
                      const barScore = Math.min(Math.max(dim.current_average, 0), 100);
                      const barColor = getScoreColor(dim.current_average);

                      return (
                        <View
                          key={dim.dimension}
                          style={[
                            styles.dimensionRow,
                            idx !== history.dimension_progression.length - 1 &&
                              styles.dimensionRowBorder,
                          ]}
                        >
                          <View style={styles.dimensionMetaRow}>
                            <Text style={styles.dimensionName}>{dim.dimension}</Text>

                            <View style={styles.dimensionScoreGroup}>
                              <Text style={styles.dimensionCurrentValue}>
                                {dim.current_average}%
                              </Text>

                              <View
                                style={[
                                  styles.deltaBadge,
                                  isPositive && styles.deltaBadgePositive,
                                  isNegative && styles.deltaBadgeNegative,
                                ]}
                              >
                                {isPositive ? (
                                  <ArrowUpRight size={12} color={Colors.dark.success} />
                                ) : isNegative ? (
                                  <ArrowDownRight size={12} color={Colors.dark.danger} />
                                ) : null}
                                <Text
                                  style={[
                                    styles.deltaText,
                                    isPositive && styles.deltaTextPositive,
                                    isNegative && styles.deltaTextNegative,
                                  ]}
                                >
                                  {isPositive ? `+${dim.change}%` : `${dim.change}%`}
                                </Text>
                              </View>
                            </View>
                          </View>

                          {/* Progress Track */}
                          <View style={styles.progressTrack}>
                            <View
                              style={[
                                styles.progressFill,
                                {
                                  width: `${barScore}%`,
                                  backgroundColor: barColor,
                                },
                              ]}
                            />
                          </View>

                          <View style={styles.dimensionFooterRow}>
                            <Text style={styles.dimensionBaselineText}>
                              Baseline: {dim.initial_average}%
                            </Text>
                            <Text style={styles.dimensionStatusText}>
                              {dim.current_average >= 80
                                ? 'Mastered'
                                : dim.current_average >= 65
                                ? 'Developing'
                                : 'Needs Focus'}
                            </Text>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>

              {/* SECTION 4: Recent Sessions & Replay */}
              <View style={styles.sectionContainer}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>Recent Sessions</Text>
                  <Text style={styles.sectionBadge}>
                    {history.recent_sessions.length} Recorded
                  </Text>
                </View>
                <Text style={styles.sectionSub}>
                  Detailed evaluations, filler breakdowns and playback
                </Text>

                {history.recent_sessions.length === 0 ? (
                  <View style={styles.emptySessionsCard}>
                    <Text style={styles.emptySessionsText}>No completed recordings found.</Text>
                  </View>
                ) : (
                  <View style={styles.sessionsList}>
                    {history.recent_sessions.map((sess) => {
                      const score = sess.evaluation?.overall_score || 0;
                      const dateFormatted = new Date(sess.created_at).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                      });
                      const categoryLabel = (sess.topic?.category || 'Practice').toUpperCase();

                      return (
                        <TouchableOpacity
                          key={sess.id}
                          style={styles.sessionCard}
                          activeOpacity={0.7}
                          onPress={() =>
                            router.push({
                              pathname: '/evaluation/[sessionId]',
                              params: { sessionId: sess.id },
                            })
                          }
                        >
                          <View style={styles.sessionLeft}>
                            <View style={styles.sessionTagRow}>
                              <Text style={styles.sessionCategoryTag}>{categoryLabel}</Text>
                              <Text style={styles.sessionDateTag}>• {dateFormatted}</Text>
                            </View>

                            <Text style={styles.sessionTitle} numberOfLines={1}>
                              {sess.topic?.title || 'Daily Articulation Session'}
                            </Text>

                            <View style={styles.sessionDetailsRow}>
                              <Text style={styles.sessionDetailText}>
                                {sess.duration_seconds.toFixed(0)}s audio
                              </Text>
                              <Text style={styles.sessionDetailBullet}>•</Text>
                              <Text style={styles.sessionDetailText}>
                                {sess.evaluation?.filler_words_count || 0} fillers
                              </Text>
                            </View>
                          </View>

                          <View style={styles.sessionRight}>
                            {score > 0 && (
                              <View
                                style={[
                                  styles.sessionScoreBadge,
                                  {
                                    borderColor: getScoreColor(score),
                                  },
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.sessionScoreText,
                                    { color: getScoreColor(score) },
                                  ]}
                                >
                                  {score}
                                </Text>
                              </View>
                            )}
                            <ChevronRight size={18} color={Colors.dark.textSecondary} />
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}
              </View>
            </>
          )
        ) : null}
      </ScrollView>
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
    paddingBottom: BottomTabInset + Spacing.eight,
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    width: '100%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: Spacing.five,
    paddingTop: Spacing.two,
  },
  headerLeft: {
    flex: 1,
    paddingRight: Spacing.three,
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
    gap: 4,
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    paddingHorizontal: Spacing.three,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
  },
  streakBadgeText: {
    ...Typography.labelSmall,
    color: '#f59e0b',
    fontWeight: '700',
    fontSize: 11,
  },
  loaderContainer: {
    paddingVertical: Spacing.nine,
    alignItems: 'center',
  },
  loaderText: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
    marginTop: Spacing.three,
    textAlign: 'center',
  },

  /* Empty State */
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
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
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
    lineHeight: 20,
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
    fontWeight: '700',
  },

  /* Hero Card */
  heroCard: {
    backgroundColor: Colors.dark.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    padding: Spacing.five,
    marginBottom: Spacing.four,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  heroLabel: {
    ...Typography.labelSmall,
    color: Colors.dark.textMuted,
    letterSpacing: 0.8,
  },
  heroScoreRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginTop: 2,
  },
  heroScoreText: {
    ...Typography.display,
    fontSize: 40,
    lineHeight: 46,
    color: Colors.dark.text,
    fontVariant: ['tabular-nums'],
  },
  heroScoreMax: {
    ...Typography.bodyMedium,
    color: Colors.dark.textMuted,
    marginLeft: 4,
  },
  heroTierContainer: {
    alignItems: 'flex-end',
  },
  heroTierBadge: {
    paddingHorizontal: Spacing.three,
    paddingVertical: 5,
    borderRadius: 16,
    borderWidth: 1,
  },
  heroTierText: {
    ...Typography.labelSmall,
    fontWeight: '700',
    fontSize: 11,
  },
  heroTierSub: {
    ...Typography.bodySmall,
    color: Colors.dark.textMuted,
    fontSize: 11,
    marginTop: 4,
  },
  heroDivider: {
    height: 1,
    backgroundColor: Colors.dark.border,
    marginVertical: Spacing.four,
  },
  vitalsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  vitalItem: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  vitalIconWrap: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: Colors.dark.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  vitalValue: {
    ...Typography.titleSmall,
    color: Colors.dark.text,
    fontVariant: ['tabular-nums'],
  },
  vitalLabel: {
    ...Typography.labelSmall,
    color: Colors.dark.textMuted,
    fontSize: 10,
  },

  /* Coaching Focus Card */
  coachingCard: {
    backgroundColor: 'rgba(56, 189, 248, 0.05)',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.2)',
    padding: Spacing.four + 2,
    marginBottom: Spacing.five,
  },
  coachingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    marginBottom: Spacing.three,
  },
  coachingIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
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
    fontSize: 11,
    marginTop: 1,
  },
  coachingList: {
    gap: Spacing.two,
    marginBottom: Spacing.four,
  },
  coachingItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  coachingDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: Colors.dark.accent,
    marginTop: 7,
  },
  coachingItemText: {
    ...Typography.bodyMedium,
    color: Colors.dark.textSecondary,
    flex: 1,
    lineHeight: 20,
  },
  coachingActionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(56, 189, 248, 0.1)',
    borderRadius: 12,
    paddingHorizontal: Spacing.four,
    height: MinTouchTarget,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.25)',
  },
  coachingActionText: {
    ...Typography.labelLarge,
    color: Colors.dark.accent,
    fontWeight: '600',
  },

  /* Sections General */
  sectionContainer: {
    marginBottom: Spacing.five,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    ...Typography.titleSmall,
    color: Colors.dark.text,
  },
  sectionBadge: {
    ...Typography.labelSmall,
    color: Colors.dark.textMuted,
    fontSize: 11,
  },
  sectionSub: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
    marginTop: 2,
    marginBottom: Spacing.three,
  },

  /* Dimension Breakdown */
  dimensionCard: {
    backgroundColor: Colors.dark.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
  },
  dimensionEmptyCard: {
    backgroundColor: Colors.dark.surface,
    padding: Spacing.five,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    alignItems: 'center',
  },
  dimensionEmptyText: {
    ...Typography.bodySmall,
    color: Colors.dark.textMuted,
    textAlign: 'center',
  },
  dimensionRow: {
    paddingVertical: Spacing.three + 2,
  },
  dimensionRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.dark.border,
  },
  dimensionMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  dimensionName: {
    ...Typography.bodyMedium,
    fontWeight: '600',
    color: Colors.dark.text,
  },
  dimensionScoreGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  dimensionCurrentValue: {
    ...Typography.bodyMedium,
    fontWeight: '700',
    color: Colors.dark.text,
    fontVariant: ['tabular-nums'],
  },
  deltaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: 'rgba(148, 163, 184, 0.1)',
  },
  deltaBadgePositive: {
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
  },
  deltaBadgeNegative: {
    backgroundColor: 'rgba(244, 63, 94, 0.12)',
  },
  deltaText: {
    ...Typography.labelSmall,
    fontSize: 10,
    fontWeight: '700',
    color: Colors.dark.textSecondary,
  },
  deltaTextPositive: {
    color: Colors.dark.success,
  },
  deltaTextNegative: {
    color: Colors.dark.danger,
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.dark.surfaceElevated,
    overflow: 'hidden',
    marginBottom: 6,
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
  dimensionFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dimensionBaselineText: {
    ...Typography.bodySmall,
    fontSize: 11,
    color: Colors.dark.textMuted,
  },
  dimensionStatusText: {
    ...Typography.labelSmall,
    fontSize: 10,
    color: Colors.dark.textMuted,
  },

  /* Recent Sessions */
  sessionsList: {
    gap: Spacing.three,
  },
  emptySessionsCard: {
    backgroundColor: Colors.dark.surface,
    padding: Spacing.five,
    borderRadius: 16,
    alignItems: 'center',
  },
  emptySessionsText: {
    ...Typography.bodySmall,
    color: Colors.dark.textMuted,
  },
  sessionCard: {
    backgroundColor: Colors.dark.surface,
    borderRadius: 16,
    padding: Spacing.four,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: MinTouchTarget,
  },
  sessionLeft: {
    flex: 1,
    paddingRight: Spacing.three,
  },
  sessionTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 3,
  },
  sessionCategoryTag: {
    ...Typography.labelSmall,
    color: Colors.dark.accent,
    fontSize: 9,
    fontWeight: '700',
  },
  sessionDateTag: {
    ...Typography.bodySmall,
    color: Colors.dark.textMuted,
    fontSize: 11,
  },
  sessionTitle: {
    ...Typography.titleSmall,
    color: Colors.dark.text,
    fontSize: 15,
    marginBottom: 4,
  },
  sessionDetailsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sessionDetailBullet: {
    color: Colors.dark.textMuted,
    fontSize: 10,
  },
  sessionDetailText: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
    fontSize: 12,
  },
  sessionRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  sessionScoreBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    backgroundColor: Colors.dark.surfaceElevated,
  },
  sessionScoreText: {
    ...Typography.bodySmall,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
