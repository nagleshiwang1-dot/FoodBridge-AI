import React, { useRef, useState } from 'react';
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
import {
  ArrowRight,
  Camera,
  Globe2,
  HeartHandshake,
  Home,
  LayoutDashboard,
  Leaf,
  MapPin,
  Recycle,
  ShieldCheck,
  Sprout,
  Truck,
} from 'lucide-react';
import { FoodBridgeMark, NexoOrbLogo } from './BrandVisuals';
import { EcoGlobe3DCanvas, Tilt3DStage } from './CinematicMotion';

interface LandingPageProps {
  onGetStarted: (mode?: 'login' | 'register') => void;
}

const PREVIEW_ROWS = [
  {
    item: 'Vegetable Curry & Rice Trays',
    partner: 'Harvest Kitchen',
    category: 'Cooked Meals',
    qty: '18 kg',
    status: 'Available',
  },
  {
    item: 'Heirloom Tomatoes & Greens',
    partner: 'FreshMarket Co-op',
    category: 'Fresh Produce',
    qty: '24 kg',
    status: 'Pickup Assigned',
  },
  {
    item: 'Artisan Sourdough Loaves',
    partner: 'Corner Bakery',
    category: 'Bakery',
    qty: '12 kg',
    status: 'Completed',
  },
];

const HERO_LEAVES = [
  { left: '9%', top: '26%', size: 22, dur: 9.5, delay: 0, rot: -18 },
  { left: '21%', top: '68%', size: 16, dur: 11.2, delay: 1.4, rot: 24 },
  { left: '78%', top: '24%', size: 20, dur: 10.4, delay: 0.7, rot: 35 },
  { left: '88%', top: '64%', size: 18, dur: 12.1, delay: 2.1, rot: -28 },
  { left: '48%', top: '14%', size: 14, dur: 8.8, delay: 0.5, rot: 12 },
];

export function LandingPage({ onGetStarted }: LandingPageProps) {
  const prefersReduced = useReducedMotion();
  const [rescueVisualMode, setRescueVisualMode] = useState<'globe' | 'photo'>('globe');

  // Global scroll progress indicator
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 140, damping: 24, restDelta: 0.001 });

  // Hero multi-plane 3D parallax
  const heroRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress: heroScroll } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const heroTextY = useTransform(heroScroll, [0, 1], [0, 72]);
  const heroTextOpacity = useTransform(heroScroll, [0, 0.75], [1, 0.25]);
  const leftCardY = useTransform(heroScroll, [0, 1], [0, -64]);
  const rightCardY = useTransform(heroScroll, [0, 1], [0, -96]);
  const leftCardRotate = useTransform(heroScroll, [0, 1], [-4, -10]);
  const rightCardRotate = useTransform(heroScroll, [0, 1], [4, 10]);
  const contourY = useTransform(heroScroll, [0, 1], [0, 110]);

  // Showcase 3D perspective unfold on scroll
  const showcaseRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress: showcaseScroll } = useScroll({
    target: showcaseRef,
    offset: ['start end', 'center center'],
  });
  const showcaseRotateX = useTransform(showcaseScroll, [0, 1], [10, 0]);
  const showcaseScale = useTransform(showcaseScroll, [0, 1], [0.95, 1]);
  const smoothShowcaseRotateX = useSpring(showcaseRotateX, { stiffness: 120, damping: 22 });
  const smoothShowcaseScale = useSpring(showcaseScale, { stiffness: 120, damping: 22 });

  // Problem section image parallax
  const problemRef = useRef<HTMLElement | null>(null);
  const { scrollYProgress: problemScroll } = useScroll({
    target: problemRef,
    offset: ['start end', 'end start'],
  });
  const problemImgY = useTransform(problemScroll, [0, 1], [-28, 28]);
  const problemImgScale = useTransform(problemScroll, [0, 0.5, 1], [1.08, 1.02, 1.06]);

  // Conversion Engine scroll-linked route pipeline
  const engineRef = useRef<HTMLElement | null>(null);
  const { scrollYProgress: engineScroll } = useScroll({
    target: engineRef,
    offset: ['start 85%', 'center 55%'],
  });
  const pipelineLength = useSpring(engineScroll, { stiffness: 110, damping: 22 });

  // Recovery parallax
  const recoveryRef = useRef<HTMLElement | null>(null);
  const { scrollYProgress: recoveryScroll } = useScroll({
    target: recoveryRef,
    offset: ['start end', 'end start'],
  });
  const recoveryImgY = useTransform(recoveryScroll, [0, 1], [-24, 24]);

  return (
    <div className="min-h-screen bg-[#F7F8F3] text-[#202A26] overflow-x-hidden">
      {/* Top Scroll Progress Horizon Line */}
      <motion.div
        aria-hidden="true"
        style={{ scaleX, transformOrigin: '0% 50%' }}
        className="fixed top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-[#16866A] via-[#D9B66F] to-[#123D32] z-50 pointer-events-none"
      />

      {/* Deep Forest Green NGO Hero Stage */}
      <div
        ref={heroRef}
        className="relative bg-gradient-to-b from-[#123D32] via-[#10362C] to-[#0B261F] text-[#F7F8F3] overflow-hidden"
      >
        {/* Depth Layer 0: Parallax Atmospheric Glow & Animated Topographic Contours */}
        <motion.div
          style={prefersReduced ? undefined : { y: contourY }}
          className="pointer-events-none absolute inset-0"
          aria-hidden="true"
        >
          <div
            className="absolute inset-0 opacity-45"
            style={{
              background:
                'radial-gradient(ellipse 68% 52% at 50% 16%, rgba(217,182,111,0.20), transparent 70%), radial-gradient(circle at 82% 72%, rgba(22,134,106,0.22), transparent 55%)',
            }}
          />
          <svg
            viewBox="0 0 1440 720"
            fill="none"
            className="w-full h-full opacity-30"
            preserveAspectRatio="xMidYMid slice"
          >
            <motion.path
              d="M-60 480 C 260 350, 520 560, 820 420 C 1100 290, 1290 420, 1520 320"
              stroke="#D9B66F"
              strokeWidth="1.2"
              strokeOpacity="0.45"
              initial={{ pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 1.8, ease: [0.16, 1, 0.3, 1] }}
            />
            <motion.path
              d="M-80 540 C 240 420, 540 620, 860 475 C 1140 350, 1300 475, 1540 390"
              stroke="#16866A"
              strokeWidth="1.1"
              strokeOpacity="0.5"
              initial={{ pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 2.1, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
            />
            <motion.path
              d="M-40 210 C 310 120, 620 270, 940 160 C 1200 75, 1340 180, 1520 110"
              stroke="#D9B66F"
              strokeWidth="0.9"
              strokeOpacity="0.3"
              initial={{ pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 2.2, delay: 0.35, ease: [0.16, 1, 0.3, 1] }}
            />
          </svg>
        </motion.div>

        {/* Depth Layer 1: Nature-inspired Drifting Botanical Leaves */}
        {!prefersReduced && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            {HERO_LEAVES.map((leaf, idx) => (
              <motion.div
                key={idx}
                style={{ left: leaf.left, top: leaf.top }}
                animate={{
                  y: [-10, 14, -10],
                  x: [-6, 8, -6],
                  rotate: [leaf.rot, leaf.rot + 14, leaf.rot],
                  opacity: [0.22, 0.45, 0.22],
                }}
                transition={{
                  duration: leaf.dur,
                  delay: leaf.delay,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
                className="absolute text-[#D9B66F]/35"
              >
                <Leaf style={{ width: leaf.size, height: leaf.size }} />
              </motion.div>
            ))}
          </div>
        )}

        {/* Top Bar Contract: Brand wordmark — 4 single-line links — 1 primary CTA */}
        <header className="relative z-20 max-w-[1520px] mx-auto px-6 sm:px-10 lg:px-14 py-5 flex items-center justify-between gap-8 border-b border-white/10">
          <a href="#top" className="flex items-center gap-2.5 whitespace-nowrap shrink-0 group">
            <FoodBridgeMark inverted className="w-8 h-8 transition-transform group-hover:scale-105" />
            <span className="font-display text-lg font-bold tracking-tight text-[#F7F8F3]">
              FoodBridge AI
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-[#F7F8F3]/85">
            <a href="#problem" className="hover:text-[#D9B66F] transition-colors whitespace-nowrap shrink-0">
              The Problem
            </a>
            <a href="#how-it-works" className="hover:text-[#D9B66F] transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#rescue" className="hover:text-[#D9B66F] transition-colors whitespace-nowrap shrink-0">
              Rescue Network
            </a>
            <a href="#recovery" className="hover:text-[#D9B66F] transition-colors whitespace-nowrap shrink-0">
              Organic Recovery
            </a>
          </nav>

          <motion.button
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.98 }}
            type="button"
            onClick={() => onGetStarted('register')}
            className="px-5 py-2.5 text-sm font-semibold text-[#123D32] bg-[#D9B66F] rounded-full hover:bg-[#E4C687] transition-colors shadow-sm whitespace-nowrap shrink-0 cursor-pointer"
          >
            Get Started
          </motion.button>
        </header>

        {/* Centered Hero Stage with 3D Parallax Flanking Visual Cards */}
        <section
          id="top"
          className="relative z-10 max-w-[1520px] mx-auto px-6 sm:px-10 lg:px-14 pt-8 sm:pt-12 pb-32 sm:pb-40 perspective-1200"
        >
          {/* Left flanking 3D parallax harvest card */}
          <motion.div
            initial={{ opacity: 0, x: -36, rotateY: 16 }}
            animate={{ opacity: 1, x: 0, rotateY: 8 }}
            transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
            style={prefersReduced ? undefined : { y: leftCardY, rotate: leftCardRotate }}
            className="hidden xl:block absolute left-4 top-16 w-56 h-72 rounded-3xl overflow-hidden border border-white/20 shadow-[0_30px_60px_rgba(0,0,0,0.4)] pointer-events-none"
          >
            <img
              src="/src/assets/images/surplus_produce_harvest_1796587162492.jpg"
              alt="Fresh vegetables and surplus harvest produce"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B261F]/80 via-transparent to-transparent" />
            <div className="absolute bottom-3 left-3 right-3 text-[11px] font-medium text-[#F7F8F3]">
              Surplus Produce Triage
            </div>
          </motion.div>

          {/* Right flanking 3D parallax rescue kitchen card */}
          <motion.div
            initial={{ opacity: 0, x: 36, rotateY: -16 }}
            animate={{ opacity: 1, x: 0, rotateY: -8 }}
            transition={{ duration: 0.9, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
            style={prefersReduced ? undefined : { y: rightCardY, rotate: rightCardRotate }}
            className="hidden xl:block absolute right-4 top-16 w-56 h-72 rounded-3xl overflow-hidden border border-[#D9B66F]/25 shadow-[0_30px_60px_rgba(0,0,0,0.4)] pointer-events-none"
          >
            <img
              src="/src/assets/images/hero_foodbridge_rescue_1796584699660.jpg"
              alt="Community food rescue kitchen sorting fresh produce"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B261F]/80 via-transparent to-transparent" />
            <div className="absolute bottom-3 left-3 right-3 text-[11px] font-medium text-[#F7F8F3]">
              Verified Community Dispatch
            </div>
          </motion.div>

          {/* Masked Editorial Headline Reveal */}
          <motion.div
            style={prefersReduced ? undefined : { y: heroTextY, opacity: heroTextOpacity }}
            className="max-w-3xl mx-auto text-center space-y-6"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D9B66F]">
              Global Food Rescue &amp; Circular Recovery Platform
            </p>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-[4rem] font-bold tracking-tight leading-[1.06] text-balance text-[#F7F8F3]">
              <span className="block overflow-hidden">
                <motion.span
                  initial={{ y: '100%', opacity: 0 }}
                  animate={{ y: '0%', opacity: 1 }}
                  transition={{ duration: 0.72, ease: [0.16, 1, 0.3, 1] }}
                  className="block"
                >
                  Waste Less. Feed More.
                </motion.span>
              </span>
              <span className="block overflow-hidden">
                <motion.span
                  initial={{ y: '100%', opacity: 0 }}
                  animate={{ y: '0%', opacity: 1 }}
                  transition={{ duration: 0.78, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
                  className="block text-[#D9B66F]"
                >
                  Turn Waste Into Resources.
                </motion.span>
              </span>
            </h1>

            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="text-base sm:text-lg text-[#F7F8F3]/85 max-w-xl mx-auto leading-relaxed"
            >
              Prevent household spoilage, connect edible surplus food with nearby verified NGOs,
              and route organic scraps to composting or clean biogas recovery.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.34, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-wrap items-center justify-center gap-3.5 pt-2"
            >
              <motion.button
                whileHover={{ y: -2, scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={() => onGetStarted('register')}
                className="inline-flex items-center gap-2 px-7 py-3.5 text-sm font-semibold text-[#123D32] bg-[#D9B66F] rounded-full hover:bg-[#E4C687] transition-colors shadow-md whitespace-nowrap shrink-0 cursor-pointer"
              >
                Join FoodBridge AI
                <ArrowRight className="w-4 h-4" />
              </motion.button>
              <motion.button
                whileHover={{ y: -2, scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={() => onGetStarted('login')}
                className="inline-flex items-center gap-2 px-7 py-3.5 text-sm font-semibold text-[#F7F8F3] bg-[#16866A] rounded-full hover:bg-[#1A9979] transition-colors shadow-md whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open Workspace
              </motion.button>
            </motion.div>
          </motion.div>
        </section>
      </div>

      {/* Elevated 3D Perspective SaaS Workspace Showcase */}
      <div
        ref={showcaseRef}
        style={{ perspective: 1400 }}
        className="relative z-20 max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12 -mt-20 sm:-mt-24"
      >
        <motion.div
          style={
            prefersReduced
              ? undefined
              : {
                  rotateX: smoothShowcaseRotateX,
                  scale: smoothShowcaseScale,
                  transformStyle: 'preserve-3d',
                }
          }
          className="will-change-transform"
        >
          <Tilt3DStage maxTilt={3.2} glareOpacity={0.08}>
            <div className="bg-white rounded-2xl border border-[#202A26]/10 shadow-2xl overflow-hidden">
              <div className="grid grid-cols-1 lg:grid-cols-12">
                {/* Preview Mini Forest Sidebar */}
                <div className="hidden lg:flex lg:col-span-2 flex-col justify-between bg-[#123D32] text-[#F7F8F3] p-4">
                  <div className="space-y-4">
                    <div className="flex items-center gap-2">
                      <FoodBridgeMark inverted className="w-6 h-6" />
                      <span className="font-display text-xs font-bold text-[#F7F8F3]">FoodBridge</span>
                    </div>
                    <div className="space-y-1 text-[11px]">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#D9B66F]/80 px-2 pb-1">
                        Overview
                      </p>
                      <div className="flex items-center gap-2 px-2.5 py-2 rounded-lg bg-[#16866A] text-white font-semibold">
                        <LayoutDashboard className="w-3.5 h-3.5 text-[#D9B66F]" />
                        Dashboard
                      </div>
                      <div className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-[#F7F8F3]/75">
                        <MapPin className="w-3.5 h-3.5" />
                        NGO Map
                      </div>
                      <div className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-[#F7F8F3]/75">
                        <HeartHandshake className="w-3.5 h-3.5" />
                        Donations
                      </div>
                      <div className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-[#F7F8F3]/75">
                        <Camera className="w-3.5 h-3.5" />
                        AI Scanner
                      </div>
                      <div className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-[#F7F8F3]/75">
                        <NexoOrbLogo size="sm" />
                        NEXO AI
                      </div>
                    </div>
                  </div>
                  <p className="text-[10px] text-[#F7F8F3]/60 px-2">NGO Command Portal</p>
                </div>

                {/* Preview Main Area */}
                <div className="lg:col-span-7 p-5 sm:p-6 space-y-5">
                  <div className="bg-[#F7F8F3] rounded-2xl p-4 sm:p-5 space-y-4 border border-[#123D32]/10">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-display text-sm font-semibold text-[#202A26]">
                          Surplus Rescue Overview
                        </p>
                        <p className="text-[11px] text-[#52605A]">
                          Sample workflow preview &mdash; live figures load inside your account
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onGetStarted('register')}
                        className="px-3 py-1.5 text-[11px] font-semibold bg-[#123D32] text-[#F7F8F3] rounded-lg shadow-2xs hover:bg-[#16866A] cursor-pointer whitespace-nowrap transition-colors"
                      >
                        + List Surplus
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                      <div className="bg-white rounded-xl p-3.5 border border-[#202A26]/10 shadow-2xs">
                        <p className="font-display text-lg font-bold text-[#123D32]">4 Routes</p>
                        <p className="text-[11px] text-[#52605A]">Safety-first triage</p>
                      </div>
                      <div className="bg-white rounded-xl p-3.5 border border-[#202A26]/10 shadow-2xs">
                        <p className="font-display text-lg font-bold text-[#123D32]">7 Roles</p>
                        <p className="text-[11px] text-[#52605A]">Verified ecosystem</p>
                      </div>
                      <div className="bg-white rounded-xl p-3.5 border border-[#202A26]/10 shadow-2xs">
                        <p className="font-display text-lg font-bold text-[#16866A]">NEXO AI</p>
                        <p className="text-[11px] text-[#52605A]">Vision &amp; matching</p>
                      </div>
                    </div>
                  </div>

                  {/* Preview Table */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <p className="font-display text-sm font-semibold text-[#202A26]">
                        Sample Rescue Workflow Feed
                      </p>
                      <span className="text-[11px] font-medium text-[#16866A]">Real-time Firestore sync &rarr;</span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-[#202A26]/10 text-[10px] uppercase tracking-wider text-[#52605A]">
                            <th className="py-2 pr-3 font-medium">Food Item</th>
                            <th className="py-2 pr-3 font-medium">Partner</th>
                            <th className="py-2 pr-3 font-medium">Category</th>
                            <th className="py-2 pr-3 font-medium">Quantity</th>
                            <th className="py-2 font-medium text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#202A26]/8">
                          {PREVIEW_ROWS.map((row) => (
                            <tr key={row.item} className="hover:bg-[#F7F8F3] transition-colors">
                              <td className="py-2.5 pr-3 font-medium text-[#202A26]">{row.item}</td>
                              <td className="py-2.5 pr-3 text-[#52605A]">{row.partner}</td>
                              <td className="py-2.5 pr-3 text-[#52605A]">{row.category}</td>
                              <td className="py-2.5 pr-3 font-mono tabular-nums text-[#202A26]">{row.qty}</td>
                              <td className="py-2.5 text-right font-medium text-[#16866A]">{row.status}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                {/* Preview Right Companion Column */}
                <div className="lg:col-span-3 bg-[#F7F8F3] border-t lg:border-t-0 lg:border-l border-[#202A26]/10 p-5 space-y-4">
                  <div>
                    <p className="text-xs font-semibold text-[#202A26] mb-2">Community Rescue Hub</p>
                    <div className="h-28 rounded-xl overflow-hidden border border-[#202A26]/10">
                      <img
                        src="/src/assets/images/feature_donation_network_1796584700532.jpg"
                        alt="Volunteers and chefs preparing surplus food boxes"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-white border border-[#123D32]/12 space-y-2.5">
                    <div className="flex items-center gap-2.5">
                      <NexoOrbLogo size="sm" active />
                      <div>
                        <p className="text-xs font-semibold text-[#123D32]">NEXO Intelligence</p>
                        <p className="text-[10px] text-[#52605A]">Provisional triage &amp; routing</p>
                      </div>
                    </div>
                    <p className="text-[11px] text-[#52605A] leading-relaxed">
                      Scans food photos, prevents duplicate fridge waste, and connects donors with verified
                      NGOs and recovery facilities.
                    </p>
                    <button
                      type="button"
                      onClick={() => onGetStarted('login')}
                      className="w-full py-2 bg-[#16866A] text-white text-xs font-semibold rounded-lg hover:bg-[#123D32] transition-colors cursor-pointer"
                    >
                      Open Live Workspace
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </Tilt3DStage>
        </motion.div>
      </div>

      {/* 2. Scroll-Driven Storytelling: The Food Waste Problem */}
      <section ref={problemRef} id="problem" className="max-w-[1520px] mx-auto px-6 sm:px-10 lg:px-14 py-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6 space-y-4"
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-[#16866A]">
              Why FoodBridge AI Exists
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#202A26] text-balance">
              Food is not garbage until safety leaves no other path.
            </h2>
            <p className="text-base text-[#52605A] leading-relaxed">
              Every day, edible meals and wholesome produce are discarded alongside spoiled waste
              because households, restaurants, and markets lack real-time triage and verified local
              connections.
            </p>
          </motion.div>

          {/* Curtain Reveal + Depth Parallax Photo */}
          <div className="lg:col-span-6">
            <motion.div
              initial={{ clipPath: 'inset(12% 0% 12% 0% round 18px)', opacity: 0.2 }}
              whileInView={{ clipPath: 'inset(0% 0% 0% 0% round 16px)', opacity: 1 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
              className="h-64 sm:h-76 rounded-2xl overflow-hidden border border-[#202A26]/10 shadow-md relative"
            >
              <motion.img
                style={
                  prefersReduced
                    ? undefined
                    : { y: problemImgY, scale: problemImgScale }
                }
                src="/src/assets/images/surplus_produce_harvest_1796587162492.jpg"
                alt="Crates of fresh heirloom tomatoes, herbs, citrus, and sourdough prepared for surplus rescue"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover will-change-transform"
              />
            </motion.div>
          </div>
        </div>

        <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              tag: '01 · At Home',
              title: 'Over-purchasing & forgotten leftovers',
              body: 'Families buy duplicate groceries, lose track of refrigerator expiry dates, and discard cooked leftovers without clear storage guidance.',
            },
            {
              tag: '02 · Food Service & Retail',
              title: 'Unsold meals & imperfect produce',
              body: 'Restaurants, cafés, hotels, and grocery stores hold safe surplus at closing time while nearby community kitchens face shortages.',
            },
            {
              tag: '03 · Waste Streams',
              title: 'Mixed organic scraps lose value',
              body: 'When fruit peels, coffee grounds, bread, and dairy mix with general trash, methane rises instead of generating compost or biogas.',
            },
          ].map((card, i) => (
            <motion.div
              key={card.title}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.55, delay: i * 0.1, ease: [0.16, 1, 0.3, 1] }}
            >
              <Tilt3DStage maxTilt={4.5} glareOpacity={0.1}>
                <div className="p-7 rounded-2xl border border-[#202A26]/10 bg-white space-y-2.5 h-full shadow-xs">
                  <p className="text-xs font-semibold text-[#16866A]">{card.tag}</p>
                  <h3 className="font-display text-xl font-semibold text-[#202A26]">{card.title}</h3>
                  <p className="text-sm text-[#52605A] leading-relaxed">{card.body}</p>
                </div>
              </Tilt3DStage>
            </motion.div>
          ))}
        </div>
      </section>

      {/* 3. Four Safety-Governed Routes with Scroll-Driven SVG Flow Track */}
      <section ref={engineRef} id="how-it-works" className="border-t border-[#202A26]/10 bg-white py-24 overflow-hidden">
        <div className="max-w-[1520px] mx-auto px-6 sm:px-10 lg:px-14">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10"
          >
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#16866A]">
                Safety-Governed Conversion Engine
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#202A26] text-balance">
                Four structured pathways for every recorded item.
              </h2>
            </div>
            <p className="text-sm text-[#52605A] max-w-md">
              Visual AI assists identification, never certifies edibility. Human verification,
              storage history, and safety rules govern every route.
            </p>
          </motion.div>

          {/* Scroll-driven horizontal flow track */}
          <div className="hidden lg:block mb-6 px-12" aria-hidden="true">
            <svg viewBox="0 0 1000 28" className="w-full h-7 overflow-visible">
              <line x1="20" y1="14" x2="980" y2="14" stroke="#E5E7E1" strokeWidth="2" />
              <motion.line
                x1="20"
                y1="14"
                x2="980"
                y2="14"
                stroke="#16866A"
                strokeWidth="2.5"
                pathLength={prefersReduced ? 1 : undefined}
                style={prefersReduced ? undefined : { pathLength: pipelineLength }}
              />
              {[60, 355, 645, 940].map((cx) => (
                <circle key={cx} cx={cx} cy="14" r="5" fill="#123D32" stroke="#D9B66F" strokeWidth="2" />
              ))}
            </svg>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              {
                icon: <Leaf className="w-5 h-5" />,
                label: 'Route A · Human Consumption',
                title: 'Edible Surplus Food',
                body: 'Prioritizes household reuse or verified NGO & food bank donation with cold-chain handling notes.',
                accent: 'bg-[#EAF2EE] text-[#123D32]',
              },
              {
                icon: <Recycle className="w-5 h-5" />,
                label: 'Route B · Value Retention',
                title: 'Fresh Produce Processing',
                body: 'Routes wholesome surplus fruits and vegetables to hygienic processors for puree, pulp, and drying.',
                accent: 'bg-[#EAF2EE] text-[#123D32]',
              },
              {
                icon: <Sprout className="w-5 h-5" />,
                label: 'Route C · Nutrient & Energy',
                title: 'Organic Waste Recovery',
                body: 'Separates plant scraps for composting and routes cooked, dairy, or meat waste to industrial biogas.',
                accent: 'bg-[#EAF2EE] text-[#123D32]',
              },
              {
                icon: <ShieldCheck className="w-5 h-5" />,
                label: 'Route D · Safety Hold',
                title: 'Unsuitable or Uncertain',
                body: 'Blocks spoiled or unverified food from donation pipelines and directs unsafe batches to safe treatment.',
                accent: 'bg-[#D9B66F]/20 text-[#7A5B1F]',
              },
            ].map((route, i) => (
              <motion.div
                key={route.title}
                initial={{ opacity: 0, y: 24, rotateX: 8 }}
                whileInView={{ opacity: 1, y: 0, rotateX: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.55, delay: i * 0.08, ease: [0.16, 1, 0.3, 1] }}
              >
                <Tilt3DStage maxTilt={5.5} glareOpacity={0.12}>
                  <div className="p-6 rounded-2xl bg-[#F7F8F3] border border-[#202A26]/10 shadow-xs space-y-4 h-full">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${route.accent}`}>
                      {route.icon}
                    </div>
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-[#16866A]">{route.label}</p>
                      <h3 className="font-display text-lg font-semibold text-[#202A26]">{route.title}</h3>
                      <p className="text-sm text-[#52605A] leading-relaxed">{route.body}</p>
                    </div>
                  </div>
                </Tilt3DStage>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Rescue Network (with Interactive 3D Network Globe) & Holographic AI Scanner */}
      <section id="rescue" className="max-w-[1520px] mx-auto px-6 sm:px-10 lg:px-14 py-24 space-y-24">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch"
        >
          <div className="lg:col-span-6">
            <Tilt3DStage maxTilt={4} glareOpacity={0.1} className="h-full">
              <div className="h-full min-h-[400px] rounded-2xl overflow-hidden border border-[#123D32]/15 shadow-md relative bg-[#0B261F]">
                {/* Mode Toggle between Interactive 3D Globe & Field Rescue Photo */}
                <div className="absolute top-3 left-3 right-3 z-20 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono text-[#D9B66F] bg-[#0B261F]/85 backdrop-blur-xs px-2.5 py-1 rounded-lg border border-[#D9B66F]/30">
                    {rescueVisualMode === 'globe' ? '3D Rescue Network (Drag to Rotate)' : 'Field Rescue Dispatch'}
                  </span>
                  <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#0B261F]/90 border border-white/15 backdrop-blur-xs">
                    <button
                      type="button"
                      onClick={() => setRescueVisualMode('globe')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                        rescueVisualMode === 'globe'
                          ? 'bg-[#D9B66F] text-[#123D32]'
                          : 'text-[#F7F8F3]/80 hover:text-white'
                      }`}
                    >
                      <Globe2 className="w-3 h-3" />
                      3D Globe
                    </button>
                    <button
                      type="button"
                      onClick={() => setRescueVisualMode('photo')}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                        rescueVisualMode === 'photo'
                          ? 'bg-[#D9B66F] text-[#123D32]'
                          : 'text-[#F7F8F3]/80 hover:text-white'
                      }`}
                    >
                      Kitchen Photo
                    </button>
                  </div>
                </div>

                {rescueVisualMode === 'globe' ? (
                  <div className="w-full h-full min-h-[400px] flex flex-col justify-center bg-gradient-to-br from-[#0B261F] via-[#123D32] to-[#081D18] pt-10 pb-2">
                    <EcoGlobe3DCanvas height={360} theme="dark" interactive />
                  </div>
                ) : (
                  <img
                    src="/src/assets/images/feature_donation_network_1796584700532.jpg"
                    alt="Volunteers and chefs preparing sealed surplus meal donations"
                    referrerPolicy="no-referrer"
                    className="w-full h-full min-h-[400px] object-cover"
                  />
                )}
              </div>
            </Tilt3DStage>
          </div>

          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#16866A]">
              Community Food Rescue Network
            </p>
            <h2 className="font-display text-3xl font-semibold tracking-tight text-[#202A26] text-balance">
              End-to-end donation matching with volunteer QR handover.
            </h2>
            <p className="text-base text-[#52605A] leading-relaxed">
              Donors publish verified surplus listings with allergens, storage conditions, and
              collection windows. Our AI NGO Matching Engine ranks nearby verified organizations—always
              keeping matches provisional until an NGO formally accepts.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="p-4 rounded-xl border border-[#202A26]/10 bg-white">
                <p className="text-sm font-semibold text-[#202A26] flex items-center gap-2">
                  <Truck className="w-4 h-4 text-[#16866A]" />
                  Volunteer Dispatch
                </p>
                <p className="text-xs text-[#52605A] mt-1">
                  Live workflow from Available &rarr; Requested &rarr; Accepted &rarr; Picked Up &rarr; Completed.
                </p>
              </div>
              <div className="p-4 rounded-xl border border-[#202A26]/10 bg-white">
                <p className="text-sm font-semibold text-[#202A26] flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[#16866A]" />
                  OpenStreetMap Discovery
                </p>
                <p className="text-xs text-[#52605A] mt-1">
                  Interactive map using real saved donor, NGO, volunteer, and partner coordinates.
                </p>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Holographic 3D Optical Scanner + NEXO Showcase */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center"
        >
          <div className="lg:col-span-6 space-y-6 order-2 lg:order-1">
            <div className="inline-flex items-center gap-3 px-4 py-2 rounded-2xl bg-[#123D32] text-[#F7F8F3] shadow-sm">
              <NexoOrbLogo size="sm" active />
              <span className="text-xs font-semibold tracking-wide text-[#D9B66F]">
                Meet NEXO &middot; Your FoodBridge AI Assistant
              </span>
            </div>

            <h2 className="font-display text-3xl font-semibold tracking-tight text-[#202A26] text-balance">
              Optical Vision Scanning, smart fridge FIFO, and NEXO guidance.
            </h2>
            <p className="text-base text-[#52605A] leading-relaxed">
              Upload any JPG, PNG, or WEBP food photo into the optical scanner visor. Gemini Vision
              identifies ingredients and visible condition notes while NEXO advises on safe reuse,
              recipes, duplicate grocery alerts, and composting segregation.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-sm">
              <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-white border border-[#202A26]/10">
                <Home className="w-4 h-4 text-[#16866A] mt-0.5 shrink-0" />
                <span className="text-xs text-[#52605A]">
                  FIFO fridge queue, near-expiry alerts &amp; zero-waste recipes
                </span>
              </div>
              <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-white border border-[#202A26]/10">
                <Camera className="w-4 h-4 text-[#16866A] mt-0.5 shrink-0" />
                <span className="text-xs text-[#52605A]">
                  Desktop &amp; mobile photo upload with human safety confirmation
                </span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 order-1 lg:order-2">
            <Tilt3DStage maxTilt={6} glareOpacity={0.18}>
              <div className="p-2.5 rounded-[28px] bg-gradient-to-b from-[#D9B66F]/45 via-[#E5E6DF] to-[#123D32]/20 shadow-xl">
                <div className="relative h-80 sm:h-96 rounded-[22px] overflow-hidden bg-[#0B261F] border border-[#D9B66F]/25">
                  <img
                    src="/src/assets/images/feature_ai_scanner_1796584699982.jpg"
                    alt="Overhead view of fresh produce scanned inside FoodBridge optical visor"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover opacity-90"
                  />
                  <div className="pointer-events-none absolute inset-0 hud-grid-bg" />

                  {/* 3D Tilted Holographic Reticle Gyroscope */}
                  <div
                    className="pointer-events-none absolute inset-0 flex items-center justify-center"
                    style={{ perspective: 700 }}
                  >
                    <motion.div
                      animate={prefersReduced ? undefined : { rotateZ: 360 }}
                      transition={{ duration: 18, repeat: Infinity, ease: 'linear' }}
                      style={{ transform: 'rotateX(56deg)' }}
                      className="w-48 h-48 rounded-full border border-dashed border-[#22B896]/70 shadow-[0_0_24px_rgba(22,134,106,0.32)]"
                    />
                    <motion.div
                      animate={prefersReduced ? undefined : { rotateZ: -360 }}
                      transition={{ duration: 12, repeat: Infinity, ease: 'linear' }}
                      className="absolute w-32 h-32 rounded-full border border-[#D9B66F]/65"
                    />
                  </div>

                  {/* Corner Brackets & Glowing Volumetric Scan Beam */}
                  <div className="pointer-events-none absolute inset-4 border border-[#22B896]/40 rounded-2xl" />
                  <motion.div
                    aria-hidden="true"
                    className="pointer-events-none absolute left-5 right-5 h-1 bg-gradient-to-r from-transparent via-[#D9B66F] to-transparent shadow-[0_0_20px_#D9B66F]"
                    animate={prefersReduced ? undefined : { top: ['12%', '86%', '12%'] }}
                    transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
                  />
                  <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-[11px] font-mono text-[#F7F8F3] bg-[#0B261F]/85 backdrop-blur-xs px-3 py-1.5 rounded-lg border border-[#D9B66F]/30">
                    <span>Optical Scanner · Gemini Vision</span>
                    <span className="text-[#D9B66F]">Safety-First Triage</span>
                  </div>
                </div>
              </div>
            </Tilt3DStage>
          </div>
        </motion.div>
      </section>

      {/* 5. Organic Recovery & Verified Impact */}
      <section ref={recoveryRef} id="recovery" className="border-t border-[#202A26]/10 bg-white py-24">
        <div className="max-w-[1520px] mx-auto px-6 sm:px-10 lg:px-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-5">
              <motion.div
                initial={{ clipPath: 'inset(10% 0% 10% 0% round 18px)', opacity: 0.25 }}
                whileInView={{ clipPath: 'inset(0% 0% 0% 0% round 16px)', opacity: 1 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
                className="h-full min-h-[320px] rounded-2xl overflow-hidden border border-[#202A26]/10 shadow-sm"
              >
                <motion.img
                  style={prefersReduced ? undefined : { y: recoveryImgY, scale: 1.08 }}
                  src="/src/assets/images/feature_organic_recovery_1796584700272.jpg"
                  alt="Rich organic compost soil in a sunlit community greenhouse"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover will-change-transform"
                />
              </motion.div>
            </div>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-7 flex flex-col justify-center space-y-6"
            >
              <p className="text-xs font-semibold uppercase tracking-wider text-[#16866A]">
                Organic Recovery &amp; Verified Impact
              </p>
              <h2 className="font-display text-3xl font-semibold tracking-tight text-[#202A26] text-balance">
                Turn unavoidable food scraps into compost, biogas, and verifiable impact.
              </h2>
              <p className="text-base text-[#52605A] leading-relaxed">
                FoodBridge AI tracks waste segregation across 11 specialized categories—connecting
                generators to verified composting sites, anaerobic biogas facilities, and produce
                processors. Every impact chart reports strictly from confirmed database records.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                {[
                  {
                    title: '7 Role Dashboards',
                    desc: 'Dedicated workflows for families, kitchens, stores, NGOs, drivers, recyclers, and admins.',
                  },
                  {
                    title: 'Strict Privacy',
                    desc: 'Beneficiary counts are recorded safely without exposing personal recipient identities.',
                  },
                  {
                    title: 'Zero Fake Metrics',
                    desc: 'Kg rescued, compost produced, and biogas output increment only upon real confirmation.',
                  },
                ].map((item, idx) => (
                  <motion.div
                    key={item.title}
                    initial={{ opacity: 0, y: 14 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{ duration: 0.45, delay: idx * 0.08 }}
                    className="p-4 rounded-xl bg-[#F7F8F3] border border-[#123D32]/12"
                  >
                    <p className="font-display text-base font-semibold text-[#123D32]">{item.title}</p>
                    <p className="text-xs text-[#52605A] mt-1">{item.desc}</p>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* 6. Call-To-Action Banner */}
      <section className="bg-[#123D32] text-[#F7F8F3] py-20 border-t border-[#D9B66F]/20">
        <div className="max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-14 flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
          <div className="space-y-2 max-w-2xl">
            <h2 className="font-display text-3xl font-semibold tracking-tight text-balance">
              Ready to prevent food waste in your home, kitchen, or community?
            </h2>
            <p className="text-sm text-[#F7F8F3]/80">
              Create an account, choose your ecosystem role, and start tracking inventory, surplus
              donations, or organic recovery today.
            </p>
          </div>
          <motion.button
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.98 }}
            type="button"
            onClick={() => onGetStarted('register')}
            className="inline-flex items-center gap-2 px-7 py-3.5 text-sm font-semibold text-[#123D32] bg-[#D9B66F] rounded-full hover:bg-[#E4C687] transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-md"
          >
            Create Account
            <ArrowRight className="w-4 h-4" />
          </motion.button>
        </div>
      </section>

      {/* 7. Quiet Footer */}
      <footer className="bg-[#F7F8F3] border-t border-[#202A26]/10 py-10">
        <div className="max-w-[1520px] mx-auto px-6 sm:px-10 lg:px-14 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#52605A]">
          <div className="flex items-center gap-2.5">
            <FoodBridgeMark className="w-6 h-6" />
            <span className="font-display font-semibold text-sm text-[#123D32]">FoodBridge AI</span>
            <span>&middot;</span>
            <span>Waste Less. Feed More. Turn Waste Into Resources.</span>
          </div>
          <div className="flex items-center gap-6">
            <a href="#problem" className="hover:text-[#123D32]">The Problem</a>
            <a href="#how-it-works" className="hover:text-[#123D32]">Conversion Engine</a>
            <a href="#rescue" className="hover:text-[#123D32]">Rescue Network</a>
            <button type="button" onClick={() => onGetStarted('login')} className="hover:text-[#123D32] cursor-pointer">
              Sign In
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
