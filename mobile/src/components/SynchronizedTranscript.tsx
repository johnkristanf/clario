import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { Pause } from 'lucide-react-native';
import { Colors, Fonts, Spacing, Typography } from '@/constants/theme';
import { WordTiming, PauseInterval } from '@/types';

interface SynchronizedTranscriptProps {
  transcript: string;
  wordTimings: WordTiming[];
  pauses?: PauseInterval[];
  currentAudioPositionSec: number;
  onWordClick: (timestampSec: number) => void;
}

export function SynchronizedTranscript({
  transcript,
  wordTimings,
  pauses = [],
  currentAudioPositionSec,
  onWordClick,
}: SynchronizedTranscriptProps) {
  // Group items by timestamps (words and pauses)
  const combinedItems = React.useMemo(() => {
    type TimelineItem =
      | { type: 'word'; data: WordTiming; start: number }
      | { type: 'pause'; data: PauseInterval; start: number };

    const items: TimelineItem[] = [];

    wordTimings.forEach((w) => {
      items.push({ type: 'word', data: w, start: w.start });
    });

    pauses.forEach((p) => {
      if (p.duration >= 0.8) {
        items.push({ type: 'pause', data: p, start: p.start });
      }
    });

    items.sort((a, b) => a.start - b.start);
    return items;
  }, [wordTimings, pauses]);

  return (
    <View style={styles.container}>
      {/* Synchronized Word Stream */}
      <View style={styles.transcriptCard}>
        <ScrollView
          style={styles.scrollArea}
          contentContainerStyle={styles.textContainer}
          nestedScrollEnabled
          showsVerticalScrollIndicator
        >
          {combinedItems.length === 0 ? (
            <Text style={styles.plainText}>{transcript || 'No transcript generated.'}</Text>
          ) : (
            combinedItems.map((item, idx) => {
              if (item.type === 'pause') {
                return (
                  <View key={`pause-${idx}`} style={styles.pausePill}>
                    <Pause size={10} color={Colors.dark.textSecondary} />
                    <Text style={styles.pauseText}>{item.data.duration.toFixed(1)}s pause</Text>
                  </View>
                );
              }

              const w = item.data;
              const isCurrentlyPlaying =
                currentAudioPositionSec >= w.start && currentAudioPositionSec <= w.end + 0.15;
              const isFiller = w.is_filler;
              const isRepeated = w.is_repeated;

              return (
                <TouchableOpacity
                  key={`w-${idx}`}
                  activeOpacity={0.6}
                  onPress={() => onWordClick(w.start)}
                  style={[
                    styles.wordTouchable,
                    isCurrentlyPlaying && styles.wordPlaying,
                    isFiller && styles.wordFiller,
                    isRepeated && styles.wordRepeated,
                  ]}
                >
                  <Text
                    style={[
                      styles.wordText,
                      isCurrentlyPlaying && styles.wordTextPlaying,
                      isFiller && styles.wordTextFiller,
                      isRepeated && styles.wordTextRepeated,
                    ]}
                  >
                    {w.punctuated_word}
                  </Text>
                </TouchableOpacity>
              );
            })
          )}
        </ScrollView>
      </View>
      <Text style={styles.hintText}>Tap any word to jump audio playback to that moment</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginVertical: Spacing.four,
  },
  transcriptCard: {
    backgroundColor: Colors.dark.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    padding: Spacing.four,
    minHeight: 140,
  },
  scrollArea: {
    maxHeight: 240,
  },
  textContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 4,
  },
  plainText: {
    ...Typography.bodyLarge,
    color: Colors.dark.text,
    lineHeight: 26,
  },
  wordTouchable: {
    paddingHorizontal: 3,
    paddingVertical: 2,
    borderRadius: 4,
  },
  wordPlaying: {
    backgroundColor: Colors.dark.text,
  },
  wordFiller: {
    backgroundColor: 'rgba(245, 158, 11, 0.25)',
    borderBottomWidth: 1.5,
    borderBottomColor: Colors.dark.warning,
  },
  wordRepeated: {
    backgroundColor: 'rgba(244, 63, 94, 0.2)',
    borderBottomWidth: 1.5,
    borderBottomColor: Colors.dark.danger,
  },
  wordText: {
    ...Typography.bodyLarge,
    color: Colors.dark.text,
  },
  wordTextPlaying: {
    color: Colors.dark.background,
    fontFamily: Fonts.sansBold,
  },
  wordTextFiller: {
    color: '#fcd34d',
  },
  wordTextRepeated: {
    color: '#fda4af',
  },
  pausePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.dark.surfaceElevated,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    marginHorizontal: 3,
  },
  pauseText: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
    fontSize: 11,
  },
  hintText: {
    ...Typography.bodySmall,
    color: Colors.dark.textMuted,
    marginTop: Spacing.two,
    textAlign: 'center',
  },
});
