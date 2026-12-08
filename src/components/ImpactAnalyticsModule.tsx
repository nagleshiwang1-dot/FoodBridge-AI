import React, { useEffect, useMemo, useState } from 'react';
import { where } from 'firebase/firestore';
import { motion } from 'motion/react';
import {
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
import { AnimatedCounter } from './CinematicMotion';
import { useAuth } from '../context/AuthContext';
import { listDocs } from '../lib/firestoreService';
import {
  CollectionRequest,
  DonationListing,
  ImpactRecord,
  NgoProfile,
  RecoveryPartner,
  VolunteerProfile,
  WasteRecord,
} from '../types';

const CHART_COLORS = ['#123D32', '#16866A', '#D9B66F', '#22B896', '#8B6B28'];

export function ImpactAnalyticsModule() {
  const { profile } = useAuth();
  const uid = profile?.uid || '';

  const [timeframe, setTimeframe] = useState<'daily' | 'weekly' | 'monthly'>('monthly');
  const [impactRecords, setImpactRecords] = useState<ImpactRecord[]>([]);
  const [wasteRecords, setWasteRecords] = useState<WasteRecord[]>([]);
  const [ngos, setNgos] = useState<NgoProfile[]>([]);
  const [volunteers, setVolunteers] = useState<VolunteerProfile[]>([]);
  const [partners, setPartners] = useState<RecoveryPartner[]>([]);
  const [myDonations, setMyDonations] = useState<DonationListing[]>([]);
  const [myCollections, setMyCollections] = useState<CollectionRequest[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!uid) return;
    Promise.all([
      listDocs<ImpactRecord>('impact_records', [where('isVerifiedImpact', '==', true)]),
      listDocs<WasteRecord>('waste_records', [where('ownerId', '==', uid)]),
      listDocs<NgoProfile>('ngo_profiles', [where('verified', '==', true)]),
      listDocs<VolunteerProfile>('volunteers', [where('verified', '==', true)]),
      listDocs<RecoveryPartner>('recovery_partners', [where('verified', '==', true)]),
      listDocs<DonationListing>('donation_listings', [where('donorId', '==', uid)]),
      listDocs<CollectionRequest>('collection_requests', [where('generatorId', '==', uid)]),
    ])
      .then(([imp, wst, n, v, p, d, c]) => {
        setImpactRecords(imp);
        setWasteRecords(wst);
        setNgos(n);
        setVolunteers(v);
        setPartners(p);
        setMyDonations(d);
        setMyCollections(c);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load analytics.'));
  }, [uid]);

  const filteredImpact = useMemo(() => {
    const now = Date.now();
    const cutoffDays = timeframe === 'daily' ? 1 : timeframe === 'weekly' ? 7 : 30;
    const cutoffMs = now - cutoffDays * 24 * 60 * 60 * 1000;
    return impactRecords.filter((rec) => {
      const t = Date.parse(rec.recordedDate);
      return Number.isNaN(t) ? true : t >= cutoffMs;
    });
  }, [impactRecords, timeframe]);

  const metrics = useMemo(() => {
    let rescuedKg = 0;
    let processedKg = 0;
    let compostOutput = 0;
    let biogasWasteKg = 0;
    let beneficiariesServed = 0;

    filteredImpact.forEach((r) => {
      if (r.activityType === 'FOOD_RESCUED') rescuedKg += r.quantityKg || 0;
      if (r.activityType === 'FOOD_PROCESSED') processedKg += r.quantityKg || 0;
      if (r.activityType === 'COMPOST_PRODUCED') compostOutput += r.outputReported || 0;
      if (r.activityType === 'BIOGAS_RECOVERED') biogasWasteKg += r.quantityKg || 0;
      beneficiariesServed += r.beneficiariesServed || 0;
    });

    const totalLoggedWasteKg = wasteRecords.reduce((s, w) => s + (w.quantityKg || 0), 0);
    const completedDeliveries = filteredImpact.filter((r) => r.activityType === 'FOOD_RESCUED').length;

    return {
      rescuedKg,
      processedKg,
      compostOutput,
      biogasWasteKg,
      beneficiariesServed,
      totalLoggedWasteKg,
      completedDeliveries,
      completedRecoveryCount: filteredImpact.length,
    };
  }, [filteredImpact, wasteRecords]);

  const routeBreakdown = useMemo(() => {
    const counts = [
      { name: 'Food Rescued', value: metrics.rescuedKg },
      { name: 'Fresh Processing', value: metrics.processedKg },
      { name: 'Compost Input', value: filteredImpact.filter((r) => r.activityType === 'COMPOST_PRODUCED').reduce((s, r) => s + r.quantityKg, 0) },
      { name: 'Biogas Input', value: metrics.biogasWasteKg },
    ].filter((x) => x.value > 0);
    return counts;
  }, [metrics, filteredImpact]);

  const categoryChart = useMemo(() => {
    const map = new Map<string, number>();
    filteredImpact.forEach((r) => {
      map.set(r.category, (map.get(r.category) || 0) + (r.quantityKg || 0));
    });
    wasteRecords.forEach((w) => {
      map.set(w.category, (map.get(w.category) || 0) + (w.quantityKg || 0));
    });
    return Array.from(map.entries()).map(([category, kg]) => ({ category, kg: Number(kg.toFixed(1)) }));
  }, [filteredImpact, wasteRecords]);

  const householdVsBusiness = useMemo(() => {
    const hh = wasteRecords.filter((w) => w.actorType === 'household').reduce((s, w) => s + w.quantityKg, 0);
    const biz = wasteRecords.filter((w) => w.actorType === 'business').reduce((s, w) => s + w.quantityKg, 0);
    return [
      { group: 'Household Logged Waste', kg: Number(hh.toFixed(1)) },
      { group: 'Business Logged Waste', kg: Number(biz.toFixed(1)) },
    ];
  }, [wasteRecords]);

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#202A26]">
            Verified Impact Analytics
          </h1>
          <p className="text-sm sm:text-base text-[#52605A] mt-1">
            Computed exclusively from confirmed database records—zero simulated or fabricated statistics.
          </p>
        </div>

        <div className="flex items-center gap-1.5 p-1.5 bg-white border border-stone-200 rounded-2xl w-fit shadow-2xs">
          {(['daily', 'weekly', 'monthly'] as const).map((tf) => (
            <button
              key={tf}
              onClick={() => setTimeframe(tf)}
              className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl capitalize cursor-pointer transition-colors ${
                timeframe === tf ? 'bg-[#123D32] text-white' : 'text-[#52605A] hover:text-[#202A26]'
              }`}
            >
              {tf}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">{error}</div>
      )}

      {/* Primary KPI Grid inside Soft Surface Tint */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="bg-[#EAF2EE] border border-[#123D32]/12 rounded-2xl p-5 sm:p-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 sm:gap-5"
      >
        {[
          { label: 'Food Rescued', val: metrics.rescuedKg, decimals: 1, suffix: ' kg' },
          { label: 'Completed Deliveries', val: metrics.completedDeliveries, decimals: 0, suffix: '' },
          { label: 'Beneficiaries Served', val: metrics.beneficiariesServed, decimals: 0, suffix: '' },
          { label: 'Food Processed', val: metrics.processedKg, decimals: 1, suffix: ' kg' },
          { label: 'Compost Reported', val: metrics.compostOutput, decimals: 1, suffix: ' kg' },
          { label: 'Biogas Feedstock', val: metrics.biogasWasteKg, decimals: 1, suffix: ' kg' },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white border border-[#123D32]/10 rounded-xl p-5 shadow-2xs">
            <p className="text-xs sm:text-sm text-[#52605A]">{kpi.label}</p>
            <p className="font-display text-2xl sm:text-3xl font-bold text-[#202A26] tabular-nums mt-1.5">
              <AnimatedCounter value={kpi.val} decimals={kpi.decimals} suffix={kpi.suffix} />
            </p>
          </div>
        ))}
      </motion.div>

      {/* Network Directory Counts */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-5">
        <div className="bg-white border border-[#123D32]/12 rounded-2xl p-5 shadow-2xs">
          <p className="text-xs sm:text-sm text-[#52605A]">Verified NGOs &amp; Kitchens</p>
          <p className="font-display text-2xl font-bold text-[#123D32] tabular-nums mt-1.5">{ngos.length}</p>
        </div>
        <div className="bg-white border border-[#123D32]/12 rounded-2xl p-5 shadow-2xs">
          <p className="text-xs sm:text-sm text-[#52605A]">Verified Volunteers</p>
          <p className="font-display text-2xl font-bold text-[#123D32] tabular-nums mt-1.5">{volunteers.length}</p>
        </div>
        <div className="bg-white border border-[#123D32]/12 rounded-2xl p-5 shadow-2xs">
          <p className="text-xs sm:text-sm text-[#52605A]">Verified Recovery Partners</p>
          <p className="font-display text-2xl font-bold text-[#123D32] tabular-nums mt-1.5">{partners.length}</p>
        </div>
        <div className="bg-white border border-[#123D32]/12 rounded-2xl p-5 shadow-2xs">
          <p className="text-xs sm:text-sm text-[#52605A]">My Listings &amp; Collections</p>
          <p className="font-display text-2xl font-bold text-[#123D32] tabular-nums mt-1.5">
            {myDonations.length + myCollections.length}
          </p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 sm:gap-8">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.08 }}
          className="bg-white border border-[#123D32]/12 rounded-2xl p-6 sm:p-7 shadow-xs space-y-5"
        >
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#202A26] flex items-center gap-2.5">
            <BarChart3 className="w-5 h-5 text-[#16866A]" />
            Category Breakdown (kg)
          </h2>
          {categoryChart.length === 0 ? (
            <div className="h-80 flex items-center justify-center border border-dashed border-stone-300 rounded-xl text-sm text-[#52605A] px-6 text-center bg-[#F7F8F3]">
              No confirmed category records in this period yet. Complete a donation, waste log, or recovery batch to populate this chart.
            </div>
          ) : (
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="category" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="kg" fill="#16866A" radius={[8, 8, 0, 0]} barSize={48} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.14 }}
          className="bg-white border border-[#123D32]/12 rounded-2xl p-6 sm:p-7 shadow-xs space-y-5"
        >
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#202A26]">
            Recovery Route &amp; Source Breakdown
          </h2>
          {routeBreakdown.length === 0 ? (
            <div className="h-80 flex items-center justify-center border border-dashed border-[#123D32]/15 rounded-xl text-sm text-[#52605A] px-6 text-center">
              Zero confirmed recovery activities in this timeframe. Metrics begin at 0 until verified completions occur.
            </div>
          ) : (
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={routeBreakdown}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={110}
                    label
                  >
                    {routeBreakdown.map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="pt-3 border-t border-stone-200 grid grid-cols-2 gap-4 text-xs sm:text-sm text-[#52605A]">
            {householdVsBusiness.map((row) => (
              <div key={row.group}>
                <span>{row.group}: </span>
                <strong className="font-mono text-[#202A26] tabular-nums">{row.kg} kg</strong>
              </div>
            ))}
          </div>
        </motion.div>
      </div>

      <p className="text-xs sm:text-sm text-[#52605A] bg-[#EAF2EE]/65 border border-[#123D32]/10 rounded-2xl p-5">
        <strong>Methodology &amp; Assumptions:</strong> Food rescued kg reflects confirmed QR-verified
        deliveries and NGO distributions. Compost and biogas totals reflect partner-submitted batch
        outputs. If displaying CO₂e avoidance externally, standard FAO food-waste factors (~2.5 kg CO₂e
        per kg edible food diverted from landfill) apply only to confirmed rescued weight.
      </p>
    </div>
  );
}
