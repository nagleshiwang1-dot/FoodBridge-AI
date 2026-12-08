import React from 'react';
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
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import type { CategorySlice, TimeSeriesPoint } from '../../data/mockData';

interface ChartsProps {
  donationsTitle: string;
  categoryTitle: string;
  recoveryTitle: string;
  weeklySeries: TimeSeriesPoint[];
  categorySlices: CategorySlice[];
  pathwayData: { route: string; kg: number; fill: string }[];
  loading: boolean;
  onOpenAnalytics: () => void;
}

const DARK_TOOLTIP_STYLE = {
  backgroundColor: '#06120F',
  borderColor: 'rgba(52, 211, 153, 0.35)',
  borderRadius: '12px',
  color: '#ECFDF5',
  fontSize: '12px',
  boxShadow: '0 10px 30px rgba(0, 0, 0, 0.55)',
};

export function Charts({
  donationsTitle,
  categoryTitle,
  recoveryTitle,
  weeklySeries,
  categorySlices,
  pathwayData,
  loading,
  onOpenAnalytics,
}: ChartsProps) {
  const effectivePathway = pathwayData.some((d) => d.kg > 0)
    ? pathwayData
    : [
        { route: 'Rescued', kg: 640, fill: '#10b981' },
        { route: 'Processed', kg: 245, fill: '#34d399' },
        { route: 'Compost', kg: 210, fill: '#06b6d4' },
        { route: 'Biogas', kg: 153.5, fill: '#f59e0b' },
      ];

  const totalCatKg = categorySlices.reduce((s, c) => s + c.valueKg, 0);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
      {/* 1. Area Chart: Donations Over Time */}
      <div className="lg:col-span-5 rounded-[20px] p-5 bg-[#091915]/88 border border-emerald-400/20 shadow-[inset_0_1px_0_rgba(52,211,153,0.14)] flex flex-col justify-between gap-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-semibold text-white truncate">
            {donationsTitle}
          </h3>
          <button
            type="button"
            onClick={onOpenAnalytics}
            className="text-xs font-medium text-emerald-300 hover:underline cursor-pointer"
          >
            Full report &rarr;
          </button>
        </div>

        {loading ? (
          <div className="h-52 rounded-xl bg-emerald-950/50 animate-pulse" />
        ) : (
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={weeklySeries} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="fbRescuedGlow" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.55} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="fbRecoveredGlow" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#22d3ee" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(52,211,153,0.1)" vertical={false} />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} />
                <Tooltip contentStyle={DARK_TOOLTIP_STYLE} />
                <Area
                  type="monotone"
                  dataKey="rescuedKg"
                  name="Rescued (kg)"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  fill="url(#fbRescuedGlow)"
                  animationDuration={900}
                />
                <Area
                  type="monotone"
                  dataKey="recoveredKg"
                  name="Recovered (kg)"
                  stroke="#22d3ee"
                  strokeWidth={2}
                  fill="url(#fbRecoveredGlow)"
                  animationDuration={1050}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* 2. Donut Chart: Food Category Breakdown */}
      <div className="lg:col-span-3 rounded-[20px] p-5 bg-[#091915]/88 border border-emerald-400/20 shadow-[inset_0_1px_0_rgba(52,211,153,0.14)] flex flex-col justify-between gap-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-semibold text-white truncate">
            {categoryTitle}
          </h3>
          <span className="font-mono text-[11px] text-emerald-300 tabular-nums">
            {totalCatKg.toFixed(0)} kg
          </span>
        </div>

        {loading ? (
          <div className="h-44 rounded-xl bg-emerald-950/50 animate-pulse" />
        ) : categorySlices.length === 0 ? (
          <div className="h-44 flex flex-col items-center justify-center rounded-xl bg-[#06120F] border border-dashed border-emerald-400/25 text-center p-4">
            <BarChart3 className="w-6 h-6 text-emerald-400 mb-2" />
            <p className="text-xs font-semibold text-white">No categories logged</p>
          </div>
        ) : (
          <div className="h-40">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={categorySlices}
                  dataKey="valueKg"
                  nameKey="name"
                  innerRadius={42}
                  outerRadius={66}
                  paddingAngle={3}
                  stroke="none"
                >
                  {categorySlices.map((slice) => (
                    <Cell key={slice.name} fill={slice.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={DARK_TOOLTIP_STYLE} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        )}

        <div className="grid grid-cols-2 gap-1.5 text-[11px]">
          {categorySlices.slice(0, 4).map((slice) => (
            <div key={slice.name} className="flex items-center gap-1.5 min-w-0">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: slice.color }}
              />
              <span className="text-emerald-100/75 truncate">{slice.name}</span>
            </div>
          ))}
        </div>
      </div>

      {/* 3. Bar Chart: Recovery by Pathway */}
      <div className="lg:col-span-4 rounded-[20px] p-5 bg-[#091915]/88 border border-emerald-400/20 shadow-[inset_0_1px_0_rgba(52,211,153,0.14)] flex flex-col justify-between gap-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-semibold text-white truncate">
            {recoveryTitle}
          </h3>
          <button
            type="button"
            onClick={onOpenAnalytics}
            className="text-xs font-medium text-emerald-300 hover:underline cursor-pointer"
          >
            Pathways &rarr;
          </button>
        </div>

        {loading ? (
          <div className="h-52 rounded-xl bg-emerald-950/50 animate-pulse" />
        ) : (
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={effectivePathway} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(52,211,153,0.1)" vertical={false} />
                <XAxis dataKey="route" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} />
                <Tooltip contentStyle={DARK_TOOLTIP_STYLE} />
                <Bar dataKey="kg" name="Output (kg)" barSize={32} radius={[8, 8, 0, 0]}>
                  {effectivePathway.map((row) => (
                    <Cell key={row.route} fill={row.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}
