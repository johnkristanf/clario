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
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import {
  ArrowLeft,
  RefreshCw,
  ArrowRight,
  Clock,
  Eye,
  LayoutGrid,
  X,
  ChevronRight,
  Mic,
  Sparkles,
  PenLine,
} from 'lucide-react-native';
import {
  Colors,
  Fonts,
  Spacing,
  Typography,
  MinTouchTarget,
  MaxContentWidth,
} from '@/constants/theme';
import { getExerciseMeta } from '@/constants/exercises';
import { topicsService } from '@/services/api';
import { getOrCreateUserId } from '@/services/supabase';
import { ExerciseType, Topic, TopicCategory } from '@/types';
import { formatCategory, formatDuration } from '@/utils/format';

const AI_FRAMEWORKS = ['PREP', 'BLUF', 'SCQA', 'Pyramid Principle', 'STAR'] as const;

export default function ExerciseWorkspaceScreen() {
  const params = useLocalSearchParams<{ type?: string }>();
  const rawType = Array.isArray(params.type) ? params.type[0] : params.type;
  const exercise = getExerciseMeta(rawType);
  const exerciseType: ExerciseType = exercise.id;
  const isTimed = exerciseType === 'timed_speaking';

  const [topic, setTopic] = useState<Topic | null>(null);
  const [categories, setCategories] = useState<TopicCategory[]>([]);
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('Intermediate');
  const [selectedContext, setSelectedContext] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [userId, setUserId] = useState<string>('');
  const [questionRevealed, setQuestionRevealed] = useState(false);

  // Modals (used by Timed Speaking)
  const [categoriesModalVisible, setCategoriesModalVisible] = useState(false);
  const [aiModalVisible, setAiModalVisible] = useState(false);
  const [selectedFramework, setSelectedFramework] = useState<string | null>(null);

  // Custom prompt input (used by Speech Enhancer, Intro Builder, Story Builder)
  const [customMode, setCustomMode] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customPrompt, setCustomPrompt] = useState('');
  const [submittingCustom, setSubmittingCustom] = useState(false);

  const [cardLoading, setCardLoading] = useState(false);
  const [generatingAi, setGeneratingAi] = useState(false);

  const isBlind =
    isTimed && (selectedDifficulty === 'Intermediate' || selectedDifficulty === 'Advanced');
  const isCardLoading = cardLoading || generatingAi;

  const loadData = useCallback(
    async (difficulty: string, contextCat: string | null = null) => {
      try {
        setLoading(true);
        setLoadError(false);
        const uid = await getOrCreateUserId();
        setUserId(uid);

        const [dailyRes, catsRes] = await Promise.all([
          topicsService.getDailyTopic(uid, difficulty, exerciseType, contextCat),
          topicsService.getCategories(exerciseType).catch(() => []),
        ]);

        setTopic(dailyRes);
        setCategories(catsRes);
        setQuestionRevealed(false);
      } catch (err) {
        console.error('Failed to load exercise:', err);
        setLoadError(true);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [exerciseType]
  );

  useEffect(() => {
    void Promise.resolve().then(() => loadData('Intermediate', null));
  }, [loadData]);

  const onRefresh = () => {
    setRefreshing(true);
    loadData(selectedDifficulty, selectedContext);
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
      loadData(diff, selectedContext);
      return;
    }
    fetchCardTopic(
      (uid) => topicsService.getDailyTopic(uid, diff, exerciseType, selectedContext),
      'Could Not Load Prompt'
    );
  };

  const handleContextSelect = (catName: string | null) => {
    setSelectedContext(catName);
    if (customMode) return;
    fetchCardTopic(
      (uid) => topicsService.getDailyTopic(uid, selectedDifficulty, exerciseType, catName),
      'Could Not Load Prompt'
    );
  };

  const handleShuffle = () => {
    setCustomMode(false);
    fetchCardTopic(
      (uid) => topicsService.getDailyTopic(uid, selectedDifficulty, exerciseType, selectedContext),
      'Could Not Shuffle Prompt'
    );
  };

  const handleQuickAiTopic = () => {
    setCustomMode(false);
    if (isTimed) {
      setAiModalVisible(true);
      return;
    }
    fetchCardTopic(
      (uid) =>
        topicsService.generateAiTopic(
          uid,
          selectedDifficulty,
          selectedContext,
          null,
          exerciseType
        ),
      'Could Not Generate Prompt',
      true
    );
  };

  const handleGenerateAiTopic = (preferredCategory: string | null) => {
    setAiModalVisible(false);
    fetchCardTopic(
      (uid) =>
        topicsService.generateAiTopic(
          uid,
          selectedDifficulty,
          preferredCategory,
          selectedFramework,
          exerciseType
        ),
      'Could Not Generate Topic',
      true
    );
  };

  const retryCategories = async () => {
    try {
      const catsRes = await topicsService.getCategories(exerciseType);
      setCategories(catsRes);
    } catch {
      // keep existing fallback
    }
  };

  const launchSession = (selectedTopic: Topic) => {
    router.push({
      pathname: '/session/[topicId]',
      params: {
        topicId: selectedTopic.id.toString(),
        title: selectedTopic.title,
        prompt: selectedTopic.prompt,
        category: selectedTopic.category,
        difficulty: selectedTopic.difficulty,
        prepSeconds: (selectedTopic.prep_time_seconds || exercise.prepSeconds).toString(),
        speakingSeconds: (selectedTopic.speaking_time_seconds || exercise.speakingSeconds).toString(),
        framework: selectedTopic.suggested_framework || exercise.defaultFramework,
      },
    });
  };

  const handleStart = async () => {
    if (!customMode) {
      if (topic) launchSession(topic);
      return;
    }

    const trimmedPrompt = customPrompt.trim();
    if (!trimmedPrompt) {
      Alert.alert('Prompt Required', 'Enter what you want to practice speaking about first.');
      return;
    }

    setSubmittingCustom(true);
    try {
      const uid = userId || (await getOrCreateUserId());
      if (!userId) setUserId(uid);
      const created = await topicsService.createCustomTopic({
        userId: uid,
        exerciseType,
        title: customTitle.trim() || exercise.title,
        prompt: trimmedPrompt,
        category: selectedContext,
        difficulty: selectedDifficulty,
      });
      launchSession(created);
    } catch (err) {
      console.error('Failed to create custom prompt:', err);
      Alert.alert('Could Not Start', 'Failed to save your custom prompt. Try again.');
    } finally {
      setSubmittingCustom(false);
    }
  };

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
        {/* Top Bar with Back Navigation */}
        <View style={styles.topBar}>
          <View style={styles.brandRow}>
            <TouchableOpacity
              style={styles.backButton}
              activeOpacity={0.75}
              onPress={() => router.back()}
              accessibilityRole="button"
              accessibilityLabel="Back to exercises"
            >
              <ArrowLeft size={20} color={Colors.dark.text} />
            </TouchableOpacity>
            <View style={styles.brandTextWrap}>
              <Text style={styles.brandName} numberOfLines={1}>
                {exercise.title}
              </Text>
              <Text style={styles.brandSubtitle} numberOfLines={2}>
                {exercise.description}
              </Text>
            </View>
          </View>

          {isTimed && (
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
          )}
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

        {/* Context Picker Chips for the 3 New Exercises */}
        {!isTimed && categories.length > 0 && (
          <View style={styles.contextSection}>
            <Text style={styles.contextLabel}>{exercise.contextLabel}</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.contextChipsRow}
            >
              <TouchableOpacity
                style={[styles.contextChip, selectedContext === null && styles.contextChipActive]}
                activeOpacity={0.75}
                onPress={() => handleContextSelect(null)}
                accessibilityRole="button"
                accessibilityState={{ selected: selectedContext === null }}
              >
                <Text
                  style={[
                    styles.contextChipText,
                    selectedContext === null && styles.contextChipTextActive,
                  ]}
                >
                  Any
                </Text>
              </TouchableOpacity>
              {categories.map((cat) => {
                const active = selectedContext === cat.name;
                return (
                  <TouchableOpacity
                    key={cat.name}
                    style={[styles.contextChip, active && styles.contextChipActive]}
                    activeOpacity={0.75}
                    onPress={() => handleContextSelect(cat.name)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                  >
                    <Text
                      style={[
                        styles.contextChipText,
                        active && styles.contextChipTextActive,
                      ]}
                    >
                      {cat.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        )}

        {loading && !refreshing && !topic && !customMode ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={Colors.dark.text} />
            <Text style={styles.loadingLabel}>Loading exercise...</Text>
          </View>
        ) : loadError && !topic && !customMode ? (
          <View style={styles.errorCard}>
            <Text style={styles.errorTitle}>Could not load exercise</Text>
            <Text style={styles.errorBody}>Check your connection and try again.</Text>
            <TouchableOpacity
              style={styles.retryButton}
              activeOpacity={0.8}
              onPress={() => loadData(selectedDifficulty, selectedContext)}
            >
              <RefreshCw size={15} color={Colors.dark.primaryInverse} />
              <Text style={styles.retryButtonText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.challengeCard}>
            {isCardLoading ? (
              <View style={styles.cardLoadingBox}>
                <ActivityIndicator size="large" color={Colors.dark.text} />
                <Text style={styles.loadingLabel}>
                  {generatingAi ? 'Generating AI prompt...' : 'Shuffling exercise...'}
                </Text>
              </View>
            ) : (
              <>
                <View style={styles.cardMetaBar}>
                  <View style={styles.categoryBadge}>
                    {!customMode && topic && !topic.is_active && (
                      <Sparkles size={12} color={exercise.accentColor} />
                    )}
                    <Text style={styles.categoryBadgeText} numberOfLines={1}>
                      {customMode
                        ? selectedContext || 'Custom Prompt'
                        : formatCategory(topic?.category || exercise.title)}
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
                      onPress={handleQuickAiTopic}
                      disabled={isCardLoading}
                      hitSlop={6}
                      accessibilityRole="button"
                      accessibilityLabel="Generate AI prompt"
                    >
                      <Sparkles size={14} color={Colors.dark.accent} />
                      <Text style={styles.aiButtonText}>AI</Text>
                    </TouchableOpacity>

                    {!isTimed && (
                      <TouchableOpacity
                        style={[styles.ownButton, customMode && styles.ownButtonActive]}
                        activeOpacity={0.7}
                        onPress={() => setCustomMode((prev) => !prev)}
                        hitSlop={6}
                        accessibilityRole="button"
                        accessibilityState={{ selected: customMode }}
                        accessibilityLabel="Write your own prompt"
                      >
                        <PenLine
                          size={14}
                          color={customMode ? Colors.dark.text : Colors.dark.textSecondary}
                        />
                        <Text style={[styles.ownText, customMode && styles.ownTextActive]}>
                          Own
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>

                {customMode ? (
                  <View style={styles.customForm}>
                    <TextInput
                      style={styles.customTitleInput}
                      value={customTitle}
                      onChangeText={setCustomTitle}
                      placeholder={exercise.customTitlePlaceholder}
                      placeholderTextColor={Colors.dark.textMuted}
                      maxLength={120}
                      returnKeyType="next"
                    />
                    <TextInput
                      style={styles.customPromptInput}
                      value={customPrompt}
                      onChangeText={setCustomPrompt}
                      placeholder={exercise.customPromptPlaceholder}
                      placeholderTextColor={Colors.dark.textMuted}
                      multiline
                      textAlignVertical="top"
                      maxLength={400}
                    />
                  </View>
                ) : isBlind && !questionRevealed && topic ? (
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
                ) : topic ? (
                  <View style={styles.promptContainer}>
                    <Text style={styles.promptTitle}>{topic.title}</Text>
                    <Text style={styles.promptBody}>{topic.prompt}</Text>
                    {topic.suggested_framework && (
                      <Text style={styles.frameworkText}>
                        Framework · <Text style={styles.frameworkValue}>{topic.suggested_framework}</Text>
                      </Text>
                    )}
                  </View>
                ) : null}

                <View style={styles.specsRow}>
                  <View style={styles.specItem}>
                    <Clock size={14} color={Colors.dark.textSecondary} />
                    <Text style={styles.specText}>
                      {formatDuration(topic?.prep_time_seconds || exercise.prepSeconds)} prep
                    </Text>
                  </View>
                  <View style={styles.specDot} />
                  <View style={styles.specItem}>
                    <Mic size={14} color={Colors.dark.textSecondary} />
                    <Text style={styles.specText}>
                      {formatDuration(topic?.speaking_time_seconds || exercise.speakingSeconds)} speak
                    </Text>
                  </View>
                </View>

                <TouchableOpacity
                  style={[styles.startBtn, submittingCustom && styles.startBtnDisabled]}
                  activeOpacity={0.85}
                  onPress={handleStart}
                  disabled={submittingCustom}
                  accessibilityRole="button"
                >
                  {submittingCustom ? (
                    <ActivityIndicator size="small" color={Colors.dark.primaryInverse} />
                  ) : (
                    <>
                      <Text style={styles.startBtnText}>Start Exercise</Text>
                      <ArrowRight size={18} color={Colors.dark.primaryInverse} />
                    </>
                  )}
                </TouchableOpacity>
              </>
            )}
          </View>
        )}
      </ScrollView>

      {/* Categories Modal Bottom Sheet (Timed Speaking) */}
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

      {/* AI Topic Category Picker Bottom Sheet (Timed Speaking) */}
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
  backButton: {
    width: MinTouchTarget,
    height: MinTouchTarget,
    borderRadius: 12,
    backgroundColor: Colors.dark.surface,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    alignItems: 'center',
    justifyContent: 'center',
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
    marginTop: 2,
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
  contextSection: {
    marginBottom: Spacing.four,
    gap: Spacing.two,
  },
  contextLabel: {
    ...Typography.labelLarge,
    color: Colors.dark.textSecondary,
    fontSize: 13,
  },
  contextChipsRow: {
    gap: Spacing.two,
    paddingRight: Spacing.two,
  },
  contextChip: {
    minHeight: 40,
    paddingHorizontal: Spacing.three + 2,
    borderRadius: 10,
    backgroundColor: Colors.dark.surface,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    justifyContent: 'center',
  },
  contextChipActive: {
    backgroundColor: Colors.dark.surfaceElevated,
    borderColor: Colors.dark.accent,
  },
  contextChipText: {
    ...Typography.bodySmall,
    fontFamily: Fonts.sansSemiBold,
    color: Colors.dark.textSecondary,
  },
  contextChipTextActive: {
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
    ...Typography.labelSmall,
    color: Colors.dark.text,
    fontSize: 11,
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    flexShrink: 0,
  },
  shuffleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 36,
    paddingHorizontal: Spacing.two + 2,
    borderRadius: 8,
    backgroundColor: Colors.dark.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  shuffleText: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
    fontFamily: Fonts.sansSemiBold,
  },
  aiButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 36,
    paddingHorizontal: Spacing.two + 2,
    borderRadius: 8,
    backgroundColor: 'rgba(96, 165, 250, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(96, 165, 250, 0.35)',
  },
  aiButtonText: {
    ...Typography.bodySmall,
    color: Colors.dark.accent,
    fontFamily: Fonts.sansSemiBold,
  },
  ownButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 36,
    paddingHorizontal: Spacing.two + 2,
    borderRadius: 8,
    backgroundColor: Colors.dark.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  ownButtonActive: {
    borderColor: Colors.dark.accent,
  },
  ownText: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
    fontFamily: Fonts.sansSemiBold,
  },
  ownTextActive: {
    color: Colors.dark.text,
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
    lineHeight: 24,
  },
  frameworkText: {
    ...Typography.bodySmall,
    color: Colors.dark.textMuted,
    marginTop: Spacing.three,
  },
  frameworkValue: {
    color: Colors.dark.textSecondary,
    fontFamily: Fonts.sansSemiBold,
  },
  previewButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    marginTop: Spacing.three,
    paddingVertical: Spacing.two,
    minHeight: 40,
  },
  previewButtonText: {
    ...Typography.labelLarge,
    color: Colors.dark.accent,
  },
  customForm: {
    gap: Spacing.three,
    marginBottom: Spacing.four,
  },
  customTitleInput: {
    backgroundColor: Colors.dark.background,
    borderWidth: 1,
    borderColor: Colors.dark.borderLight,
    borderRadius: 12,
    paddingHorizontal: Spacing.three + 2,
    paddingVertical: Spacing.three,
    color: Colors.dark.text,
    ...Typography.titleSmall,
  },
  customPromptInput: {
    backgroundColor: Colors.dark.background,
    borderWidth: 1,
    borderColor: Colors.dark.borderLight,
    borderRadius: 12,
    paddingHorizontal: Spacing.three + 2,
    paddingVertical: Spacing.three,
    minHeight: 112,
    color: Colors.dark.text,
    ...Typography.bodyMedium,
  },
  specsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    marginBottom: Spacing.four,
    paddingTop: Spacing.three,
    borderTopWidth: 1,
    borderTopColor: Colors.dark.border,
  },
  specItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  specText: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
    fontFamily: Fonts.sansMedium,
    fontVariant: ['tabular-nums'],
  },
  specDot: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: Colors.dark.textMuted,
  },
  startBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    backgroundColor: Colors.dark.primary,
    minHeight: MinTouchTarget + 4,
    borderRadius: 14,
  },
  startBtnDisabled: {
    opacity: 0.65,
  },
  startBtnText: {
    ...Typography.titleSmall,
    color: Colors.dark.primaryInverse,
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
    maxHeight: '80%',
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
  frameworkSection: {
    paddingTop: Spacing.three,
    paddingBottom: Spacing.two,
    borderBottomWidth: 1,
    borderBottomColor: Colors.dark.border,
  },
  frameworkSectionLabel: {
    ...Typography.labelSmall,
    color: Colors.dark.textMuted,
    paddingHorizontal: Spacing.five,
    marginBottom: Spacing.two,
  },
  frameworkChipsRow: {
    paddingHorizontal: Spacing.five,
    gap: Spacing.two,
  },
  frameworkChip: {
    minHeight: 36,
    paddingHorizontal: Spacing.three,
    borderRadius: 10,
    backgroundColor: Colors.dark.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    justifyContent: 'center',
  },
  frameworkChipActive: {
    backgroundColor: 'rgba(96, 165, 250, 0.16)',
    borderColor: Colors.dark.accent,
  },
  frameworkChipText: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
    fontFamily: Fonts.sansSemiBold,
  },
  frameworkChipTextActive: {
    color: Colors.dark.accent,
  },
  modalScroll: {
    maxHeight: 420,
  },
  modalScrollContent: {
    paddingHorizontal: Spacing.five,
    paddingVertical: Spacing.two,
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
    minHeight: 40,
    borderRadius: 10,
    backgroundColor: Colors.dark.surfaceElevated,
    justifyContent: 'center',
  },
  modalRetryText: {
    ...Typography.labelLarge,
    color: Colors.dark.text,
  },
  categoryItem: {
    paddingVertical: Spacing.three + 2,
  },
  categoryItemDivider: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.dark.border,
  },
  aiOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
  aiOptionText: {
    flex: 1,
    gap: 2,
  },
  aiSurpriseTitle: {
    ...Typography.titleSmall,
    color: Colors.dark.accent,
  },
  catName: {
    ...Typography.titleSmall,
    color: Colors.dark.text,
  },
  catDesc: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
    marginTop: 2,
  },
});
