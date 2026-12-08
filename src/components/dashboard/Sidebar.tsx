import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  LogOut,
  RefreshCw,
  X,
} from 'lucide-react';
import { FoodBridgeMark } from '../BrandVisuals';

export interface NavItemDef {
  id: string;
  label: string;
  icon: React.ReactNode;
}

export interface NavGroupDef {
  label: string;
  items: NavItemDef[];
}

interface SidebarProps {
  navGroups: NavGroupDef[];
  activeSection: string;
  onSelectSection: (id: string) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  city: string;
  lastRefreshedAt: Date;
  onRefresh: () => void;
  onLogout: () => void;
  systemOnlineLabel: string;
  refreshedLabel: string;
  activeHubLabel: string;
}

export function Sidebar({
  navGroups,
  activeSection,
  onSelectSection,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  city,
  lastRefreshedAt,
  onRefresh,
  onLogout,
  systemOnlineLabel,
  refreshedLabel,
  activeHubLabel,
}: SidebarProps) {
  const renderNavList = (isMobile: boolean) => (
    <div className="space-y-4">
      {navGroups.map((group) => (
        <div key={group.label} className="space-y-1">
          {(!collapsed || isMobile) && (
            <p className="px-3 pb-1 text-[10px] font-semibold tracking-wider uppercase text-emerald-200/45">
              {group.label}
            </p>
          )}
          {group.items.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                title={collapsed && !isMobile ? item.label : undefined}
                aria-current={active ? 'page' : undefined}
                className={`relative w-full flex items-center ${
                  collapsed && !isMobile ? 'justify-center px-2' : 'gap-2.5 px-3'
                } py-2 text-xs sm:text-sm font-medium rounded-xl transition-colors duration-150 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 ${
                  active
                    ? 'text-white font-semibold'
                    : 'text-emerald-50/70 hover:text-white hover:bg-emerald-400/8'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId={isMobile ? 'mobileSidebarActivePill' : 'sidebarActivePill'}
                    transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                    className="absolute inset-0 rounded-xl bg-gradient-to-r from-emerald-500/30 via-emerald-500/18 to-teal-400/10 border border-emerald-400/40 shadow-[0_0_18px_rgba(16,185,129,0.22)]"
                    aria-hidden="true"
                  />
                )}
                {active && (
                  <span
                    className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-emerald-400 shadow-[0_0_10px_#10b981]"
                    aria-hidden="true"
                  />
                )}
                <span
                  className={`relative z-10 shrink-0 ${
                    active ? 'text-emerald-300' : 'text-emerald-200/65'
                  }`}
                >
                  {item.icon}
                </span>
                {(!collapsed || isMobile) && (
                  <span className="relative z-10 truncate">{item.label}</span>
                )}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );

  return (
    <>
      {/* Desktop Collapsible Glass Sidebar */}
      <aside
        className={`hidden lg:flex lg:flex-col shrink-0 bg-[#06120F]/92 border-r border-emerald-400/15 text-emerald-50 p-3.5 justify-between sticky top-0 h-screen z-30 transition-[width] duration-200 ${
          collapsed ? 'w-20' : 'w-64'
        }`}
      >
        <div className="space-y-5 overflow-y-auto pr-0.5">
          <div className="flex items-center justify-between gap-2 px-1 pt-1">
            <div className="flex items-center gap-2.5 min-w-0">
              <FoodBridgeMark inverted className="w-9 h-9 shrink-0" />
              {!collapsed && (
                <div className="min-w-0">
                  <p className="font-display text-base font-bold tracking-tight text-white truncate">
                    FoodBridge AI
                  </p>
                  <p className="text-[11px] text-emerald-400 font-medium truncate">
                    Living Rescue Grid
                  </p>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="p-1.5 rounded-lg border border-emerald-400/20 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20 hover:text-white transition-colors cursor-pointer shrink-0"
            >
              {collapsed ? (
                <ChevronRight className="w-3.5 h-3.5" />
              ) : (
                <ChevronLeft className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {renderNavList(false)}
        </div>

        <div className="pt-3 border-t border-emerald-400/15 space-y-2.5">
          {!collapsed && (
            <div className="p-3 rounded-[16px] bg-emerald-950/60 border border-emerald-400/20 space-y-2 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-emerald-200/60">{activeHubLabel}</span>
                <span className="font-semibold text-white truncate">{city}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-emerald-300 font-medium">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
                  {systemOnlineLabel}
                </span>
                <button
                  type="button"
                  onClick={onRefresh}
                  title="Refresh telemetry"
                  className="inline-flex items-center gap-1 font-mono text-emerald-200/80 hover:text-white cursor-pointer tabular-nums"
                >
                  <RefreshCw className="w-3 h-3" />
                  {lastRefreshedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </button>
              </div>
              <p className="text-[10px] font-mono text-emerald-200/50 tabular-nums">
                {refreshedLabel} · {lastRefreshedAt.toLocaleTimeString()}
              </p>
            </div>
          )}

          <div className={`grid ${collapsed ? 'grid-cols-1' : 'grid-cols-2'} gap-2`}>
            <button
              type="button"
              onClick={() => onSelectSection('assistant')}
              title="Help & AI Assistant"
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-[11px] font-medium text-emerald-100 hover:text-white border border-emerald-400/20 rounded-xl hover:bg-emerald-500/15 transition-colors cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              {!collapsed && <span>Help / AI</span>}
            </button>
            <button
              type="button"
              onClick={onLogout}
              title="Sign Out"
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-[11px] font-medium text-emerald-100 hover:text-white border border-emerald-400/20 rounded-xl hover:bg-emerald-500/15 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              {!collapsed && <span>Sign Out</span>}
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 lg:hidden flex"
          >
            <motion.div
              initial={{ x: -290 }}
              animate={{ x: 0 }}
              exit={{ x: -290 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="w-72 bg-[#06120F] text-emerald-50 h-full p-5 flex flex-col justify-between border-r border-emerald-400/20 overflow-y-auto"
            >
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <FoodBridgeMark inverted className="w-7 h-7" />
                    <span className="font-display text-base font-bold text-white">
                      FoodBridge AI
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onCloseMobile}
                    aria-label="Close navigation"
                    className="p-1.5 text-emerald-200 hover:text-white cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                {renderNavList(true)}
              </div>

              <button
                type="button"
                onClick={onLogout}
                className="mt-6 inline-flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-medium text-emerald-50 border border-emerald-400/25 rounded-xl hover:bg-emerald-500/15 cursor-pointer"
              >
                <LogOut className="w-4 h-4" /> Sign Out
              </button>
            </motion.div>
            <div
              className="flex-1 bg-black/65"
              onClick={onCloseMobile}
              aria-hidden="true"
            />
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
