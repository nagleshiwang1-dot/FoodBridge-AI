import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Building2, Camera, HeartHandshake, Plus, X } from 'lucide-react';

interface QuickActionsFabProps {
  label: string;
  onNewDonation: () => void;
  onScanFood: () => void;
  onAddNgo: () => void;
}

export function QuickActionsFab({
  label,
  onNewDonation,
  onScanFood,
  onAddNgo,
}: QuickActionsFabProps) {
  const [open, setOpen] = useState(false);

  const actions = [
    {
      id: 'new-don',
      text: 'New donation',
      icon: <HeartHandshake className="w-4 h-4" />,
      onClick: onNewDonation,
    },
    {
      id: 'scan-food',
      text: 'Scan food',
      icon: <Camera className="w-4 h-4" />,
      onClick: onScanFood,
    },
    {
      id: 'add-ngo',
      text: 'Add NGO',
      icon: <Building2 className="w-4 h-4" />,
      onClick: onAddNgo,
    },
  ];

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-2.5">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col items-end gap-2"
          >
            {actions.map((act) => (
              <button
                key={act.id}
                type="button"
                onClick={() => {
                  act.onClick();
                  setOpen(false);
                }}
                className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-[#081714] border border-emerald-400/40 text-xs font-semibold text-white shadow-[0_8px_24px_rgba(0,0,0,0.6)] hover:bg-emerald-500 hover:text-[#050B0A] transition-colors whitespace-nowrap cursor-pointer"
              >
                <span className="text-emerald-300">{act.icon}</span>
                <span>{act.text}</span>
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={label}
        className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-[#050B0A] text-xs font-bold shadow-[0_0_28px_rgba(16,185,129,0.45)] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
      >
        {open ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
        <span>{label}</span>
      </button>
    </div>
  );
}
