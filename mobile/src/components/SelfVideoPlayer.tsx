import React, { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  LayoutChangeEvent,
} from 'react-native';
import { useEventListener } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Play, Pause, Maximize2, Trash2 } from 'lucide-react-native';
import { Colors, Spacing, Typography, MinTouchTarget } from '@/constants/theme';

export interface SelfVideoPlayerHandle {
  seekAndPlay: (startSec: number, stopAtSec?: number | null) => void;
  pause: () => void;
}

interface SelfVideoPlayerProps {
  uri: string;
  totalDurationSec?: number;
  onPositionChange?: (positionSec: number) => void;
  onPlayingChange?: (isPlaying: boolean) => void;
  onDelete?: () => void;
}

function formatTime(secs: number): string {
  if (!secs || Number.isNaN(secs) || secs < 0) return '0:00';
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export const SelfVideoPlayer = forwardRef<SelfVideoPlayerHandle, SelfVideoPlayerProps>(
  function SelfVideoPlayer(
    { uri, totalDurationSec = 0, onPositionChange, onPlayingChange, onDelete },
    ref
  ) {
    const videoViewRef = useRef<VideoView | null>(null);
    const segmentStopAtSecRef = useRef<number | null>(null);

    const [isPlaying, setIsPlaying] = useState(false);
    const [currentTimeSec, setCurrentTimeSec] = useState(0);
    const [loadedDurationSec, setLoadedDurationSec] = useState(0);
    const [trackWidth, setTrackWidth] = useState(0);

    const player = useVideoPlayer(uri, (p) => {
      p.timeUpdateEventInterval = 0.1;
    });

    useEventListener(player, 'sourceLoad', (payload) => {
      if (payload.duration > 0) {
        setLoadedDurationSec(payload.duration);
      }
    });

    useEventListener(player, 'playingChange', ({ isPlaying: playing }) => {
      setIsPlaying(playing);
      onPlayingChange?.(playing);
    });

    useEventListener(player, 'timeUpdate', ({ currentTime }) => {
      setCurrentTimeSec(currentTime);
      onPositionChange?.(currentTime);

      if (
        segmentStopAtSecRef.current !== null &&
        player.playing &&
        currentTime >= segmentStopAtSecRef.current
      ) {
        segmentStopAtSecRef.current = null;
        player.pause();
      }
    });

    useEventListener(player, 'playToEnd', () => {
      segmentStopAtSecRef.current = null;
      setIsPlaying(false);
      setCurrentTimeSec(0);
      player.currentTime = 0;
      onPlayingChange?.(false);
      onPositionChange?.(0);
    });

    const effectiveDuration =
      loadedDurationSec > 0
        ? loadedDurationSec
        : player.duration > 0
          ? player.duration
          : Math.max(totalDurationSec, 1);

    const progressRatio =
      effectiveDuration > 0
        ? Math.min(Math.max(currentTimeSec / effectiveDuration, 0), 1)
        : 0;

    useImperativeHandle(ref, () => ({
      seekAndPlay: (startSec: number, stopAtSec?: number | null) => {
        segmentStopAtSecRef.current =
          stopAtSec != null && stopAtSec > startSec ? stopAtSec : null;
        const clamped = Math.max(0, startSec);
        player.currentTime = clamped;
        setCurrentTimeSec(clamped);
        onPositionChange?.(clamped);
        player.play();
      },
      pause: () => {
        segmentStopAtSecRef.current = null;
        player.pause();
      },
    }));

    const handleTogglePlay = () => {
      segmentStopAtSecRef.current = null;
      if (isPlaying) {
        player.pause();
      } else {
        player.play();
      }
    };

    const handleTrackLayout = (e: LayoutChangeEvent) => {
      setTrackWidth(e.nativeEvent.layout.width);
    };

    const handleSeekPress = (locationX: number) => {
      if (trackWidth <= 0 || effectiveDuration <= 0) return;
      segmentStopAtSecRef.current = null;
      const ratio = Math.max(0, Math.min(1, locationX / trackWidth));
      const targetSec = ratio * effectiveDuration;
      player.currentTime = targetSec;
      setCurrentTimeSec(targetSec);
      onPositionChange?.(targetSec);
    };

    const handleFullscreen = () => {
      videoViewRef.current?.enterFullscreen().catch(() => {});
    };

    return (
      <View style={styles.card}>
        <Pressable
          style={styles.videoFrame}
          onPress={handleTogglePlay}
          accessibilityRole="button"
          accessibilityLabel={isPlaying ? 'Pause video' : 'Play video'}
        >
          <VideoView
            ref={videoViewRef}
            player={player}
            style={styles.video}
            contentFit="cover"
            nativeControls={false}
            surfaceType="textureView"
            fullscreenOptions={{ enable: true }}
          />
          {!isPlaying && (
            <View pointerEvents="none" style={styles.centerPlayOverlay}>
              <View style={styles.centerPlayBadge}>
                <Play size={26} color={Colors.dark.text} fill={Colors.dark.text} />
              </View>
            </View>
          )}
          <TouchableOpacity
            style={styles.fullscreenBtn}
            onPress={handleFullscreen}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Enter fullscreen video"
          >
            <Maximize2 size={16} color={Colors.dark.text} />
          </TouchableOpacity>
        </Pressable>

        <View style={styles.controlsArea}>
          <Pressable
            style={styles.scrubberHitArea}
            onLayout={handleTrackLayout}
            onPress={(e) => handleSeekPress(e.nativeEvent.locationX)}
            accessibilityRole="adjustable"
            accessibilityLabel="Seek video playback"
          >
            <View style={styles.scrubberTrack}>
              <View style={[styles.scrubberFill, { width: `${progressRatio * 100}%` }]} />
            </View>
          </Pressable>

          <View style={styles.transportRow}>
            <TouchableOpacity
              style={styles.playButton}
              activeOpacity={0.8}
              onPress={handleTogglePlay}
              accessibilityRole="button"
              accessibilityLabel={isPlaying ? 'Pause video' : 'Play video'}
            >
              {isPlaying ? (
                <Pause size={18} color={Colors.dark.background} fill={Colors.dark.background} />
              ) : (
                <Play size={18} color={Colors.dark.background} fill={Colors.dark.background} />
              )}
            </TouchableOpacity>

            <Text style={styles.timeText}>
              {formatTime(currentTimeSec)} / {formatTime(effectiveDuration)}
            </Text>

            {onDelete ? (
              <TouchableOpacity
                style={styles.deleteBtn}
                activeOpacity={0.75}
                onPress={onDelete}
                accessibilityRole="button"
                accessibilityLabel="Delete local self-video"
              >
                <Trash2 size={15} color={Colors.dark.textSecondary} />
                <Text style={styles.deleteText}>Delete</Text>
              </TouchableOpacity>
            ) : (
              <View style={styles.spacer} />
            )}
          </View>
        </View>
      </View>
    );
  }
);

const styles = StyleSheet.create({
  card: {
    width: '100%',
    backgroundColor: Colors.dark.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    overflow: 'hidden',
    marginVertical: Spacing.three,
  },
  videoFrame: {
    width: '100%',
    aspectRatio: 3 / 4,
    backgroundColor: '#000000',
    position: 'relative',
    overflow: 'hidden',
  },
  video: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  centerPlayOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerPlayBadge: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(2, 6, 23, 0.7)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 3,
  },
  fullscreenBtn: {
    position: 'absolute',
    right: Spacing.three,
    bottom: Spacing.three,
    width: MinTouchTarget,
    height: MinTouchTarget,
    borderRadius: 12,
    backgroundColor: 'rgba(2, 6, 23, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlsArea: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.three,
  },
  scrubberHitArea: {
    height: 36,
    justifyContent: 'center',
  },
  scrubberTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: Colors.dark.surfaceHighlight,
    overflow: 'hidden',
  },
  scrubberFill: {
    height: '100%',
    backgroundColor: Colors.dark.accent,
    borderRadius: 3,
  },
  transportRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
    marginTop: Spacing.one,
  },
  playButton: {
    width: MinTouchTarget,
    height: MinTouchTarget,
    borderRadius: MinTouchTarget / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.dark.text,
  },
  timeText: {
    ...Typography.labelSmall,
    color: Colors.dark.textSecondary,
    fontVariant: ['tabular-nums'],
    flex: 1,
  },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: MinTouchTarget,
    paddingHorizontal: Spacing.three,
    borderRadius: 10,
    backgroundColor: Colors.dark.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  deleteText: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
  },
  spacer: {
    width: MinTouchTarget,
  },
});
