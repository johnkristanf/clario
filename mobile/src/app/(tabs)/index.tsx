import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import {
  Flame,
  ChevronRight,
  Mic,
  Sparkles,
  Users,
  BookOpen,
  Clock,
  Video,
} from 'lucide-react-native';
import {
  Colors,
  Fonts,
  Spacing,
  Typography,
  MinTouchTarget,
  MaxContentWidth,
} from '@/constants/theme';
import { EXERCISES, getExerciseMeta } from '@/constants/exercises';
import { SidebarMenuButton } from '@/components/AppSidebar';
import { sessionsService } from '@/services/api';
import {
  ExerciseTimingsMap,
  SelfVideoSettingsMap,
  getDefaultExerciseTimings,
  getDefaultSelfVideoSettings,
  getExerciseTimings,
  getSelfVideoSettings,
  supportsSelfVideo,
} from '@/services/exerciseSettings';
import { ExerciseType, UserHistory } from '@/types';
import { getOrCreateUserId } from '@/services/supabase';
import { formatCategory, formatDuration, getScoreColor } from '@/utils/format';

function renderExerciseIcon(id: ExerciseType, color: string) {
  switch (id) {
    case 'speech_enhancer':
      return <Sparkles size={20} color={color} />;
    case 'introduction_builder':
      return <Users size={20} color={color} />;
    case 'story_builder':
      return <BookOpen size={20} color={color} />;
    case 'timed_speaking':
    default:
      return <Mic size={20} color={color} />;
  }
}

export default function ExercisesHubScreen() {
  const [history, setHistory] = useState<UserHistory | null>(null);
  const [timings, setTimings] = useState<ExerciseTimingsMap>(() => getDefaultExerciseTimings());
  const [selfVideoSettings, setSelfVideoSettings] = useState<SelfVideoSettingsMap>(() =>
    getDefaultSelfVideoSettings()
  );
  const [refreshing, setRefreshing] = useState(false);
  const [userId, setUserId] = useState<string>('');

  const loadHistory = useCallback(async () => {
    try {
      const uid = await getOrCreateUserId();
      setUserId(uid);
      const [histRes, timingsRes, videoRes] = await Promise.all([
        sessionsService.getUserHistory(uid).catch(() => null),
        getExerciseTimings(),
        getSelfVideoSettings(),
      ]);
      if (histRes) setHistory(histRes);
      setTimings(timingsRes);
      setSelfVideoSettings(videoRes);
    } catch {
      // history optional for new/offline users
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadHistory());
  }, [loadHistory]);

  useFocusEffect(
    useCallback(() => {
      getExerciseTimings().then(setTimings).catch(() => {});
      getSelfVideoSettings().then(setSelfVideoSettings).catch(() => {});
      if (!userId) return;
      sessionsService.getUserHistory(userId).then(setHistory).catch(() => {});
    }, [userId])
  );

  const onRefresh = () => {
    setRefreshing(true);
    void loadHistory();
  };

  const recentSessions = history?.recent_sessions ?? [];

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.dark.text} />
        }
      >
        {/* App Bar */}
        <View style={styles.topBar}>
          <View style={styles.brandRow}>
            <SidebarMenuButton />
            <View style={styles.brandTextWrap}>
              <Text style={styles.brandName} numberOfLines={1}>Exercises</Text>
              <Text style={styles.brandSubtitle} numberOfLines={2}>
                Pick a speaking exercise to practice
              </Text>
            </View>
          </View>

          {history && history.streak_days > 0 && (
            <View style={styles.streakPill}>
              <Flame color={Colors.dark.warning} size={14} />
              <Text style={styles.streakCount}>{history.streak_days}d</Text>
            </View>
          )}
        </View>

        {/* Vertically Aligned Exercise Cards */}
        <View style={styles.exerciseStack}>
          {EXERCISES.map((ex) => (
            <TouchableOpacity
              key={ex.id}
              style={styles.exerciseCard}
              activeOpacity={0.78}
              onPress={() =>
                router.push({
                  pathname: '/exercise/[type]',
                  params: { type: ex.id },
                })
              }
              accessibilityRole="button"
              accessibilityLabel={`${ex.title}: ${ex.description}`}
            >
              <View style={styles.exerciseCardTop}>
                <View style={styles.exerciseIconSlot}>
                  {renderExerciseIcon(ex.id, ex.accentColor)}
                </View>
                <View style={styles.exerciseBody}>
                  <Text style={styles.exerciseTitle}>{ex.title}</Text>
                  <Text style={styles.exerciseDesc}>{ex.description}</Text>
                  <View style={styles.exerciseMetaRow}>
                    <Clock size={12} color={Colors.dark.textMuted} />
                    <Text style={styles.exerciseMetaText}>
                      {timings[ex.id].prepSeconds > 0
                        ? `${formatDuration(timings[ex.id].prepSeconds)} prep`
                        : 'No prep'}{' '}
                      · {formatDuration(timings[ex.id].speakingSeconds)} speak
                    </Text>
                    {supportsSelfVideo(ex.id) && selfVideoSettings[ex.id] && (
                      <View style={styles.videoBadge}>
                        <Video size={11} color={Colors.dark.accent} />
                        <Text style={styles.videoBadgeText}>Video on</Text>
                      </View>
                    )}
                  </View>
                </View>
                <ChevronRight size={18} color={Colors.dark.textSecondary} />
              </View>
            </TouchableOpacity>
          ))}
        </View>

        {/* Recent Exercises */}
        <View style={styles.recentSection}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recent Exercises</Text>
            {recentSessions.length > 0 && (
              <Text style={styles.sectionCount}>{recentSessions.length} completed</Text>
            )}
          </View>

          {recentSessions.length === 0 ? (
            <View style={styles.emptySessionsBox}>
              <Text style={styles.emptySessionsText}>
                No exercises yet. Select any exercise above to record your first session.
              </Text>
            </View>
          ) : (
            <View style={styles.sessionsGroup}>
              {recentSessions.map((sess, idx) => {
                const score = sess.evaluation?.overall_score || 0;
                const dateFormatted = new Date(sess.created_at).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                });
                const exMeta = getExerciseMeta(
                  sess.evaluation?.exercise_type ?? sess.topic?.exercise_type
                );
                const categoryLabel = formatCategory(sess.topic?.category || 'Practice');
                const statusDetail =
                  sess.status === 'processing'
                    ? 'Processing'
                    : sess.status === 'failed'
                    ? 'Failed'
                    : `${sess.evaluation?.filler_words_count ?? 0} fillers`;

                return (
                  <TouchableOpacity
                    key={sess.id}
                    style={[
                      styles.sessionRow,
                      idx !== recentSessions.length - 1 && styles.sessionRowDivider,
                    ]}
                    activeOpacity={0.7}
                    onPress={() =>
                      router.push({
                        pathname: '/evaluation/[sessionId]',
                        params: { sessionId: sess.id },
                      })
                    }
                    accessibilityRole="button"
                  >
                    <View style={styles.sessionLeft}>
                      <Text style={styles.sessionTitle} numberOfLines={1}>
                        {sess.topic?.title || exMeta.title}
                      </Text>
                      <Text style={styles.sessionMeta} numberOfLines={1}>
                        {exMeta.shortTitle} · {categoryLabel} · {dateFormatted} · {formatDuration(sess.duration_seconds)} · {statusDetail}
                      </Text>
                    </View>

                    <View style={styles.sessionRight}>
                      {score > 0 && (
                        <View
                          style={[
                            styles.sessionScoreBadge,
                            { borderColor: getScoreColor(score) },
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
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.eight,
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    width: '100%',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.five,
    gap: Spacing.two,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    flex: 1,
  },
  brandTextWrap: {
    flex: 1,
  },
  brandName: {
    ...Typography.titleMedium,
    fontFamily: Fonts.display,
    color: Colors.dark.text,
  },
  brandSubtitle: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
  },
  streakPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    backgroundColor: Colors.dark.surface,
    paddingHorizontal: Spacing.three,
    minHeight: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  streakCount: {
    ...Typography.labelLarge,
    color: Colors.dark.warning,
    fontVariant: ['tabular-nums'],
  },
  exerciseStack: {
    gap: Spacing.three,
  },
  exerciseCard: {
    backgroundColor: Colors.dark.surface,
    borderRadius: 18,
    padding: Spacing.four,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    minHeight: MinTouchTarget + 28,
    justifyContent: 'center',
  },
  exerciseCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three + 2,
  },
  exerciseIconSlot: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: Colors.dark.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.dark.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exerciseBody: {
    flex: 1,
    gap: 3,
  },
  exerciseTitle: {
    ...Typography.titleSmall,
    color: Colors.dark.text,
  },
  exerciseDesc: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
    lineHeight: 18,
  },
  exerciseMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 4,
  },
  exerciseMetaText: {
    ...Typography.bodySmall,
    color: Colors.dark.textMuted,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  videoBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginLeft: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: 'rgba(96, 165, 250, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(96, 165, 250, 0.28)',
  },
  videoBadgeText: {
    ...Typography.labelSmall,
    color: Colors.dark.accent,
    fontSize: 10,
    letterSpacing: 0.2,
    textTransform: 'none',
  },
  recentSection: {
    marginTop: Spacing.six,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: Spacing.three,
  },
  sectionTitle: {
    ...Typography.titleMedium,
    color: Colors.dark.text,
  },
  sectionCount: {
    ...Typography.bodySmall,
    color: Colors.dark.textMuted,
    fontVariant: ['tabular-nums'],
  },
  emptySessionsBox: {
    backgroundColor: Colors.dark.surface,
    borderRadius: 16,
    padding: Spacing.five,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  emptySessionsText: {
    ...Typography.bodyMedium,
    color: Colors.dark.textSecondary,
    lineHeight: 21,
  },
  sessionsGroup: {
    backgroundColor: Colors.dark.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    overflow: 'hidden',
  },
  sessionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three + 2,
    minHeight: MinTouchTarget + 12,
    gap: Spacing.three,
  },
  sessionRowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.dark.border,
  },
  sessionLeft: {
    flex: 1,
    gap: 3,
  },
  sessionTitle: {
    ...Typography.titleSmall,
    color: Colors.dark.text,
  },
  sessionMeta: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  sessionRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  sessionScoreBadge: {
    minWidth: 38,
    height: 30,
    borderRadius: 8,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  sessionScoreText: {
    ...Typography.labelLarge,
    fontFamily: Fonts.sansBold,
    fontVariant: ['tabular-nums'],
  },
});
