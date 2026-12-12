import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { Sparkles, Activity, MessageSquare, TrendingUp } from 'lucide-react-native';
import { getExerciseMeta } from '@/constants/exercises';
import { Colors, Fonts, Spacing, Typography, MinTouchTarget } from '@/constants/theme';
import { API_BASE, sessionsService } from '@/services/api';
import { PracticeSession, SpeechEvaluation } from '@/types';
import { audioService } from '@/services/audio';
import { deleteSessionVideo, getSessionVideoUri } from '@/services/selfVideo';
import { AudioWaveform } from '@/components/AudioWaveform';
import { SelfVideoPlayer, SelfVideoPlayerHandle } from '@/components/SelfVideoPlayer';
import { SynchronizedTranscript } from '@/components/SynchronizedTranscript';
import { DimensionScoreCard } from '@/components/DimensionScoreCard';
import { FeedbackCard } from '@/components/FeedbackCard';

export default function EvaluationScreen() {
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const [session, setSession] = useState<PracticeSession | null>(null);
  const [evaluation, setEvaluation] = useState<SpeechEvaluation | null>(null);
  const [loading, setLoading] = useState(true);

  // Audio / Local Self-Video Playback State
  const [localVideoUri, setLocalVideoUri] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioPositionSec, setAudioPositionSec] = useState(0);
  const [audioDurationSec, setAudioDurationSec] = useState(1);
  const segmentStopAtSecRef = useRef<number | null>(null);
  const videoPlayerRef = useRef<SelfVideoPlayerHandle | null>(null);

  useEffect(() => {
    async function loadData() {
      if (!sessionId) return;
      try {
        setLoading(true);
        const [data, videoUri] = await Promise.all([
          sessionsService.getSessionDetails(sessionId),
          getSessionVideoUri(sessionId),
        ]);
        setSession(data);
        setLocalVideoUri(videoUri);
        if (data.evaluation) {
          setEvaluation(data.evaluation);
          setAudioDurationSec(Math.max(data.duration_seconds || 1, 1));
        }
      } catch (err) {
        console.error('Failed to load evaluation:', err);
      } finally {
        setLoading(false);
      }
    }
    loadData();

    return () => {
      audioService.stopSound();
    };
  }, [sessionId]);

  const resolveAudioUrl = () => {
    if (!session?.audio_url) return null;
    if (session.audio_url.startsWith('http')) {
      return session.audio_url;
    }
    const serverOrigin = API_BASE.replace(/\/api\/v1\/?$/, '');
    const path = session.audio_url.startsWith('/') ? session.audio_url : `/${session.audio_url}`;
    return `${serverOrigin}${path}`;
  };

  const startPlayback = async (startPositionSec?: number) => {
    const fullUrl = resolveAudioUrl();
    if (!fullUrl) return;

    setIsPlaying(true);
    await audioService.playSound(
      fullUrl,
      (status) => {
        const posSec = status.positionMillis / 1000;
        setAudioPositionSec(posSec);
        // Prefer session.duration_seconds (set by the server from the actual file);
        // only fall back to durationMillis when that value is absent, since the
        // expo-audio encoder appends a silent tail frame that inflates it by ~1-2 s.
        if (status.durationMillis > 0 && !(session?.duration_seconds)) {
          setAudioDurationSec(status.durationMillis / 1000);
        }
        if (
          segmentStopAtSecRef.current !== null &&
          status.isPlaying &&
          posSec >= segmentStopAtSecRef.current
        ) {
          segmentStopAtSecRef.current = null;
          audioService.pauseSound();
          setIsPlaying(false);
          return;
        }
        if (status.didJustFinish) {
          segmentStopAtSecRef.current = null;
          setIsPlaying(false);
          setAudioPositionSec(0);
        }
      },
      startPositionSec
    );
  };

  const togglePlayback = async () => {
    if (!session?.audio_url) return;
    segmentStopAtSecRef.current = null;

    if (isPlaying) {
      audioService.pauseSound();
      setIsPlaying(false);
    } else if (audioService.hasPlayer()) {
      if (audioPositionSec === 0) {
        await audioService.seekSound(0);
      }
      audioService.resumeSound();
      setIsPlaying(true);
    } else {
      await startPlayback();
    }
  };

  const handleSeek = async (targetSec: number) => {
    segmentStopAtSecRef.current = null;
    setAudioPositionSec(targetSec);
    await audioService.seekSound(targetSec * 1000);
  };

  const handleJumpToTime = async (timestampSec: number, endSec?: number | null) => {
    if (localVideoUri && videoPlayerRef.current) {
      setAudioPositionSec(timestampSec);
      videoPlayerRef.current.seekAndPlay(timestampSec, endSec);
      return;
    }

    if (!session?.audio_url) return;
    const stopAt = endSec != null && endSec > timestampSec ? endSec : null;
    segmentStopAtSecRef.current = null;
    setAudioPositionSec(timestampSec);

    if (audioService.hasPlayer()) {
      if (isPlaying) {
        audioService.pauseSound();
      }
      await audioService.seekSound(timestampSec * 1000);
      segmentStopAtSecRef.current = stopAt;
      audioService.resumeSound();
      setIsPlaying(true);
    } else {
      segmentStopAtSecRef.current = stopAt;
      await startPlayback(timestampSec);
    }
  };

  const handleDeleteLocalVideo = () => {
    if (!sessionId) return;
    Alert.alert(
      'Delete Local Video?',
      'Removes the self-video from this device. Your audio playback and AI evaluation remain available.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            videoPlayerRef.current?.pause();
            await deleteSessionVideo(sessionId);
            setLocalVideoUri(null);
            setIsPlaying(false);
            setAudioPositionSec(0);
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={Colors.dark.text} />
        <Text style={styles.loadingText}>Loading speech evaluation...</Text>
      </View>
    );
  }

  if (!evaluation) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.errorTitle}>Evaluation Not Found</Text>
        <TouchableOpacity style={styles.homeButton} onPress={() => router.replace('/(tabs)')}>
          <Text style={styles.homeButtonText}>Back to Exercises</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const getScoreColor = (score: number) => {
    if (score >= 80) return Colors.dark.success;
    if (score >= 65) return Colors.dark.warning;
    return Colors.dark.danger;
  };

  const exMeta = getExerciseMeta(evaluation.exercise_type ?? session?.topic?.exercise_type);

  const overallMessage =
    evaluation.overall_message ||
    (evaluation.overall_score >= 80
      ? 'Excellent articulate delivery with high structural clarity.'
      : evaluation.overall_score >= 65
      ? 'Solid foundational communication with targeted areas for refinement.'
      : 'Good practice round; focus on transition structure and pacing.');

  const firstImprovement = evaluation.improvements?.[0];
  const firstImprovementText =
    typeof firstImprovement === 'string' ? firstImprovement : firstImprovement?.issue;
  const suggestedImprovement =
    evaluation.suggested_improvement?.trim() ||
    (firstImprovementText
      ? `${firstImprovementText} In your next round, slow down slightly before transitions so each point lands clearly.`
      : 'Anchor your opening with one clear stance, support it with a concrete example, and close with a decisive takeaway.');

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        

        {/* Top Summary Banner */}
        <View style={styles.heroCard}>
          <View style={styles.heroScoreCol}>
            <Text style={styles.scoreTitleLabel}>{exMeta.scoreTitle}</Text>
            <View style={styles.scoreRow}>
              <Text style={[styles.overallScoreValue, { color: getScoreColor(evaluation.overall_score) }]}>
                {evaluation.overall_score}
              </Text>
              <Text style={styles.scoreMax}>/100</Text>
            </View>
          </View>
          <Text style={styles.heroSummary}>{overallMessage}</Text>
        </View>

        {/* Acoustic Summary Bar */}
        <View style={styles.acousticRow}>
          <View style={styles.acousticItem}>
            <Activity size={16} color={Colors.dark.accent} />
            <Text style={styles.acousticValue}>{evaluation.speaking_rate_wpm} WPM</Text>
            <Text style={styles.acousticLabel}>Speaking Pace</Text>
          </View>
          <View style={styles.acousticDivider} />
          <View style={styles.acousticItem}>
            <MessageSquare size={16} color={Colors.dark.warning} />
            <Text style={styles.acousticValue}>{evaluation.filler_words_count}</Text>
            <Text style={styles.acousticLabel}>Filler Words</Text>
          </View>
          <View style={styles.acousticDivider} />
          <View style={styles.acousticItem}>
            <Sparkles size={16} color={Colors.dark.success} />
            <Text style={styles.acousticValue}>{evaluation.pause_count}</Text>
            <Text style={styles.acousticLabel}>Pauses Detected</Text>
          </View>
        </View>

        {/* SECTION C: 7 Communication Dimensions Breakdown */}
        <DimensionScoreCard evaluation={evaluation} />

        {/* Previous Session Comparison */}
        {evaluation.comparison_to_previous && (
          <View style={styles.comparisonWrapper}>
            <View style={styles.comparisonLabelRow}>
              <TrendingUp size={13} color={Colors.dark.accent} />
              <Text style={styles.comparisonLabel}>Progress vs. Last Session</Text>
            </View>
            <View style={styles.comparisonBanner}>
              <Text style={styles.comparisonText}>{evaluation.comparison_to_previous}</Text>
            </View>
          </View>
        )}

        {/* SECTION E: Audio / Self-Video Playback & Synchronized Transcript */}
        <View style={styles.sectionContainer}>
          <Text style={styles.sectionTitle}>Recording Playback & Transcript</Text>

          {localVideoUri ? (
            <SelfVideoPlayer
              ref={videoPlayerRef}
              uri={localVideoUri}
              totalDurationSec={audioDurationSec}
              onPositionChange={setAudioPositionSec}
              onPlayingChange={setIsPlaying}
              onDelete={handleDeleteLocalVideo}
            />
          ) : (
            <AudioWaveform
              currentPositionSec={audioPositionSec}
              totalDurationSec={audioDurationSec}
              isPlaying={isPlaying}
              onSeek={handleSeek}
              onTogglePlay={togglePlayback}
            />
          )}

          {/* Synchronized Transcript with word highlighting & click-to-seek */}
          <SynchronizedTranscript
            transcript={evaluation.transcript}
            wordTimings={evaluation.word_timings}
            pauses={evaluation.pauses}
            currentAudioPositionSec={audioPositionSec}
            onWordClick={handleJumpToTime}
          />
        </View>

        {/* Structured AI Feedback & Transcript Analysis */}
        <FeedbackCard
          strengths={evaluation.strengths}
          improvements={evaluation.improvements}
          transcriptAnalysis={evaluation.transcript_analysis}
          comparisonToPrevious={evaluation.comparison_to_previous}
          currentAudioPositionSec={audioPositionSec}
          onJumpToTime={handleJumpToTime}
        />

        {/* Suggested Improvement Summary */}
        <View style={styles.suggestedCard}>
          <View style={styles.suggestedHeader}>
            <View style={styles.suggestedDot} />
            <Text style={styles.suggestedTitle}>Suggested Improvement</Text>
          </View>
          <Text style={styles.suggestedBody}>{suggestedImprovement}</Text>
        </View>

        {/* Return Button */}
        <TouchableOpacity
          style={styles.doneButton}
          activeOpacity={0.8}
          onPress={() => router.replace('/(tabs)')}
        >
          <Text style={styles.doneButtonText}>Finish Review</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.dark.background,
  },
  content: {
    padding: Spacing.four,
    paddingBottom: Spacing.ten,
    maxWidth: 680,
    alignSelf: 'center',
    width: '100%',
  },
  centerContainer: {
    flex: 1,
    backgroundColor: Colors.dark.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
  },
  loadingText: {
    ...Typography.bodyMedium,
    color: Colors.dark.textSecondary,
    marginTop: Spacing.three,
  },
  errorTitle: {
    ...Typography.titleMedium,
    color: Colors.dark.text,
    marginBottom: Spacing.four,
  },
  homeButton: {
    backgroundColor: Colors.dark.text,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two + 2,
    borderRadius: 12,
  },
  homeButtonText: {
    ...Typography.bodyMedium,
    color: Colors.dark.background,
    fontFamily: Fonts.sansBold,
  },
  heroCard: {
    backgroundColor: Colors.dark.surface,
    borderRadius: 20,
    padding: Spacing.five,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.four,
    marginBottom: Spacing.one,
  },
  heroScoreCol: {
    gap: 2,
  },
  scoreTitleLabel: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
    fontFamily: Fonts.sansSemiBold,
  },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  overallScoreValue: {
    fontFamily: Fonts.sansExtraBold,
    fontSize: 48,
    lineHeight: 54,
    fontVariant: ['tabular-nums'],
  },
  scoreMax: {
    fontFamily: Fonts.sansSemiBold,
    fontSize: 18,
    color: Colors.dark.textMuted,
    marginLeft: 2,
    fontVariant: ['tabular-nums'],
  },
  heroSummary: {
    ...Typography.bodyMedium,
    color: Colors.dark.textSecondary,
    flex: 1,
    lineHeight: 21,
  },
  acousticRow: {
    flexDirection: 'row',
    backgroundColor: Colors.dark.surface,
    borderRadius: 16,
    padding: Spacing.four,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    alignItems: 'center',
    marginBottom: Spacing.four,
  },
  acousticItem: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  acousticDivider: {
    width: 1,
    height: 36,
    backgroundColor: Colors.dark.surfaceHighlight,
  },
  acousticValue: {
    ...Typography.titleSmall,
    color: Colors.dark.text,
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  acousticLabel: {
    ...Typography.labelSmall,
    color: Colors.dark.textSecondary,
    fontSize: 10,
  },
  sectionContainer: {
    marginVertical: Spacing.two,
  },
  sectionTitle: {
    ...Typography.titleMedium,
    color: Colors.dark.text,
    marginBottom: Spacing.one,
  },
  comparisonWrapper: {
    marginBottom: Spacing.four,
    gap: Spacing.two,
  },
  comparisonLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  comparisonLabel: {
    ...Typography.labelSmall,
    color: Colors.dark.accent,
    fontFamily: Fonts.sansSemiBold,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.6,
  },
  comparisonBanner: {
    backgroundColor: 'rgba(96, 165, 250, 0.1)',
    borderColor: Colors.dark.accent,
    borderWidth: 1,
    borderRadius: 14,
    padding: Spacing.three,
  },
  comparisonText: {
    ...Typography.bodyMedium,
    color: Colors.dark.text,
    lineHeight: 20,
  },
  suggestedCard: {
    backgroundColor: Colors.dark.surface,
    borderRadius: 16,
    padding: Spacing.four,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    marginTop: Spacing.one,
  },
  suggestedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    marginBottom: Spacing.two,
  },
  suggestedDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.dark.accent,
  },
  suggestedTitle: {
    ...Typography.titleSmall,
    color: Colors.dark.text,
  },
  suggestedBody: {
    ...Typography.bodyMedium,
    color: Colors.dark.textSecondary,
    lineHeight: 22,
  },
  doneButton: {
    backgroundColor: Colors.dark.text,
    height: MinTouchTarget + 4,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.five,
  },
  doneButtonText: {
    ...Typography.titleSmall,
    color: Colors.dark.background,
    fontFamily: Fonts.sansBold,
  },
});
