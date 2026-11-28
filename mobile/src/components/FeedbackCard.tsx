import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Check, AlertCircle, Play } from 'lucide-react-native';
import { Colors, Spacing, Typography, MinTouchTarget } from '@/constants/theme';
import { ImprovementItem, TranscriptAnalysisSegment } from '@/types';

interface FeedbackCardProps {
  strengths: string[];
  improvements: (ImprovementItem | string)[];
  transcriptAnalysis?: TranscriptAnalysisSegment[];
  comparisonToPrevious?: string | null;
  currentAudioPositionSec?: number;
  onJumpToTime?: (timestampSec: number, endSec?: number | null) => void;
}

function formatTimestamp(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

function isSegmentPlaying(
  currentSec: number | undefined,
  start: number | null | undefined,
  end: number | null | undefined
): boolean {
  if (currentSec === undefined || start == null) return false;
  const upper = end != null && end >= start ? end + 0.2 : start + 2.5;
  return currentSec >= start && currentSec <= upper;
}

export function FeedbackCard({
  strengths,
  improvements,
  transcriptAnalysis = [],
  comparisonToPrevious,
  currentAudioPositionSec,
  onJumpToTime,
}: FeedbackCardProps) {
  const normalizedImprovements: ImprovementItem[] = improvements.map((item) =>
    typeof item === 'string' ? { issue: item, quote: null, start: null, end: null } : item
  );

  return (
    <View style={styles.container}>
      {/* What You Did Well */}
      <View style={styles.sectionCard}>
        <View style={styles.sectionHeader}>
          <View style={[styles.indicatorDot, { backgroundColor: Colors.dark.success }]} />
          <Text style={styles.sectionTitle}>What You Did Well</Text>
        </View>
        <View style={styles.bulletList}>
          {strengths.map((item, idx) => (
            <View key={idx} style={styles.bulletRow}>
              <View style={styles.iconSlot}>
                <Check size={15} color={Colors.dark.success} strokeWidth={2.5} />
              </View>
              <Text style={styles.bulletText}>{item}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* Areas to Improve */}
      <View style={styles.sectionCard}>
        <View style={styles.sectionHeader}>
          <View style={[styles.indicatorDot, { backgroundColor: Colors.dark.warning }]} />
          <Text style={styles.sectionTitle}>Areas to Improve</Text>
        </View>
        <View style={styles.improvementList}>
          {normalizedImprovements.map((item, idx) => {
            const canJump = item.start != null && Boolean(onJumpToTime);
            const active = isSegmentPlaying(currentAudioPositionSec, item.start, item.end);

            return (
              <View
                key={idx}
                style={[styles.improvementItem, idx > 0 && styles.itemDivider]}
              >
                <View style={styles.bulletRow}>
                  <View style={styles.iconSlot}>
                    <AlertCircle size={15} color={Colors.dark.warning} strokeWidth={2.2} />
                  </View>
                  <Text style={styles.improvementIssue}>{item.issue}</Text>
                </View>

                {item.quote ? (
                  <TouchableOpacity
                    activeOpacity={canJump ? 0.72 : 1}
                    disabled={!canJump}
                    onPress={() => {
                      if (canJump && item.start != null) onJumpToTime?.(item.start, item.end);
                    }}
                    accessibilityRole={canJump ? 'button' : 'text'}
                    accessibilityLabel={
                      canJump && item.start != null
                        ? `Jump audio to ${formatTimestamp(item.start)}: ${item.quote}`
                        : item.quote
                    }
                    style={[
                      styles.quoteTouchBlock,
                      styles.quoteImproveBlock,
                      active && styles.quoteActiveImprove,
                    ]}
                  >
                    <Text style={styles.quoteText}>“{item.quote}”</Text>
                    {canJump && item.start != null && (
                      <View style={styles.timePillRow}>
                        <View style={[styles.timePill, active && styles.timePillActive]}>
                          <Play
                            size={11}
                            color={active ? Colors.dark.background : Colors.dark.warning}
                            fill={active ? Colors.dark.background : Colors.dark.warning}
                          />
                          <Text
                            style={[
                              styles.timePillText,
                              { color: active ? Colors.dark.background : Colors.dark.warning },
                            ]}
                          >
                            {formatTimestamp(item.start)}
                          </Text>
                        </View>
                      </View>
                    )}
                  </TouchableOpacity>
                ) : null}
              </View>
            );
          })}
        </View>
      </View>

      {/* Transcript Analysis */}
      {transcriptAnalysis.length > 0 && (
        <View style={styles.sectionCard}>
          <View style={styles.analysisHeader}>
            <View style={styles.sectionHeader}>
              <View style={[styles.indicatorDot, { backgroundColor: Colors.dark.accent }]} />
              <Text style={styles.sectionTitle}>Transcript Analysis</Text>
            </View>
            <Text style={styles.sectionHint}>
              Tap a highlighted segment to jump to that part of the audio
            </Text>
          </View>

          <View style={styles.analysisList}>
            {transcriptAnalysis.map((seg, idx) => {
              const isStrength = seg.category === 'strength';
              const canJump = seg.start != null && Boolean(onJumpToTime);
              const active = isSegmentPlaying(currentAudioPositionSec, seg.start, seg.end);
              const accentColor = isStrength ? Colors.dark.success : Colors.dark.warning;

              return (
                <TouchableOpacity
                  key={idx}
                  activeOpacity={canJump ? 0.72 : 1}
                  disabled={!canJump}
                  onPress={() => {
                    if (canJump && seg.start != null) onJumpToTime?.(seg.start, seg.end);
                  }}
                  accessibilityRole={canJump ? 'button' : 'text'}
                  accessibilityLabel={
                    canJump && seg.start != null
                      ? `${seg.label}. Jump audio to ${formatTimestamp(seg.start)}`
                      : seg.label
                  }
                  style={[styles.analysisSegment, idx > 0 && styles.itemDivider]}
                >
                  <View style={styles.segmentHeaderRow}>
                    <View style={styles.segmentLabelRow}>
                      <View style={[styles.segmentDot, { backgroundColor: accentColor }]} />
                      <Text style={[styles.segmentLabel, { color: accentColor }]}>
                        {seg.label}
                      </Text>
                    </View>
                    {canJump && seg.start != null && (
                      <View
                        style={[
                          styles.timePill,
                          active && (isStrength ? styles.timePillActiveSuccess : styles.timePillActive),
                        ]}
                      >
                        <Play
                          size={11}
                          color={active ? Colors.dark.background : accentColor}
                          fill={active ? Colors.dark.background : accentColor}
                        />
                        <Text
                          style={[
                            styles.timePillText,
                            { color: active ? Colors.dark.background : accentColor },
                          ]}
                        >
                          {formatTimestamp(seg.start)}
                        </Text>
                      </View>
                    )}
                  </View>

                  <View
                    style={[
                      styles.quoteTouchBlock,
                      isStrength ? styles.quoteStrengthBlock : styles.quoteImproveBlock,
                      active && (isStrength ? styles.quoteActiveStrength : styles.quoteActiveImprove),
                    ]}
                  >
                    <Text style={styles.quoteText}>“{seg.quote}”</Text>
                  </View>

                  {seg.note ? <Text style={styles.segmentNote}>{seg.note}</Text> : null}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.four,
    marginVertical: Spacing.three,
  },
  sectionCard: {
    backgroundColor: Colors.dark.surface,
    borderRadius: 16,
    padding: Spacing.four,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    marginBottom: Spacing.three,
  },
  analysisHeader: {
    marginBottom: Spacing.three,
  },
  sectionHint: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
    marginTop: -Spacing.two,
  },
  indicatorDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  sectionTitle: {
    ...Typography.titleSmall,
    color: Colors.dark.text,
  },
  bulletList: {
    gap: Spacing.three,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
  },
  iconSlot: {
    width: 20,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bulletText: {
    ...Typography.bodyMedium,
    color: Colors.dark.textSecondary,
    flex: 1,
    lineHeight: 22,
  },
  improvementList: {
    gap: Spacing.three,
  },
  improvementItem: {
    gap: Spacing.two,
  },
  itemDivider: {
    borderTopWidth: 1,
    borderTopColor: Colors.dark.border,
    paddingTop: Spacing.three,
  },
  improvementIssue: {
    ...Typography.bodyMedium,
    color: Colors.dark.text,
    flex: 1,
    lineHeight: 22,
  },
  analysisList: {
    gap: Spacing.three,
  },
  analysisSegment: {
    minHeight: MinTouchTarget,
    gap: Spacing.two,
  },
  segmentHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  segmentLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    flex: 1,
  },
  segmentDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  segmentLabel: {
    ...Typography.labelLarge,
    flex: 1,
  },
  quoteTouchBlock: {
    minHeight: MinTouchTarget,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    justifyContent: 'center',
    gap: Spacing.two,
  },
  quoteStrengthBlock: {
    backgroundColor: 'rgba(16, 185, 129, 0.10)',
    borderColor: 'rgba(16, 185, 129, 0.30)',
  },
  quoteImproveBlock: {
    backgroundColor: 'rgba(245, 158, 11, 0.10)',
    borderColor: 'rgba(245, 158, 11, 0.30)',
  },
  quoteActiveStrength: {
    backgroundColor: 'rgba(16, 185, 129, 0.22)',
    borderColor: Colors.dark.success,
  },
  quoteActiveImprove: {
    backgroundColor: 'rgba(245, 158, 11, 0.22)',
    borderColor: Colors.dark.warning,
  },
  quoteText: {
    ...Typography.bodyMedium,
    color: Colors.dark.text,
    lineHeight: 21,
  },
  timePillRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  timePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: Colors.dark.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.dark.borderLight,
  },
  timePillActive: {
    backgroundColor: Colors.dark.warning,
    borderColor: Colors.dark.warning,
  },
  timePillActiveSuccess: {
    backgroundColor: Colors.dark.success,
    borderColor: Colors.dark.success,
  },
  timePillText: {
    ...Typography.labelSmall,
    fontVariant: ['tabular-nums'],
  },
  segmentNote: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
    lineHeight: 19,
  },
});
