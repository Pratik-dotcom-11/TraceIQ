"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { memo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AnimatedCounter,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DURATION,
  EASE_OUT_EXPO,
  SPRING_SNAPPY,
} from "@/components/ui";

export interface LatencyPoint {
  label: string;
  operation: "find" | "inspect" | "open";
  ms: number;
  timestampLabel: string;
}

export interface BreakdownDatum {
  name: string;
  value: number;
  sublabel?: string;
}

export interface OperationMixDatum {
  name: string;
  value: number;
  color: string;
}

interface AnalyticsChartsProps {
  latencyTrend: LatencyPoint[];
  stageLatencyBars: BreakdownDatum[];
  roleBreakdownBars: BreakdownDatum[];
  operationMix: OperationMixDatum[];
  avgLatencyMs: number | null;
}

interface TooltipPayloadItem {
  name?: string;
  value?: number;
  payload?: Record<string, unknown>;
}

function GlassChartTooltip({
  active,
  payload,
  unit = "",
}: {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  unit?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0];
  const row = item.payload ?? {};
  const title =
    (typeof row.label === "string" && row.label) ||
    (typeof row.name === "string" && row.name) ||
    item.name ||
    "Metric";
  const sub =
    (typeof row.timestampLabel === "string" && row.timestampLabel) ||
    (typeof row.sublabel === "string" && row.sublabel) ||
    (typeof row.operation === "string" && `Endpoint: ${row.operation}`) ||
    null;

  return (
    <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)]/95 px-3 py-2 shadow-[var(--shadow-popover)] backdrop-blur-md">
      <p className="text-xs font-medium text-[var(--text-primary)]">{title}</p>
      {sub && <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{sub}</p>}
      <p className="mt-1 font-mono text-xs font-semibold text-[var(--accent-secondary)] tabular-nums">
        {typeof item.value === "number" ? item.value.toLocaleString() : item.value}
        {unit}
      </p>
    </div>
  );
}

export const AnalyticsCharts = memo(function AnalyticsCharts({
  latencyTrend,
  stageLatencyBars,
  roleBreakdownBars,
  operationMix,
  avgLatencyMs,
}: AnalyticsChartsProps) {
  const prefersReduced = useReducedMotion();
  const [barMode, setBarMode] = useState<"stage" | "role">("stage");
  const activeBars = barMode === "stage" ? stageLatencyBars : roleBreakdownBars;
  const barUnit = barMode === "stage" ? " ms" : " runs";
  const totalOperations = operationMix.reduce((acc, item) => acc + item.value, 0);

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* 1. Interactive Line / Area Chart — API Execution Latency */}
      <Card className="lg:col-span-5">
        <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
          <div className="min-w-0">
            <CardTitle>API Latency Timeline</CardTitle>
            <CardDescription>
              Real <code className="font-mono text-[11px]">execution_time_ms</code> across live backend requests.
            </CardDescription>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-[11px] text-[var(--text-muted)]">Average</p>
            <p className="font-mono text-sm font-semibold text-[var(--text-primary)] tabular-nums">
              {avgLatencyMs !== null ? (
                <AnimatedCounter value={Math.round(avgLatencyMs)} suffix=" ms" />
              ) : (
                "—"
              )}
            </p>
          </div>
        </CardHeader>
        <CardContent className="pt-4">
          {latencyTrend.length === 0 ? (
            <div className="flex h-52 flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-[var(--border-default)] bg-[var(--bg-subtle)]/30 px-4 text-center sm:h-60">
              <p className="max-w-xs text-xs text-[var(--text-muted)]">
                Run a live Search, Inspect, or Open request to chart backend execution latency.
              </p>
              <Link href="/search">
                <Button variant="secondary" size="sm">
                  Start Discovery
                </Button>
              </Link>
            </div>
          ) : (
            <div className="h-52 w-full sm:h-60">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={latencyTrend}
                  margin={{ top: 10, right: 12, left: -14, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="traceiqAreaStroke" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="#8B5CF6" />
                      <stop offset="100%" stopColor="#06B6D4" />
                    </linearGradient>
                    <linearGradient id="traceiqAreaFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#8B5CF6" stopOpacity={0.32} />
                      <stop offset="100%" stopColor="#06B6D4" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="2 4"
                    stroke="var(--border-subtle)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "var(--text-muted)", fontSize: 11, fontFamily: "var(--font-mono)" }}
                    axisLine={{ stroke: "var(--border-subtle)" }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: "var(--text-muted)", fontSize: 11, fontFamily: "var(--font-mono)" }}
                    axisLine={false}
                    tickLine={false}
                    unit="ms"
                  />
                  <Tooltip
                    cursor={{ stroke: "var(--accent)", strokeWidth: 1, strokeDasharray: "3 3" }}
                    content={<GlassChartTooltip unit=" ms" />}
                  />
                  <Area
                    type="monotone"
                    dataKey="ms"
                    stroke="url(#traceiqAreaStroke)"
                    strokeWidth={2.25}
                    fill="url(#traceiqAreaFill)"
                    activeDot={{
                      r: 5,
                      fill: "#06B6D4",
                      stroke: "#080B14",
                      strokeWidth: 2,
                    }}
                    isAnimationActive={!prefersReduced}
                    animationDuration={650}
                    animationEasing="ease-out"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 2. Animated Bar Chart — Stage Latency or Agent Role Distribution */}
      <Card className="lg:col-span-4">
        <CardHeader className="flex-row items-start justify-between gap-2 space-y-0">
          <div className="min-w-0">
            <CardTitle>
              {barMode === "stage" ? "Stage Response Time" : "Queries by Agent Role"}
            </CardTitle>
            <CardDescription>
              {barMode === "stage"
                ? "Mean execution latency per endpoint."
                : "Live search distribution across roles."}
            </CardDescription>
          </div>
          <div
            role="tablist"
            aria-label="Bar chart breakdown mode"
            className="inline-flex shrink-0 items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5"
          >
            {(["stage", "role"] as const).map((mode) => {
              const active = barMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setBarMode(mode)}
                  className={`relative cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-medium capitalize transition-colors whitespace-nowrap ${
                    active
                      ? "text-[var(--text-primary)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="dashboard-bar-mode"
                      transition={prefersReduced ? { duration: 0 } : SPRING_SNAPPY}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-md bg-[var(--bg-elevated)] shadow-[var(--shadow-xs)]"
                    />
                  )}
                  <span className="relative z-10">{mode === "stage" ? "Stage" : "Role"}</span>
                </button>
              );
            })}
          </div>
        </CardHeader>
        <CardContent className="pt-4">
          <AnimatePresence mode="wait">
            <motion.div
              key={barMode}
              initial={prefersReduced ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
              transition={{ duration: prefersReduced ? 0 : DURATION.fast, ease: EASE_OUT_EXPO }}
            >
              {activeBars.length === 0 ? (
                <div className="flex h-52 items-center justify-center rounded-lg border border-dashed border-[var(--border-default)] bg-[var(--bg-subtle)]/30 px-4 text-center text-xs text-[var(--text-muted)] sm:h-60">
                  No {barMode === "stage" ? "endpoint latency" : "role search"} records available yet.
                </div>
              ) : (
                <div className="h-52 w-full sm:h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={activeBars}
                      margin={{ top: 10, right: 10, left: -14, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id="traceiqCmdBarGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#8B5CF6" stopOpacity={0.95} />
                          <stop offset="100%" stopColor="#06B6D4" stopOpacity={0.8} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid
                        strokeDasharray="2 4"
                        stroke="var(--border-subtle)"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="name"
                        tick={{ fill: "var(--text-muted)", fontSize: 11, fontFamily: "var(--font-mono)" }}
                        axisLine={{ stroke: "var(--border-subtle)" }}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fill: "var(--text-muted)", fontSize: 11, fontFamily: "var(--font-mono)" }}
                        axisLine={false}
                        tickLine={false}
                        allowDecimals={false}
                      />
                      <Tooltip
                        cursor={{ fill: "var(--accent-muted)", opacity: 0.45 }}
                        content={<GlassChartTooltip unit={barUnit} />}
                      />
                      <Bar
                        dataKey="value"
                        fill="url(#traceiqCmdBarGrad)"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={42}
                        isAnimationActive={!prefersReduced}
                        animationDuration={550}
                        animationEasing="ease-out"
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </CardContent>
      </Card>

      {/* 3. Donut Chart — Pipeline Operation Distribution */}
      <Card className="lg:col-span-3">
        <CardHeader>
          <CardTitle>Pipeline Mix</CardTitle>
          <CardDescription>Proportion of Find, Inspect, and Open calls.</CardDescription>
        </CardHeader>
        <CardContent className="pt-3">
          {totalOperations === 0 ? (
            <div className="flex h-52 items-center justify-center rounded-lg border border-dashed border-[var(--border-default)] bg-[var(--bg-subtle)]/30 px-4 text-center text-xs text-[var(--text-muted)] sm:h-60">
              Execute queries or page inspections to populate the operation breakdown.
            </div>
          ) : (
            <div className="flex min-h-[13rem] flex-col justify-between sm:h-60">
              <div className="relative h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={operationMix}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={68}
                      paddingAngle={4}
                      stroke="none"
                      isAnimationActive={!prefersReduced}
                      animationDuration={650}
                      animationEasing="ease-out"
                    >
                      {operationMix.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<GlassChartTooltip unit=" calls" />} />
                  </PieChart>
                </ResponsiveContainer>

                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-mono text-xl font-semibold text-[var(--text-primary)] tabular-nums">
                    <AnimatedCounter value={totalOperations} />
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">Operations</span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 border-t border-[var(--border-subtle)] pt-3">
                {operationMix.map((item) => (
                  <div key={item.name} className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate text-[11px] text-[var(--text-secondary)]">
                        {item.name}
                      </span>
                    </div>
                    <p className="mt-0.5 font-mono text-xs font-semibold text-[var(--text-primary)] tabular-nums">
                      <AnimatedCounter value={item.value} />
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
});
