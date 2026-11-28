import React from 'react';
import { View, StyleSheet, TouchableOpacity, Text } from 'react-native';
import { Play, Pause } from 'lucide-react-native';
import { Colors, Spacing, Typography, MinTouchTarget } from '@/constants/theme';

interface AudioWaveformProps {
  currentPositionSec: number;
  totalDurationSec: number;
  isPlaying: boolean;
  onSeek: (positionSec: number) => void;
  onTogglePlay?: () => void;
  waveformData?: number[];
}

export function AudioWaveform({
  currentPositionSec,
  totalDurationSec,
  isPlaying,
  onSeek,
  onTogglePlay,
  waveformData,
}: AudioWaveformProps) {
  // Generate 36 realistic waveform heights if not provided
  const bars = React.useMemo(() => {
    if (waveformData && waveformData.length > 0) return waveformData;
    const defaultBars = [
      0.3, 0.45, 0.2, 0.6, 0.85, 0.7, 0.4, 0.9, 0.95, 0.65,
      0.3, 0.5, 0.75, 0.8, 0.4, 0.25, 0.7, 0.85, 0.9, 0.6,
      0.45, 0.35, 0.7, 0.8, 0.95, 0.5, 0.4, 0.65, 0.8, 0.6,
      0.4, 0.3, 0.5, 0.7, 0.4, 0.25
    ];
    return defaultBars;
  }, [waveformData]);

  const progressRatio = totalDurationSec > 0 ? Math.min(Math.max(currentPositionSec / totalDurationSec, 0), 1) : 0;
  const activeBarIndex = Math.floor(progressRatio * bars.length);

  const formatTime = (secs: number) => {
    if (!secs || isNaN(secs) || secs < 0) return '0:00';
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const remainingSec = Math.max(0, Math.ceil(totalDurationSec - currentPositionSec));
  const countdownText = isPlaying || currentPositionSec > 0
    ? `-${formatTime(remainingSec)}`
    : formatTime(totalDurationSec);

  return (
    <View style={styles.container}>
      {/* Bars visualization */}
      <View style={styles.barsContainer}>
        {bars.map((heightFactor, index) => {
          const isPassed = index <= activeBarIndex;
          const barHeight = Math.max(heightFactor * 42, 6);
          return (
            <TouchableOpacity
              key={index}
              activeOpacity={0.7}
              onPress={() => {
                const targetSec = (index / bars.length) * totalDurationSec;
                onSeek(targetSec);
              }}
              style={styles.barTouchArea}
            >
              <View
                style={[
                  styles.bar,
                  {
                    height: barHeight,
                    backgroundColor: isPassed ? Colors.dark.accent : Colors.dark.surfaceHighlight,
                  },
                ]}
              />
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Time & Transport Controls */}
      {onTogglePlay ? (
        <View style={styles.transportRow}>
          <TouchableOpacity
            style={styles.playButton}
            activeOpacity={0.8}
            onPress={onTogglePlay}
            accessibilityRole="button"
            accessibilityLabel={isPlaying ? 'Pause speech' : 'Play speech'}
          >
            {isPlaying ? (
              <Pause size={18} color={Colors.dark.background} fill={Colors.dark.background} />
            ) : (
              <Play size={18} color={Colors.dark.background} fill={Colors.dark.background} />
            )}
          </TouchableOpacity>

          <Text style={styles.timeText}>
            {formatTime(currentPositionSec)} / {formatTime(totalDurationSec)}
          </Text>
        </View>
      ) : (
        <View style={styles.timeRow}>
          <Text style={styles.timeText}>{formatTime(currentPositionSec)}</Text>
          <Text style={styles.timeText}>{countdownText}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.dark.surface,
    padding: Spacing.four,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    marginVertical: Spacing.three,
  },
  barsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 48,
    paddingHorizontal: Spacing.one,
  },
  barTouchArea: {
    flex: 1,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bar: {
    width: 3.5,
    borderRadius: 2,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: Spacing.two,
  },
  transportRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
    marginTop: Spacing.three,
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
  },
});
