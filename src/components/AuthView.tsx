import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  LocateFixed,
  Mail,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { FOOD_CATEGORIES, ROLE_LABELS, UserRole, WASTE_CATEGORIES } from '../types';
import { FoodBridgeMark } from './BrandVisuals';

interface AuthViewProps {
  initialMode?: 'login' | 'register';
  onBackToLanding: () => void;
}

const ONBOARDING_ROLES: { role: Exclude<UserRole, 'admin'>; summary: string }[] = [
  {
    role: 'household',
    summary: 'Track fridge stock, leftovers, recipes, waste logs, and surplus donations.',
  },
  {
    role: 'restaurant',
    summary: 'List surplus meals from restaurants, cafes, hotels, or canteens for verified NGOs.',
  },
  {
    role: 'supermarket',
    summary: 'Route unsold groceries, fruits, and vegetables to NGOs or food processors.',
  },
  {
    role: 'ngo',
    summary: 'Receive AI-matched donations for NGOs, charities, food banks, and community kitchens.',
  },
  {
    role: 'volunteer',
    summary: 'Accept rescue pickup assignments and confirm delivery via QR handover codes.',
  },
  {
    role: 'recovery_partner',
    summary: 'Collect produce for processing or organic waste for composting & biogas.',
  },
];

export function AuthView({ initialMode = 'login', onBackToLanding }: AuthViewProps) {
  const {
    firebaseUser,
    needsOnboarding,
    emailVerified,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    sendResetEmail,
    resendVerification,
    refreshUserSession,
    completeOnboarding,
    logout,
  } = useAuth();

  const [mode, setMode] = useState<'login' | 'register' | 'reset'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Onboarding state
  const [selectedRole, setSelectedRole] = useState<Exclude<UserRole, 'admin'>>('household');
  const [orgName, setOrgName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [lat, setLat] = useState<string>('');
  const [lng, setLng] = useState<string>('');
  const [orgType, setOrgType] = useState<'NGO' | 'Food Bank' | 'Community Kitchen'>('NGO');
  const [dailyCapacityKg, setDailyCapacityKg] = useState('80');
  const [vehicleType, setVehicleType] = useState('Car / Hatchback');
  const [partnerType, setPartnerType] = useState<
    'Food Processing' | 'Composting' | 'Biogas' | 'Authorized Waste Treatment'
  >('Composting');

  const switchMode = (nextMode: 'login' | 'register' | 'reset') => {
    setMode(nextMode);
    setError(null);
    setInfo(null);
  };

  const handleGoogle = async () => {
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    const trimmedEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (mode === 'register' && displayName.trim().length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (mode !== 'reset' && password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(trimmedEmail, password);
      } else if (mode === 'register') {
        await registerWithEmail(trimmedEmail, password, displayName.trim());
        setInfo(
          'Account created! Please check your inbox and verify your email address before continuing.'
        );
      } else {
        await sendResetEmail(trimmedEmail);
        setInfo('Password reset link sent to your email address.');
      }
    } catch (err: any) {
      if (err?.code === 'auth/operation-not-allowed') {
        setError(
          'Email/Password sign-in is not yet enabled in this Firebase project. Use "Continue with Google" below, or enable Email/Password inside Firebase Console → Authentication → Sign-in method.'
        );
      } else if (err?.code === 'auth/invalid-credential' || err?.code === 'auth/wrong-password') {
        setError('Incorrect email or password. Please double-check your credentials.');
      } else if (err?.code === 'auth/email-already-in-use') {
        setError('An account with this email already exists. Try signing in instead.');
      } else {
        setError(err instanceof Error ? err.message : 'Authentication failed.');
      }
    } finally {
      setBusy(false);
    }
  };

  const detectLocation = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported in this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
      },
      () => {
        setError('Could not read GPS location. You can enter coordinates or address manually.');
      }
    );
  };

  const handleOnboardingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const parsedLat = lat.trim() ? Number(lat) : undefined;
      const parsedLng = lng.trim() ? Number(lng) : undefined;
      await completeOnboarding({
        displayName: displayName.trim() || firebaseUser?.displayName || 'Community Member',
        role: selectedRole,
        organizationName: orgName.trim() || undefined,
        phone: phone.trim() || undefined,
        address: address.trim() || undefined,
        city: city.trim() || undefined,
        lat: parsedLat,
        lng: parsedLng,
        organizationType: orgType,
        dailyCapacityKg: Number(dailyCapacityKg) || 50,
        acceptedCategories: FOOD_CATEGORIES.slice(0, 5),
        vehicleType,
        partnerType,
        capacityKgPerDay: Number(dailyCapacityKg) || 100,
        acceptedWasteTypes: WASTE_CATEGORIES.slice(0, 6),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save your role profile.');
    } finally {
      setBusy(false);
    }
  };

  // Screen 1: Logged in with unverified email
  if (firebaseUser && !emailVerified) {
    return (
      <div className="min-h-screen bg-[#F7F8F3] flex items-center justify-center p-6">
        <motion.div
          initial={{ opacity: 0, y: 14, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.3 }}
          className="max-w-md w-full bg-white border border-[#202A26]/10 rounded-2xl shadow-sm p-8 space-y-6"
        >
          <div className="flex items-center gap-3 text-[#123D32]">
            <div className="w-11 h-11 rounded-xl bg-[#EAF2EE] flex items-center justify-center shrink-0">
              <Mail className="w-5 h-5 text-[#123D32]" />
            </div>
            <div>
              <h2 className="font-display text-xl font-semibold text-[#202A26]">
                Verify your email address
              </h2>
              <p className="text-xs text-[#16866A] font-medium">FoodBridge AI Security</p>
            </div>
          </div>
          <p className="text-sm text-[#52605A] leading-relaxed">
            We sent a verification link to <strong className="text-[#202A26]">{firebaseUser.email}</strong>.
            FoodBridge AI requires verified accounts to safeguard food safety and donation integrity.
          </p>
          {error && <p className="text-xs text-red-700 bg-red-50 border border-red-200 p-3 rounded-xl">{error}</p>}
          {info && <p className="text-xs text-[#123D32] bg-[#EAF2EE] border border-[#16866A]/20 p-3 rounded-xl">{info}</p>}
          <div className="space-y-3">
            <motion.button
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.99 }}
              type="button"
              onClick={async () => {
                setBusy(true);
                await refreshUserSession();
                setBusy(false);
              }}
              disabled={busy}
              className="w-full py-3 px-4 bg-[#123D32] text-white text-sm font-semibold rounded-xl hover:bg-[#16866A] transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              I&apos;ve verified my email &mdash; Continue
            </motion.button>
            <button
              type="button"
              onClick={async () => {
                setBusy(true);
                await resendVerification();
                setInfo('Verification email sent again.');
                setBusy(false);
              }}
              disabled={busy}
              className="w-full py-2.5 px-4 bg-white border border-[#202A26]/15 text-[#202A26] text-sm font-medium rounded-xl hover:bg-[#F7F8F3] transition-colors cursor-pointer"
            >
              Resend verification email
            </button>
            <button
              type="button"
              onClick={logout}
              className="w-full py-2 text-xs text-[#52605A] hover:text-[#202A26] cursor-pointer"
            >
              Sign out and use another account
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  // Screen 2: Authenticated & verified, selecting role
  if (firebaseUser && needsOnboarding) {
    const needsOrgDetails = ['restaurant', 'supermarket', 'ngo', 'recovery_partner'].includes(selectedRole);

    return (
      <div className="min-h-screen bg-[#F7F8F3] py-12 px-6">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32 }}
          className="max-w-3xl mx-auto bg-white border border-[#202A26]/10 rounded-2xl shadow-sm p-8 space-y-8"
        >
          <div className="flex items-start justify-between gap-4 border-b border-[#202A26]/10 pb-6">
            <div className="flex items-start gap-3.5">
              <FoodBridgeMark className="w-11 h-11 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-[#16866A]">Account Setup &middot; {firebaseUser.email}</p>
                <h1 className="font-display text-2xl font-semibold text-[#202A26] mt-0.5">
                  Select your FoodBridge AI role
                </h1>
                <p className="text-sm text-[#52605A] mt-1">
                  Your dashboard, NEXO AI guidance, and tools adapt to your role in the ecosystem.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={logout}
              className="text-xs font-medium text-[#52605A] hover:text-[#202A26] whitespace-nowrap cursor-pointer"
            >
              Sign out
            </button>
          </div>

          {error && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleOnboardingSubmit} className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {ONBOARDING_ROLES.map((item) => {
                const active = selectedRole === item.role;
                return (
                  <motion.button
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.99 }}
                    type="button"
                    key={item.role}
                    onClick={() => setSelectedRole(item.role)}
                    className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                      active
                        ? 'border-[#16866A] bg-[#EAF2EE] shadow-xs'
                        : 'border-[#202A26]/10 bg-[#F7F8F3] hover:border-[#16866A]/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-semibold text-[#202A26]">
                        {ROLE_LABELS[item.role]}
                      </span>
                      {active && <CheckCircle2 className="w-4 h-4 text-[#16866A] shrink-0" />}
                    </div>
                    <p className="text-xs text-[#52605A] mt-1.5 leading-relaxed">{item.summary}</p>
                  </motion.button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#202A26] mb-1.5">
                  Full Name / Contact Person *
                </label>
                <input
                  type="text"
                  required
                  value={displayName || firebaseUser.displayName || ''}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g., Maya Patel"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl bg-white focus:outline-none focus:border-[#16866A]"
                />
              </div>

              {needsOrgDetails && (
                <div>
                  <label className="block text-xs font-medium text-[#202A26] mb-1.5">
                    Organization / Business Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    placeholder="e.g., GreenHarvest Community Kitchen"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl bg-white focus:outline-none focus:border-[#16866A]"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#202A26] mb-1.5">City / District *</label>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g., Austin, TX"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl bg-white focus:outline-none focus:border-[#16866A]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#202A26] mb-1.5">
                  Pickup / Service Address
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Street address for rescue or collection routing"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl bg-white focus:outline-none focus:border-[#16866A]"
                />
              </div>

              {selectedRole === 'ngo' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-[#202A26] mb-1.5">Organization Type</label>
                    <select
                      value={orgType}
                      onChange={(e) => setOrgType(e.target.value as any)}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl bg-white focus:outline-none focus:border-[#16866A]"
                    >
                      <option value="NGO">NGO / Charity</option>
                      <option value="Food Bank">Food Bank</option>
                      <option value="Community Kitchen">Community Kitchen</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#202A26] mb-1.5">
                      Daily Receiving Capacity (kg)
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={dailyCapacityKg}
                      onChange={(e) => setDailyCapacityKg(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl bg-white focus:outline-none focus:border-[#16866A]"
                    />
                  </div>
                </>
              )}

              {selectedRole === 'volunteer' && (
                <div>
                  <label className="block text-xs font-medium text-[#202A26] mb-1.5">Vehicle Type</label>
                  <input
                    type="text"
                    value={vehicleType}
                    onChange={(e) => setVehicleType(e.target.value)}
                    placeholder="e.g., Insulated Van, Cargo Bike"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl bg-white focus:outline-none focus:border-[#16866A]"
                  />
                </div>
              )}

              {selectedRole === 'recovery_partner' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-[#202A26] mb-1.5">Facility Type</label>
                    <select
                      value={partnerType}
                      onChange={(e) => setPartnerType(e.target.value as any)}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl bg-white focus:outline-none focus:border-[#16866A]"
                    >
                      <option value="Food Processing">Food Processing (Puree / Dehydration)</option>
                      <option value="Composting">Composting Facility</option>
                      <option value="Biogas">Anaerobic Biogas Facility</option>
                      <option value="Authorized Waste Treatment">Authorized Waste Treatment</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#202A26] mb-1.5">
                      Daily Intake Capacity (kg)
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={dailyCapacityKg}
                      onChange={(e) => setDailyCapacityKg(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl bg-white focus:outline-none focus:border-[#16866A]"
                    />
                  </div>
                </>
              )}
            </div>

            <div className="p-4 rounded-xl bg-[#F7F8F3] border border-[#123D32]/12 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="grid grid-cols-2 gap-3 flex-1">
                <div>
                  <label className="block text-xs text-[#52605A] mb-1">Latitude (optional)</label>
                  <input
                    type="text"
                    value={lat}
                    onChange={(e) => setLat(e.target.value)}
                    placeholder="e.g., 30.2672"
                    className="w-full px-3 py-2 text-xs font-mono border border-[#202A26]/15 rounded-lg bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#52605A] mb-1">Longitude (optional)</label>
                  <input
                    type="text"
                    value={lng}
                    onChange={(e) => setLng(e.target.value)}
                    placeholder="e.g., -97.7431"
                    className="w-full px-3 py-2 text-xs font-mono border border-[#202A26]/15 rounded-lg bg-white"
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={detectLocation}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-[#123D32] bg-white border border-[#202A26]/15 rounded-xl hover:bg-[#EAF2EE] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LocateFixed className="w-4 h-4" />
                Use Current Coordinates
              </button>
            </div>

            {['ngo', 'volunteer', 'recovery_partner'].includes(selectedRole) && (
              <p className="text-xs text-[#52605A]">
                Note: NGOs, Volunteers, and Recovery Partners start in <strong>Pending Verification</strong>{' '}
                status until approved by a Platform Admin to maintain food-safety and community trust.
              </p>
            )}

            <motion.button
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.99 }}
              type="submit"
              disabled={busy}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3 bg-[#123D32] text-white text-sm font-semibold rounded-xl hover:bg-[#16866A] transition-colors shadow-xs cursor-pointer"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserCheck className="w-4 h-4" />}
              {busy ? 'Creating Workspace...' : 'Enter FoodBridge AI Workspace'}
            </motion.button>
          </form>
        </motion.div>
      </div>
    );
  }

  // Screen 3: Split-Screen Login / Register / Reset
  return (
    <div className="min-h-screen bg-[#F7F8F3] grid grid-cols-1 lg:grid-cols-12">
      {/* Left 50% dramatic culinary & community photography */}
      <div className="hidden lg:block lg:col-span-6 relative overflow-hidden bg-[#0B261F]">
        <motion.img
          initial={{ scale: 1.07, opacity: 0.8 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.85, ease: 'easeOut' }}
          src="/src/assets/images/feature_ai_scanner_1796584699982.jpg"
          alt="Fresh wholesome food and surplus culinary harvest"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-tr from-[#0B261F]/80 via-[#123D32]/25 to-black/20" />
        <div className="absolute bottom-8 left-8 right-8 text-[#F7F8F3] space-y-2 max-w-md">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D9B66F]">
            FoodBridge AI Network
          </p>
          <p className="font-display text-2xl font-semibold leading-snug">
            Rescue edible surplus meals and turn organic scraps into verified circular resources.
          </p>
        </div>
      </div>

      {/* Right 50% Warm Ivory canvas */}
      <div className="lg:col-span-6 relative flex flex-col justify-center py-10 px-6 sm:px-12 bg-[#F7F8F3]">
        <div className="max-w-[400px] mx-auto w-full space-y-7">
          <button
            type="button"
            onClick={onBackToLanding}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#52605A] hover:text-[#123D32] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to overview
          </button>

          {/* Centered FoodBridge AI Brand Lockup */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="text-center space-y-1.5"
          >
            <div className="flex items-center justify-center gap-2.5">
              <FoodBridgeMark className="w-9 h-9" />
              <span className="font-display text-3xl font-bold tracking-tight text-[#123D32]">
                FoodBridge <span className="text-[#16866A]">AI</span>
              </span>
            </div>
            <p className="text-xs font-medium text-[#16866A] tracking-wide">
              Waste Less. Feed More. Turn Waste Into Resources.
            </p>
          </motion.div>

          <AnimatePresence mode="wait">
            <motion.div
              key={mode}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.24 }}
              className="bg-white border border-[#202A26]/10 rounded-2xl p-6 sm:p-7 shadow-xs space-y-5"
            >
              <div className="space-y-1">
                <h1 className="font-display text-2xl font-medium text-[#202A26]">
                  {mode === 'login' ? (
                    <>
                      Welcome back{' '}
                      <span className="font-semibold text-[#123D32]">Partner</span>
                    </>
                  ) : mode === 'register' ? (
                    <>
                      Join{' '}
                      <span className="font-semibold text-[#123D32]">FoodBridge AI</span>
                    </>
                  ) : (
                    <>
                      Reset your{' '}
                      <span className="font-semibold text-[#123D32]">Password</span>
                    </>
                  )}
                </h1>
                <p className="text-sm text-[#52605A]">
                  {mode === 'login'
                    ? 'Sign in to your account'
                    : mode === 'register'
                    ? 'Create your community or partner account'
                    : 'Enter your registered email to receive a reset link'}
                </p>
              </div>

              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 leading-relaxed flex items-start gap-2"
                >
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </motion.div>
              )}

              {info && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="p-3.5 rounded-xl bg-[#EAF2EE] border border-[#16866A]/25 text-xs text-[#123D32] leading-relaxed flex items-start gap-2"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#16866A]" />
                  <span>{info}</span>
                </motion.div>
              )}

              <form onSubmit={handleEmailSubmit} className="space-y-3.5">
                {mode === 'register' && (
                  <div>
                    <input
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Full Name"
                      aria-label="Full Name"
                      className="w-full px-4 py-3 text-sm text-[#202A26] placeholder:text-[#8A968F] border border-[#202A26]/15 rounded-xl bg-[#F7F8F3]/60 focus:bg-white focus:outline-none focus:border-[#16866A] focus:ring-2 focus:ring-[#16866A]/15 transition-all"
                    />
                  </div>
                )}

                <div>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email Address"
                    aria-label="Email Address"
                    className="w-full px-4 py-3 text-sm text-[#202A26] placeholder:text-[#8A968F] border border-[#202A26]/15 rounded-xl bg-[#F7F8F3]/60 focus:bg-white focus:outline-none focus:border-[#16866A] focus:ring-2 focus:ring-[#16866A]/15 transition-all"
                  />
                </div>

                {mode !== 'reset' && (
                  <div className="space-y-1.5">
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Password"
                        aria-label="Password"
                        className="w-full pl-4 pr-11 py-3 text-sm text-[#202A26] placeholder:text-[#8A968F] border border-[#202A26]/15 rounded-xl bg-[#F7F8F3]/60 focus:bg-white focus:outline-none focus:border-[#16866A] focus:ring-2 focus:ring-[#16866A]/15 transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#52605A] hover:text-[#202A26] cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {mode === 'login' && (
                      <div className="flex justify-start">
                        <button
                          type="button"
                          onClick={() => switchMode('reset')}
                          className="text-xs font-medium text-[#52605A] hover:text-[#123D32] cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <motion.button
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.99 }}
                  type="submit"
                  disabled={busy}
                  className="w-full py-3 px-4 bg-[#123D32] hover:bg-[#16866A] text-white text-sm font-semibold rounded-xl transition-colors shadow-xs flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                >
                  {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                  {busy
                    ? 'Authenticating...'
                    : mode === 'login'
                    ? 'Sign In'
                    : mode === 'register'
                    ? 'Create Account'
                    : 'Send Reset Link'}
                </motion.button>
              </form>

              {mode !== 'reset' && (
                <>
                  <div className="relative flex items-center py-0.5">
                    <div className="flex-grow border-t border-[#202A26]/10" />
                    <span className="px-3 text-xs text-[#8A968F]">or</span>
                    <div className="flex-grow border-t border-[#202A26]/10" />
                  </div>

                  <motion.button
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.99 }}
                    type="button"
                    onClick={handleGoogle}
                    disabled={busy}
                    className="w-full py-2.5 px-4 bg-white border border-[#202A26]/15 text-[#202A26] text-sm font-medium rounded-xl hover:bg-[#F7F8F3] transition-colors flex items-center justify-center gap-2.5 disabled:opacity-60 cursor-pointer"
                  >
                    <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                      />
                    </svg>
                    Continue with Google
                  </motion.button>
                </>
              )}

              <div className="text-center text-xs text-[#52605A] pt-1">
                {mode === 'login' ? (
                  <>
                    Don&apos;t have an account?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('register')}
                      className="font-semibold text-[#123D32] underline underline-offset-2 hover:text-[#16866A] cursor-pointer"
                    >
                      Register
                    </button>
                  </>
                ) : (
                  <>
                    Already have an account?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className="font-semibold text-[#123D32] underline underline-offset-2 hover:text-[#16866A] cursor-pointer"
                    >
                      Sign In
                    </button>
                  </>
                )}
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
