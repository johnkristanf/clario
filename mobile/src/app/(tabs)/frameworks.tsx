import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import {
  Colors,
  Fonts,
  Spacing,
  Typography,
  MinTouchTarget,
  MaxContentWidth,
} from '@/constants/theme';
import { SidebarMenuButton } from '@/components/AppSidebar';
import { FRAMEWORK_GUIDE, type FrameworkGuideItem } from '@/constants/frameworkSteps';

type TierFilter = 'all' | 'core' | 'specialized';

const FILTERS: { key: TierFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'core', label: 'Core 5' },
  { key: 'specialized', label: 'Situational' },
];

function FrameworkCard({
  item,
  expanded,
  onToggle,
}: {
  item: FrameworkGuideItem;
  expanded: boolean;
  onToggle: () => void;
}) {
  return (
    <View style={styles.card}>
      <TouchableOpacity
        style={styles.cardHeader}
        onPress={onToggle}
        activeOpacity={0.75}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`${item.name} framework details`}
      >
        <View style={styles.cardTitleRow}>
          <View style={styles.cardTitleCol}>
            <Text style={styles.bestForText}>{item.bestFor}</Text>
            <Text style={styles.cardName}>{item.name}</Text>
          </View>
          <View style={styles.chevronBox}>
            {expanded ? (
              <ChevronUp size={18} color={Colors.dark.textSecondary} />
            ) : (
              <ChevronDown size={18} color={Colors.dark.textSecondary} />
            )}
          </View>
        </View>

        <Text style={styles.cardSummary}>{item.summary}</Text>

        {/* Step flow preview */}
        <View style={styles.flowRow}>
          {item.steps.map((step, idx) => (
            <React.Fragment key={idx}>
              <View style={styles.flowChip}>
                <Text style={styles.flowChipText}>{step.label}</Text>
              </View>
              {idx < item.steps.length - 1 && (
                <Text style={styles.flowArrow}>→</Text>
              )}
            </React.Fragment>
          ))}
        </View>
      </TouchableOpacity>

      {expanded && (
        <View style={styles.stepsContainer}>
          {item.steps.map((step, idx) => (
            <View key={idx} style={styles.stepRow}>
              <View style={styles.stepBullet}>
                <Text style={styles.stepBulletText}>{idx + 1}</Text>
              </View>
              <View style={styles.stepTextCol}>
                <Text style={styles.stepLabel}>{step.label}</Text>
                <Text style={styles.stepQuestion}>{step.question}</Text>
              </View>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

export default function FrameworkGuideScreen() {
  const [filter, setFilter] = useState<TierFilter>('all');
  const [expandedId, setExpandedId] = useState<string | null>('prep');

  const items = useMemo(() => {
    if (filter === 'all') return FRAMEWORK_GUIDE;
    return FRAMEWORK_GUIDE.filter((item) => item.tier === filter);
  }, [filter]);

  const toggleItem = (id: string) => {
    setExpandedId((prev) => (prev === id ? null : id));
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* App Bar */}
        <View style={styles.topBar}>
          <View style={styles.brandRow}>
            <SidebarMenuButton />
            <View style={styles.brandTextWrap}>
              <Text style={styles.brandName} numberOfLines={2}>Framework Guide</Text>
              <Text style={styles.brandSubtitle} numberOfLines={2}>
                Speaking structures & when to use them
              </Text>
            </View>
          </View>
        </View>

        {/* Tier Filter Segment */}
        <View style={styles.filterSegment}>
          {FILTERS.map(({ key, label }) => {
            const active = filter === key;
            return (
              <TouchableOpacity
                key={key}
                onPress={() => setFilter(key)}
                style={[styles.segmentTab, active && styles.segmentTabActive]}
                activeOpacity={0.75}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.segmentLabel, active && styles.segmentLabelActive]}>
                  {label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.countText}>
          {items.length} {items.length === 1 ? 'framework' : 'frameworks'} · Tap any card to see guiding prompts
        </Text>

        {/* Framework Cards */}
        <View style={styles.list}>
          {items.map((item) => (
            <FrameworkCard
              key={item.id}
              item={item}
              expanded={expandedId === item.id}
              onToggle={() => toggleItem(item.id)}
            />
          ))}
        </View>
      </ScrollView>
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
    padding: Spacing.four,
    paddingBottom: Spacing.nine,
    maxWidth: MaxContentWidth,
    width: '100%',
    alignSelf: 'center',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.four,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    flex: 1,
  },
  brandTextWrap: {
    flex: 1,
  },
  brandName: {
    ...Typography.titleLarge,
    color: Colors.dark.text,
  },
  brandSubtitle: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
    marginTop: 2,
  },
  filterSegment: {
    flexDirection: 'row',
    backgroundColor: Colors.dark.surface,
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    marginBottom: Spacing.three,
  },
  segmentTab: {
    flex: 1,
    minHeight: MinTouchTarget - 8,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentTabActive: {
    backgroundColor: Colors.dark.surfaceElevated,
  },
  segmentLabel: {
    ...Typography.labelLarge,
    color: Colors.dark.textSecondary,
    fontSize: 13,
  },
  segmentLabelActive: {
    color: Colors.dark.text,
    fontFamily: Fonts.sansBold,
  },
  countText: {
    ...Typography.bodySmall,
    color: Colors.dark.textMuted,
    marginBottom: Spacing.three,
  },
  list: {
    gap: Spacing.three,
  },
  card: {
    backgroundColor: Colors.dark.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    overflow: 'hidden',
  },
  cardHeader: {
    padding: Spacing.four,
    gap: Spacing.two,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  cardTitleCol: {
    flex: 1,
    gap: 2,
  },
  bestForText: {
    ...Typography.labelSmall,
    color: Colors.dark.accent,
    fontSize: 10,
  },
  cardName: {
    ...Typography.titleSmall,
    color: Colors.dark.text,
    fontFamily: Fonts.sansBold,
  },
  chevronBox: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.dark.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardSummary: {
    ...Typography.bodyMedium,
    color: Colors.dark.textSecondary,
    lineHeight: 20,
  },
  flowRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  flowChip: {
    backgroundColor: Colors.dark.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.dark.borderLight,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  flowChipText: {
    ...Typography.bodySmall,
    color: Colors.dark.text,
    fontFamily: Fonts.sansSemiBold,
    fontSize: 11,
  },
  flowArrow: {
    ...Typography.bodySmall,
    color: Colors.dark.textMuted,
  },
  stepsContainer: {
    borderTopWidth: 1,
    borderTopColor: Colors.dark.border,
    padding: Spacing.four,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    gap: Spacing.three,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.three,
  },
  stepBullet: {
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
  stepBulletText: {
    fontFamily: Fonts.sansExtraBold,
    fontSize: 11,
    color: Colors.dark.accent,
  },
  stepTextCol: {
    flex: 1,
  },
  stepLabel: {
    ...Typography.bodyMedium,
    color: Colors.dark.text,
    fontFamily: Fonts.sansBold,
  },
  stepQuestion: {
    ...Typography.bodySmall,
    color: Colors.dark.textSecondary,
    marginTop: 1,
    lineHeight: 18,
  },
});
