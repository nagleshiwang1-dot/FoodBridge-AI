import React, { useEffect, useMemo, useRef, useState } from 'react';
import { where } from 'firebase/firestore';
import { motion } from 'motion/react';
import {
  Activity,
  Bell,
  Check,
  LocateFixed,
  LogOut,
  Mail,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { aiApi } from '../lib/api';
import { createRecord, listDocs, updateRecord } from '../lib/firestoreService';
import {
  Complaint,
  DonationListing,
  DonationVerificationRecord,
  NgoProfile,
  NotificationItem,
  ROLE_LABELS,
} from '../types';
import { NexoActivityWave, NexoOrbLogo } from './BrandVisuals';

export function NotificationsCenter() {
  const { profile } = useAuth();
  const uid = profile?.uid || '';
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  const loadNotifications = async () => {
    if (!uid) return;
    try {
      const list = await listDocs<NotificationItem>('notifications', [where('recipientId', '==', uid)]);
      setItems(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load notifications.');
    }
  };

  useEffect(() => {
    loadNotifications();
  }, [uid]);

  const markRead = async (n: NotificationItem) => {
    try {
      await updateRecord('notifications', n.id, { read: true }, false);
      await loadNotifications();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to mark notification as read.');
    }
  };

  return (
    <div className="bg-white border border-[#123D32]/12 rounded-2xl p-6 shadow-xs space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-lg font-semibold text-[#202A26] flex items-center gap-2">
          <Bell className="w-5 h-5 text-[#16866A]" />
          Notification Center ({items.filter((i) => !i.read).length} unread)
        </h2>
        <button
          type="button"
          onClick={loadNotifications}
          className="text-xs font-semibold text-[#16866A] hover:text-[#123D32] cursor-pointer"
        >
          Refresh
        </button>
      </div>
      {error && <p className="text-xs text-red-700">{error}</p>}
      {items.length === 0 ? (
        <p className="text-xs text-[#52605A] py-6">
          No notifications yet. Alerts for expiring items, donation requests, deliveries, and
          verification appear here.
        </p>
      ) : (
        <div className="divide-y divide-stone-100">
          {items.map((n) => (
            <div key={n.id} className="py-3 flex items-start justify-between gap-4 text-xs">
              <div>
                <p className={`font-semibold ${n.read ? 'text-[#52605A]' : 'text-[#202A26]'}`}>
                  {n.title} &middot; <span className="font-mono">{n.category}</span>
                </p>
                <p className="text-[#52605A] mt-0.5">{n.message}</p>
              </div>
              {!n.read && (
                <button
                  type="button"
                  onClick={() => markRead(n)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#EAF2EE] text-[#123D32] font-medium rounded-lg cursor-pointer shrink-0"
                >
                  <Check className="w-3.5 h-3.5" /> Read
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const STARTER_PROMPTS = [
  'How should I check if cooked surplus meals are eligible for NGO donation?',
  'Which organic scraps can go into home compost vs. biogas recovery?',
  'What safe storage temperature and FIFO steps reduce fridge food waste?',
];

export function AiAssistantView({ contextSummary }: { contextSummary: string }) {
  const { profile } = useAuth();
  const initialGreeting = {
    role: 'assistant' as const,
    content:
      'Hello! I am NEXO, your FoodBridge AI Assistant. Ask me about surplus donation eligibility, safe leftover storage, waste-reducing recipes, organic waste segregation, or navigating your workspace.',
  };

  const [messages, setMessages] = useState<{ role: 'user' | 'assistant'; content: string }[]>([
    initialGreeting,
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
    }
  }, [messages, busy]);

  const submitPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || busy) return;
    const nextMessages = [...messages, { role: 'user' as const, content: trimmed }];
    setMessages(nextMessages);
    setInput('');
    setBusy(true);
    setError(null);

    try {
      const firstUserIndex = nextMessages.findIndex((m) => m.role === 'user');
      const payloadMessages = firstUserIndex >= 0 ? nextMessages.slice(firstUserIndex) : nextMessages;
      const res = await aiApi.chatAssistant(
        payloadMessages,
        profile?.role || 'household',
        contextSummary
      );
      setMessages([...nextMessages, { role: 'assistant', content: res.reply }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'NEXO could not reply right now.');
    } finally {
      setBusy(false);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitPrompt(input);
  };

  const handleRetryLast = async () => {
    const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user');
    if (!lastUserMsg || busy) return;
    setBusy(true);
    setError(null);
    try {
      const firstUserIndex = messages.findIndex((m) => m.role === 'user');
      const payloadMessages = firstUserIndex >= 0 ? messages.slice(firstUserIndex) : messages;
      const res = await aiApi.chatAssistant(
        payloadMessages,
        profile?.role || 'household',
        contextSummary
      );
      setMessages([...messages, { role: 'assistant', content: res.reply }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'NEXO could not reply right now.');
    } finally {
      setBusy(false);
    }
  };

  const handleResetChat = () => {
    setMessages([initialGreeting]);
    setError(null);
    setInput('');
  };

  return (
    <div className="bg-white border border-[#123D32]/12 rounded-2xl overflow-hidden shadow-xs">
      {/* Futuristic Deep Forest NEXO Header */}
      <div className="bg-gradient-to-r from-[#092019] via-[#123D32] to-[#0B241E] text-white p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#D9B66F]/25">
        <div className="flex items-center gap-4">
          <NexoOrbLogo size="lg" active={busy} />
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
                NEXO
              </h1>
              <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-[#D9B66F]/15 text-[#D9B66F] border border-[#D9B66F]/40">
                {busy ? 'PROCESSING' : 'FOODBRIDGE AI'}
              </span>
            </div>
            <p className="text-xs text-[#EAF2EE]/80 mt-0.5">
              Intelligent food rescue, storage safety, and organic waste recovery advisor
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleResetChat}
          disabled={busy}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-white/10 hover:bg-white/15 border border-white/15 rounded-xl whitespace-nowrap shrink-0 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          New Chat
        </button>
      </div>

      <div className="p-5 sm:p-6 space-y-5">
        {/* Starter Prompt Chips */}
        {messages.length === 1 && (
          <div className="flex flex-wrap gap-2">
            {STARTER_PROMPTS.map((prompt) => (
              <motion.button
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.99 }}
                key={prompt}
                type="button"
                onClick={() => void submitPrompt(prompt)}
                className="text-left px-3.5 py-2 text-xs font-medium text-[#123D32] bg-[#EAF2EE] hover:bg-[#DCEAE3] border border-[#123D32]/15 rounded-xl transition-colors cursor-pointer"
              >
                {prompt}
              </motion.button>
            ))}
          </div>
        )}

        {/* Message Feed */}
        <div
          ref={scrollContainerRef}
          className="h-[420px] overflow-y-auto space-y-4 p-4 rounded-2xl bg-[#F7F8F3] border border-[#123D32]/12"
        >
          {messages.map((m, idx) => (
            <motion.div
              key={idx}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22 }}
              className={`flex items-start gap-2.5 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {m.role === 'assistant' && <NexoOrbLogo size="sm" active={false} />}
              <div
                className={`p-3.5 rounded-2xl text-sm leading-relaxed max-w-[82%] whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-[#123D32] text-white shadow-2xs rounded-tr-sm'
                    : 'bg-white border border-[#123D32]/12 text-[#202A26] shadow-2xs rounded-tl-sm'
                }`}
              >
                {m.role === 'assistant' && (
                  <p className="text-[11px] font-bold tracking-wider text-[#16866A] mb-1">NEXO</p>
                )}
                {m.content}
              </div>
            </motion.div>
          ))}

          {busy && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex items-center gap-2.5"
            >
              <NexoOrbLogo size="sm" active />
              <div className="px-4 py-3 rounded-2xl rounded-tl-sm bg-white border border-[#123D32]/15 shadow-2xs">
                <NexoActivityWave label="NEXO is preparing guidance..." />
              </div>
            </motion.div>
          )}
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={handleRetryLast}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-red-200 text-red-800 font-medium rounded-lg hover:bg-red-100/50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry
            </button>
          </div>
        )}

        <form onSubmit={handleFormSubmit} className="flex items-center gap-3">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask NEXO about leftover safety, organic recovery, or donation rules..."
            className="flex-1 px-4 py-3 text-sm border border-[#123D32]/15 rounded-xl bg-white focus:outline-none focus:border-[#16866A] focus:ring-2 focus:ring-[#16866A]/15"
          />
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            type="submit"
            disabled={busy || !input.trim()}
            className="inline-flex items-center gap-2 px-5 py-3 bg-[#16866A] text-white text-sm font-semibold rounded-xl hover:bg-[#126D56] transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            Send
          </motion.button>
        </form>
      </div>
    </div>
  );
}

interface NotificationPrefs {
  ngoRequests: boolean;
  donationAlerts: boolean;
  safetyEscalations: boolean;
  qrCompletions: boolean;
}

const DEFAULT_NOTIF_PREFS: NotificationPrefs = {
  ngoRequests: true,
  donationAlerts: true,
  safetyEscalations: true,
  qrCompletions: true,
};

function readPrefTimestamp(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'string') {
    const n = Date.parse(ts);
    return Number.isNaN(n) ? 0 : n;
  }
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    return (ts as { toDate: () => Date }).toDate().getTime();
  }
  return 0;
}

function formatReadableTs(ts: unknown): string {
  const ms = readPrefTimestamp(ts);
  if (!ms) return 'Recent';
  return new Date(ms).toLocaleString();
}

export function ProfileAndSafetyReport() {
  const { profile, updateUserProfile, logout, emailVerified } = useAuth();
  const isAdmin = profile?.role === 'admin';
  const uid = profile?.uid || '';

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [orgName, setOrgName] = useState(profile?.organizationName || '');
  const [city, setCity] = useState(profile?.city || '');
  const [address, setAddress] = useState(profile?.address || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [lat, setLat] = useState(profile?.lat !== undefined ? String(profile.lat) : '');
  const [lng, setLng] = useState(profile?.lng !== undefined ? String(profile.lng) : '');
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [notifPrefs, setNotifPrefs] = useState<NotificationPrefs>(() => {
    if (typeof window === 'undefined' || !uid) return DEFAULT_NOTIF_PREFS;
    try {
      const raw = window.localStorage.getItem(`foodbridge_notif_prefs_${uid}`);
      return raw ? { ...DEFAULT_NOTIF_PREFS, ...(JSON.parse(raw) as Partial<NotificationPrefs>) } : DEFAULT_NOTIF_PREFS;
    } catch {
      return DEFAULT_NOTIF_PREFS;
    }
  });
  const [prefSavedNote, setPrefSavedNote] = useState<string | null>(null);

  const [adminActivity, setAdminActivity] = useState<
    { id: string; title: string; detail: string; timeMs: number; timeLabel: string }[]
  >([]);
  const [activityLoading, setActivityLoading] = useState(false);

  const [subject, setSubject] = useState('');
  const [details, setDetails] = useState('');

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName || '');
    setOrgName(profile.organizationName || '');
    setCity(profile.city || '');
    setAddress(profile.address || '');
    setPhone(profile.phone || '');
    setLat(profile.lat !== undefined ? String(profile.lat) : '');
    setLng(profile.lng !== undefined ? String(profile.lng) : '');
  }, [profile]);

  useEffect(() => {
    if (!uid || !isAdmin) return;
    let active = true;
    setActivityLoading(true);
    Promise.all([
      listDocs<NgoProfile>('ngo_profiles', []),
      listDocs<DonationListing>('donation_listings', []),
      listDocs<Complaint>('complaints', []),
      listDocs<DonationVerificationRecord>('donation_verifications', []),
    ])
      .then(([ngos, listings, complaints, verifications]) => {
        if (!active) return;
        const events: {
          id: string;
          title: string;
          detail: string;
          timeMs: number;
          timeLabel: string;
        }[] = [];

        ngos.slice(0, 6).forEach((n) => {
          events.push({
            id: `ngo-${n.id}`,
            title: n.verified ? `NGO Verified: ${n.organizationName}` : `NGO Pending Verification: ${n.organizationName}`,
            detail: `${n.organizationType} · ${n.city}`,
            timeMs: readPrefTimestamp(n.updatedAt || n.createdAt),
            timeLabel: formatReadableTs(n.updatedAt || n.createdAt),
          });
        });

        listings.slice(0, 6).forEach((l) => {
          events.push({
            id: `lst-${l.id}`,
            title: `Donation Listing: ${l.foodName}`,
            detail: `${l.donorName} · ${l.quantityKg} kg · Status: ${l.status}`,
            timeMs: readPrefTimestamp(l.updatedAt || l.createdAt),
            timeLabel: formatReadableTs(l.updatedAt || l.createdAt),
          });
        });

        verifications.slice(0, 5).forEach((v) => {
          events.push({
            id: `ver-${v.id}`,
            title: `QR Verification (${v.donationId})`,
            detail: `${v.foodName} · Status: ${v.verificationStatus}`,
            timeMs: readPrefTimestamp(v.updatedAt || v.createdAt),
            timeLabel: formatReadableTs(v.updatedAt || v.createdAt),
          });
        });

        complaints.slice(0, 5).forEach((c) => {
          events.push({
            id: `cmp-${c.id}`,
            title: `Safety Report (${c.status}): ${c.subject}`,
            detail: c.details.slice(0, 90),
            timeMs: readPrefTimestamp(c.createdAt),
            timeLabel: formatReadableTs(c.createdAt),
          });
        });

        events.sort((a, b) => b.timeMs - a.timeMs);
        setAdminActivity(events.slice(0, 8));
      })
      .catch(() => {})
      .finally(() => {
        if (active) setActivityLoading(false);
      });

    return () => {
      active = false;
    };
  }, [uid, isAdmin]);

  const initials = useMemo(() => {
    const src = (profile?.displayName || profile?.email || 'AD').trim();
    const parts = src.split(/\s+/);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return src.slice(0, 2).toUpperCase();
  }, [profile]);

  const handleTogglePref = (key: keyof NotificationPrefs) => {
    const next = { ...notifPrefs, [key]: !notifPrefs[key] };
    setNotifPrefs(next);
    if (typeof window !== 'undefined' && uid) {
      window.localStorage.setItem(`foodbridge_notif_prefs_${uid}`, JSON.stringify(next));
      setPrefSavedNote('Notification preferences updated in this browser.');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedMsg(null);
    try {
      await updateUserProfile({
        displayName,
        organizationName: orgName,
        city,
        address,
        phone,
        lat: lat.trim() ? Number(lat) : undefined,
        lng: lng.trim() ? Number(lng) : undefined,
      });
      setSavedMsg('Profile and location coordinates saved to Firestore.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update profile.');
    }
  };

  const handleSubmitComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile?.uid || !subject.trim() || !details.trim()) return;
    setError(null);
    try {
      await createRecord(
        'complaints',
        {
          reporterId: profile.uid,
          subject: subject.trim().slice(0, 160),
          details: details.trim().slice(0, 1000),
          status: 'OPEN',
        },
        false
      );
      setSubject('');
      setDetails('');
      setSavedMsg('Safety report / complaint submitted for admin review.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit report.');
    }
  };

  return (
    <div className="space-y-8">
      {/* Dedicated Profile Identity Header */}
      <div className="bg-[#123D32] text-[#F7F8F3] rounded-2xl p-6 sm:p-8 border border-[#D9B66F]/25 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-5 min-w-0">
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-[#D9B66F] text-[#123D32] font-display text-2xl font-bold flex items-center justify-center shrink-0">
            {initials}
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#D9B66F] font-semibold">
              <span>{profile ? ROLE_LABELS[profile.role] : 'Account'}</span>
              <span aria-hidden="true">&middot;</span>
              <span>{profile?.isVerified ? 'Verified Account' : 'Standard Account'}</span>
              <span aria-hidden="true">&middot;</span>
              <span>{profile?.city || 'City not set'}</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white truncate">
              {profile?.displayName || 'FoodBridge User'}
            </h1>
            <p className="text-sm text-[#F7F8F3]/80 flex items-center gap-2 truncate">
              <Mail className="w-4 h-4 text-[#D9B66F] shrink-0" />
              <span className="truncate">{profile?.email}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-white/10 hover:bg-white/18 border border-white/20 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-4 h-4 text-[#D9B66F]" />
            Sign Out
          </button>
        </div>
      </div>

      {/* Main Profile Settings & Account Controls */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Editable Profile Form */}
        <form
          onSubmit={handleSaveProfile}
          className="xl:col-span-7 bg-white border border-[#123D32]/12 rounded-2xl p-6 sm:p-7 shadow-xs space-y-5"
        >
          <div>
            <h2 className="font-display text-xl font-semibold text-[#202A26] flex items-center gap-2">
              <User className="w-5 h-5 text-[#16866A]" />
              {isAdmin ? 'Admin Profile Information' : 'Profile & Location Settings'}
            </h2>
            <p className="text-xs sm:text-sm text-[#52605A] mt-0.5">
              Update your authenticated profile details and coordinates stored in Firestore.
            </p>
          </div>

          {savedMsg && (
            <p className="text-xs sm:text-sm text-[#123D32] bg-[#EAF2EE] border border-[#16866A]/25 p-3 rounded-xl">
              {savedMsg}
            </p>
          )}
          {error && (
            <p className="text-xs sm:text-sm text-red-700 bg-red-50 border border-red-200 p-3 rounded-xl">
              {error}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#202A26] mb-1.5">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Display Name"
                className="w-full px-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl focus:outline-none focus:border-[#16866A]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#202A26] mb-1.5">
                Organization / Hub Name
              </label>
              <input
                type="text"
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="Organization Name"
                className="w-full px-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl focus:outline-none focus:border-[#16866A]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#202A26] mb-1.5">City</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="City"
                className="w-full px-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl focus:outline-none focus:border-[#16866A]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#202A26] mb-1.5">
                Contact Phone
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Contact Phone"
                className="w-full px-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl focus:outline-none focus:border-[#16866A]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#202A26] mb-1.5">
              Street Address
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Street Address"
              className="w-full px-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl focus:outline-none focus:border-[#16866A]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <input
              type="text"
              value={lat}
              onChange={(e) => setLat(e.target.value)}
              placeholder="Latitude"
              className="w-36 px-3 py-2 text-xs font-mono border border-[#123D32]/15 rounded-xl"
            />
            <input
              type="text"
              value={lng}
              onChange={(e) => setLng(e.target.value)}
              placeholder="Longitude"
              className="w-36 px-3 py-2 text-xs font-mono border border-[#123D32]/15 rounded-xl"
            />
            <button
              type="button"
              onClick={() =>
                navigator.geolocation?.getCurrentPosition((p) => {
                  setLat(p.coords.latitude.toFixed(6));
                  setLng(p.coords.longitude.toFixed(6));
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-[#123D32]/15 rounded-xl hover:bg-[#F7F8F3] cursor-pointer"
            >
              <LocateFixed className="w-3.5 h-3.5 text-[#16866A]" /> Detect GPS
            </button>
          </div>

          <button
            type="submit"
            className="px-6 py-2.5 bg-[#16866A] text-white text-sm font-semibold rounded-xl hover:bg-[#126D56] cursor-pointer"
          >
            Save Profile Changes
          </button>
        </form>

        {/* Account Info & Notification Preferences */}
        <div className="xl:col-span-5 space-y-6">
          <div className="bg-white border border-[#123D32]/12 rounded-2xl p-6 shadow-xs space-y-4">
            <h2 className="font-display text-lg font-semibold text-[#202A26] flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#16866A]" />
              Account Info &amp; Security
            </h2>
            <div className="divide-y divide-[#123D32]/10 text-xs sm:text-sm">
              <div className="py-2.5 flex items-center justify-between gap-3">
                <span className="text-[#52605A]">Role</span>
                <span className="font-semibold text-[#123D32]">
                  {profile ? ROLE_LABELS[profile.role] : '—'}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <span className="text-[#52605A]">Email Verification</span>
                <span className="font-semibold text-[#16866A]">
                  {emailVerified ? 'Verified' : 'Pending'}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <span className="text-[#52605A]">Account ID</span>
                <span className="font-mono text-xs text-[#202A26]">
                  {uid ? `${uid.slice(0, 12)}...` : '—'}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <span className="text-[#52605A]">Account Status</span>
                <span className="font-semibold text-[#123D32]">
                  {profile?.suspended ? 'Suspended' : 'Active'}
                </span>
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#123D32]/12 rounded-2xl p-6 shadow-xs space-y-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#202A26] flex items-center gap-2">
                <Bell className="w-5 h-5 text-[#16866A]" />
                Notification Preferences
              </h2>
              <p className="text-xs text-[#52605A] mt-0.5">
                Stored locally in this browser (notification preference keys are not in the Firestore users schema).
              </p>
            </div>
            {prefSavedNote && (
              <p className="text-xs text-[#123D32] bg-[#EAF2EE] px-3 py-2 rounded-lg">
                {prefSavedNote}
              </p>
            )}
            <div className="space-y-2.5 text-xs sm:text-sm">
              {(
                [
                  {
                    key: 'ngoRequests',
                    label: 'NGO onboarding & partnership request alerts',
                  },
                  {
                    key: 'donationAlerts',
                    label: 'New surplus donation & pickup updates',
                  },
                  {
                    key: 'safetyEscalations',
                    label: 'Food safety concerns & complaint alerts',
                  },
                  {
                    key: 'qrCompletions',
                    label: 'QR verification & certificate issuance events',
                  },
                ] as const
              ).map((pref) => (
                <label
                  key={pref.key}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#F7F8F3] border border-[#123D32]/10 cursor-pointer"
                >
                  <span className="text-[#202A26] font-medium">{pref.label}</span>
                  <input
                    type="checkbox"
                    checked={notifPrefs[pref.key]}
                    onChange={() => handleTogglePref(pref.key)}
                    className="w-4 h-4 accent-[#16866A]"
                  />
                </label>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Recent Admin Activity (when Admin) & Live Notifications Center */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {isAdmin && (
          <div className="xl:col-span-6 bg-white border border-[#123D32]/12 rounded-2xl p-6 shadow-xs space-y-4">
            <h2 className="font-display text-lg font-semibold text-[#202A26] flex items-center gap-2">
              <Activity className="w-5 h-5 text-[#16866A]" />
              Recent Platform &amp; Admin Activity
            </h2>
            {activityLoading ? (
              <div className="space-y-2.5">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-14 rounded-xl bg-[#F7F8F3] animate-pulse" />
                ))}
              </div>
            ) : adminActivity.length === 0 ? (
              <p className="text-xs sm:text-sm text-[#52605A] py-4">
                No recent platform records found yet.
              </p>
            ) : (
              <div className="divide-y divide-[#123D32]/10">
                {adminActivity.map((item) => (
                  <div key={item.id} className="py-3 flex items-start justify-between gap-4 text-xs sm:text-sm">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#202A26] truncate">{item.title}</p>
                      <p className="text-xs text-[#52605A] truncate mt-0.5">{item.detail}</p>
                    </div>
                    <span className="text-[11px] font-mono text-[#52605A] shrink-0">
                      {item.timeLabel}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className={isAdmin ? 'xl:col-span-6' : 'xl:col-span-7'}>
          <NotificationsCenter />
        </div>

        <form
          onSubmit={handleSubmitComplaint}
          className={`${isAdmin ? 'xl:col-span-12' : 'xl:col-span-5'} bg-white border border-[#123D32]/12 rounded-2xl p-6 shadow-xs space-y-4`}
        >
          <h2 className="font-display text-lg font-semibold text-[#202A26] flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-amber-700" />
            Log Safety Concern or Incident Report
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Subject (e.g., Spoiled listing concern or pickup issue)"
              className="w-full px-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl"
            />
            <input
              type="text"
              required
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Incident details for platform audit log..."
              className="w-full px-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl"
            />
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 bg-white border border-[#123D32]/15 text-[#202A26] text-sm font-semibold rounded-xl hover:bg-[#F7F8F3] cursor-pointer"
          >
            Submit Safety Report
          </button>
        </form>
      </div>
    </div>
  );
}
