import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  ScrollView,
  Linking,
  Platform,
} from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { CameraView, useCameraPermissions, useMicrophonePermissions } from 'expo-camera';
import { Mic, Square, RotateCcw, ArrowRight, Video, VideoOff } from 'lucide-react-native';
import { Colors, Fonts, Spacing, Typography, MinTouchTarget } from '@/constants/theme';
import { audioService } from '@/services/audio';
import { sessionsService, evaluationsService } from '@/services/api';
import { setExerciseSelfVideo, supportsSelfVideo } from '@/services/exerciseSettings';
import { deleteTempVideo, saveSessionVideo } from '@/services/selfVideo';
import { getOrCreateUserId } from '@/services/supabase';
import { AudioWaveform } from '@/components/AudioWaveform';
import { SelfVideoPlayer } from '@/components/SelfVideoPlayer';
import Svg, { Circle } from 'react-native-svg';
import { CircularTimer } from '@/components/CircularTimer';
import { getFrameworkReminder } from '@/constants/frameworkSteps';

// SVG ring constants for the review "waveform inside ring" layout
const RING_SIZE = 280;
const RING_STROKE = 7;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

type Stage = 'prep' | 'speaking' | 'review' | 'processing';

function formatCountdown(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export default function SessionScreen() {
  const params = useLocalSearchParams<{
    topicId: string;
    exerciseType?: string;
    selfVideo?: string;
    title: string;
    prompt: string;
    category: string;
    difficulty: string;
    prepSeconds?: string;
    speakingSeconds?: string;
    framework?: string;
  }>();

  const rawExerciseType = Array.isArray(params.exerciseType)
    ? params.exerciseType[0]
    : params.exerciseType;
  const rawSelfVideo = Array.isArray(params.selfVideo) ? params.selfVideo[0] : params.selfVideo;
  const canUseSelfVideo = Platform.OS !== 'web' && supportsSelfVideo(rawExerciseType);

  const prepLimit = parseInt(params.prepSeconds || '30', 10);
  const speakingLimit = parseInt(params.speakingSeconds || '120', 10);

  const [stage, setStage] = useState<Stage>('prep');
  const [selfVideoEnabled, setSelfVideoEnabled] = useState(
    canUseSelfVideo && rawSelfVideo === '1'
  );
  const [cameraReady, setCameraReady] = useState(false);
  const [awaitingCameraStart, setAwaitingCameraStart] = useState(false);
  const [prepTimeLeft, setPrepTimeLeft] = useState(prepLimit);
  const [speakingTimeLeft, setSpeakingTimeLeft] = useState(speakingLimit);
  const [meteringLevels, setMeteringLevels] = useState<number[]>([]);
  const [capturedMeteringLevels, setCapturedMeteringLevels] = useState<number[]>([]);
  const [recordedUri, setRecordedUri] = useState<string | null>(null);
  const [recordedVideoUri, setRecordedVideoUri] = useState<string | null>(null);

  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [micPermission, requestMicPermission] = useMicrophonePermissions();

  // Playback state during review
  const [isPlayingReview, setIsPlayingReview] = useState(false);
  const [reviewPositionSec, setReviewPositionSec] = useState(0);
  const [reviewDurationSec, setReviewDurationSec] = useState(0);

  // Processing state
  const [processStageMessage, setProcessStageMessage] = useState('Uploading recording...');
  const [processProgress, setProcessProgress] = useState(10);

  const prepIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const speakingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cameraRef = useRef<CameraView | null>(null);
  const recordingPromiseRef = useRef<Promise<{ uri: string } | undefined> | null>(null);
  const isVideoRecordingRef = useRef(false);
  const videoStartTimeRef = useRef(0);
  const isStartingRef = useRef(false);
  const startSpeakingSessionRef = useRef<() => void>(() => {});
  const finishSpeakingSessionRef = useRef<() => void>(() => {});
  const retryPermissionsRef = useRef<() => void>(() => {});

  // Framework reminder steps & category-fit label (shown only during prep)
  const rawFramework = Array.isArray(params.framework) ? params.framework[0] : params.framework;
  const rawCategory = Array.isArray(params.category) ? params.category[0] : params.category;
  const frameworkReminder = getFrameworkReminder(rawFramework, rawCategory);

  const hasVideoPermissions = Boolean(cameraPermission?.granted && micPermission?.granted);

  const ensureVideoPermissions = useCallback(async (): Promise<boolean> => {
    const camRes = cameraPermission?.granted
      ? cameraPermission
      : await requestCameraPermission();
    const micRes = micPermission?.granted
      ? micPermission
      : await requestMicPermission();

    if (camRes?.granted && micRes?.granted) {
      return true;
    }

    const canAskAgain =
      (camRes?.canAskAgain ?? true) && (micRes?.canAskAgain ?? true);

    Alert.alert(
      'Camera & Microphone Needed',
      'Self-video requires camera and microphone access. You can open Settings or continue in audio-only mode.',
      [
        {
          text: 'Use Audio Only',
          style: 'cancel',
          onPress: () => {
            setSelfVideoEnabled(false);
            setAwaitingCameraStart(false);
            if (canUseSelfVideo) {
              void setExerciseSelfVideo(rawExerciseType, false);
            }
          },
        },
        ...(canAskAgain
          ? [
              {
                text: 'Try Again',
                onPress: () => {
                  retryPermissionsRef.current();
                },
              },
            ]
          : [
              {
                text: 'Open Settings',
                onPress: () => {
                  void Linking.openSettings();
                },
              },
            ]),
      ]
    );
    return false;
  }, [
    cameraPermission,
    micPermission,
    requestCameraPermission,
    requestMicPermission,
    canUseSelfVideo,
    rawExerciseType,
  ]);

  useEffect(() => {
    retryPermissionsRef.current = () => {
      void ensureVideoPermissions();
    };
  }, [ensureVideoPermissions]);

  useEffect(() => {
    if (canUseSelfVideo && selfVideoEnabled && !hasVideoPermissions) {
      void ensureVideoPermissions();
    }
  }, [canUseSelfVideo, selfVideoEnabled, hasVideoPermissions, ensureVideoPermissions]);

  // Clean up audio & timers on unmount
  useEffect(() => {
    return () => {
      if (prepIntervalRef.current) clearInterval(prepIntervalRef.current);
      if (speakingIntervalRef.current) clearInterval(speakingIntervalRef.current);
      audioService.stopRecording().catch(() => {});
      audioService.stopSound();
    };
  }, []);

  // Clean up active camera recording if screen unmounts
  useEffect(() => {
    const camera = cameraRef.current;
    return () => {
      if (isVideoRecordingRef.current) {
        isVideoRecordingRef.current = false;
        camera?.stopRecording();
      }
    };
  }, [cameraReady]);

  // 1. Preparation Countdown

  useEffect(() => {
    if (stage === 'prep') {
      if (prepLimit <= 0) {
        startSpeakingSessionRef.current();
        return;
      }

      prepIntervalRef.current = setInterval(() => {
        setPrepTimeLeft((prev) => {
          if (prev <= 1) {
            if (prepIntervalRef.current) clearInterval(prepIntervalRef.current);
            startSpeakingSessionRef.current();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);

      return () => {
        if (prepIntervalRef.current) clearInterval(prepIntervalRef.current);
      };
    }
  }, [stage, prepLimit]);

  const startSpeakingCountdown = useCallback(() => {
    if (speakingIntervalRef.current) clearInterval(speakingIntervalRef.current);
    speakingIntervalRef.current = setInterval(() => {
      setSpeakingTimeLeft((prev) => {
        if (prev <= 1) {
          if (speakingIntervalRef.current) clearInterval(speakingIntervalRef.current);
          finishSpeakingSessionRef.current();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }, []);

  const beginVideoCapture = useCallback(() => {
    if (!cameraRef.current || isVideoRecordingRef.current) return;
    isVideoRecordingRef.current = true;
    videoStartTimeRef.current = Date.now();
    setAwaitingCameraStart(false);

    recordingPromiseRef.current = cameraRef.current.recordAsync({
      maxDuration: speakingLimit,
    });
    startSpeakingCountdown();
  }, [speakingLimit, startSpeakingCountdown]);

  useEffect(() => {
    if (stage === 'speaking' && awaitingCameraStart && cameraReady && cameraRef.current) {
      beginVideoCapture();
    }
  }, [stage, awaitingCameraStart, cameraReady, beginVideoCapture]);

  // Transition from Prep to Speaking
  const startAudioOnlySpeaking = async () => {
    const hasPermission = await audioService.requestPermissions();
    if (!hasPermission) {
      Alert.alert(
        'Microphone Permission Required',
        'Clario needs microphone access to record and analyze your articulation practice.'
      );
      router.back();
      return;
    }

    setStage('speaking');
    setSpeakingTimeLeft(speakingLimit);

    try {
      await audioService.startRecording((state) => {
        setMeteringLevels(state.meteringLevels);
      });
      startSpeakingCountdown();
    } catch (err) {
      console.error('Failed to start recording:', err);
      Alert.alert('Recording Error', 'Unable to initialize microphone. Please check settings.');
      router.back();
    }
  };

  const startSpeakingSession = async () => {
    if (isStartingRef.current) return;
    isStartingRef.current = true;
    if (prepIntervalRef.current) clearInterval(prepIntervalRef.current);

    try {
      if (canUseSelfVideo && selfVideoEnabled) {
        const granted = await ensureVideoPermissions();
        if (!granted) {
          // User can switch to audio-only via the alert or toggle during prep.
          return;
        }

        setStage('speaking');
        setSpeakingTimeLeft(speakingLimit);
        setRecordedUri(null);
        setRecordedVideoUri(null);

        if (cameraReady && cameraRef.current) {
          beginVideoCapture();
        } else {
          setAwaitingCameraStart(true);
        }
        return;
      }

      await startAudioOnlySpeaking();
    } finally {
      isStartingRef.current = false;
    }
  };

  // Finish speaking early or on timer end
  const finishSpeakingSession = async () => {
    if (speakingIntervalRef.current) clearInterval(speakingIntervalRef.current);
    setAwaitingCameraStart(false);

    if (isVideoRecordingRef.current) {
      isVideoRecordingRef.current = false;
      try {
        cameraRef.current?.stopRecording();
        const result = await recordingPromiseRef.current;
        recordingPromiseRef.current = null;

        if (result?.uri) {
          const elapsed =
            videoStartTimeRef.current > 0
              ? Math.round((Date.now() - videoStartTimeRef.current) / 1000)
              : speakingLimit - speakingTimeLeft;
          setRecordedVideoUri(result.uri);
          setRecordedUri(null);
          setReviewDurationSec(Math.max(elapsed, 1));
          setReviewPositionSec(0);
          setIsPlayingReview(false);
          setStage('review');
        } else {
          Alert.alert('Error', 'No video recording captured. Try again.');
          router.back();
        }
      } catch (err) {
        console.error('Error stopping video recording:', err);
        Alert.alert('Error', 'Failed to save video recording.');
        router.back();
      }
      return;
    }

    try {
      const uri = await audioService.stopRecording();
      if (uri) {
        setRecordedUri(uri);
        setRecordedVideoUri(null);
        setCapturedMeteringLevels(meteringLevels.slice(-28));
        const actualDur = Math.round(audioService.getRecordedDuration());
        const fallbackDur = speakingLimit - speakingTimeLeft;
        const recordedDur = actualDur > 0 ? actualDur : fallbackDur;
        setReviewDurationSec(Math.max(recordedDur, 1));
        setReviewPositionSec(0);
        setIsPlayingReview(false);
        setStage('review');
      } else {
        Alert.alert('Error', 'No recording data captured. Try again.');
        router.back();
      }
    } catch (err) {
      console.error('Error stopping recording:', err);
      Alert.alert('Error', 'Failed to save recording.');
      router.back();
    }
  };

  const handleToggleSelfVideoInPrep = async () => {
    if (!canUseSelfVideo || stage !== 'prep') return;
    if (selfVideoEnabled) {
      setSelfVideoEnabled(false);
      setCameraReady(false);
      void setExerciseSelfVideo(rawExerciseType, false);
      return;
    }
    const granted = await ensureVideoPermissions();
    if (granted) {
      setSelfVideoEnabled(true);
      void setExerciseSelfVideo(rawExerciseType, true);
    }
  };

  useEffect(() => {
    startSpeakingSessionRef.current = startSpeakingSession;
    finishSpeakingSessionRef.current = finishSpeakingSession;
  });

  // Play / Pause Review Audio
  const togglePlayReview = async () => {
    if (!recordedUri) return;

    if (isPlayingReview) {
      audioService.pauseSound();
      setIsPlayingReview(false);
    } else {
      if (audioService.hasPlayer() && reviewPositionSec > 0) {
        audioService.resumeSound();
        setIsPlayingReview(true);
      } else {
        setIsPlayingReview(true);
        await audioService.playSound(recordedUri, (status) => {
          setReviewPositionSec(status.positionMillis / 1000);
          // Do NOT override reviewDurationSec from durationMillis: the expo-audio encoder
          // appends a silent tail frame after stop(), inflating duration by ~1-2 s.
          // The wall-clock value set by finishSpeakingSession() is the authoritative one.
          if (status.didJustFinish) {
            setIsPlayingReview(false);
            setReviewPositionSec(0);
          }
        });
      }
    }
  };

  const handleReviewSeek = async (targetSec: number) => {
    setReviewPositionSec(targetSec);
    if (audioService.hasPlayer()) {
      await audioService.seekSound(targetSec * 1000);
    }
  };

  // Re-record
  const handleReRecord = async () => {
    audioService.stopSound();
    deleteTempVideo(recordedVideoUri);
    setIsPlayingReview(false);
    setRecordedUri(null);
    setRecordedVideoUri(null);
    setCameraReady(false);
    setPrepTimeLeft(prepLimit);
    setStage('prep');
  };

  // Submit recording for AI evaluation
  const handleSubmitEvaluation = async () => {
    const uploadUri = recordedVideoUri || recordedUri;
    if (!uploadUri) return;
    audioService.stopSound();
    setStage('processing');

    try {
      const userId = await getOrCreateUserId();
      const topicId = params.topicId ? parseInt(params.topicId, 10) : undefined;

      setProcessStageMessage('Uploading speech recording...');
      setProcessProgress(20);

      const uploadRes = await sessionsService.uploadSpeechSession(uploadUri, userId, topicId);
      const sessionId = uploadRes.session_id;

      if (recordedVideoUri) {
        try {
          await saveSessionVideo(sessionId, recordedVideoUri);
          setRecordedVideoUri(null);
        } catch (saveErr) {
          console.warn('Failed to store local self-video:', saveErr);
        }
      }

      // Poll asynchronous evaluation status
      await evaluationsService.pollEvaluationStatus(sessionId, (status) => {
        if (status.stage === 'transcribing') {
          setProcessStageMessage('Transcribing speech & detecting filler patterns...');
          setProcessProgress(45);
        } else if (status.stage === 'analyzing_acoustics') {
          setProcessStageMessage('Analyzing acoustic cadence, pauses & stability...');
          setProcessProgress(70);
        } else if (status.stage === 'evaluating') {
          setProcessStageMessage('Evaluating articulation dimensions & coaching insights...');
          setProcessProgress(90);
        }
      });

      setProcessStageMessage('Finalizing evaluation report...');
      setProcessProgress(100);

      // Navigate to evaluation screen
      router.replace({
        pathname: '/evaluation/[sessionId]',
        params: { sessionId },
      });
    } catch (err: any) {
      console.error('Evaluation pipeline failed:', err);
      Alert.alert(
        'Evaluation Error',
        err.message || 'Something went wrong during speech analysis. Please try again.',
        [{ text: 'OK', onPress: () => setStage('review') }]
      );
    }
  };

  const showLiveCamera =
    canUseSelfVideo &&
    selfVideoEnabled &&
    hasVideoPermissions &&
    (stage === 'prep' || stage === 'speaking');

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          stage === 'processing' && styles.scrollContentCentered,
        ]}
      >
        {/* Topic Context Card: Hidden during evaluation */}
        {stage !== 'processing' && (
          <View style={styles.topicCard}>
            <View style={styles.badgeRow}>
              <View style={styles.categoryBadge}>
                <Text style={styles.categoryBadgeText}>{(params.category || 'Challenge').toUpperCase()}</Text>
              </View>
              <View style={styles.difficultyBadge}>
                <Text style={styles.difficultyText}>{params.difficulty || 'Intermediate'}</Text>
              </View>
            </View>
            <Text style={styles.topicTitle}>{params.title}</Text>
            <View style={styles.promptContainer}>
              <Text style={styles.topicPrompt}>{params.prompt}</Text>
            </View>
          </View>
        )}

        {/* STAGE 1 PREP: Framework reminder card */}
        {stage === 'prep' && (
          <View style={styles.reminderCard}>
            <View style={styles.reminderHeader}>
              <Text style={styles.reminderEyebrow}>Framework Guide:</Text>
              <Text style={styles.reminderFrameworkName}>{frameworkReminder.name}</Text>
              <Text style={styles.reminderTitle}>{frameworkReminder.headline}</Text>
            </View>
            {frameworkReminder.steps.map((step, idx) => (
              <View key={idx} style={styles.reminderRow}>
                <View style={styles.reminderBullet}>
                  <Text style={styles.reminderBulletText}>{idx + 1}</Text>
                </View>
                <View style={styles.reminderTextCol}>
                  <Text style={styles.reminderLabel}>{step.label}</Text>
                  <Text style={styles.reminderQuestion}>{step.question}</Text>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* Shared Front-Camera Preview (mounted across Prep -> Speaking to avoid flicker) */}
        {showLiveCamera && (
          <View style={styles.cameraStageWrap}>
            <View
              style={[
                styles.cameraFrame,
                stage === 'speaking' && styles.cameraFrameRecording,
              ]}
            >
              <CameraView
                ref={cameraRef}
                style={StyleSheet.absoluteFill}
                facing="front"
                mode="video"
                mirror
                onCameraReady={() => setCameraReady(true)}
              />

              <View style={styles.cameraOverlayTop}>
                <View
                  style={[
                    styles.cameraStatusPill,
                    stage === 'speaking' && styles.cameraStatusPillRec,
                  ]}
                >
                  {stage === 'speaking' && <View style={styles.pulsingDot} />}
                  <Text style={styles.cameraStatusText}>
                    {stage === 'speaking'
                      ? awaitingCameraStart
                        ? 'STARTING...'
                        : `REC · ${formatCountdown(speakingTimeLeft)}`
                      : `PREP · ${formatCountdown(prepTimeLeft)}`}
                  </Text>
                </View>

                {stage === 'prep' && (
                  <TouchableOpacity
                    style={styles.cameraTogglePill}
                    activeOpacity={0.8}
                    onPress={handleToggleSelfVideoInPrep}
                    accessibilityRole="button"
                    accessibilityLabel="Switch to audio-only mode"
                  >
                    <VideoOff size={14} color={Colors.dark.text} />
                    <Text style={styles.cameraTogglePillText}>Audio only</Text>
                  </TouchableOpacity>
                )}
              </View>

              {!cameraReady && (
                <View style={styles.cameraLoadingOverlay}>
                  <ActivityIndicator size="small" color={Colors.dark.text} />
                  <Text style={styles.cameraLoadingText}>Starting camera...</Text>
                </View>
              )}
            </View>
          </View>
        )}

        {/* STAGE 1: PREPARATION COUNTDOWN */}
        {stage === 'prep' && (
          <View style={styles.stageContainer}>
            {!showLiveCamera && (
              <>
                <CircularTimer
                  phase="prep"
                  remainingSec={prepTimeLeft}
                  totalSec={prepLimit}
                />
                {canUseSelfVideo && (
                  <TouchableOpacity
                    style={styles.prepVideoEnableBtn}
                    activeOpacity={0.8}
                    onPress={handleToggleSelfVideoInPrep}
                    accessibilityRole="button"
                    accessibilityLabel="Turn on self-video recording"
                  >
                    <Video size={16} color={Colors.dark.accent} />
                    <Text style={styles.prepVideoEnableText}>Turn on self-video</Text>
                  </TouchableOpacity>
                )}
              </>
            )}

            <TouchableOpacity
              style={styles.primaryActionButton}
              activeOpacity={0.8}
              onPress={startSpeakingSession}
            >
              {selfVideoEnabled ? (
                <Video size={20} color={Colors.dark.background} />
              ) : (
                <Mic size={20} color={Colors.dark.background} />
              )}
              <Text style={styles.primaryActionText}>Start Speaking Now</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* STAGE 2: LIVE SPEAKING SESSION */}
        {stage === 'speaking' && (
          <View style={styles.stageContainer}>
            {!showLiveCamera && (
              <>
                <View style={styles.recordingBanner}>
                  <View style={styles.pulsingDot} />
                  <Text style={styles.recordingBannerText}>RECORDING ACTIVE</Text>
                </View>

                <CircularTimer
                  phase="speaking"
                  remainingSec={speakingTimeLeft}
                  totalSec={speakingLimit}
                  meteringLevels={meteringLevels}
                />
              </>
            )}

            <TouchableOpacity
              style={[styles.primaryActionButton, styles.stopButton]}
              activeOpacity={0.8}
              onPress={finishSpeakingSession}
              disabled={awaitingCameraStart}
            >
              <Square size={18} color="#ffffff" fill="#ffffff" />
              <Text style={[styles.primaryActionText, { color: '#ffffff' }]}>Finish Early</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* STAGE 3: REVIEW RECORDING */}
        {stage === 'review' && (
          <View style={styles.stageContainer}>
            <Text style={styles.reviewTitle}>Recording Captured</Text>
            <Text style={styles.reviewSubtitle}>
              {recordedVideoUri
                ? 'Review your video or submit speech for 7-dimension AI evaluation.'
                : 'Listen back or submit for comprehensive 7-dimension speech evaluation.'}
            </Text>

            {recordedVideoUri ? (
              <SelfVideoPlayer
                uri={recordedVideoUri}
                totalDurationSec={reviewDurationSec}
              />
            ) : (
              /* Duration ring with AudioWaveform centred inside */
              <View style={styles.reviewRingWrapper}>
                <Svg width={RING_SIZE} height={RING_SIZE}>
                  {/* Track */}
                  <Circle
                    cx={RING_SIZE / 2}
                    cy={RING_SIZE / 2}
                    r={RING_RADIUS}
                    stroke={Colors.dark.surfaceHighlight}
                    strokeWidth={RING_STROKE}
                    fill="none"
                  />
                  {/* Progress arc — follows playback position */}
                  <Circle
                    cx={RING_SIZE / 2}
                    cy={RING_SIZE / 2}
                    r={RING_RADIUS}
                    stroke={Colors.dark.success}
                    strokeWidth={RING_STROKE}
                    fill="none"
                    strokeDasharray={`${RING_CIRCUMFERENCE} ${RING_CIRCUMFERENCE}`}
                    strokeDashoffset={
                      reviewDurationSec > 0
                        ? RING_CIRCUMFERENCE * (1 - reviewPositionSec / reviewDurationSec)
                        : RING_CIRCUMFERENCE
                    }
                    strokeLinecap="round"
                    rotation="-90"
                    origin={`${RING_SIZE / 2}, ${RING_SIZE / 2}`}
                  />
                </Svg>

                {/* Waveform + play/pause centred inside the ring */}
                <View style={styles.reviewRingInner}>
                  <AudioWaveform
                    currentPositionSec={reviewPositionSec}
                    totalDurationSec={reviewDurationSec}
                    isPlaying={isPlayingReview}
                    onSeek={handleReviewSeek}
                    onTogglePlay={togglePlayReview}
                    waveformData={capturedMeteringLevels.length > 0 ? capturedMeteringLevels : undefined}
                  />
                </View>
              </View>
            )}

            <View style={styles.reviewActionsRow}>
              <TouchableOpacity style={styles.secondaryButton} onPress={handleReRecord}>
                <RotateCcw size={16} color={Colors.dark.textSecondary} />
                <Text style={styles.secondaryButtonText}>Re-record</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.submitButton} onPress={handleSubmitEvaluation}>
                <Text style={styles.submitButtonText}>Submit for Evaluation</Text>
                <ArrowRight size={16} color={Colors.dark.background} />
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* STAGE 4: PROCESSING EVALUATION */}
        {stage === 'processing' && (
          <View style={styles.processingContainer}>
            <View style={styles.spinnerWrapper}>
              <ActivityIndicator size="large" color={Colors.dark.accent} />
            </View>
            <Text style={styles.processingTitle}>Evaluating Articulation</Text>
            <Text style={styles.processingStage}>{processStageMessage}</Text>

            <View style={styles.processingTrack}>
              <View style={[styles.processingFill, { width: `${processProgress}%` }]} />
            </View>

            <View style={styles.processingMetaRow}>
              <Text style={styles.processingPercent}>{processProgress}%</Text>
              <Text style={styles.processingHint}>Analyzing clarity, cadence & structure</Text>
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.dark.background,
  },
  scrollContent: {
    padding: Spacing.four,
    paddingBottom: Spacing.eight,
    maxWidth: 640,
    alignSelf: 'center',
    width: '100%',
  },
  scrollContentCentered: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: Spacing.eight,
  },
  topicCard: {
    backgroundColor: Colors.dark.surface,
    borderRadius: 20,
    padding: Spacing.five,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    marginBottom: Spacing.five,
  },
  badgeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.three,
  },
  categoryBadge: {
    backgroundColor: 'rgba(96, 165, 250, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(96, 165, 250, 0.25)',
    paddingHorizontal: Spacing.two + 4,
    paddingVertical: 4,
    borderRadius: 999,
  },
  categoryBadgeText: {
    ...Typography.labelSmall,
    color: Colors.dark.accent,
    fontSize: 10,
    fontFamily: Fonts.sansBold,
    letterSpacing: 0.5,
  },
  difficultyBadge: {
    backgroundColor: Colors.dark.surfaceHighlight,
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: 3,
    borderRadius: 6,
  },
  difficultyText: {
    ...Typography.labelSmall,
    color: Colors.dark.textSecondary,
    fontSize: 11,
  },
  topicTitle: {
    ...Typography.titleLarge,
    color: Colors.dark.text,
    marginBottom: Spacing.two,
    letterSpacing: -0.3,
  },
  promptContainer: {
    borderLeftWidth: 3,
    borderLeftColor: Colors.dark.accent,
    paddingLeft: Spacing.three,
    marginVertical: Spacing.two,
  },
  topicPrompt: {
    ...Typography.bodyLarge,
    color: Colors.dark.textSecondary,
    lineHeight: 24,
  },
  frameworkBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(96, 165, 250, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(96, 165, 250, 0.15)',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: 10,
    marginTop: Spacing.two,
  },
  frameworkText: {
    ...Typography.bodySmall,
    color: Colors.dark.accent,
    fontFamily: Fonts.sansSemiBold,
    flex: 1,
  },
  stageContainer: {
    alignItems: 'center',
    paddingVertical: Spacing.four,
  },
  // Framework reminder card
  reminderCard: {
    width: '100%',
    backgroundColor: Colors.dark.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    padding: Spacing.four,
    marginBottom: Spacing.four,
    gap: Spacing.three,
  },
  reminderHeader: {
    gap: 3,
    paddingBottom: Spacing.two,
    borderBottomWidth: 1,
    borderBottomColor: Colors.dark.border,
  },
  reminderEyebrow: {
    ...Typography.labelSmall,
    color: Colors.dark.textSecondary,
    fontSize: 11,
    letterSpacing: 0.2,
    textTransform: 'none',
  },
  reminderFrameworkName: {
    ...Typography.titleSmall,
    color: Colors.dark.accent,
    fontFamily: Fonts.sansBold,
  },
  reminderTitle: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
    lineHeight: 18,
    marginTop: 2,
  },
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.three,
  },
  reminderBullet: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(96, 165, 250, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(96, 165, 250, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  reminderBulletText: {
    fontFamily: Fonts.sansExtraBold,
    fontSize: 11,
    color: Colors.dark.accent,
  },
  reminderTextCol: {
    flex: 1,
  },
  reminderLabel: {
    ...Typography.bodyMedium,
    color: Colors.dark.text,
    fontFamily: Fonts.sansBold,
  },
  reminderQuestion: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
    marginTop: 1,
    lineHeight: 18,
  },
  stageInstruction: {
    ...Typography.bodyMedium,
    color: Colors.dark.textSecondary,
    textAlign: 'center',
    marginBottom: Spacing.six,
    paddingHorizontal: Spacing.four,
    lineHeight: 22,
  },
  primaryActionButton: {
    backgroundColor: Colors.dark.text,
    height: MinTouchTarget + 6,
    paddingHorizontal: Spacing.six,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    width: '100%',
  },
  primaryActionText: {
    ...Typography.titleSmall,
    color: Colors.dark.background,
    fontFamily: Fonts.sansBold,
  },
  recordingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    paddingHorizontal: Spacing.three + 2,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
    marginBottom: Spacing.two,
  },
  pulsingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.dark.recording,
  },
  recordingBannerText: {
    ...Typography.labelSmall,
    color: Colors.dark.recording,
    fontFamily: Fonts.sansBold,
    letterSpacing: 0.5,
  },
  stopButton: {
    backgroundColor: Colors.dark.recording,
    marginTop: Spacing.two,
  },
  reviewTitle: {
    ...Typography.titleLarge,
    color: Colors.dark.text,
    marginBottom: 4,
  },
  reviewSubtitle: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
    textAlign: 'center',
    marginBottom: Spacing.three,
    paddingHorizontal: Spacing.two,
  },
  reviewRingWrapper: {
    width: RING_SIZE,
    height: RING_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: Spacing.three,
  },
  reviewRingInner: {
    position: 'absolute',
    width: RING_SIZE - RING_STROKE * 2 - 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reviewActionsRow: {
    flexDirection: 'row',
    gap: Spacing.three,
    width: '100%',
    marginTop: Spacing.three,
  },
  secondaryButton: {
    flex: 1,
    height: MinTouchTarget + 4,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.dark.borderLight,
    backgroundColor: Colors.dark.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  secondaryButtonText: {
    ...Typography.bodyMedium,
    color: Colors.dark.textSecondary,
    fontFamily: Fonts.sansSemiBold,
  },
  submitButton: {
    flex: 2,
    height: MinTouchTarget + 4,
    borderRadius: 14,
    backgroundColor: Colors.dark.text,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  submitButtonText: {
    ...Typography.bodyMedium,
    color: Colors.dark.background,
    fontFamily: Fonts.sansBold,
  },
  processingContainer: {
    backgroundColor: Colors.dark.surface,
    borderRadius: 24,
    padding: Spacing.seven,
    borderWidth: 1,
    borderColor: Colors.dark.borderLight,
    alignItems: 'center',
    width: '100%',
  },
  spinnerWrapper: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(96, 165, 250, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.four,
  },
  processingTitle: {
    ...Typography.titleLarge,
    color: Colors.dark.text,
    marginBottom: 6,
    textAlign: 'center',
  },
  processingStage: {
    ...Typography.bodyMedium,
    color: Colors.dark.textSecondary,
    textAlign: 'center',
    marginBottom: Spacing.six,
    minHeight: 22,
  },
  processingTrack: {
    width: '100%',
    height: 6,
    backgroundColor: Colors.dark.surfaceElevated,
    borderRadius: 3,
    overflow: 'hidden',
    marginBottom: Spacing.two,
  },
  processingFill: {
    height: '100%',
    backgroundColor: Colors.dark.accent,
    borderRadius: 3,
  },
  processingMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    alignItems: 'center',
    marginTop: Spacing.one,
  },
  processingPercent: {
    ...Typography.labelSmall,
    color: Colors.dark.accent,
    fontFamily: Fonts.sansBold,
    fontVariant: ['tabular-nums'],
  },
  processingHint: {
    ...Typography.labelSmall,
    color: Colors.dark.textMuted,
    fontSize: 11,
  },
  cameraStageWrap: {
    alignItems: 'center',
    marginBottom: Spacing.three,
  },
  cameraFrame: {
    width: '100%',
    maxWidth: 340,
    aspectRatio: 3 / 4,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#000000',
    borderWidth: 1.5,
    borderColor: Colors.dark.borderLight,
    position: 'relative',
  },
  cameraFrameRecording: {
    borderColor: 'rgba(239, 68, 68, 0.65)',
  },
  cameraOverlayTop: {
    position: 'absolute',
    top: Spacing.three,
    left: Spacing.three,
    right: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  cameraStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.three,
    minHeight: 36,
    borderRadius: 999,
    backgroundColor: 'rgba(2, 6, 23, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  cameraStatusPillRec: {
    backgroundColor: 'rgba(127, 29, 29, 0.84)',
    borderColor: 'rgba(239, 68, 68, 0.5)',
  },
  cameraStatusText: {
    ...Typography.labelSmall,
    color: Colors.dark.text,
    fontFamily: Fonts.sansBold,
    fontVariant: ['tabular-nums'],
    letterSpacing: 0.4,
  },
  cameraTogglePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.three,
    minHeight: 40,
    borderRadius: 999,
    backgroundColor: 'rgba(2, 6, 23, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  cameraTogglePillText: {
    ...Typography.bodySmall,
    color: Colors.dark.text,
    fontFamily: Fonts.sansSemiBold,
  },
  cameraLoadingOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(2, 6, 23, 0.78)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
  },
  cameraLoadingText: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
  },
  prepVideoEnableBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: MinTouchTarget,
    paddingHorizontal: Spacing.four,
    borderRadius: 12,
    backgroundColor: Colors.dark.surface,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    marginBottom: Spacing.three,
  },
  prepVideoEnableText: {
    ...Typography.labelLarge,
    color: Colors.dark.accent,
  },
});
