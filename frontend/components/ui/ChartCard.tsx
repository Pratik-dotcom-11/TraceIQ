"use client";

import { useReducedMotion } from "framer-motion";
import { memo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";

export interface ChartDatum {
  name: string;
  value: number;
}

export interface ChartCardProps {
  title: string;
  description?: string;
  data: ChartDatum[];
  unit?: string;
  emptyLabel?: string;
}

export const ChartCard = memo(function ChartCard({
  title,
  description,
  data,
  unit = "",
  emptyLabel = "No telemetry data recorded yet.",
}: ChartCardProps) {
  const prefersReduced = useReducedMotion();

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="pt-4">
        {data.length === 0 ? (
          <div className="flex h-48 items-center justify-center rounded-lg border border-dashed border-[var(--border-default)] bg-[var(--bg-subtle)]/30 text-xs text-[var(--text-muted)] sm:h-56">
            {emptyLabel}
          </div>
        ) : (
          <div className="h-48 w-full sm:h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="traceiqBarGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="var(--accent-secondary)" stopOpacity={0.78} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="2 4" stroke="var(--border-subtle)" vertical={false} />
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
                  unit={unit}
                />
                <Tooltip
                  cursor={{ fill: "var(--accent-muted)", opacity: 0.5 }}
                  contentStyle={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-default)",
                    borderRadius: "10px",
                    fontSize: "12px",
                    fontFamily: "var(--font-mono)",
                    color: "var(--text-primary)",
                    boxShadow: "var(--shadow-popover)",
                  }}
                />
                <Bar
                  dataKey="value"
                  fill="url(#traceiqBarGradient)"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={38}
                  isAnimationActive={!prefersReduced}
                  animationDuration={600}
                  animationEasing="ease-out"
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
});
