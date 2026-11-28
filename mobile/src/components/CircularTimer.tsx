/**
 * CircularTimer — SVG arc ring with centred content.
 *
 * Prep phase  : shows countdown number inside ring.
 * Speaking phase: shows LiveWaveform bars inside ring.
 * Review phase  : shows checkmark inside completed ring.
 */

import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Colors, Fonts } from '@/constants/theme';

const SIZE = 220;
const STROKE = 7;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

interface Props {
  phase: 'prep' | 'speaking' | 'review';
  remainingSec: number;
  totalSec: number;
  meteringLevels?: number[];
}

export function CircularTimer({ phase, remainingSec, totalSec, meteringLevels = [] }: Props) {
  const progress = totalSec > 0 ? Math.max(0, Math.min(1, remainingSec / totalSec)) : 0;
  // review: show full completed ring (progress = 1)
  const effectiveProgress = phase === 'review' ? 1 : progress;
  const offset = CIRCUMFERENCE * (1 - effectiveProgress);

  const bars = useMemo(() => {
    const count = 20;
    if (phase === 'prep') return [];
    // speaking: live levels; review: frozen snapshot passed in
    const recent = meteringLevels.slice(-count);
    while (recent.length < count) recent.unshift(0.08);
    return recent;
  }, [meteringLevels, phase]);

  // Arc colour
  const arcColor =
    phase === 'speaking'
      ? Colors.dark.recording
      : phase === 'review'
      ? Colors.dark.success
      : Colors.dark.accent;

  return (
    <View style={styles.root}>
      <Svg width={SIZE} height={SIZE}>
        {/* Track */}
        <Circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          stroke={Colors.dark.surfaceHighlight}
          strokeWidth={STROKE}
          fill="none"
        />
        {/* Progress arc */}
        <Circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          stroke={arcColor}
          strokeWidth={STROKE}
          fill="none"
          strokeDasharray={`${CIRCUMFERENCE} ${CIRCUMFERENCE}`}
          strokeDashoffset={offset}          strokeLinecap="round"
          rotation="-90"
          origin={`${SIZE / 2}, ${SIZE / 2}`}
        />
      </Svg>

      {/* Centred inner content */}
      <View style={styles.inner}>
        {phase === 'prep' && (
          <>
            <Text style={styles.countdownNum}>{remainingSec}</Text>
            <Text style={styles.countdownSub}>SECONDS{'\n'}TO PREPARE</Text>
          </>
        )}

        {phase === 'speaking' && (
          <>
            <Text style={styles.speakingTimer}>
              {formatTime(remainingSec)}
            </Text>
            {/* Mini waveform bars */}
            <View style={styles.waveRow}>
              {bars.map((level, i) => {
                const h = Math.max(level * 36, 4);
                return (
                  <View
                    key={i}
                    style={[
                      styles.waveBar,
                      {
                        height: h,
                        opacity: 0.4 + level * 0.6,
                      },
                    ]}
                  />
                );
              })}
            </View>
          </>
        )}

        {phase === 'review' && (
          <View style={styles.waveRow}>
            {(() => {
              const count = 20;
              const recent = meteringLevels.slice(-count);
              while (recent.length < count) recent.unshift(0.08);
              return recent.map((level, i) => {
                const h = Math.max(level * 44, 4);
                return (
                  <View
                    key={i}
                    style={[
                      styles.waveBar,
                      {
                        height: h,
                        backgroundColor: Colors.dark.success,
                        opacity: 0.5 + level * 0.5,
                      },
                    ]}
                  />
                );
              });
            })()}
          </View>
        )}
      </View>
    </View>
  );
}

function formatTime(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

const styles = StyleSheet.create({
  root: {
    width: SIZE,
    height: SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 20,
  },
  inner: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    width: SIZE - STROKE * 2 - 20,
    height: SIZE - STROKE * 2 - 20,
  },
  countdownNum: {
    fontFamily: Fonts.sansExtraBold,
    fontSize: 68,
    color: Colors.dark.text,
    fontVariant: ['tabular-nums'],
    lineHeight: 72,
  },
  countdownSub: {
    fontFamily: Fonts.sansBold,
    fontSize: 9,
    letterSpacing: 0.8,
    color: Colors.dark.textSecondary,
    textAlign: 'center',
    marginTop: 2,
  },
  speakingTimer: {
    fontFamily: Fonts.sansExtraBold,
    fontSize: 36,
    color: Colors.dark.text,
    fontVariant: ['tabular-nums'],
    marginBottom: 6,
  },
  waveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    height: 40,
  },
  waveBar: {
    width: 3,
    borderRadius: 2,
    backgroundColor: Colors.dark.recording,
  },
});
