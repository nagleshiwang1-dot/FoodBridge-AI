import React, { useState } from 'react';
import { motion } from 'motion/react';
import { AlertTriangle, Building2, ChevronRight, HeartHandshake, Package, UserPlus } from 'lucide-react';
import type { PendingAdminActionItem } from '../../hooks/useDashboardData';
import type { DonationListing } from '../../types';

interface PendingRequestsAndRecentProps {
  pendingTitle: string;
  inviteCtaLabel: string;
  recentTitle: string;
  actionPhotoTitle: string;
  pendingActions: PendingAdminActionItem[];
  recentDonations: DonationListing[];
  loading: boolean;
  onNavigate: (section: string) => void;
}

export function PendingRequestsAndRecent({
  pendingTitle,
  inviteCtaLabel,
  recentTitle,
  actionPhotoTitle,
  pendingActions,
  recentDonations,
  loading,
  onNavigate,
}: PendingRequestsAndRecentProps) {
  const [imgErr1, setImgErr1] = useState(false);
  const [imgErr2, setImgErr2] = useState(false);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
      {/* 1. Pending NGO Requests (with animated empty state CTA — never bare "0") */}
      <div className="lg:col-span-4 rounded-[20px] p-5 bg-[#091915]/88 border border-emerald-400/20 shadow-[inset_0_1px_0_rgba(52,211,153,0.14)] flex flex-col justify-between gap-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-semibold text-white truncate">
            {pendingTitle}
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('ngo-requests')}
            className="text-xs font-medium text-emerald-300 hover:underline whitespace-nowrap cursor-pointer"
          >
            View all
          </button>
        </div>

        {loading ? (
          <div className="space-y-2.5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-14 rounded-xl bg-emerald-950/50 animate-pulse" />
            ))}
          </div>
        ) : pendingActions.length === 0 ? (
          <div className="py-8 px-4 text-center rounded-2xl bg-[#06120F] border border-dashed border-emerald-400/25 space-y-3">
            <motion.div
              animate={{ y: [0, -4, 0] }}
              transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
              className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-400/35 mx-auto flex items-center justify-center text-emerald-300"
            >
              <Building2 className="w-6 h-6" />
            </motion.div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-white">All NGO Queues Verified</p>
              <p className="text-xs text-emerald-100/65 max-w-xs mx-auto">
                Expand your Pune distribution reach by onboarding a community kitchen or shelter.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('ngo-finder')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#050B0A] text-xs font-bold transition-colors cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              {inviteCtaLabel}
            </button>
          </div>
        ) : (
          <div className="space-y-2.5 max-h-[280px] overflow-y-auto pr-0.5">
            {pendingActions.map((act) => (
              <button
                key={act.id}
                type="button"
                onClick={() => onNavigate(act.targetSection)}
                className="w-full text-left p-3 rounded-xl bg-[#06120F]/90 hover:bg-emerald-500/12 border border-emerald-400/20 flex items-center justify-between gap-2.5 transition-colors cursor-pointer"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      act.severity === 'amber'
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-400/35'
                        : 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                    }`}
                  >
                    <AlertTriangle className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">{act.title}</p>
                    <p className="text-[11px] text-emerald-100/65 truncate">{act.detail}</p>
                    <p className="text-[10px] font-semibold text-emerald-300 mt-0.5">{act.cta}</p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-emerald-300 shrink-0" />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 2. Recent Donations */}
      <div className="lg:col-span-4 rounded-[20px] p-5 bg-[#091915]/88 border border-emerald-400/20 shadow-[inset_0_1px_0_rgba(52,211,153,0.14)] flex flex-col justify-between gap-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-semibold text-white truncate">
            {recentTitle}
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('donations')}
            className="text-xs font-medium text-emerald-300 hover:underline whitespace-nowrap cursor-pointer"
          >
            Manage &rarr;
          </button>
        </div>

        <div className="divide-y divide-emerald-400/12">
          {recentDonations.slice(0, 4).map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => onNavigate('donations')}
              className="w-full text-left py-2.5 flex items-center justify-between gap-2.5 hover:bg-emerald-500/10 px-2 -mx-2 rounded-xl transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-400/25 text-emerald-300 flex items-center justify-center shrink-0">
                  <Package className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white truncate">{d.foodName}</p>
                  <p className="text-[11px] text-emerald-100/65 truncate tabular-nums">
                    {d.donorName} · {d.quantityKg} kg
                  </p>
                </div>
              </div>
              <span className="font-mono text-[10px] font-semibold text-emerald-300 shrink-0">
                {d.status}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* 3. Food Donation in Action (Image Cards) */}
      <div className="lg:col-span-4 rounded-[20px] p-5 bg-[#091915]/88 border border-emerald-400/20 shadow-[inset_0_1px_0_rgba(52,211,153,0.14)] flex flex-col justify-between gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-semibold text-white truncate">
            {actionPhotoTitle}
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('donations')}
            className="text-xs font-medium text-emerald-300 hover:underline whitespace-nowrap cursor-pointer"
          >
            Join Rescue &rarr;
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
          <div className="relative rounded-2xl overflow-hidden border border-emerald-400/25 h-32 bg-[#06120F]">
            {!imgErr1 ? (
              <img
                src="/src/assets/images/food_donation_action_1796640843517.jpg"
                alt="Volunteers sorting surplus produce into NGO boxes"
                referrerPolicy="no-referrer"
                onError={() => setImgErr1(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-emerald-300">
                <HeartHandshake className="w-6 h-6" />
              </div>
            )}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050B0A]/90 via-transparent to-transparent" />
            <p className="absolute bottom-2 left-3 right-3 text-[11px] font-medium text-white">
              Community Pantry Packing · Illustrative Reference
            </p>
          </div>

          <div className="relative rounded-2xl overflow-hidden border border-emerald-400/25 h-28 bg-[#06120F]">
            {!imgErr2 ? (
              <img
                src="/src/assets/images/hero_foodbridge_rescue_1796584699660.jpg"
                alt="Fresh harvest produce ready for surplus rescue"
                referrerPolicy="no-referrer"
                onError={() => setImgErr2(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-emerald-300">
                <HeartHandshake className="w-6 h-6" />
              </div>
            )}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050B0A]/90 via-transparent to-transparent" />
            <p className="absolute bottom-2 left-3 right-3 text-[11px] font-medium text-white">
              Fresh Produce Cold-Chain · Pune Dispatch
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
