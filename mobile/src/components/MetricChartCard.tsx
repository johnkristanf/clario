import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  LayoutChangeEvent,
} from 'react-native';
import Svg, {
  Path,
  Circle,
  Line,
  Text as SvgText,
} from 'react-native-svg';
import { Colors, Fonts, Spacing, Typography } from '@/constants/theme';

export interface ChartDatum {
  date: string;
  value: number;
}

interface MetricChartCardProps {
  title: string;
  icon?: React.ReactNode;
  variant: 'bar' | 'line';
  color: string;
  data: ChartDatum[];
  fixedMax?: number;
  ySteps?: number;
  ySuffix?: string;
  formatValue?: (val: number) => string;
  emptyMessage?: string;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatShortDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (monthIdx < 0 || monthIdx > 11 || Number.isNaN(day)) return isoDate;
  return `${MONTHS[monthIdx]} ${day}`;
}

function computeAxis(maxRaw: number, fixedMax?: number, steps = 4): { max: number; ticks: number[] } {
  if (fixedMax !== undefined) {
    const step = fixedMax / steps;
    return {
      max: fixedMax,
      ticks: Array.from({ length: steps + 1 }, (_, i) => Math.round(step * i)),
    };
  }

  const candidateSteps = [1, 2, 3, 4, 5, 10, 15, 20, 25, 30, 40, 50, 75, 100, 150, 200];
  const target = Math.max(maxRaw, steps);
  const step = candidateSteps.find((s) => s * steps >= target) ?? Math.ceil(target / steps);
  const max = step * steps;
  return {
    max,
    ticks: Array.from({ length: steps + 1 }, (_, i) => step * i),
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function buildSmoothLinePath(
  pts: { x: number; y: number }[],
  plotTop: number,
  plotBottom: number
): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return '';
  if (pts.length === 2) {
    const [a, b] = pts;
    const midX = (a.x + b.x) / 2;
    return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} C ${midX.toFixed(1)} ${a.y.toFixed(1)}, ${midX.toFixed(1)} ${b.y.toFixed(1)}, ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
  }

  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(i - 1, 0)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(i + 2, pts.length - 1)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = clamp(p1.y + (p2.y - p0.y) / 6, plotTop, plotBottom);
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = clamp(p2.y - (p3.y - p1.y) / 6, plotTop, plotBottom);

    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

function buildTopRoundedBarPath(x: number, y: number, w: number, h: number, r: number): string {
  if (h <= 0) return '';
  const radius = Math.min(r, w / 2, h);
  const bottom = y + h;
  return [
    `M ${x.toFixed(1)} ${bottom.toFixed(1)}`,
    `L ${x.toFixed(1)} ${(y + radius).toFixed(1)}`,
    `Q ${x.toFixed(1)} ${y.toFixed(1)} ${(x + radius).toFixed(1)} ${y.toFixed(1)}`,
    `L ${(x + w - radius).toFixed(1)} ${y.toFixed(1)}`,
    `Q ${(x + w).toFixed(1)} ${y.toFixed(1)} ${(x + w).toFixed(1)} ${(y + radius).toFixed(1)}`,
    `L ${(x + w).toFixed(1)} ${bottom.toFixed(1)}`,
    'Z',
  ].join(' ');
}

export function MetricChartCard({
  title,
  icon,
  variant,
  color,
  data,
  fixedMax,
  ySteps = 4,
  ySuffix = '',
  formatValue,
  emptyMessage = 'No practice data in this range yet.',
}: MetricChartCardProps) {
  const [chartWidth, setChartWidth] = useState(0);
  const [selection, setSelection] = useState<{ data: ChartDatum[]; idx: number } | null>(null);
  const selectedIdx = selection?.data === data ? selection.idx : null;

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = Math.floor(e.nativeEvent.layout.width);
    if (w > 0 && w !== chartWidth) setChartWidth(w);
  };

  const hasVisibleData =
    variant === 'bar' ? data.length > 0 && data.some((d) => d.value > 0) : data.length > 0;

  const { max: yMax, ticks } = useMemo(() => {
    const maxRaw = data.reduce((acc, d) => Math.max(acc, d.value), 0);
    return computeAxis(maxRaw, fixedMax, ySteps);
  }, [data, fixedMax, ySteps]);

  const chartHeight = 164;
  const padLeft = 36;
  const padRight = 14;
  const padTop = 12;
  const padBottom = 26;
  const plotW = Math.max(chartWidth - padLeft - padRight, 0);
  const plotH = chartHeight - padTop - padBottom;
  const plotBottom = padTop + plotH;

  const coords = useMemo(() => {
    if (plotW <= 0 || data.length === 0) return [];
    const n = data.length;
    return data.map((d, idx) => {
      let x: number;
      if (variant === 'bar') {
        const slotW = plotW / n;
        x = padLeft + slotW * idx + slotW / 2;
      } else {
        x = n === 1 ? padLeft + plotW / 2 : padLeft + (idx / (n - 1)) * plotW;
      }
      const ratio = yMax > 0 ? clamp(d.value / yMax, 0, 1) : 0;
      const y = plotBottom - ratio * plotH;
      return { x, y, date: d.date, value: d.value };
    });
  }, [data, plotW, plotH, plotBottom, yMax, variant]);

  const xLabelIndices = useMemo(() => {
    const n = data.length;
    if (n === 0) return new Set<number>();
    if (variant === 'line' && n <= 5) {
      return new Set(data.map((_, i) => i));
    }
    const maxLabels = variant === 'bar' ? 6 : 5;
    if (n <= maxLabels) return new Set(data.map((_, i) => i));
    const set = new Set<number>([0, n - 1]);
    const step = (n - 1) / (maxLabels - 1);
    for (let i = 1; i < maxLabels - 1; i++) {
      set.add(Math.round(i * step));
    }
    return set;
  }, [data, variant]);

  const linePath = useMemo(() => {
    if (variant !== 'line') return '';
    return buildSmoothLinePath(coords, padTop, plotBottom);
  }, [variant, coords, padTop, plotBottom]);

  const selectedPoint = selectedIdx !== null && coords[selectedIdx] ? coords[selectedIdx] : null;
  const formattedSelected = selectedPoint
    ? formatValue
      ? formatValue(selectedPoint.value)
      : `${selectedPoint.value}${ySuffix}`
    : null;

  const barWidth =
    variant === 'bar' && data.length > 0
      ? clamp((plotW / data.length) * 0.56, 4, 14)
      : 8;

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleGroup}>
          {icon}
          <Text style={styles.title}>{title}</Text>
        </View>
        {selectedPoint && formattedSelected ? (
          <View style={[styles.tooltipPill, { borderColor: `${color}55`, backgroundColor: `${color}18` }]}>
            <Text style={[styles.tooltipText, { color }]}>
              {formatShortDate(selectedPoint.date)} · {formattedSelected}
            </Text>
          </View>
        ) : null}
      </View>

      {!hasVisibleData ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyText}>{emptyMessage}</Text>
        </View>
      ) : (
        <View style={styles.chartWrapper} onLayout={handleLayout}>
          {chartWidth > 0 && (
            <>
              <Svg width={chartWidth} height={chartHeight}>
                {/* Horizontal gridlines + Y labels */}
                {ticks.map((tick) => {
                  const ratio = yMax > 0 ? tick / yMax : 0;
                  const y = plotBottom - ratio * plotH;
                  return (
                    <React.Fragment key={`y-${tick}`}>
                      <Line
                        x1={padLeft}
                        y1={y}
                        x2={padLeft + plotW}
                        y2={y}
                        stroke={Colors.dark.border}
                        strokeWidth={1}
                        strokeDasharray="3,3"
                      />
                      <SvgText
                        x={padLeft - 8}
                        y={y + 4}
                        fill={Colors.dark.textMuted}
                        fontFamily={Fonts.sans}
                        fontSize={10}
                        textAnchor="end"
                      >
                        {`${tick}${ySuffix}`}
                      </SvgText>
                    </React.Fragment>
                  );
                })}

                {/* Vertical subtle gridlines for labeled x ticks */}
                {coords.map((pt, idx) =>
                  xLabelIndices.has(idx) ? (
                    <Line
                      key={`vx-${idx}`}
                      x1={pt.x}
                      y1={padTop}
                      x2={pt.x}
                      y2={plotBottom}
                      stroke={Colors.dark.border}
                      strokeWidth={1}
                      strokeDasharray="3,3"
                    />
                  ) : null
                )}

                {/* Active selection crosshair */}
                {selectedPoint && (
                  <Line
                    x1={selectedPoint.x}
                    y1={padTop}
                    x2={selectedPoint.x}
                    y2={plotBottom}
                    stroke={color}
                    strokeWidth={1}
                    strokeOpacity={0.55}
                    strokeDasharray="2,2"
                  />
                )}

                {/* Bars or Smooth Line */}
                {variant === 'bar'
                  ? coords.map((pt, idx) => {
                      const barH = plotBottom - pt.y;
                      if (barH <= 0.5) return null;
                      const d = buildTopRoundedBarPath(
                        pt.x - barWidth / 2,
                        pt.y,
                        barWidth,
                        Math.max(barH, 3),
                        4
                      );
                      const isDimmed = selectedIdx !== null && selectedIdx !== idx;
                      return (
                        <Path
                          key={`bar-${pt.date}`}
                          d={d}
                          fill={color}
                          fillOpacity={isDimmed ? 0.35 : 1}
                        />
                      );
                    })
                  : (
                    <>
                      {linePath ? (
                        <Path
                          d={linePath}
                          fill="none"
                          stroke={color}
                          strokeWidth={2.25}
                          strokeLinecap="round"
                        />
                      ) : null}
                      {coords.map((pt, idx) => {
                        const isSelected = selectedIdx === idx;
                        return (
                          <React.Fragment key={`pt-${pt.date}`}>
                            {isSelected && (
                              <Circle
                                cx={pt.x}
                                cy={pt.y}
                                r={7}
                                fill={color}
                                fillOpacity={0.22}
                              />
                            )}
                            <Circle
                              cx={pt.x}
                              cy={pt.y}
                              r={isSelected ? 4.5 : 3.5}
                              fill={color}
                              stroke={Colors.dark.surface}
                              strokeWidth={1.25}
                            />
                          </React.Fragment>
                        );
                      })}
                    </>
                  )}

                {/* X-axis date labels */}
                {coords.map((pt, idx) => {
                  if (!xLabelIndices.has(idx)) return null;
                  const anchor =
                    idx === 0 && coords.length > 1
                      ? 'start'
                      : idx === coords.length - 1 && coords.length > 1
                      ? 'end'
                      : 'middle';
                  return (
                    <SvgText
                      key={`xl-${pt.date}`}
                      x={pt.x}
                      y={chartHeight - 6}
                      fill={selectedIdx === idx ? Colors.dark.text : Colors.dark.textSecondary}
                      fontFamily={selectedIdx === idx ? Fonts.sansBold : Fonts.sans}
                      fontSize={10}
                      textAnchor={anchor}
                    >
                      {formatShortDate(pt.date)}
                    </SvgText>
                  );
                })}
              </Svg>

              {/* Touch overlay for tap-to-inspect */}
              <View
                style={[
                  styles.touchOverlay,
                  { left: padLeft, width: plotW, top: 0, height: chartHeight },
                ]}
              >
                {coords.map((pt, idx) => (
                  <Pressable
                    key={`hit-${pt.date}`}
                    style={styles.touchSlot}
                    onPress={() =>
                      setSelection((prev) =>
                        prev?.data === data && prev.idx === idx ? null : { data, idx }
                      )
                    }
                    accessibilityRole="button"
                    accessibilityLabel={`${title} on ${formatShortDate(pt.date)}: ${
                      formatValue ? formatValue(pt.value) : `${pt.value}${ySuffix}`
                    }`}
                  />
                ))}
              </View>
            </>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.dark.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.four,
    paddingBottom: Spacing.three,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    marginBottom: Spacing.two,
    minHeight: 24,
  },
  titleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  title: {
    ...Typography.titleSmall,
    color: Colors.dark.text,
  },
  tooltipPill: {
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: 3,
    borderRadius: 10,
    borderWidth: 1,
  },
  tooltipText: {
    ...Typography.bodySmall,
    fontFamily: Fonts.sansBold,
    fontVariant: ['tabular-nums'],
  },
  chartWrapper: {
    position: 'relative',
    width: '100%',
    minHeight: 164,
  },
  touchOverlay: {
    position: 'absolute',
    flexDirection: 'row',
  },
  touchSlot: {
    flex: 1,
    height: '100%',
  },
  emptyBox: {
    height: 112,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
  },
  emptyText: {
    ...Typography.bodySmall,
    color: Colors.dark.textMuted,
    textAlign: 'center',
  },
});

