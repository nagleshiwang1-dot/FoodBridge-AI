import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bell,
  Calendar,
  CheckCheck,
  Download,
  Globe,
  MapPin,
  Menu,
  Search,
} from 'lucide-react';
import { NexoOrbLogo } from '../BrandVisuals';
import type { DashboardLang } from '../../data/mockData';
import type { NotificationItem } from '../../types';

interface TopBarProps {
  onOpenMobileMenu: () => void;
  onOpenPalette: () => void;
  city: string;
  lang: DashboardLang;
  onChangeLang: (lang: DashboardLang) => void;
  searchPlaceholder: string;
  exportLabel: string;
  onExportCsv: () => void;
  notifications: NotificationItem[];
  unreadCount: number;
  onMarkRead: (n: NotificationItem) => void;
  onMarkAllRead: () => void;
  onOpenProfile: () => void;
  onOpenAssistant: () => void;
  assistantActive: boolean;
  userInitials: string;
  userName: string;
  userRoleLabel: string;
}

export function TopBar({
  onOpenMobileMenu,
  onOpenPalette,
  city,
  lang,
  onChangeLang,
  searchPlaceholder,
  exportLabel,
  onExportCsv,
  notifications,
  unreadCount,
  onMarkRead,
  onMarkAllRead,
  onOpenProfile,
  onOpenAssistant,
  assistantActive,
  userInitials,
  userName,
  userRoleLabel,
}: TopBarProps) {
  const [notifOpen, setNotifOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 bg-[#06120F]/92 border-b border-emerald-400/15 px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation"
          className="lg:hidden p-2 rounded-xl border border-emerald-400/20 bg-emerald-950/60 text-emerald-100 hover:bg-emerald-500/20 transition-colors cursor-pointer shrink-0"
        >
          <Menu className="w-4 h-4" />
        </button>

        {/* Cmd+K Command Palette Trigger */}
        <button
          type="button"
          onClick={onOpenPalette}
          className="flex-1 max-w-md flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl bg-[#0A1D18] border border-emerald-400/20 hover:border-emerald-400/45 text-left transition-colors cursor-pointer group"
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <Search className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="text-xs text-emerald-100/70 group-hover:text-white truncate">
              {searchPlaceholder}
            </span>
          </span>
          <kbd className="hidden sm:inline-block font-mono text-[10px] text-emerald-300 bg-emerald-950/80 border border-emerald-400/25 rounded px-1.5 py-0.5 shrink-0">
            ⌘K
          </kbd>
        </button>

        {/* Location + Date Meta */}
        <div className="hidden xl:flex items-center gap-3 text-xs text-emerald-100/75 whitespace-nowrap">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0A1D18] border border-emerald-400/15">
            <MapPin className="w-3.5 h-3.5 text-emerald-400" />
            {city}
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0A1D18] border border-emerald-400/15 tabular-nums font-mono text-[11px]">
            <Calendar className="w-3.5 h-3.5 text-emerald-400" />
            {new Date().toLocaleDateString(undefined, {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            })}
          </span>
        </div>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-2 shrink-0 relative">
        {/* Language Switcher (EN / HI / MR) */}
        <div
          role="group"
          aria-label="Language switcher"
          className="hidden md:inline-flex items-center gap-0.5 p-1 rounded-xl bg-[#0A1D18] border border-emerald-400/20"
        >
          <Globe className="w-3.5 h-3.5 text-emerald-400 mx-1.5 shrink-0" />
          {(
            [
              { code: 'en', label: 'EN' },
              { code: 'hi', label: 'हिं' },
              { code: 'mr', label: 'मरा' },
            ] as const
          ).map((item) => (
            <button
              key={item.code}
              type="button"
              onClick={() => onChangeLang(item.code)}
              className={`px-2 py-1 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                lang === item.code
                  ? 'bg-emerald-500 text-[#050B0A]'
                  : 'text-emerald-100/70 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Export CSV */}
        <button
          type="button"
          onClick={onExportCsv}
          className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-50 bg-[#0A1D18] border border-emerald-400/25 rounded-xl hover:bg-emerald-500/20 hover:border-emerald-400/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 text-emerald-400" />
          {exportLabel}
        </button>

        {/* Notifications Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            aria-label="Notifications"
            aria-expanded={notifOpen}
            className="relative p-2 rounded-xl border border-emerald-400/25 bg-[#0A1D18] hover:bg-emerald-500/20 text-emerald-200 transition-colors cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-amber-500 text-[#050B0A] text-[10px] font-bold flex items-center justify-center tabular-nums">
                {unreadCount}
              </span>
            )}
          </button>

          <AnimatePresence>
            {notifOpen && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.98 }}
                transition={{ duration: 0.16 }}
                className="absolute right-0 mt-2 w-80 bg-[#081714] border border-emerald-400/30 rounded-[20px] shadow-2xl p-4 z-50 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-display text-sm font-semibold text-white">
                    Live Alerts ({unreadCount})
                  </p>
                  <button
                    type="button"
                    onClick={onMarkAllRead}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    Mark all read
                  </button>
                </div>

                {notifications.length === 0 ? (
                  <p className="text-xs text-emerald-100/60 py-4 text-center">
                    All caught up. Expiry and rescue events appear here.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
                    {notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => onMarkRead(n)}
                        className={`w-full text-left p-2.5 rounded-xl border text-xs transition-colors cursor-pointer ${
                          n.read
                            ? 'bg-emerald-950/30 border-emerald-400/10 text-emerald-100/55'
                            : 'bg-emerald-500/15 border-emerald-400/35 text-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-semibold truncate">{n.title}</p>
                          {!n.read && (
                            <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
                          )}
                        </div>
                        <p className="text-[11px] opacity-85 line-clamp-2 mt-0.5">{n.message}</p>
                      </button>
                    ))}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* NEXO AI */}
        <button
          type="button"
          onClick={onOpenAssistant}
          className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-[#050B0A] bg-emerald-400 hover:bg-emerald-300 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <NexoOrbLogo size="sm" active={assistantActive} />
          <span className="hidden sm:inline">NEXO</span>
        </button>

        {/* Profile */}
        <button
          type="button"
          onClick={onOpenProfile}
          className="hidden sm:inline-flex items-center gap-2.5 pl-1.5 pr-3 py-1 rounded-xl border border-emerald-400/20 bg-[#0A1D18] hover:border-emerald-400/45 transition-colors cursor-pointer"
        >
          <span className="w-7 h-7 rounded-lg bg-emerald-500/25 border border-emerald-400/30 text-emerald-300 font-display text-[11px] font-bold flex items-center justify-center shrink-0">
            {userInitials}
          </span>
          <span className="text-left leading-tight">
            <span className="block text-xs font-semibold text-white max-w-28 truncate">
              {userName}
            </span>
            <span className="block text-[10px] text-emerald-200/65 max-w-28 truncate">
              {userRoleLabel}
            </span>
          </span>
        </button>
      </div>
    </header>
  );
}
