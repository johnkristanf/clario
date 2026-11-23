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
  Image,
  Pressable,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import {
  RefreshCw,
  Flame,
  ArrowRight,
  Target,
  Clock,
  Eye,
  LayoutGrid,
  X,
  ChevronRight,
  Mic,
} from 'lucide-react-native';
import { Colors, Spacing, Typography, MinTouchTarget } from '@/constants/theme';
import { topicsService, sessionsService } from '@/services/api';
import { Topic, TopicCategory, UserHistory } from '@/types';
import { getOrCreateUserId } from '@/services/supabase';

function formatCategory(cat: string): string {
  return cat.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function DailyChallengeScreen() {
  const [topic, setTopic] = useState<Topic | null>(null);
  const [weaknessTopic, setWeaknessTopic] = useState<Topic | null>(null);
  const [history, setHistory] = useState<UserHistory | null>(null);
  const [categories, setCategories] = useState<TopicCategory[]>([]);
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('Intermediate');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [userId, setUserId] = useState<string>('');
  const [questionRevealed, setQuestionRevealed] = useState(false);
  const [categoriesModalVisible, setCategoriesModalVisible] = useState(false);

  const isBlind = selectedDifficulty === 'Intermediate' || selectedDifficulty === 'Advanced';

  const loadData = useCallback(async (difficulty = selectedDifficulty) => {
    try {
      setLoading(true);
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
        if (histRes.total_sessions > 0) {
          const weakRes = await topicsService.getWeaknessFocusedTopic(uid);
          setWeaknessTopic(weakRes);
        }
      } catch {
        // history optional for new users
      }
    } catch (err) {
      console.error('Failed to load challenge:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedDifficulty]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const handleDifficultyChange = (diff: string) => {
    setSelectedDifficulty(diff);
    setQuestionRevealed(false);
    loadData(diff);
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

  return (
    <SafeAreaView style={styles.safeArea}>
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
            <Image
              source={require('../../../assets/images/clario-icon.png')}
              style={styles.appIcon}
              resizeMode="contain"
            />
            <View>
              <Text style={styles.brandName}>Clario</Text>
              <Text style={styles.brandSubtitle}>Daily Articulation</Text>
            </View>
          </View>
          <View style={styles.streakPill}>
            <Flame color="#f59e0b" size={15} />
            <Text style={styles.streakCount}>
              {history?.streak_days ? `${history.streak_days}d streak` : '1d streak'}
            </Text>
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
              >
                <Text style={[styles.segmentLabel, active && styles.segmentLabelActive]}>
                  {diff}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {loading && !refreshing ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={Colors.dark.text} />
            <Text style={styles.loadingLabel}>Loading daily challenge...</Text>
          </View>
        ) : topic ? (
          <>
            {/* Main Daily Challenge Card */}
            <View style={styles.challengeCard}>
              {/* Card Meta Bar: Category + Shuffle */}
              <View style={styles.cardMetaBar}>
                <View style={styles.categoryBadge}>
                  <Text style={styles.categoryBadgeText}>{formatCategory(topic.category)}</Text>
                </View>
                <TouchableOpacity
                  style={styles.shuffleButton}
                  activeOpacity={0.7}
                  onPress={() => loadData()}
                  accessibilityLabel="Shuffle another prompt"
                >
                  <RefreshCw size={13} color={Colors.dark.textSecondary} />
                  <Text style={styles.shuffleText}>Shuffle</Text>
                </TouchableOpacity>
              </View>

              {/* Prompt Area: Cold vs Revealed */}
              {isBlind && !questionRevealed ? (
                <View style={styles.blindContainer}>
                  <View style={styles.blindBadge}>
                    <Eye size={15} color={Colors.dark.accent} />
                    <Text style={styles.blindBadgeText}>COLD PROMPT</Text>
                  </View>
                  <Text style={styles.blindHeadline}>Spontaneous Speaking</Text>
                  <Text style={styles.blindDescription}>
                    Topic reveals when your 30s preparation timer begins to simulate realistic, unscripted articulation.
                  </Text>
                  <TouchableOpacity
                    style={styles.previewButton}
                    activeOpacity={0.75}
                    onPress={() => setQuestionRevealed(true)}
                  >
                    <Eye size={14} color={Colors.dark.textSecondary} />
                    <Text style={styles.previewButtonText}>Preview topic beforehand</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={styles.promptContainer}>
                  <Text style={styles.promptTitle}>{topic.title}</Text>
                  <Text style={styles.promptBody}>{topic.prompt}</Text>
                  {topic.suggested_framework && (
                    <View style={styles.frameworkRow}>
                      <Text style={styles.frameworkLabel}>Framework:</Text>
                      <Text style={styles.frameworkValue}>{topic.suggested_framework}</Text>
                    </View>
                  )}
                </View>
              )}

              {/* Session Specs: Timing Budget */}
              <View style={styles.specsRow}>
                <View style={styles.specItem}>
                  <Clock size={13} color={Colors.dark.textMuted} />
                  <Text style={styles.specText}>{topic.prep_time_seconds || 30}s Prep</Text>
                </View>
                <View style={styles.specDot} />
                <View style={styles.specItem}>
                  <Mic size={13} color={Colors.dark.textMuted} />
                  <Text style={styles.specText}>
                    {Math.round((topic.speaking_time_seconds || 120) / 60)}m Speak
                  </Text>
                </View>
              </View>

              {/* Primary Start Action */}
              <TouchableOpacity
                style={styles.startBtn}
                activeOpacity={0.85}
                onPress={() => startChallenge(topic)}
              >
                <Text style={styles.startBtnText}>Start Challenge</Text>
                <ArrowRight size={18} color={Colors.dark.primaryInverse} />
              </TouchableOpacity>
            </View>

            {/* Targeted Weakness Drill (if present) */}
            {weaknessTopic && (
              <View style={styles.weaknessCard}>
                <View style={styles.weaknessHeader}>
                  <Target size={15} color={Colors.dark.warning} />
                  <Text style={styles.weaknessLabel}>TARGETED DRILL</Text>
                </View>
                <Text style={styles.weaknessTitle}>{weaknessTopic.title}</Text>
                <Text style={styles.weaknessPrompt} numberOfLines={2}>
                  {weaknessTopic.prompt}
                </Text>
                <TouchableOpacity
                  style={styles.weaknessAction}
                  activeOpacity={0.75}
                  onPress={() => startChallenge(weaknessTopic)}
                >
                  <Text style={styles.weaknessActionText}>Practice Drill</Text>
                  <ArrowRight size={14} color={Colors.dark.warning} />
                </TouchableOpacity>
              </View>
            )}

            {/* Category Exploration Row */}
            <TouchableOpacity
              style={styles.exploreCard}
              activeOpacity={0.75}
              onPress={() => setCategoriesModalVisible(true)}
            >
              <View style={styles.exploreIconWrap}>
                <LayoutGrid size={18} color={Colors.dark.textSecondary} />
              </View>
              <View style={styles.exploreTextWrap}>
                <Text style={styles.exploreTitle}>Explore Categories</Text>
                <Text style={styles.exploreSubtitle}>8 core dimensions of speaking mastery</Text>
              </View>
              <ChevronRight size={18} color={Colors.dark.textMuted} />
            </TouchableOpacity>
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
              <View>
                <Text style={styles.modalTitle}>Topic Categories</Text>
                <Text style={styles.modalSub}>8 core dimensions of speaking mastery</Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => setCategoriesModalVisible(false)}
                accessibilityLabel="Close categories"
              >
                <X size={18} color={Colors.dark.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView
              style={styles.modalScroll}
              contentContainerStyle={styles.modalScrollContent}
              showsVerticalScrollIndicator={false}
            >
              {categories.map((cat, idx) => (
                <View key={idx} style={styles.categoryItem}>
                  <Text style={styles.catName}>{cat.name}</Text>
                  <Text style={styles.catDesc}>{cat.description}</Text>
                </View>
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
    paddingBottom: Spacing.ten,
    maxWidth: 680,
    alignSelf: 'center',
    width: '100%',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.four,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  appIcon: {
    width: 34,
    height: 34,
    borderRadius: 8,
  },
  brandName: {
    ...Typography.titleMedium,
    color: Colors.dark.text,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  brandSubtitle: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
    fontSize: 11,
  },
  streakPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.dark.surfaceElevated,
    paddingHorizontal: Spacing.three,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  streakCount: {
    ...Typography.bodySmall,
    fontWeight: '700',
    color: '#f59e0b',
  },
  difficultySegment: {
    flexDirection: 'row',
    backgroundColor: Colors.dark.surface,
    padding: 3,
    borderRadius: 12,
    marginBottom: Spacing.four,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  segmentTab: {
    flex: 1,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9,
  },
  segmentTabActive: {
    backgroundColor: Colors.dark.surfaceElevated,
  },
  segmentLabel: {
    ...Typography.bodySmall,
    color: Colors.dark.textMuted,
    fontWeight: '600',
  },
  segmentLabelActive: {
    color: Colors.dark.text,
  },
  loadingBox: {
    padding: Spacing.eight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingLabel: {
    ...Typography.bodyMedium,
    color: Colors.dark.textSecondary,
    marginTop: Spacing.three,
  },
  challengeCard: {
    backgroundColor: Colors.dark.surface,
    borderRadius: 20,
    padding: Spacing.five,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    marginBottom: Spacing.four,
  },
  cardMetaBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.four,
  },
  categoryBadge: {
    backgroundColor: Colors.dark.surfaceElevated,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: Colors.dark.borderLight,
  },
  categoryBadgeText: {
    ...Typography.labelSmall,
    color: Colors.dark.accent,
    fontSize: 10,
    letterSpacing: 0.6,
  },
  shuffleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: Colors.dark.surfaceElevated,
  },
  shuffleText: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
    fontWeight: '600',
    fontSize: 12,
  },
  blindContainer: {
    backgroundColor: Colors.dark.surfaceElevated,
    borderRadius: 14,
    padding: Spacing.four,
    marginBottom: Spacing.four,
    borderWidth: 1,
    borderColor: Colors.dark.borderLight,
  },
  blindBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: Spacing.two,
  },
  blindBadgeText: {
    ...Typography.labelSmall,
    color: Colors.dark.accent,
    fontSize: 10,
    letterSpacing: 0.8,
  },
  blindHeadline: {
    ...Typography.titleMedium,
    color: Colors.dark.text,
    marginBottom: Spacing.one,
  },
  blindDescription: {
    ...Typography.bodyMedium,
    color: Colors.dark.textSecondary,
    lineHeight: 20,
    marginBottom: Spacing.three,
  },
  previewButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingVertical: 4,
  },
  previewButtonText: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  promptContainer: {
    marginBottom: Spacing.four,
  },
  promptTitle: {
    ...Typography.titleLarge,
    color: Colors.dark.text,
    marginBottom: Spacing.two,
    lineHeight: 28,
  },
  promptBody: {
    ...Typography.bodyLarge,
    color: Colors.dark.textSecondary,
    lineHeight: 24,
    marginBottom: Spacing.three,
  },
  frameworkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
  },
  frameworkLabel: {
    ...Typography.bodySmall,
    color: Colors.dark.textMuted,
    fontWeight: '600',
  },
  frameworkValue: {
    ...Typography.bodySmall,
    color: Colors.dark.accent,
    fontWeight: '600',
  },
  specsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.four,
    borderTopWidth: 1,
    borderTopColor: Colors.dark.border,
    marginBottom: Spacing.one,
  },
  specItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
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
    fontSize: 12,
  },
  startBtn: {
    backgroundColor: Colors.dark.text,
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
    fontWeight: '700',
  },
  weaknessCard: {
    backgroundColor: Colors.dark.surface,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.25)',
    borderRadius: 16,
    padding: Spacing.four,
    marginBottom: Spacing.four,
  },
  weaknessHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: Spacing.two,
  },
  weaknessLabel: {
    ...Typography.labelSmall,
    color: Colors.dark.warning,
    fontSize: 10,
    letterSpacing: 0.6,
  },
  weaknessTitle: {
    ...Typography.titleSmall,
    color: Colors.dark.text,
    marginBottom: 4,
  },
  weaknessPrompt: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
    lineHeight: 18,
    marginBottom: Spacing.three,
  },
  weaknessAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
  },
  weaknessActionText: {
    ...Typography.bodySmall,
    color: Colors.dark.warning,
    fontWeight: '700',
  },
  exploreCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.dark.surface,
    padding: Spacing.four,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    gap: Spacing.three,
  },
  exploreIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: Colors.dark.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exploreTextWrap: {
    flex: 1,
  },
  exploreTitle: {
    ...Typography.titleSmall,
    color: Colors.dark.text,
    fontSize: 14,
    marginBottom: 2,
  },
  exploreSubtitle: {
    ...Typography.bodySmall,
    color: Colors.dark.textMuted,
    fontSize: 12,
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
    paddingBottom: Spacing.ten,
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
    alignItems: 'flex-start',
    paddingHorizontal: Spacing.five,
    paddingBottom: Spacing.four,
    borderBottomWidth: 1,
    borderBottomColor: Colors.dark.border,
    marginBottom: Spacing.three,
  },
  modalTitle: {
    ...Typography.titleMedium,
    color: Colors.dark.text,
    marginBottom: 2,
  },
  modalSub: {
    ...Typography.bodySmall,
    color: Colors.dark.textMuted,
  },
  modalCloseBtn: {
    padding: 6,
    borderRadius: 16,
    backgroundColor: Colors.dark.surfaceElevated,
  },
  modalScroll: {
    flexGrow: 0,
  },
  modalScrollContent: {
    paddingHorizontal: Spacing.five,
    gap: Spacing.three,
    paddingBottom: Spacing.four,
  },
  categoryItem: {
    backgroundColor: Colors.dark.surfaceElevated,
    padding: Spacing.four,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  catName: {
    ...Typography.titleSmall,
    color: Colors.dark.text,
    marginBottom: 4,
  },
  catDesc: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
    lineHeight: 18,
  },
});
