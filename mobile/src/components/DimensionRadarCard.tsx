import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  LayoutChangeEvent,
} from 'react-native';
import Svg, {
  Polygon,
  Line,
  Circle,
  Text as SvgText,
} from 'react-native-svg';
import { Colors, Fonts, Spacing, Typography } from '@/constants/theme';
import { UserProgressionDimension } from '@/types';
import { getScoreColor } from '@/utils/format';

interface DimensionRadarCardProps {
  dimensions: UserProgressionDimension[];
}

const RINGS = [25, 50, 75, 100];

// Subtle net — no fills, uniform dim strokes so data polygons dominate
const RING_STROKE = '#293a56';
const RING_FILL   = 'none';
const SPOKE_COLOR = '#1d2c44';

function polarToCartesian(cx: number, cy: number, r: number, angleRad: number) {
  return {
    x: cx + r * Math.cos(angleRad),
    y: cy + r * Math.sin(angleRad),
  };
}

export function DimensionRadarCard({ dimensions }: DimensionRadarCardProps) {
  const [chartWidth, setChartWidth] = useState(0);
  const [selectedDim, setSelectedDim] = useState<string | null>(null);

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = Math.floor(e.nativeEvent.layout.width);
    if (w > 0 && w !== chartWidth) setChartWidth(w);
  };

  const chartHeight = 290;
  const cx = chartWidth / 2;
  const cy = chartHeight / 2 + 6;
  const maxRadius = Math.max(Math.min((chartWidth - 128) / 2, 104), 48);

  const axes = useMemo(() => {
    const n = dimensions.length;
    if (n === 0) return [];
    return dimensions.map((dim, i) => {
      const angle = -Math.PI / 2 + (i * 2 * Math.PI) / n;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);

      const outer = polarToCartesian(cx, cy, maxRadius, angle);
      const labelPos = polarToCartesian(cx, cy, maxRadius + 18, angle);

      const clampedCurrent = Math.min(Math.max(dim.current_average, 0), 100);
      const clampedInitial = Math.min(Math.max(dim.initial_average, 0), 100);
      const currentPt = polarToCartesian(cx, cy, (clampedCurrent / 100) * maxRadius, angle);
      const initialPt = polarToCartesian(cx, cy, (clampedInitial / 100) * maxRadius, angle);

      const textAnchor: 'start' | 'middle' | 'end' =
        Math.abs(cos) < 0.25 ? 'middle' : cos > 0 ? 'start' : 'end';
      const dy = sin < -0.7 ? -2 : sin > 0.7 ? 9 : 4;

      return {
        dim,
        angle,
        outer,
        labelPos,
        currentPt,
        initialPt,
        textAnchor,
        dy,
      };
    });
  }, [dimensions, cx, cy, maxRadius]);

  const currentPolygonPoints = useMemo(
    () => axes.map((a) => `${a.currentPt.x.toFixed(1)},${a.currentPt.y.toFixed(1)}`).join(' '),
    [axes]
  );

  const initialPolygonPoints = useMemo(
    () => axes.map((a) => `${a.initialPt.x.toFixed(1)},${a.initialPt.y.toFixed(1)}`).join(' '),
    [axes]
  );

  const selectedItem = useMemo(
    () => dimensions.find((d) => d.dimension === selectedDim) ?? null,
    [dimensions, selectedDim]
  );

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <Text style={styles.title}>Dimension Breakdown</Text>
          <Text style={styles.subtitle}>
            {selectedItem
              ? `${selectedItem.dimension}: Baseline ${selectedItem.initial_average}%`
              : 'Initial baseline compared to recent practice'}
          </Text>
        </View>
        <View style={styles.pillBadge}>
          <Text style={styles.pillText}>{dimensions.length} Pillars</Text>
        </View>
      </View>

      {/* Radar Chart */}
      <View style={styles.radarContainer} onLayout={handleLayout}>
        {chartWidth > 0 && axes.length >= 3 && (
          <Svg width={chartWidth} height={chartHeight}>
            {/* Concentric polygon rings — alternating tinted fills + visible strokes */}
            {RINGS.map((ring) => {
              const r = (ring / 100) * maxRadius;
              const pts = axes
                .map((a) => {
                  const p = polarToCartesian(cx, cy, r, a.angle);
                  return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
                })
                .join(' ');
              return (
                <Polygon
                  key={`ring-${ring}`}
                  points={pts}
                  fill={RING_FILL}
                  stroke={RING_STROKE}
                  strokeWidth={1}
                />
              );
            })}

            {/* Radial spokes */}
            {axes.map((a) => (
              <Line
                key={`spoke-${a.dim.dimension}`}
                x1={cx}
                y1={cy}
                x2={a.outer.x}
                y2={a.outer.y}
                stroke={SPOKE_COLOR}
                strokeWidth={1.25}
              />
            ))}

            {/* Ring scale labels along top spoke */}
            {[0, ...RINGS].map((tick) => {
              const y = cy - (tick / 100) * maxRadius;
              return (
                <SvgText
                  key={`tick-${tick}`}
                  x={cx + 5}
                  y={y + 3}
                  fill={Colors.dark.textMuted}
                  fontFamily={Fonts.sans}
                  fontSize={9}
                  textAnchor="start"
                >
                  {tick}
                </SvgText>
              );
            })}

            {/* Initial baseline polygon (dashed) */}
            <Polygon
              points={initialPolygonPoints}
              fill={Colors.dark.textSecondary}
              fillOpacity={0.12}
              stroke={Colors.dark.textSecondary}
              strokeWidth={1.5}
              strokeDasharray="4,3"
              strokeOpacity={0.7}
            />

            {/* Current average polygon — colored & dominant */}
            <Polygon
              points={currentPolygonPoints}
              fill={Colors.dark.accent}
              fillOpacity={0.28}
              stroke={Colors.dark.accent}
              strokeWidth={3}
              strokeLinejoin="round"
            />

            {/* Vertex points & labels */}
            {axes.map((a) => {
              const isSelected = selectedDim === a.dim.dimension;
              const dotColor = getScoreColor(a.dim.current_average);
              return (
                <React.Fragment key={`v-${a.dim.dimension}`}>
                  {isSelected && (
                    <Circle
                      cx={a.currentPt.x}
                      cy={a.currentPt.y}
                      r={7}
                      fill={dotColor}
                      fillOpacity={0.25}
                    />
                  )}
                  <Circle
                    cx={a.currentPt.x}
                    cy={a.currentPt.y}
                    r={isSelected ? 5 : 3.5}
                    fill={Colors.dark.accent}
                    stroke={Colors.dark.surface}
                    strokeWidth={1.5}
                  />
                  <SvgText
                    x={a.labelPos.x}
                    y={a.labelPos.y + a.dy}
                    fill={isSelected ? Colors.dark.text : Colors.dark.textSecondary}
                    fontFamily={isSelected ? Fonts.sansBold : Fonts.sansMedium}
                    fontSize={11}
                    textAnchor={a.textAnchor}
                  >
                    {a.dim.dimension}
                  </SvgText>
                </React.Fragment>
              );
            })}
          </Svg>
        )}
      </View>

      {/* Dimension Summary Tiles Grid */}
      <View style={styles.tilesGrid}>
        {dimensions.map((dim) => {
          const isSelected = selectedDim === dim.dimension;
          const dotColor = getScoreColor(dim.current_average);
          const isPositive = dim.change > 0;
          const isNegative = dim.change < 0;

          return (
            <Pressable
              key={dim.dimension}
              onPress={() =>
                setSelectedDim((prev) => (prev === dim.dimension ? null : dim.dimension))
              }
              style={({ pressed }) => [
                styles.tile,
                isSelected && styles.tileSelected,
                pressed && styles.tilePressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel={`${dim.dimension}: ${dim.current_average} out of 100, baseline ${dim.initial_average}%`}
            >
              <View style={styles.tileTopRow}>
                <View style={[styles.tileDot, { backgroundColor: dotColor }]} />
                <Text style={styles.tileName} numberOfLines={1}>
                  {dim.dimension}
                </Text>
              </View>
              <View style={styles.tileBottomRow}>
                <Text style={styles.tileScore}>
                  {Math.round(dim.current_average)}
                  <Text style={styles.tileScoreMax}>/100</Text>
                </Text>
                {dim.change !== 0 && (
                  <Text
                    style={[
                      styles.tileDelta,
                      isPositive && styles.tileDeltaPositive,
                      isNegative && styles.tileDeltaNegative,
                    ]}
                  >
                    {isPositive ? `+${dim.change}%` : `${dim.change}%`}
                  </Text>
                )}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.dark.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    padding: Spacing.four,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: Spacing.two,
  },
  headerLeft: {
    flex: 1,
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
  pillBadge: {
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.35)',
  },
  pillText: {
    ...Typography.bodySmall,
    fontFamily: Fonts.sansBold,
    color: Colors.dark.success,
    fontVariant: ['tabular-nums'],
  },
  radarContainer: {
    width: '100%',
    minHeight: 290,
    marginVertical: Spacing.three,
    alignItems: 'center',
    justifyContent: 'center',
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
  tileSelected: {
    borderColor: Colors.dark.accent,
    backgroundColor: 'rgba(96, 165, 250, 0.1)',
  },
  tilePressed: {
    opacity: 0.85,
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
    justifyContent: 'space-between',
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
  tileDelta: {
    ...Typography.bodySmall,
    fontFamily: Fonts.sansBold,
    color: Colors.dark.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  tileDeltaPositive: {
    color: Colors.dark.success,
  },
  tileDeltaNegative: {
    color: Colors.dark.danger,
  },
});
