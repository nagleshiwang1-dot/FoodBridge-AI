import React from 'react';
import { motion } from 'motion/react';
import { TrendingUp } from 'lucide-react';
import { AnimatedCounter, Tilt3DStage } from '../CinematicMotion';
import type { CircuitBranchKey } from './CircuitBackground';

interface KpiCardProps {
  title: string;
  value: number;
  decimals?: number;
  suffix?: string;
  trendText: string;
  subtitle: string;
  sparkline: number[];
  icon: React.ReactNode;
  circuitBranch: Exclude<CircuitBranchKey, null>;
  onHoverCircuit: (branch: CircuitBranchKey) => void;
  onClick: () => void;
  delayIndex: number;
}

export function KpiCard({
  title,
  value,
  decimals = 0,
  suffix = '',
  trendText,
  subtitle,
  sparkline,
  icon,
  circuitBranch,
  onHoverCircuit,
  onClick,
  delayIndex,
}: KpiCardProps) {
  const maxVal = Math.max(1, ...sparkline);
  const minVal = Math.min(...sparkline);
  const range = Math.max(1, maxVal - minVal);
  const pts = sparkline
    .map((v, i) => {
      const x = (i / Math.max(1, sparkline.length - 1)) * 100;
      const y = 26 - ((v - minVal) / range) * 20;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, delay: delayIndex * 0.06, ease: [0.16, 1, 0.3, 1] }}
      onMouseEnter={() => onHoverCircuit(circuitBranch)}
      onMouseLeave={() => onHoverCircuit(null)}
    >
      <Tilt3DStage maxTilt={7} glareOpacity={0.12}>
        <button
          type="button"
          onClick={onClick}
          className="w-full text-left rounded-[20px] p-5 bg-[#091915]/88 border border-emerald-400/20 hover:border-emerald-400/55 shadow-[inset_0_1px_0_rgba(52,211,153,0.16),0_12px_32px_rgba(0,0,0,0.4)] transition-colors duration-200 cursor-pointer flex flex-col justify-between gap-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-emerald-200/70 truncate">{title}</p>
              <p className="font-display text-3xl font-extrabold tracking-tight text-white tabular-nums mt-1.5">
                <AnimatedCounter value={value} decimals={decimals} suffix={suffix} />
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 flex items-center justify-center shrink-0">
              {icon}
            </div>
          </div>

          {/* Animated SVG Sparkline */}
          <div className="h-7 w-full">
            <svg viewBox="0 0 100 30" className="w-full h-full overflow-visible" aria-hidden="true">
              <motion.polyline
                fill="none"
                stroke="#10b981"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={pts}
                initial={{ pathLength: 0, opacity: 0.2 }}
                animate={{ pathLength: 1, opacity: 1 }}
                transition={{ duration: 0.9, delay: 0.15 + delayIndex * 0.06 }}
              />
            </svg>
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px] pt-2 border-t border-emerald-400/15">
            <span className="inline-flex items-center gap-1 font-mono font-semibold text-emerald-300 tabular-nums">
              <TrendingUp className="w-3 h-3 shrink-0" />
              {trendText}
            </span>
            <span className="text-emerald-100/60 truncate">{subtitle}</span>
          </div>
        </button>
      </Tilt3DStage>
    </motion.div>
  );
}
