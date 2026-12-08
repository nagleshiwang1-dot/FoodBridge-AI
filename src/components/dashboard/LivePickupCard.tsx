import React from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Navigation, Truck } from 'lucide-react';
import type { LivePickupTelemetry } from '../../data/mockData';

interface LivePickupCardProps {
  title: string;
  pickups: LivePickupTelemetry[];
  onAdvanceStep: (id: string) => void;
  onOpenDonations: () => void;
}

const STEPS = ['Listed', 'Assigned', 'Picked Up', 'Delivered'] as const;

export function LivePickupCard({
  title,
  pickups,
  onAdvanceStep,
  onOpenDonations,
}: LivePickupCardProps) {
  return (
    <div className="rounded-[20px] p-5 bg-[#091915]/88 border border-emerald-400/20 shadow-[inset_0_1px_0_rgba(52,211,153,0.14),0_12px_36px_rgba(0,0,0,0.45)] flex flex-col justify-between gap-4 h-full">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Truck className="w-4 h-4 text-emerald-400 shrink-0" />
          <h2 className="font-display text-base font-semibold text-white truncate">
            {title}
          </h2>
        </div>
        <button
          type="button"
          onClick={onOpenDonations}
          className="text-xs font-medium text-emerald-300 hover:underline whitespace-nowrap cursor-pointer"
        >
          Dispatch Console &rarr;
        </button>
      </div>

      {pickups.length === 0 ? (
        <div className="py-10 px-4 text-center rounded-2xl bg-[#06120F] border border-dashed border-emerald-400/25 space-y-3">
          <Navigation className="w-7 h-7 text-emerald-400 mx-auto" />
          <p className="text-sm font-semibold text-white">No Vehicles En Route</p>
          <p className="text-xs text-emerald-100/65">
            Assign a volunteer to an available surplus batch to stream live ETA telemetry.
          </p>
          <button
            type="button"
            onClick={onOpenDonations}
            className="px-4 py-2 rounded-xl bg-emerald-500 text-[#050B0A] text-xs font-semibold hover:bg-emerald-400 cursor-pointer"
          >
            Assign Rescue Rider
          </button>
        </div>
      ) : (
        <div className="space-y-3.5">
          {pickups.map((p) => (
            <div
              key={p.id}
              className="rounded-2xl p-3.5 bg-[#06120F]/90 border border-emerald-400/18 space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white truncate">
                    {p.volunteerName} · <span className="text-emerald-300">{p.foodSummary}</span>
                  </p>
                  <p className="text-[11px] text-emerald-100/65 truncate mt-0.5">
                    {p.donorName} &rarr; {p.ngoName}
                  </p>
                </div>
                <span className="font-mono text-xs font-bold text-emerald-300 tabular-nums shrink-0">
                  {p.etaMinutes === 0 ? 'Arrived' : `${p.etaMinutes} min ETA`}
                </span>
              </div>

              {/* Animated Route Progress Track */}
              <div className="space-y-1.5">
                <div className="relative h-2 rounded-full bg-emerald-950 overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${p.progressPct}%` }}
                    transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                    className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-cyan-400 shadow-[0_0_12px_rgba(16,185,129,0.8)]"
                  />
                </div>
                <div className="grid grid-cols-4 gap-1 text-[10px]">
                  {STEPS.map((step, idx) => {
                    const reached = idx <= p.stepIndex;
                    return (
                      <span
                        key={step}
                        className={`text-center font-medium ${
                          reached ? 'text-emerald-300' : 'text-emerald-100/35'
                        }`}
                      >
                        {step}
                      </span>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-emerald-100/60">
                <span className="font-mono truncate">
                  {p.vehicleType} · {p.currentLat.toFixed(3)}, {p.currentLng.toFixed(3)}
                </span>
                <button
                  type="button"
                  onClick={() => onAdvanceStep(p.id)}
                  className="inline-flex items-center gap-1 text-emerald-300 hover:text-white font-semibold shrink-0 cursor-pointer"
                >
                  Update status <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
