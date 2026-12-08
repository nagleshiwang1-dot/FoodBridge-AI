import React from 'react';
import { motion } from 'motion/react';
import { Clock } from 'lucide-react';
import type { ActivityTimelineEvent } from '../../hooks/useDashboardData';

interface ActivityTimelineProps {
  title: string;
  events: ActivityTimelineEvent[];
  loading: boolean;
  onNavigate: (section: string) => void;
}

function getStatusColor(status: string): { dot: string; text: string; label: string } {
  const s = status.toUpperCase();
  if (s === 'DELIVERED' || s === 'COLLECTED') {
    return { dot: 'bg-emerald-400 shadow-[0_0_8px_#34d399]', text: 'text-emerald-300', label: 'Delivered' };
  }
  if (s === 'ACCEPTED' || s === 'PICKUP_ASSIGNED' || s === 'PICKED_UP' || s === 'VERIFIED') {
    return { dot: 'bg-cyan-400 shadow-[0_0_8px_#22d3ee]', text: 'text-cyan-300', label: 'Accepted' };
  }
  if (s === 'CANCELLED' || s === 'REJECTED' || s === 'EXPIRED') {
    return { dot: 'bg-red-400 shadow-[0_0_8px_#f87171]', text: 'text-red-300', label: 'Cancelled' };
  }
  return { dot: 'bg-amber-400 shadow-[0_0_8px_#fbbf24]', text: 'text-amber-300', label: 'Pending' };
}

export function ActivityTimeline({
  title,
  events,
  loading,
  onNavigate,
}: ActivityTimelineProps) {
  return (
    <div className="rounded-[20px] p-5 bg-[#091915]/88 border border-emerald-400/20 shadow-[inset_0_1px_0_rgba(52,211,153,0.14)] flex flex-col justify-between gap-4 h-full">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-base font-semibold text-white truncate">
          {title}
        </h2>
        <button
          type="button"
          onClick={() => onNavigate('qr-verify')}
          className="text-xs font-medium text-emerald-300 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
        >
          QR logs &rarr;
        </button>
      </div>

      {loading ? (
        <div className="space-y-2.5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-14 rounded-xl bg-emerald-950/50 animate-pulse" />
          ))}
        </div>
      ) : events.length === 0 ? (
        <div className="py-10 px-4 text-center rounded-2xl bg-[#06120F] border border-dashed border-emerald-400/25 space-y-2.5">
          <Clock className="w-7 h-7 text-emerald-400 mx-auto" />
          <p className="text-sm font-semibold text-white">Timeline Standby</p>
          <p className="text-xs text-emerald-100/65">
            New listings, accepted claims, and QR verifications stream here live.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('donations')}
            className="px-4 py-2 rounded-xl bg-emerald-500 text-[#050B0A] text-xs font-semibold hover:bg-emerald-400 cursor-pointer"
          >
            Publish Surplus
          </button>
        </div>
      ) : (
        <div className="relative pl-4 space-y-2.5 max-h-[340px] overflow-y-auto pr-0.5 before:content-[''] before:absolute before:left-[5px] before:top-2 before:bottom-2 before:w-px before:bg-emerald-400/20">
          {events.map((ev, idx) => {
            const st = getStatusColor(ev.status);
            return (
              <motion.button
                key={ev.id}
                type="button"
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.28, delay: idx * 0.04 }}
                onClick={() => onNavigate(ev.targetSection)}
                className="relative w-full text-left pl-3 pr-2.5 py-2 rounded-xl hover:bg-emerald-500/10 border border-transparent hover:border-emerald-400/25 transition-colors cursor-pointer block"
              >
                <span
                  className={`absolute -left-[15px] top-3.5 w-2.5 h-2.5 rounded-full ${st.dot}`}
                />
                <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                  <span className="text-emerald-200/55 truncate">{ev.timeLabel}</span>
                  <span className={`font-semibold shrink-0 ${st.text}`}>{st.label}</span>
                </div>
                <p className="font-semibold text-xs text-white truncate mt-0.5">{ev.title}</p>
                <p className="text-[11px] text-emerald-100/65 truncate">{ev.detail}</p>
              </motion.button>
            );
          })}
        </div>
      )}
    </div>
  );
}
