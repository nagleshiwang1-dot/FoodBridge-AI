import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Command, Download, FileBadge, Globe, Search, X } from 'lucide-react';
import type { NavItemDef } from './Sidebar';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  navItems: NavItemDef[];
  onNavigate: (sectionId: string) => void;
  onExportCsv: () => void;
  onDownloadCert: () => void;
  onCycleLang: () => void;
}

interface PaletteEntry {
  id: string;
  label: string;
  group: string;
  icon: React.ReactNode;
  run: () => void;
}

export function CommandPalette({
  open,
  onClose,
  navItems,
  onNavigate,
  onExportCsv,
  onDownloadCert,
  onCycleLang,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  const entries: PaletteEntry[] = useMemo(() => {
    const routeEntries: PaletteEntry[] = navItems.map((item) => ({
      id: `nav-${item.id}`,
      label: item.label,
      group: 'Workspace Navigation',
      icon: item.icon,
      run: () => onNavigate(item.id),
    }));

    const quickEntries: PaletteEntry[] = [
      {
        id: 'act-export',
        label: 'Export Pune Telemetry Report (CSV)',
        group: 'Quick Actions',
        icon: <Download className="w-4 h-4" />,
        run: onExportCsv,
      },
      {
        id: 'act-cert',
        label: 'Download Impact Certificate PDF',
        group: 'Quick Actions',
        icon: <FileBadge className="w-4 h-4" />,
        run: onDownloadCert,
      },
      {
        id: 'act-lang',
        label: 'Switch Dashboard Language (EN / HI / MR)',
        group: 'Quick Actions',
        icon: <Globe className="w-4 h-4" />,
        run: onCycleLang,
      },
    ];

    return [...quickEntries, ...routeEntries];
  }, [navItems, onNavigate, onExportCsv, onDownloadCert, onCycleLang]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (e) => e.label.toLowerCase().includes(q) || e.group.toLowerCase().includes(q)
    );
  }, [entries, query]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((i) => Math.min(Math.max(0, filtered.length - 1), i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && filtered[selectedIndex]) {
      e.preventDefault();
      filtered[selectedIndex].run();
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-black/70 flex items-start justify-center pt-[12vh] px-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={handleKeyDown}
            role="dialog"
            aria-modal="true"
            aria-label="Command palette"
            className="w-full max-w-xl rounded-[20px] bg-[#081714] border border-emerald-400/35 shadow-[0_24px_80px_rgba(0,0,0,0.75)] overflow-hidden"
          >
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-emerald-400/15">
              <Search className="w-4 h-4 text-emerald-400 shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelectedIndex(0);
                }}
                placeholder="Type a module, action, or command..."
                className="flex-1 bg-transparent text-sm text-white placeholder:text-emerald-200/45 focus:outline-none"
              />
              <button
                type="button"
                onClick={onClose}
                aria-label="Close command palette"
                className="p-1 text-emerald-200/60 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto p-2 space-y-1">
              {filtered.length === 0 ? (
                <p className="py-8 text-center text-xs text-emerald-200/60">
                  No matching navigation or command found.
                </p>
              ) : (
                filtered.map((item, idx) => {
                  const active = idx === selectedIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setSelectedIndex(idx)}
                      onClick={() => {
                        item.run();
                        onClose();
                      }}
                      className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left text-xs transition-colors cursor-pointer ${
                        active
                          ? 'bg-emerald-500/20 border border-emerald-400/40 text-white'
                          : 'border border-transparent text-emerald-100/80 hover:bg-emerald-500/10'
                      }`}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <span className="text-emerald-400 shrink-0">{item.icon}</span>
                        <span className="truncate font-medium">{item.label}</span>
                      </span>
                      <span className="flex items-center gap-2 shrink-0 text-[10px] text-emerald-200/50">
                        <span>{item.group}</span>
                        <ArrowRight className="w-3 h-3" />
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            <div className="px-4 py-2.5 border-t border-emerald-400/15 bg-[#050E0C] flex items-center justify-between text-[11px] text-emerald-200/55">
              <span className="inline-flex items-center gap-1.5">
                <Command className="w-3 h-3 text-emerald-400" />
                Navigate with ↑ ↓ and Enter
              </span>
              <span className="font-mono">ESC to close</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
