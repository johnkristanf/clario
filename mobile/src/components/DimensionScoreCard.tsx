import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors, Fonts, Spacing, Typography } from '@/constants/theme';
import { SpeechEvaluation } from '@/types';

interface DimensionScoreCardProps {
  evaluation: SpeechEvaluation;
}

export function DimensionScoreCard({ evaluation }: DimensionScoreCardProps) {
  const dimensions = [
    {
      name: 'Clarity of Thought',
      score: evaluation.clarity_score,
      source: 'Transcript Analysis',
      desc: 'Clarity of core idea delivery',
    },
    {
      name: 'Structure',
      score: evaluation.structure_score,
      source: 'Transcript Analysis',
      desc: 'Beginning, middle, and conclusion logic',
    },
    {
      name: 'Fluency',
      score: evaluation.fluency_score,
      source: 'Audio & Transcript',
      desc: 'Seamless speech flow and minimal fillers',
    },
    {
      name: 'Vocabulary',
      score: evaluation.vocabulary_score,
      source: 'Transcript Analysis',
      desc: 'Precision and diversity of word choice',
    },
    {
      name: 'Grammar',
      score: evaluation.grammar_score,
      source: 'Transcript Analysis',
      desc: 'Syntactic consistency and construction',
    },
    {
      name: 'Relevance',
      score: evaluation.relevance_score,
      source: 'Transcript Analysis',
      desc: 'Direct alignment to prompt topic',
    },
    {
      name: 'Confidence & Delivery',
      score: evaluation.confidence_score,
      source: 'Audio Acoustic Analysis',
      desc: 'Pacing, vocal steadiness, and dynamics',
    },
  ];

  const getScoreColor = (score: number) => {
    if (score >= 80) return Colors.dark.success;
    if (score >= 65) return Colors.dark.warning;
    return Colors.dark.danger;
  };

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>Communication Dimensions</Text>
        <Text style={styles.subtitle}>7 measurable facets of spoken articulation</Text>
      </View>

      <View style={styles.tilesGrid}>
        {dimensions.map((dim, i) => {
          const dotColor = getScoreColor(dim.score);
          return (
            <View key={i} style={styles.tile}>
              <View style={styles.tileTopRow}>
                <View style={[styles.tileDot, { backgroundColor: dotColor }]} />
                <Text style={styles.tileName} numberOfLines={1}>
                  {dim.name}
                </Text>
              </View>
              <View style={styles.tileBottomRow}>
                <Text style={styles.tileScore}>
                  {Math.round(dim.score)}
                  <Text style={styles.tileScoreMax}>/100</Text>
                </Text>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.dark.surface,
    borderRadius: 16,
    padding: Spacing.four,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    marginVertical: Spacing.three,
  },
  header: {
    marginBottom: Spacing.four,
  },
  title: {
    ...Typography.titleMedium,
    color: Colors.dark.text,
  },
  subtitle: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
    marginTop: 2,
  },
  tilesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
    marginTop: Spacing.one,
  },
  tile: {
    flexGrow: 1,
    flexBasis: '47%',
    backgroundColor: Colors.dark.surfaceElevated,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
    minHeight: 54,
    justifyContent: 'center',
    gap: 4,
  },
  tileTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  tileDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  tileName: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
    fontFamily: Fonts.sansMedium,
    flex: 1,
  },
  tileBottomRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Spacing.one,
  },
  tileScore: {
    ...Typography.labelLarge,
    fontFamily: Fonts.sansBold,
    color: Colors.dark.text,
    fontVariant: ['tabular-nums'],
  },
  tileScoreMax: {
    ...Typography.bodySmall,
    fontFamily: Fonts.sans,
    color: Colors.dark.textMuted,
  },
});
