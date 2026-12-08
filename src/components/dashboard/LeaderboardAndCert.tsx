import React, { useState } from 'react';
import { jsPDF } from 'jspdf';
import { Award, Download, Medal, ShieldCheck } from 'lucide-react';
import type { LeaderboardEntry } from '../../data/mockData';

interface LeaderboardAndCertProps {
  title: string;
  downloadCertLabel: string;
  entries: LeaderboardEntry[];
  totalFoodSavedKg: number;
  totalMealsServed: number;
  onOpenCertificates: () => void;
}

export function generateDonorCertificatePdf(entry: LeaderboardEntry, totalMeals: number) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();

  // Deep forest background & gold border
  doc.setFillColor(11, 38, 31);
  doc.rect(0, 0, w, h, 'F');
  doc.setDrawColor(217, 182, 111);
  doc.setLineWidth(1.4);
  doc.rect(12, 12, w - 24, h - 24);
  doc.setLineWidth(0.5);
  doc.rect(16, 16, w - 32, h - 32);

  doc.setTextColor(217, 182, 111);
  doc.setFontSize(12);
  doc.text('FOODBRIDGE AI · PUNE FOOD-RESCUE NETWORK', w / 2, 34, { align: 'center' });

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(28);
  doc.text('Certificate of Verified Impact', w / 2, 54, { align: 'center' });

  doc.setTextColor(167, 243, 208);
  doc.setFontSize(13);
  doc.text('Proudly presented to', w / 2, 74, { align: 'center' });

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(26);
  doc.text(entry.name, w / 2, 90, { align: 'center' });

  doc.setTextColor(209, 250, 229);
  doc.setFontSize(12);
  doc.text(
    `For rescuing ${entry.scoreKg} kg of surplus food across ${entry.missions} verified missions (${entry.organization}),`,
    w / 2,
    112,
    { align: 'center' }
  );
  doc.text(
    `supporting an estimated ${Math.round(entry.scoreKg * 2.5).toLocaleString()} meals across Pune communities (Network total: ${totalMeals.toLocaleString()} meals).`,
    w / 2,
    122,
    { align: 'center' }
  );

  doc.setTextColor(217, 182, 111);
  doc.setFontSize(11);
  doc.text(`Tier Recognition: ${entry.badge}`, w / 2, 144, { align: 'center' });

  doc.setTextColor(167, 243, 208);
  doc.setFontSize(10);
  doc.text(`Issued: ${new Date().toLocaleDateString()}`, 32, h - 28);
  doc.text('Authorized Representative · FoodBridge AI', w - 32, h - 28, { align: 'right' });

  doc.save(`FoodBridge_Impact_Certificate_${entry.name.replace(/\s+/g, '_')}.pdf`);
}

export function LeaderboardAndCert({
  title,
  downloadCertLabel,
  entries,
  totalFoodSavedKg,
  totalMealsServed,
  onOpenCertificates,
}: LeaderboardAndCertProps) {
  const [filterRole, setFilterRole] = useState<'all' | 'donor' | 'volunteer'>('all');

  const visible = entries.filter((e) => (filterRole === 'all' ? true : e.role === filterRole));
  const topRecipient = visible[0] || entries[0];

  return (
    <div className="rounded-[20px] p-5 bg-[#091915]/88 border border-emerald-400/20 shadow-[inset_0_1px_0_rgba(52,211,153,0.14)] flex flex-col justify-between gap-4 h-full">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Award className="w-4 h-4 text-amber-400 shrink-0" />
          <h2 className="font-display text-base font-semibold text-white truncate">{title}</h2>
        </div>

        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#06120F] border border-emerald-400/20 text-[11px]">
          {(['all', 'donor', 'volunteer'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setFilterRole(r)}
              className={`px-2 py-1 rounded-md capitalize cursor-pointer transition-colors ${
                filterRole === r
                  ? 'bg-emerald-500 text-[#050B0A] font-semibold'
                  : 'text-emerald-100/70 hover:text-white'
              }`}
            >
              {r === 'all' ? 'All' : `${r}s`}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2.5">
        {visible.slice(0, 4).map((entry, idx) => (
          <div
            key={entry.id}
            className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#06120F]/90 border border-emerald-400/15"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-8 h-8 rounded-lg flex items-center justify-center font-mono text-xs font-bold shrink-0 ${
                  idx === 0
                    ? 'bg-amber-400/20 border border-amber-400/45 text-amber-300'
                    : 'bg-emerald-500/15 border border-emerald-400/30 text-emerald-300'
                }`}
              >
                #{idx + 1}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white truncate">{entry.name}</p>
                <p className="text-[11px] text-emerald-100/60 truncate">
                  {entry.organization} · {entry.badge}
                </p>
              </div>
            </div>

            <div className="text-right shrink-0">
              <p className="font-mono text-xs font-bold text-emerald-300 tabular-nums">
                {entry.scoreKg} kg
              </p>
              <p className="text-[10px] text-emerald-100/55 tabular-nums">
                {entry.missions} rescues
              </p>
            </div>
          </div>
        ))}
      </div>

      <div className="pt-3 border-t border-emerald-400/15 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => topRecipient && generateDonorCertificatePdf(topRecipient, totalMealsServed)}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#050B0A] text-xs font-bold transition-colors cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          {downloadCertLabel}
        </button>

        <button
          type="button"
          onClick={onOpenCertificates}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300 hover:underline cursor-pointer"
        >
          <Medal className="w-3.5 h-3.5" />
          <span>Certificate Vault ({totalFoodSavedKg} kg)</span>
          <ShieldCheck className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
