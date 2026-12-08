import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { AlertTriangle, CheckCircle2, Clock, Sparkles } from 'lucide-react';
import type { UrgentExpiryAlert } from '../../data/mockData';
import { computeSmartNgoMatches } from '../../hooks/useDashboardData';
import type { NgoProfile } from '../../types';

interface ExpiryAlertsProps {
  title: string;
  assignLabel: string;
  alerts: UrgentExpiryAlert[];
  ngos: NgoProfile[];
  onAssignNgo: (alert: UrgentExpiryAlert, ngoId: string, ngoName: string) => void;
  onAddDonation: () => void;
}

function formatCountdown(msRemaining: number): string {
  if (msRemaining <= 0) return '00:00:00';
  const totalSec = Math.floor(msRemaining / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function ExpiryAlerts({
  title,
  assignLabel,
  alerts,
  ngos,
  onAssignNgo,
  onAddDonation,
}: ExpiryAlertsProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [expandedAlertId, setExpandedAlertId] = useState<string | null>(
    alerts[0]?.id || null
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="rounded-[20px] p-5 bg-[#091915]/88 border border-emerald-400/20 shadow-[inset_0_1px_0_rgba(52,211,153,0.14),0_12px_36px_rgba(0,0,0,0.45)] flex flex-col justify-between gap-4 h-full">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          <h2 className="font-display text-base font-semibold text-white truncate">
            {title}
          </h2>
        </div>
        <span className="font-mono text-[11px] text-amber-300 tabular-nums shrink-0">
          {alerts.length} monitored
        </span>
      </div>

      {alerts.length === 0 ? (
        <div className="py-10 px-4 text-center rounded-2xl bg-[#06120F] border border-dashed border-emerald-400/25 space-y-3">
          <CheckCircle2 className="w-7 h-7 text-emerald-400 mx-auto" />
          <p className="text-sm font-semibold text-white">Zero Urgent Expiry Risks</p>
          <p className="text-xs text-emerald-100/65">
            All surplus batches have safe collection windows.
          </p>
          <button
            type="button"
            onClick={onAddDonation}
            className="px-4 py-2 rounded-xl bg-emerald-500 text-[#050B0A] text-xs font-semibold hover:bg-emerald-400 transition-colors cursor-pointer"
          >
            Log New Surplus Batch
          </button>
        </div>
      ) : (
        <div className="space-y-3 max-h-[420px] overflow-y-auto pr-0.5">
          {alerts.map((alert) => {
            const remaining = Math.max(0, alert.expiresAtMs - nowMs);
            const minsLeft = Math.floor(remaining / 60000);
            const isCritical = minsLeft <= 60;
            const matches = computeSmartNgoMatches(alert, ngos);
            const topMatch = matches[0];
            const isExpanded = expandedAlertId === alert.id;

            return (
              <motion.div
                key={alert.id}
                layout
                className={`rounded-2xl p-3.5 border transition-colors ${
                  alert.assignedNgoName
                    ? 'bg-emerald-950/40 border-emerald-400/35'
                    : isCritical
                    ? 'bg-red-950/35 border-red-500/45'
                    : 'bg-amber-950/30 border-amber-500/35'
                }`}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="min-w-0">
                    <p className="font-semibold text-xs text-white truncate">
                      {alert.foodName}
                    </p>
                    <p className="text-[11px] text-emerald-100/70 truncate mt-0.5 tabular-nums">
                      {alert.donorName} · {alert.quantityKg} kg · {alert.pickupAddress}
                    </p>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 font-mono text-[11px] font-bold px-2 py-1 rounded-lg tabular-nums shrink-0 ${
                      isCritical
                        ? 'bg-red-500/20 text-red-300 border border-red-400/40'
                        : 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                    }`}
                  >
                    <Clock className="w-3 h-3" />
                    {formatCountdown(remaining)}
                  </span>
                </div>

                {/* Assigned badge or AI Smart Match top-3 */}
                {alert.assignedNgoName ? (
                  <div className="mt-2.5 pt-2.5 border-t border-emerald-400/20 flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-emerald-300 font-semibold truncate">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      Assigned: {alert.assignedNgoName}
                    </span>
                    <button
                      type="button"
                      onClick={() => setExpandedAlertId(isExpanded ? null : alert.id)}
                      className="text-[11px] text-emerald-200/75 hover:text-white underline shrink-0 cursor-pointer"
                    >
                      {isExpanded ? 'Hide' : 'Reassign'}
                    </button>
                  </div>
                ) : (
                  topMatch && (
                    <div className="mt-2.5 pt-2.5 border-t border-white/10 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setExpandedAlertId(isExpanded ? null : alert.id)}
                        className="text-left min-w-0 flex-1 cursor-pointer group"
                      >
                        <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300">
                          <Sparkles className="w-3 h-3 shrink-0" />
                          AI Top Match ({topMatch.matchScore}%): {topMatch.ngoName}
                        </p>
                        <p className="text-[10px] text-emerald-100/60 truncate">
                          {topMatch.reason} · Click for top 3
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => onAssignNgo(alert, topMatch.ngoId, topMatch.ngoName)}
                        className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#050B0A] text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                      >
                        {assignLabel}
                      </button>
                    </div>
                  )
                )}

                {isExpanded && (
                  <div className="mt-2.5 pt-2 border-t border-white/10 space-y-1.5">
                    <p className="text-[10px] font-semibold text-emerald-200/70">
                      Top 3 AI-Matched Pune NGOs (distance · capacity · food type)
                    </p>
                    {matches.map((m) => (
                      <div
                        key={m.ngoId}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#06120F]/90 border border-emerald-400/15 text-[11px]"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-white truncate">
                            {m.ngoName}{' '}
                            <span className="font-mono text-emerald-300">({m.matchScore}%)</span>
                          </p>
                          <p className="text-[10px] text-emerald-100/60 truncate">{m.reason}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onAssignNgo(alert, m.ngoId, m.ngoName)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 hover:bg-emerald-500 hover:text-[#050B0A] font-semibold shrink-0 cursor-pointer transition-colors"
                        >
                          Select
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
