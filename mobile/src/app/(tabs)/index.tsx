import React, { useState, useEffect, useCallback } from 'react';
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
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import {
  RefreshCw,
  Flame,
  ArrowRight,
  Clock,
  Eye,
  LayoutGrid,
  X,
  ChevronRight,
  Mic,
  Sparkles,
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
import { topicsService, sessionsService } from '@/services/api';
import { Topic, TopicCategory, UserHistory } from '@/types';
import { getOrCreateUserId } from '@/services/supabase';
import { formatCategory, formatDuration, getScoreColor } from '@/utils/format';

const AI_FRAMEWORKS = ['PREP', 'BLUF', 'SCQA', 'Pyramid Principle', 'STAR'] as const;

export default function DailyChallengeScreen() {
  const [topic, setTopic] = useState<Topic | null>(null);
  const [history, setHistory] = useState<UserHistory | null>(null);
  const [categories, setCategories] = useState<TopicCategory[]>([]);
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('Intermediate');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [userId, setUserId] = useState<string>('');
  const [questionRevealed, setQuestionRevealed] = useState(false);
  const [categoriesModalVisible, setCategoriesModalVisible] = useState(false);
  const [aiModalVisible, setAiModalVisible] = useState(false);
  const [selectedFramework, setSelectedFramework] = useState<string | null>(null);
  const [cardLoading, setCardLoading] = useState(false);
  const [generatingAi, setGeneratingAi] = useState(false);

  const isBlind = selectedDifficulty === 'Intermediate' || selectedDifficulty === 'Advanced';
  const isCardLoading = cardLoading || generatingAi;

  const loadData = useCallback(async (difficulty: string) => {
    try {
      await Promise.resolve();
      setLoading(true);
      setLoadError(false);
      const uid = await getOrCreateUserId();
      setUserId(uid);

      const [dailyRes, catsRes] = await Promise.all([
        topicsService.getDailyTopic(uid, difficulty),
        topicsService.getCategories().catch(() => []),
      ]);

      setTopic(dailyRes);
      setCategories(catsRes);
      setQuestionRevealed(false);

      try {
        const histRes = await sessionsService.getUserHistory(uid);
        setHistory(histRes);
      } catch {
        // history optional for new users
      }
    } catch (err) {
      console.error('Failed to load challenge:', err);
      setLoadError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadData('Intermediate'));
  }, [loadData]);

  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      sessionsService.getUserHistory(userId).then(setHistory).catch(() => {});
    }, [userId])
  );

  const onRefresh = () => {
    setRefreshing(true);
    loadData(selectedDifficulty);
  };

  const fetchCardTopic = async (
    fetcher: (uid: string) => Promise<Topic>,
    errorTitle: string,
    isAi = false
  ) => {
    if (isAi) setGeneratingAi(true);
    else setCardLoading(true);
    try {
      const uid = userId || (await getOrCreateUserId());
      if (!userId) setUserId(uid);
      const nextTopic = await fetcher(uid);
      setTopic(nextTopic);
      setLoadError(false);
      setQuestionRevealed(false);
    } catch (err) {
      console.error(`${errorTitle}:`, err);
      Alert.alert(errorTitle, 'Please try again in a moment.');
    } finally {
      if (isAi) setGeneratingAi(false);
      else setCardLoading(false);
    }
  };

  const handleDifficultyChange = (diff: string) => {
    setSelectedDifficulty(diff);
    setQuestionRevealed(false);
    if (!topic) {
      loadData(diff);
      return;
    }
    fetchCardTopic((uid) => topicsService.getDailyTopic(uid, diff), 'Could Not Load Topic');
  };

  const handleShuffle = () => {
    fetchCardTopic(
      (uid) => topicsService.getDailyTopic(uid, selectedDifficulty),
      'Could Not Shuffle Topic'
    );
  };

  const handleGenerateAiTopic = (preferredCategory: string | null) => {
    setAiModalVisible(false);
    fetchCardTopic(
      (uid) =>
        topicsService.generateAiTopic(uid, selectedDifficulty, preferredCategory, selectedFramework),
      'Could Not Generate Topic',
      true
    );
  };

  const retryCategories = async () => {
    try {
      const catsRes = await topicsService.getCategories();
      setCategories(catsRes);
    } catch {
      // keep empty fallback
    }
  };

  const startChallenge = (selectedTopic: Topic) => {
    router.push({
      pathname: '/session/[topicId]',
      params: {
        topicId: selectedTopic.id.toString(),
        title: selectedTopic.title,
        prompt: selectedTopic.prompt,
        category: selectedTopic.category,
        difficulty: selectedTopic.difficulty,
        prepSeconds: selectedTopic.prep_time_seconds.toString(),
        speakingSeconds: selectedTopic.speaking_time_seconds.toString(),
        framework: selectedTopic.suggested_framework || 'PREP Framework',
      },
    });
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
              <Text style={styles.brandName} numberOfLines={2}>Exercises</Text>
              <Text style={styles.brandSubtitle} numberOfLines={2}>
                Timed speaking prompts & past exercises
              </Text>
            </View>
          </View>

          <View style={styles.topBarActions}>
            {history && history.streak_days > 0 && (
              <View style={styles.streakPill}>
                <Flame color={Colors.dark.warning} size={14} />
                <Text style={styles.streakCount}>{history.streak_days}d</Text>
              </View>
            )}
            <TouchableOpacity
              style={styles.categoriesTrigger}
              activeOpacity={0.75}
              onPress={() => setCategoriesModalVisible(true)}
              accessibilityRole="button"
              accessibilityLabel="View speaking categories"
            >
              <LayoutGrid size={15} color={Colors.dark.text} />
              <Text style={styles.categoriesTriggerText}>Categories</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Difficulty Segment Control */}
        <View style={styles.difficultySegment}>
          {(['Beginner', 'Intermediate', 'Advanced'] as const).map((diff) => {
            const active = selectedDifficulty === diff;
            return (
              <TouchableOpacity
                key={diff}
                onPress={() => handleDifficultyChange(diff)}
                style={[styles.segmentTab, active && styles.segmentTabActive]}
                activeOpacity={0.75}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.segmentLabel, active && styles.segmentLabelActive]} numberOfLines={1}>
                  {diff}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {loading && !refreshing && !topic ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={Colors.dark.text} />
            <Text style={styles.loadingLabel}>Loading exercise...</Text>
          </View>
        ) : loadError && !topic ? (
          <View style={styles.errorCard}>
            <Text style={styles.errorTitle}>Could not load exercise</Text>
            <Text style={styles.errorBody}>Check your connection and try again.</Text>
            <TouchableOpacity
              style={styles.retryButton}
              activeOpacity={0.8}
              onPress={() => loadData(selectedDifficulty)}
            >
              <RefreshCw size={15} color={Colors.dark.primaryInverse} />
              <Text style={styles.retryButtonText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : topic ? (
          <>
            {/* Main Daily Challenge Card */}
            <View style={styles.challengeCard}>
              {isCardLoading ? (
                <View style={styles.cardLoadingBox}>
                  <ActivityIndicator size="large" color={Colors.dark.text} />
                  <Text style={styles.loadingLabel}>
                    {generatingAi ? 'Generating AI topic...' : 'Shuffling exercise...'}
                  </Text>
                </View>
              ) : (
                <>
                  <View style={styles.cardMetaBar}>
                    <View style={styles.categoryBadge}>
                      {!topic.is_active && <Sparkles size={12} color={Colors.dark.accent} />}
                      <Text style={styles.categoryBadgeText} numberOfLines={1}>
                        {formatCategory(topic.category)}
                      </Text>
                    </View>
                    <View style={styles.cardActions}>
                      <TouchableOpacity
                        style={styles.shuffleButton}
                        activeOpacity={0.7}
                        onPress={handleShuffle}
                        disabled={isCardLoading}
                        hitSlop={6}
                        accessibilityRole="button"
                        accessibilityLabel="Shuffle another prompt"
                      >
                        <RefreshCw size={14} color={Colors.dark.textSecondary} />
                        <Text style={styles.shuffleText}>Shuffle</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.aiButton}
                        activeOpacity={0.7}
                        onPress={() => setAiModalVisible(true)}
                        disabled={isCardLoading}
                        hitSlop={6}
                        accessibilityRole="button"
                        accessibilityLabel="Generate AI topic"
                      >
                        <Sparkles size={14} color={Colors.dark.accent} />
                        <Text style={styles.aiButtonText}>AI Topic</Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  {isBlind && !questionRevealed ? (
                    <View style={styles.promptContainer}>
                      <Text style={styles.promptTitle}>Spontaneous Speaking</Text>
                      <Text style={styles.promptBody}>
                        Topic reveals when your {topic.prep_time_seconds || 30}s preparation timer starts, so you practice thinking on your feet.
                      </Text>
                      <TouchableOpacity
                        style={styles.previewButton}
                        activeOpacity={0.75}
                        onPress={() => setQuestionRevealed(true)}
                        hitSlop={8}
                        accessibilityRole="button"
                      >
                        <Eye size={15} color={Colors.dark.accent} />
                        <Text style={styles.previewButtonText}>Preview topic</Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <View style={styles.promptContainer}>
                      <Text style={styles.promptTitle}>{topic.title}</Text>
                      <Text style={styles.promptBody}>{topic.prompt}</Text>
                      {topic.suggested_framework && (
                        <Text style={styles.frameworkText}>
                          Framework · <Text style={styles.frameworkValue}>{topic.suggested_framework}</Text>
                        </Text>
                      )}
                    </View>
                  )}

                  <View style={styles.specsRow}>
                    <View style={styles.specItem}>
                      <Clock size={14} color={Colors.dark.textSecondary} />
                      <Text style={styles.specText}>{formatDuration(topic.prep_time_seconds || 30)} prep</Text>
                    </View>
                    <View style={styles.specDot} />
                    <View style={styles.specItem}>
                      <Mic size={14} color={Colors.dark.textSecondary} />
                      <Text style={styles.specText}>
                        {formatDuration(topic.speaking_time_seconds || 120)} speak
                      </Text>
                    </View>
                  </View>

                  <TouchableOpacity
                    style={styles.startBtn}
                    activeOpacity={0.85}
                    onPress={() => startChallenge(topic)}
                    accessibilityRole="button"
                  >
                    <Text style={styles.startBtnText}>Start Exercise</Text>
                    <ArrowRight size={18} color={Colors.dark.primaryInverse} />
                  </TouchableOpacity>
                </>
              )}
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
                    No exercises yet. Complete an exercise above to see evaluations and playback here.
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
                            {sess.topic?.title || 'Speaking Exercise'}
                          </Text>
                          <Text style={styles.sessionMeta} numberOfLines={1}>
                            {categoryLabel} · {dateFormatted} · {formatDuration(sess.duration_seconds)} · {statusDetail}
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
          </>
        ) : null}
      </ScrollView>

      {/* Categories Modal Bottom Sheet */}
      <Modal
        visible={categoriesModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setCategoriesModalVisible(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setCategoriesModalVisible(false)}>
          <Pressable style={styles.modalSheet} onPress={() => {}}>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <View style={styles.modalHeaderText}>
                <Text style={styles.modalTitle}>Speaking Categories</Text>
                <Text style={styles.modalSub}>
                  {categories.length > 0
                    ? `${categories.length} topic areas across exercises`
                    : 'Topic areas across exercises'}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => setCategoriesModalVisible(false)}
                accessibilityRole="button"
                accessibilityLabel="Close categories"
              >
                <X size={18} color={Colors.dark.text} />
              </TouchableOpacity>
            </View>
            <ScrollView
              style={styles.modalScroll}
              contentContainerStyle={styles.modalScrollContent}
              showsVerticalScrollIndicator={false}
            >
              {categories.length === 0 ? (
                <View style={styles.modalEmptyState}>
                  <Text style={styles.modalEmptyText}>Could not load categories right now.</Text>
                  <TouchableOpacity
                    style={styles.modalRetryBtn}
                    activeOpacity={0.75}
                    onPress={retryCategories}
                  >
                    <Text style={styles.modalRetryText}>Try Again</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                categories.map((cat, idx) => (
                  <View
                    key={cat.name}
                    style={[
                      styles.categoryItem,
                      idx !== categories.length - 1 && styles.categoryItemDivider,
                    ]}
                  >
                    <Text style={styles.catName}>{cat.name}</Text>
                    <Text style={styles.catDesc}>{cat.description}</Text>
                  </View>
                ))
              )}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* AI Topic Category Picker Bottom Sheet */}
      <Modal
        visible={aiModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setAiModalVisible(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setAiModalVisible(false)}>
          <Pressable style={styles.modalSheet} onPress={() => {}}>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <View style={styles.modalHeaderText}>
                <Text style={styles.modalTitle}>Generate AI Topic</Text>
                <Text style={styles.modalSub}>
                  Pick a framework & category for {selectedDifficulty} practice
                </Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => setAiModalVisible(false)}
                accessibilityRole="button"
                accessibilityLabel="Close AI topic picker"
              >
                <X size={18} color={Colors.dark.text} />
              </TouchableOpacity>
            </View>
            <View style={styles.frameworkSection}>
              <Text style={styles.frameworkSectionLabel}>Framework</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.frameworkChipsRow}
              >
                {([null, ...AI_FRAMEWORKS] as const).map((fw) => {
                  const active = selectedFramework === fw;
                  return (
                    <TouchableOpacity
                      key={fw ?? 'any'}
                      style={[styles.frameworkChip, active && styles.frameworkChipActive]}
                      activeOpacity={0.75}
                      onPress={() => setSelectedFramework(fw)}
                      hitSlop={4}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                    >
                      <Text style={[styles.frameworkChipText, active && styles.frameworkChipTextActive]}>
                        {fw ?? 'Any'}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
            <ScrollView
              style={styles.modalScroll}
              contentContainerStyle={styles.modalScrollContent}
              showsVerticalScrollIndicator={false}
            >
              <TouchableOpacity
                style={[styles.categoryItem, styles.aiOptionRow, styles.categoryItemDivider]}
                activeOpacity={0.75}
                onPress={() => handleGenerateAiTopic(null)}
                accessibilityRole="button"
              >
                <View style={styles.aiOptionText}>
                  <Text style={styles.aiSurpriseTitle}>Any (Surprise me)</Text>
                  <Text style={styles.catDesc}>Let AI pick the best dimension for this round.</Text>
                </View>
                <Sparkles size={16} color={Colors.dark.accent} />
              </TouchableOpacity>
              {categories.map((cat, idx) => (
                <TouchableOpacity
                  key={cat.name}
                  style={[
                    styles.categoryItem,
                    styles.aiOptionRow,
                    idx !== categories.length - 1 && styles.categoryItemDivider,
                  ]}
                  activeOpacity={0.75}
                  onPress={() => handleGenerateAiTopic(cat.name)}
                  accessibilityRole="button"
                >
                  <View style={styles.aiOptionText}>
                    <Text style={styles.catName}>{cat.name}</Text>
                    <Text style={styles.catDesc}>{cat.description}</Text>
                  </View>
                  <ChevronRight size={16} color={Colors.dark.textMuted} />
                </TouchableOpacity>
              ))}
            </ScrollView>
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
    marginBottom: Spacing.four,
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
  topBarActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    flexShrink: 0,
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
  categoriesTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.dark.surfaceElevated,
    paddingHorizontal: Spacing.three,
    minHeight: MinTouchTarget - 4,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.dark.borderLight,
  },
  categoriesTriggerText: {
    ...Typography.labelLarge,
    color: Colors.dark.text,
    fontSize: 13,
  },
  difficultySegment: {
    flexDirection: 'row',
    backgroundColor: Colors.dark.surface,
    padding: Spacing.one,
    borderRadius: 12,
    marginBottom: Spacing.four,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    gap: Spacing.one,
  },
  segmentTab: {
    flex: 1,
    minHeight: MinTouchTarget - 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9,
    paddingHorizontal: Spacing.two,
  },
  segmentTabActive: {
    backgroundColor: Colors.dark.surfaceElevated,
  },
  segmentLabel: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
    fontFamily: Fonts.sansSemiBold,
  },
  segmentLabelActive: {
    color: Colors.dark.text,
  },
  loadingBox: {
    paddingVertical: Spacing.nine,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardLoadingBox: {
    minHeight: 220,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingLabel: {
    ...Typography.bodyMedium,
    color: Colors.dark.textSecondary,
    marginTop: Spacing.three,
  },
  errorCard: {
    backgroundColor: Colors.dark.surface,
    borderRadius: 20,
    padding: Spacing.six,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    alignItems: 'center',
  },
  errorTitle: {
    ...Typography.titleSmall,
    color: Colors.dark.text,
    marginBottom: Spacing.one,
  },
  errorBody: {
    ...Typography.bodyMedium,
    color: Colors.dark.textSecondary,
    marginBottom: Spacing.four,
    textAlign: 'center',
  },
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    backgroundColor: Colors.dark.primary,
    paddingHorizontal: Spacing.five,
    minHeight: MinTouchTarget,
    borderRadius: 12,
  },
  retryButtonText: {
    ...Typography.labelLarge,
    color: Colors.dark.primaryInverse,
  },
  challengeCard: {
    backgroundColor: Colors.dark.surface,
    borderRadius: 20,
    padding: Spacing.five,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  cardMetaBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.four,
    gap: Spacing.two,
  },
  categoryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 1,
    backgroundColor: Colors.dark.surfaceElevated,
    paddingHorizontal: Spacing.three,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.dark.borderLight,
  },
  categoryBadgeText: {
    ...Typography.bodySmall,
    color: Colors.dark.accent,
    fontFamily: Fonts.sansSemiBold,
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  shuffleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.three,
    minHeight: 36,
    borderRadius: 10,
    backgroundColor: Colors.dark.surfaceElevated,
  },
  shuffleText: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
    fontFamily: Fonts.sansSemiBold,
  },
  aiButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.three,
    minHeight: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(96, 165, 250, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(96, 165, 250, 0.3)',
  },
  aiButtonText: {
    ...Typography.bodySmall,
    color: Colors.dark.accent,
    fontFamily: Fonts.sansSemiBold,
  },
  promptContainer: {
    marginBottom: Spacing.four,
  },
  promptTitle: {
    ...Typography.titleLarge,
    color: Colors.dark.text,
    marginBottom: Spacing.two,
  },
  promptBody: {
    ...Typography.bodyLarge,
    color: Colors.dark.textSecondary,
    marginBottom: Spacing.three,
  },
  previewButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    minHeight: 36,
  },
  previewButtonText: {
    ...Typography.labelLarge,
    color: Colors.dark.accent,
  },
  frameworkText: {
    ...Typography.bodySmall,
    color: Colors.dark.textMuted,
    fontFamily: Fonts.sansSemiBold,
  },
  frameworkValue: {
    color: Colors.dark.accent,
  },
  specsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.four,
    borderTopWidth: 1,
    borderTopColor: Colors.dark.border,
  },
  specItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  specDot: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: Colors.dark.textMuted,
  },
  specText: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  startBtn: {
    backgroundColor: Colors.dark.primary,
    height: MinTouchTarget + 4,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
  },
  startBtnText: {
    ...Typography.titleSmall,
    color: Colors.dark.primaryInverse,
    fontFamily: Fonts.sansBold,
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
    color: Colors.dark.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  emptySessionsBox: {
    backgroundColor: Colors.dark.surface,
    borderRadius: 16,
    padding: Spacing.four,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  emptySessionsText: {
    ...Typography.bodyMedium,
    color: Colors.dark.textSecondary,
  },
  sessionsGroup: {
    backgroundColor: Colors.dark.surface,
    borderRadius: 18,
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
    minHeight: 68,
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
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    backgroundColor: Colors.dark.surfaceElevated,
  },
  sessionScoreText: {
    ...Typography.bodySmall,
    fontFamily: Fonts.sansBold,
    fontVariant: ['tabular-nums'],
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: Colors.dark.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.seven,
    maxHeight: '80%',
  },
  modalHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.dark.borderLight,
    alignSelf: 'center',
    marginBottom: Spacing.three,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.five,
    paddingBottom: Spacing.four,
    borderBottomWidth: 1,
    borderBottomColor: Colors.dark.border,
  },
  modalHeaderText: {
    flex: 1,
    paddingRight: Spacing.three,
  },
  modalTitle: {
    ...Typography.titleMedium,
    color: Colors.dark.text,
    marginBottom: 2,
  },
  modalSub: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
  },
  modalCloseBtn: {
    width: MinTouchTarget - 4,
    height: MinTouchTarget - 4,
    borderRadius: 22,
    backgroundColor: Colors.dark.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalScroll: {
    flexGrow: 0,
  },
  modalScrollContent: {
    paddingHorizontal: Spacing.five,
    paddingBottom: Spacing.four,
  },
  modalEmptyState: {
    paddingVertical: Spacing.six,
    alignItems: 'center',
    gap: Spacing.three,
  },
  modalEmptyText: {
    ...Typography.bodyMedium,
    color: Colors.dark.textSecondary,
  },
  modalRetryBtn: {
    paddingHorizontal: Spacing.four,
    minHeight: MinTouchTarget - 4,
    borderRadius: 10,
    backgroundColor: Colors.dark.surfaceElevated,
    justifyContent: 'center',
  },
  modalRetryText: {
    ...Typography.labelLarge,
    color: Colors.dark.text,
  },
  categoryItem: {
    paddingVertical: Spacing.four,
  },
  categoryItemDivider: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.dark.border,
  },
  catName: {
    ...Typography.titleSmall,
    color: Colors.dark.text,
    marginBottom: Spacing.one,
  },
  catDesc: {
    ...Typography.bodyMedium,
    color: Colors.dark.textSecondary,
  },
  aiOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
    minHeight: MinTouchTarget,
  },
  aiOptionText: {
    flex: 1,
  },
  aiSurpriseTitle: {
    ...Typography.titleSmall,
    color: Colors.dark.accent,
    marginBottom: Spacing.one,
  },
  frameworkSection: {
    paddingTop: Spacing.three,
    paddingBottom: Spacing.three,
    borderBottomWidth: 1,
    borderBottomColor: Colors.dark.border,
  },
  frameworkSectionLabel: {
    ...Typography.labelSmall,
    color: Colors.dark.textSecondary,
    paddingHorizontal: Spacing.five,
    marginBottom: Spacing.two,
  },
  frameworkChipsRow: {
    paddingHorizontal: Spacing.five,
    gap: Spacing.two,
  },
  frameworkChip: {
    minHeight: 40,
    paddingHorizontal: Spacing.three + 2,
    borderRadius: 10,
    backgroundColor: Colors.dark.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.dark.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  frameworkChipActive: {
    backgroundColor: 'rgba(96, 165, 250, 0.14)',
    borderColor: Colors.dark.accent,
  },
  frameworkChipText: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
    fontFamily: Fonts.sansSemiBold,
  },
  frameworkChipTextActive: {
    color: Colors.dark.accent,
    fontFamily: Fonts.sansBold,
  },
});
