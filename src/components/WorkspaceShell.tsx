import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BarChart3,
  Building2,
  Camera,
  Compass,
  HeartHandshake,
  LayoutDashboard,
  Leaf,
  MapPin,
  MessageSquare,
  QrCode,
  Recycle,
  Refrigerator,
  RefreshCw,
  ShieldCheck,
  Truck,
  User,
  UserCheck,
  Utensils,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useDeviceCapabilities } from '../hooks/useDeviceCapabilities';
import { useDashboardData } from '../hooks/useDashboardData';
import {
  CO2_KG_PER_KG_FOOD,
  DASHBOARD_I18N,
  MEALS_PER_KG,
  PUNE_HUB_COORDS,
  type DashboardLang,
} from '../data/mockData';
import { ROLE_LABELS } from '../types';
import { AnimatedCounter } from './CinematicMotion';
import type { CircuitBranchKey } from './dashboard/CircuitBackground';
import { Sidebar, type NavGroupDef } from './dashboard/Sidebar';
import { TopBar } from './dashboard/TopBar';
import { CommandPalette } from './dashboard/CommandPalette';
import { KpiCard } from './dashboard/KpiCard';
import { EcosystemMap } from './dashboard/EcosystemMap';
import { ExpiryAlerts } from './dashboard/ExpiryAlerts';
import { LivePickupCard } from './dashboard/LivePickupCard';
import { Charts } from './dashboard/Charts';
import { ActivityTimeline } from './dashboard/ActivityTimeline';
import {
  LeaderboardAndCert,
  generateDonorCertificatePdf,
} from './dashboard/LeaderboardAndCert';
import { PendingRequestsAndRecent } from './dashboard/PendingRequestsAndRecent';
import { QuickActionsFab } from './dashboard/QuickActionsFab';

import { HouseholdModule } from './HouseholdModule';
import { AiScannerConversionModule } from './AiScannerConversionModule';
import { DonationRescueModule } from './DonationRescueModule';
import { WasteRecoveryModule } from './WasteRecoveryModule';
import { MapNetworkModule } from './MapNetworkModule';
import { ImpactAnalyticsModule } from './ImpactAnalyticsModule';
import { AdminModule } from './AdminModule';
import { AiAssistantView, ProfileAndSafetyReport } from './AssistantAndProfile';
import { NgoFinderModule } from './NgoFinderModule';
import { ConnectedNgosView, NgoRequestsView } from './NgoNetworkModule';
import { QrVerificationModule } from './QrVerificationModule';
import { CertificatesModule } from './CertificatesModule';

const CircuitBackground = lazy(() =>
  import('./dashboard/CircuitBackground').then((m) => ({ default: m.CircuitBackground }))
);
const HeroGlobe = lazy(() =>
  import('./dashboard/HeroGlobe').then((m) => ({ default: m.HeroGlobe }))
);

type SectionId =
  | 'overview'
  | 'household'
  | 'scanner'
  | 'donations'
  | 'waste'
  | 'ngo-finder'
  | 'ngo-requests'
  | 'connected-ngos'
  | 'qr-verify'
  | 'certificates'
  | 'map'
  | 'impact'
  | 'assistant'
  | 'profile'
  | 'admin';

export function WorkspaceShell() {
  const { profile, logout } = useAuth();
  const role = profile?.role || 'household';
  const isAdmin = role === 'admin';
  const uid = profile?.uid || '';
  const capabilities = useDeviceCapabilities();

  const initialCertParam =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('verifyCert') || undefined
      : undefined;

  const [section, setSection] = useState<SectionId>(
    initialCertParam ? 'certificates' : 'overview'
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [lang, setLang] = useState<DashboardLang>('en');
  const [activeCircuitBranch, setActiveCircuitBranch] = useState<CircuitBranchKey>(null);
  const [pulseSignal, setPulseSignal] = useState(0);
  const [geminiConfigured, setGeminiConfigured] = useState(true);

  const t = DASHBOARD_I18N[lang];
  const cityLabel = profile?.city || PUNE_HUB_COORDS.city;

  const data = useDashboardData(uid, role, section);

  // Global Cmd+K / Ctrl+K shortcut for Command Palette
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => setGeminiConfigured(Boolean(d.geminiConfigured)))
      .catch(() => {});
  }, []);

  const navGroups: NavGroupDef[] = useMemo(
    () => [
      {
        label: 'Overview',
        items: [
          { id: 'overview', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
          {
            id: 'profile',
            label: isAdmin ? 'Admin Profile' : 'Alerts & Profile',
            icon: <User className="w-4 h-4" />,
          },
          ...(isAdmin
            ? [
                {
                  id: 'admin',
                  label: 'Admin Console',
                  icon: <ShieldCheck className="w-4 h-4" />,
                },
              ]
            : []),
        ],
      },
      {
        label: 'Food Operations',
        items: [
          { id: 'scanner', label: 'AI Food Scanner', icon: <Camera className="w-4 h-4" /> },
          {
            id: 'donations',
            label: 'Donations & Rescue',
            icon: <HeartHandshake className="w-4 h-4" />,
          },
          { id: 'waste', label: 'Waste Recovery', icon: <Recycle className="w-4 h-4" /> },
          {
            id: 'household',
            label: 'Fridge & Kitchen AI',
            icon: <Refrigerator className="w-4 h-4" />,
          },
        ],
      },
      {
        label: 'NGO Network',
        items: [
          { id: 'ngo-finder', label: 'NGO Finder', icon: <Compass className="w-4 h-4" /> },
          { id: 'ngo-requests', label: 'NGO Requests', icon: <UserCheck className="w-4 h-4" /> },
          {
            id: 'connected-ngos',
            label: 'Connected NGOs',
            icon: <Building2 className="w-4 h-4" />,
          },
        ],
      },
      {
        label: 'Verification & Impact',
        items: [
          { id: 'qr-verify', label: 'QR Verification', icon: <QrCode className="w-4 h-4" /> },
          { id: 'certificates', label: 'Certificates', icon: <Award className="w-4 h-4" /> },
          { id: 'impact', label: 'Impact Analytics', icon: <BarChart3 className="w-4 h-4" /> },
          { id: 'map', label: 'Ecosystem Map', icon: <MapPin className="w-4 h-4" /> },
          { id: 'assistant', label: 'AI Assistant', icon: <MessageSquare className="w-4 h-4" /> },
        ],
      },
    ],
    [isAdmin]
  );

  const allNavItems = useMemo(() => navGroups.flatMap((g) => g.items), [navGroups]);

  const userInitials = useMemo(() => {
    const src = (profile?.displayName || profile?.email || 'FB').trim();
    const parts = src.split(/\s+/);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return src.slice(0, 2).toUpperCase();
  }, [profile]);

  const handleSelectSection = (id: string) => {
    setSection(id as SectionId);
    setMobileMenuOpen(false);
    setPulseSignal((s) => s + 1);
  };

  const cycleLang = () => {
    setLang((curr) => (curr === 'en' ? 'hi' : curr === 'hi' ? 'mr' : 'en'));
  };

  const renderOverview = () => {
    const activePickupsCount =
      data.metrics.activePickupsCount > 0
        ? data.metrics.activePickupsCount
        : data.livePickups.length;
    const connectedNgosCount =
      data.metrics.verifiedNgosCount > 0
        ? data.metrics.verifiedNgosCount
        : data.effectiveNgos.length;

    const pathwayChartData = [
      { route: 'Food Rescued', kg: data.metrics.verifiedDistributedKg, fill: '#10b981' },
      { route: 'Processed', kg: data.metrics.verifiedProcessedKg, fill: '#34d399' },
      { route: 'Compost', kg: data.metrics.verifiedCompostKg, fill: '#06b6d4' },
      { route: 'Biogas', kg: data.metrics.verifiedBiogasKg, fill: '#f59e0b' },
    ];

    return (
      <div className="space-y-6">
        {data.error && (
          <div className="rounded-2xl p-4 bg-red-950/50 border border-red-400/40 flex flex-wrap items-center justify-between gap-3 text-xs text-red-100">
            <span className="inline-flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
              {data.error} — displaying resilient Pune network telemetry.
            </span>
            <button
              type="button"
              onClick={data.refresh}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500/20 border border-red-400/40 font-semibold hover:bg-red-500/30 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry Sync
            </button>
          </div>
        )}

        {/* 1. HERO: 3D Pune Rescue Globe + Animated Impact Headline */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-[20px] p-6 sm:p-7 bg-[#091915]/88 border border-emerald-400/25 shadow-[inset_0_1px_0_rgba(52,211,153,0.18),0_20px_50px_rgba(0,0,0,0.5)] grid grid-cols-1 lg:grid-cols-12 gap-6 items-center"
        >
          <div className="lg:col-span-7 space-y-5">
            <div className="flex flex-wrap items-center gap-2.5 text-xs text-emerald-300 font-medium">
              <span>{t.heroTag}</span>
              <span aria-hidden="true">·</span>
              <span>{cityLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-emerald-200/75">
                {data.usingDemoBaseline ? 'Sample Pune Telemetry' : 'Live Firestore Sync'}
              </span>
            </div>

            <div className="space-y-2.5">
              <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white text-balance">
                {t.heroHeadline}
              </h1>
              <p className="text-sm sm:text-base text-emerald-100/75 max-w-2xl leading-relaxed">
                {t.heroSub}
              </p>
            </div>

            {/* Big Animated Impact Line */}
            <div className="p-4 rounded-2xl bg-[#050E0C]/90 border border-emerald-400/20 flex flex-wrap items-baseline gap-x-4 gap-y-2">
              <span className="font-display text-xl sm:text-2xl font-extrabold text-emerald-300 tabular-nums">
                <AnimatedCounter value={data.totalFoodSavedKg} decimals={1} /> {t.foodSaved}
              </span>
              <span className="text-emerald-400/50" aria-hidden="true">
                •
              </span>
              <span className="font-display text-xl sm:text-2xl font-extrabold text-white tabular-nums">
                <AnimatedCounter value={data.totalMealsServed} /> {t.mealsServed}
              </span>
              <span className="text-emerald-400/50" aria-hidden="true">
                •
              </span>
              <span className="font-display text-xl sm:text-2xl font-extrabold text-cyan-300 tabular-nums">
                <AnimatedCounter value={data.co2AvoidedKg} decimals={1} /> {t.co2Avoided}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => handleSelectSection('donations')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#050B0A] text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Dispatch Surplus
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectSection('scanner')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0D2620] border border-emerald-400/35 hover:border-emerald-400 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Camera className="w-4 h-4 text-emerald-300" />
                  AI Food Scanner
                </button>
              </div>
              <p className="text-[11px] font-mono text-emerald-200/55">
                {MEALS_PER_KG} meals/kg · {CO2_KG_PER_KG_FOOD} kg CO2e/kg
              </p>
            </div>
          </div>

          <div className="lg:col-span-5">
            <Suspense
              fallback={
                <div className="h-[290px] sm:h-[320px] rounded-[20px] bg-[#061310] border border-emerald-400/20 animate-pulse" />
              }
            >
              <HeroGlobe
                ngos={data.effectiveNgos}
                capabilities={capabilities}
                onSelectHub={() => setPulseSignal((s) => s + 1)}
              />
            </Suspense>
          </div>
        </motion.section>

        {/* 2. KPI ROW (4 Cards Only) */}
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
          <KpiCard
            title={t.kpiFoodSaved}
            value={data.totalFoodSavedKg}
            decimals={1}
            suffix=" kg"
            trendText="+14.8% vs last wk"
            subtitle="Rescued + Recovered"
            sparkline={[48, 62, 58, 74, 86, 94, 112]}
            icon={<Leaf className="w-5 h-5" />}
            circuitBranch="food"
            onHoverCircuit={setActiveCircuitBranch}
            onClick={() => handleSelectSection('impact')}
            delayIndex={0}
          />
          <KpiCard
            title={t.kpiMeals}
            value={data.totalMealsServed}
            trendText="+18.2% vs last wk"
            subtitle={`${MEALS_PER_KG} meals / kg`}
            sparkline={[120, 145, 160, 188, 210, 244, 276]}
            icon={<Utensils className="w-5 h-5" />}
            circuitBranch="meals"
            onHoverCircuit={setActiveCircuitBranch}
            onClick={() => handleSelectSection('certificates')}
            delayIndex={1}
          />
          <KpiCard
            title={t.kpiPickups}
            value={activePickupsCount}
            trendText="Live Pune fleet"
            subtitle="Active rescue runs"
            sparkline={[3, 4, 3, 5, 6, 5, activePickupsCount]}
            icon={<Truck className="w-5 h-5" />}
            circuitBranch="pickups"
            onHoverCircuit={setActiveCircuitBranch}
            onClick={() => handleSelectSection('donations')}
            delayIndex={2}
          />
          <KpiCard
            title={t.kpiNgos}
            value={connectedNgosCount}
            trendText="+2 verified Pune"
            subtitle="Ready for dispatch"
            sparkline={[6, 7, 7, 8, 9, 10, connectedNgosCount]}
            icon={<Building2 className="w-5 h-5" />}
            circuitBranch="ngos"
            onHoverCircuit={setActiveCircuitBranch}
            onClick={() => handleSelectSection('connected-ngos')}
            delayIndex={3}
          />
        </section>

        {/* 3. ECOSYSTEM MAP + URGENT EXPIRY ALERTS (AI NGO MATCH) */}
        <section className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
          <div className="xl:col-span-7">
            <EcosystemMap
              title={t.mapTitle}
              donations={data.effectiveDonations}
              ngos={data.effectiveNgos}
              volunteers={data.effectiveVolunteers}
              recoveryPartners={data.effectiveRecovery}
              userLat={profile?.lat}
              userLng={profile?.lng}
              loading={data.loading}
              onOpenFullMap={() => handleSelectSection('map')}
              onHoverCircuit={setActiveCircuitBranch}
            />
          </div>
          <div className="xl:col-span-5">
            <ExpiryAlerts
              title={t.expiryTitle}
              assignLabel={t.assignNgo}
              alerts={data.urgentAlerts}
              ngos={data.effectiveNgos}
              onAssignNgo={(alert, ngoId, ngoName) => {
                void data.assignNgoToAlert(alert, ngoId, ngoName);
                setPulseSignal((s) => s + 1);
              }}
              onAddDonation={() => handleSelectSection('donations')}
            />
          </div>
        </section>

        {/* 4. CHARTS ROW */}
        <Charts
          donationsTitle={t.chartsDonationsTitle}
          categoryTitle={t.chartsCategoryTitle}
          recoveryTitle={t.chartsRecoveryTitle}
          weeklySeries={data.weeklySeries}
          categorySlices={data.categorySlices}
          pathwayData={pathwayChartData}
          loading={data.loading}
          onOpenAnalytics={() => handleSelectSection('impact')}
        />

        {/* 5. ACTIVITY TIMELINE + LIVE PICKUP TRACKING + LEADERBOARD & CERTIFICATE */}
        <section className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
          <div className="xl:col-span-4">
            <ActivityTimeline
              title={t.timelineTitle}
              events={data.metrics.adminTimeline}
              loading={data.loading}
              onNavigate={handleSelectSection}
            />
          </div>
          <div className="xl:col-span-4">
            <LivePickupCard
              title={t.livePickupTitle}
              pickups={data.livePickups}
              onAdvanceStep={data.advanceLivePickupStep}
              onOpenDonations={() => handleSelectSection('donations')}
            />
          </div>
          <div className="xl:col-span-4">
            <LeaderboardAndCert
              title={t.leaderboardTitle}
              downloadCertLabel={t.downloadCert}
              entries={data.leaderboard}
              totalFoodSavedKg={data.totalFoodSavedKg}
              totalMealsServed={data.totalMealsServed}
              onOpenCertificates={() => handleSelectSection('certificates')}
            />
          </div>
        </section>

        {/* 6. PENDING NGO REQUESTS + RECENT DONATIONS + FOOD DONATION IN ACTION */}
        <PendingRequestsAndRecent
          pendingTitle={t.pendingRequestsTitle}
          inviteCtaLabel={t.inviteFirstNgo}
          recentTitle={t.recentDonationsTitle}
          actionPhotoTitle={t.actionPhotoTitle}
          pendingActions={data.metrics.pendingAdminActions}
          recentDonations={
            data.metrics.recentDonations.length > 0
              ? data.metrics.recentDonations
              : data.effectiveDonations
          }
          loading={data.loading}
          onNavigate={handleSelectSection}
        />
      </div>
    );
  };

  return (
    <div className="relative min-h-screen bg-[#050B0A] text-emerald-50 flex overflow-x-hidden">
      {/* Full-Screen Interactive 3D WebGL Circuit Network Background */}
      <Suspense fallback={null}>
        <CircuitBackground
          activeBranch={activeCircuitBranch}
          capabilities={capabilities}
          pulseSignal={pulseSignal}
        />
      </Suspense>

      {/* Subtle SVG Grain Noise Overlay */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-10 opacity-[0.03] fb-noise-overlay"
      />

      {/* Collapsible Glass Sidebar */}
      <Sidebar
        navGroups={navGroups}
        activeSection={section}
        onSelectSection={handleSelectSection}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        city={cityLabel}
        lastRefreshedAt={data.lastRefreshedAt}
        onRefresh={data.refresh}
        onLogout={logout}
        systemOnlineLabel={t.systemOnline}
        refreshedLabel={t.refreshed}
        activeHubLabel={t.activeHub}
      />

      {/* Main Column */}
      <div className="relative z-20 flex-1 min-w-0 flex flex-col">
        <TopBar
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenPalette={() => setPaletteOpen(true)}
          city={cityLabel}
          lang={lang}
          onChangeLang={setLang}
          searchPlaceholder={t.searchPlaceholder}
          exportLabel={t.exportCsv}
          onExportCsv={data.exportDashboardCsv}
          notifications={data.notifications}
          unreadCount={data.unreadNotifCount}
          onMarkRead={(n) => void data.markNotificationRead(n)}
          onMarkAllRead={data.markAllNotificationsRead}
          onOpenProfile={() => handleSelectSection('profile')}
          onOpenAssistant={() => handleSelectSection('assistant')}
          assistantActive={section === 'assistant'}
          userInitials={userInitials}
          userName={profile?.displayName || 'Pune Operator'}
          userRoleLabel={ROLE_LABELS[role]}
        />

        <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 pb-24">
          {!geminiConfigured && (
            <div className="p-4 rounded-2xl bg-amber-950/60 border border-amber-400/40 text-xs text-amber-100">
              <strong>Gemini AI setup required:</strong> Configure <code>GEMINI_API_KEY</code> in
              Settings &gt; Secrets to enable Vision scanning and AI Assistant. Database and map
              workflows remain live.
            </div>
          )}

          <AnimatePresence mode="wait">
            <motion.div
              key={section}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            >
              {section === 'overview' ? (
                renderOverview()
              ) : (
                /* Preserve full contrast for existing sub-modules */
                <div className="rounded-[20px] bg-[#F7F8F3] text-[#202A26] p-4 sm:p-6 lg:p-8 border border-emerald-400/25 shadow-2xl">
                  {section === 'household' && <HouseholdModule />}
                  {section === 'scanner' && (
                    <AiScannerConversionModule
                      onNavigateToSection={(s) => handleSelectSection(s)}
                    />
                  )}
                  {section === 'donations' && (
                    <DonationRescueModule onOpenQrVerify={() => handleSelectSection('qr-verify')} />
                  )}
                  {section === 'waste' && <WasteRecoveryModule />}
                  {section === 'ngo-finder' && (
                    <NgoFinderModule
                      onStartDonation={() => handleSelectSection('donations')}
                      onOpenRequests={() => handleSelectSection('ngo-requests')}
                    />
                  )}
                  {section === 'ngo-requests' && (
                    <NgoRequestsView onNavigateToSection={(s) => handleSelectSection(s)} />
                  )}
                  {section === 'connected-ngos' && (
                    <ConnectedNgosView
                      onStartDonation={() => handleSelectSection('donations')}
                      onOpenFinder={() => handleSelectSection('ngo-finder')}
                    />
                  )}
                  {section === 'qr-verify' && (
                    <QrVerificationModule
                      onOpenCertificates={() => handleSelectSection('certificates')}
                    />
                  )}
                  {section === 'certificates' && (
                    <CertificatesModule initialVerifyCertId={initialCertParam} />
                  )}
                  {section === 'map' && <MapNetworkModule />}
                  {section === 'impact' && <ImpactAnalyticsModule />}
                  {section === 'assistant' && (
                    <AiAssistantView
                      contextSummary={`User: ${profile?.displayName}, Role: ${role}, City: ${cityLabel}`}
                    />
                  )}
                  {section === 'profile' && <ProfileAndSafetyReport />}
                  {section === 'admin' && <AdminModule />}
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Command Palette Modal (Cmd+K) */}
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        navItems={allNavItems}
        onNavigate={handleSelectSection}
        onExportCsv={data.exportDashboardCsv}
        onDownloadCert={() => {
          const top = data.leaderboard[0];
          if (top) generateDonorCertificatePdf(top, data.totalMealsServed);
        }}
        onCycleLang={cycleLang}
      />

      {/* Quick Actions Floating Button */}
      <QuickActionsFab
        label={t.quickActionsLabel}
        onNewDonation={() => handleSelectSection('donations')}
        onScanFood={() => handleSelectSection('scanner')}
        onAddNgo={() => handleSelectSection('ngo-finder')}
      />
    </div>
  );
}
