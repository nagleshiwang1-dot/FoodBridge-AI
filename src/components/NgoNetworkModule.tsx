import React, { useEffect, useMemo, useState } from 'react';
import { where } from 'firebase/firestore';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  HeartHandshake,
  Info,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { listDocs, sendNotification, updateRecord } from '../lib/firestoreService';
import {
  getNgoOutreachRequests,
  NGO_NETWORK_SYNC_EVENT,
  NgoConnectionStatus,
  NgoOutreachConnectionRequest,
  updateNgoOutreachRequestStatus,
} from '../lib/ngoConnections';
import { DonationListing, DonationRequest, NgoProfile } from '../types';

function formatTimestamp(ts: unknown): string {
  if (!ts) return 'Recent';
  if (typeof ts === 'string') {
    const d = new Date(ts);
    return Number.isNaN(d.getTime()) ? ts : d.toLocaleString();
  }
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    return (ts as { toDate: () => Date }).toDate().toLocaleString();
  }
  return 'Recent';
}

export function NgoRequestsView({
  onNavigateToSection,
}: {
  onNavigateToSection?: (section: string) => void;
}) {
  const { profile } = useAuth();
  const uid = profile?.uid || '';
  const isAdmin = profile?.role === 'admin';

  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'ACCEPTED' | 'REJECTED'>('ALL');
  const [donationReqs, setDonationReqs] = useState<DonationRequest[]>([]);
  const [listingsById, setListingsById] = useState<Record<string, DonationListing>>({});
  const [ngoAccounts, setNgoAccounts] = useState<NgoProfile[]>([]);
  const [outreachReqs, setOutreachReqs] = useState<NgoOutreachConnectionRequest[]>(() =>
    getNgoOutreachRequests()
  );
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadData = async () => {
    if (!uid) return;
    setLoading(true);
    setError(null);
    try {
      if (isAdmin) {
        const [allReqs, allListings, allNgos] = await Promise.all([
          listDocs<DonationRequest>('donation_requests', []),
          listDocs<DonationListing>('donation_listings', []),
          listDocs<NgoProfile>('ngo_profiles', []),
        ]);
        const map: Record<string, DonationListing> = {};
        allListings.forEach((l) => {
          map[l.id] = l;
        });
        setDonationReqs(allReqs);
        setListingsById(map);
        setNgoAccounts(allNgos);
      } else {
        const [donorReqs, ngoReqs, verifiedNgos] = await Promise.all([
          listDocs<DonationRequest>('donation_requests', [where('donorId', '==', uid)]),
          listDocs<DonationRequest>('donation_requests', [where('ngoId', '==', uid)]),
          listDocs<NgoProfile>('ngo_profiles', [where('verified', '==', true)]),
        ]);
        const merged = new Map<string, DonationRequest>();
        [...donorReqs, ...ngoReqs].forEach((r) => merged.set(r.id, r));
        setDonationReqs(Array.from(merged.values()));
        setNgoAccounts(verifiedNgos);
      }
      setOutreachReqs(getNgoOutreachRequests());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load NGO request records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [uid, isAdmin]);

  useEffect(() => {
    const syncOutreach = () => setOutreachReqs(getNgoOutreachRequests());
    window.addEventListener(NGO_NETWORK_SYNC_EVENT, syncOutreach);
    return () => window.removeEventListener(NGO_NETWORK_SYNC_EVENT, syncOutreach);
  }, []);

  const handleDonationRequestDecision = async (
    req: DonationRequest,
    decision: 'ACCEPTED' | 'REJECTED'
  ) => {
    setBusyId(req.id);
    setError(null);
    setFeedback(null);
    try {
      await updateRecord('donation_requests', req.id, { status: decision });
      const listing = listingsById[req.listingId];
      if (listing) {
        if (decision === 'ACCEPTED') {
          await updateRecord('donation_listings', listing.id, {
            status: 'ACCEPTED',
            acceptedNgoId: req.ngoId,
            acceptedNgoName: req.ngoName,
          });
          await sendNotification(
            req.ngoId,
            'Donation request accepted',
            `Request for "${listing.foodName}" was approved. Proceed to QR handover verification.`,
            'DONATION'
          );
        } else {
          await updateRecord('donation_listings', listing.id, { status: 'AVAILABLE' });
        }
      }
      setFeedback(
        decision === 'ACCEPTED'
          ? `Donation request from ${req.ngoName} marked ACCEPTED.`
          : `Donation request from ${req.ngoName} marked REJECTED.`
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update donation request.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAdminVerifyNgoAccount = async (ngo: NgoProfile, verified: boolean) => {
    if (!isAdmin) return;
    setBusyId(ngo.id);
    setError(null);
    setFeedback(null);
    try {
      await updateRecord('ngo_profiles', ngo.id, { verified });
      await updateRecord('users', ngo.ownerId, { isVerified: verified });
      await sendNotification(
        ngo.ownerId,
        verified ? 'NGO Partner Verified by Admin' : 'NGO Verification Paused',
        verified
          ? `${ngo.organizationName} is now verified in the FoodBridge AI partner directory.`
          : `Verification for ${ngo.organizationName} was paused by a platform administrator.`,
        'VERIFICATION'
      );
      setFeedback(
        verified
          ? `Admin verification granted for ${ngo.organizationName}.`
          : `Admin verification revoked for ${ngo.organizationName}.`
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update NGO verification status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleOutreachStatus = (reqId: string, nextStatus: NgoConnectionStatus) => {
    updateNgoOutreachRequestStatus(reqId, nextStatus);
    setOutreachReqs(getNgoOutreachRequests());
    setFeedback(
      nextStatus === 'ACCEPTED'
        ? 'Outreach status recorded as Accepted (Admin-recorded status — NGO still needs an in-app account for QR handovers).'
        : nextStatus === 'REJECTED'
          ? 'Outreach request marked Rejected.'
          : 'Outreach request returned to Pending.'
    );
  };

  const filteredDonationReqs = useMemo(() => {
    if (statusFilter === 'ALL') return donationReqs;
    return donationReqs.filter((r) => r.status === statusFilter);
  }, [donationReqs, statusFilter]);

  const filteredNgoOnboarding = useMemo(() => {
    if (!isAdmin) return [];
    if (statusFilter === 'ALL') return ngoAccounts;
    if (statusFilter === 'PENDING') return ngoAccounts.filter((n) => !n.verified);
    if (statusFilter === 'ACCEPTED') return ngoAccounts.filter((n) => n.verified);
    return [];
  }, [ngoAccounts, isAdmin, statusFilter]);

  const filteredOutreach = useMemo(() => {
    if (statusFilter === 'ALL') return outreachReqs;
    return outreachReqs.filter((r) => r.status === statusFilter);
  }, [outreachReqs, statusFilter]);

  const counts = {
    pending:
      donationReqs.filter((r) => r.status === 'PENDING').length +
      (isAdmin ? ngoAccounts.filter((n) => !n.verified).length : 0) +
      outreachReqs.filter((r) => r.status === 'PENDING').length,
    accepted:
      donationReqs.filter((r) => r.status === 'ACCEPTED').length +
      (isAdmin ? ngoAccounts.filter((n) => n.verified).length : 0) +
      outreachReqs.filter((r) => r.status === 'ACCEPTED').length,
    rejected:
      donationReqs.filter((r) => r.status === 'REJECTED').length +
      outreachReqs.filter((r) => r.status === 'REJECTED').length,
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#202A26]">
            NGO Request Management
          </h1>
          <p className="text-sm sm:text-base text-[#52605A] mt-1">
            Review pending, accepted, and rejected requests across NGO onboarding verification, live donation claims, and outreach leads.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onNavigateToSection && (
            <>
              <button
                type="button"
                onClick={() => onNavigateToSection('ngo-finder')}
                className="px-4 py-2.5 text-xs sm:text-sm font-semibold bg-white border border-[#123D32]/15 text-[#123D32] rounded-xl hover:bg-[#EAF2EE] cursor-pointer whitespace-nowrap"
              >
                Open NGO Finder
              </button>
              <button
                type="button"
                onClick={() => onNavigateToSection('connected-ngos')}
                className="px-4 py-2.5 text-xs sm:text-sm font-semibold bg-[#123D32] text-white rounded-xl hover:bg-[#195042] cursor-pointer whitespace-nowrap"
              >
                View Connected NGOs
              </button>
            </>
          )}
        </div>
      </div>

      {/* Summary & Status Filter Tabs */}
      <div className="bg-white border border-[#123D32]/12 rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2 p-1 bg-[#F7F8F3] rounded-xl border border-[#123D32]/10">
          {(
            [
              { id: 'ALL', label: 'All Requests' },
              { id: 'PENDING', label: `Pending (${counts.pending})` },
              { id: 'ACCEPTED', label: `Accepted (${counts.accepted})` },
              { id: 'REJECTED', label: `Rejected (${counts.rejected})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-[#123D32] text-white'
                  : 'text-[#52605A] hover:text-[#202A26]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs text-[#52605A]">
          <Info className="w-4 h-4 text-[#16866A] shrink-0" />
          <span>
            Admin actions are clearly separated from real NGO account confirmations.
          </span>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800">
          {error}
        </div>
      )}
      {feedback && (
        <div className="p-4 rounded-xl bg-[#EAF2EE] border border-[#16866A]/30 text-xs sm:text-sm text-[#123D32]">
          {feedback}
        </div>
      )}

      {/* 1. Admin NGO Account Verification Queue */}
      {isAdmin && (
        <div className="bg-white border border-[#123D32]/12 rounded-2xl p-6 sm:p-7 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#123D32]/10 pb-4">
            <div>
              <h2 className="font-display text-lg sm:text-xl font-semibold text-[#202A26] flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-[#16866A]" />
                NGO Partnership Verification Queue (Live Firestore Accounts)
              </h2>
              <p className="text-xs sm:text-sm text-[#52605A] mt-0.5">
                Registered NGO accounts requesting platform partner verification. Approving grants live access; it is an Admin Verification Action.
              </p>
            </div>
            <span className="text-xs font-mono text-[#123D32] tabular-nums">
              {filteredNgoOnboarding.length} account(s)
            </span>
          </div>

          {loading ? (
            <div className="h-28 rounded-xl bg-[#F7F8F3] animate-pulse" />
          ) : filteredNgoOnboarding.length === 0 ? (
            <p className="text-sm text-[#52605A] py-4">
              No NGO partner accounts in this filter status.
            </p>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredNgoOnboarding.map((ngo) => (
                <div
                  key={ngo.id}
                  className="p-5 rounded-xl bg-[#F7F8F3] border border-[#123D32]/12 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-[#52605A]">
                        {ngo.organizationType} &middot; {ngo.city} &middot; Capacity{' '}
                        <span className="tabular-nums">{ngo.dailyCapacityKg} kg/day</span>
                      </p>
                      <h3 className="font-display text-base font-bold text-[#202A26] mt-0.5">
                        {ngo.organizationName}
                      </h3>
                    </div>
                    <span
                      className={`text-xs font-semibold px-2.5 py-1 rounded-lg border shrink-0 ${
                        ngo.verified
                          ? 'bg-[#EAF2EE] text-[#123D32] border-[#16866A]/30'
                          : 'bg-amber-50 text-amber-900 border-amber-200'
                      }`}
                    >
                      {ngo.verified ? 'Verified Partner' : 'Pending Verification'}
                    </span>
                  </div>
                  <p className="text-xs text-[#52605A]">{ngo.address}</p>
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#123D32]/10 text-xs">
                    <span className="text-[#52605A]">
                      Submitted: {formatTimestamp(ngo.createdAt)}
                    </span>
                    {ngo.verified ? (
                      <button
                        type="button"
                        disabled={busyId === ngo.id}
                        onClick={() => handleAdminVerifyNgoAccount(ngo, false)}
                        className="px-3.5 py-2 border border-red-200 text-red-700 bg-white font-semibold rounded-xl hover:bg-red-50 cursor-pointer"
                      >
                        Revoke Verification (Admin Action)
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === ngo.id}
                        onClick={() => handleAdminVerifyNgoAccount(ngo, true)}
                        className="px-4 py-2 bg-[#16866A] text-white font-semibold rounded-xl hover:bg-[#126D56] cursor-pointer"
                      >
                        Approve &amp; Verify NGO (Admin Action)
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 2. Live In-App Donation Requests (Firestore) */}
      <div className="bg-white border border-[#123D32]/12 rounded-2xl p-6 sm:p-7 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#123D32]/10 pb-4">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-semibold text-[#202A26] flex items-center gap-2">
              <HeartHandshake className="w-5 h-5 text-[#123D32]" />
              Live Donation Pickup Requests (NGO &rarr; Donor)
            </h2>
            <p className="text-xs sm:text-sm text-[#52605A] mt-0.5">
              Requests submitted directly by verified NGO accounts for active surplus food listings.
            </p>
          </div>
          <span className="text-xs font-mono text-[#123D32] tabular-nums">
            {filteredDonationReqs.length} request(s)
          </span>
        </div>

        {loading ? (
          <div className="h-28 rounded-xl bg-[#F7F8F3] animate-pulse" />
        ) : filteredDonationReqs.length === 0 ? (
          <p className="text-sm text-[#52605A] py-4">
            No live NGO-to-donor donation requests match this filter.
          </p>
        ) : (
          <div className="space-y-3">
            {filteredDonationReqs.map((req) => {
              const listing = listingsById[req.listingId];
              return (
                <div
                  key={req.id}
                  className="p-5 rounded-xl bg-[#F7F8F3] border border-[#123D32]/12 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#52605A]">
                      <span className="font-semibold text-[#123D32]">{req.ngoName}</span>
                      <span aria-hidden="true">&middot;</span>
                      <span>Requested {formatTimestamp(req.createdAt)}</span>
                      <span aria-hidden="true">&middot;</span>
                      <span>
                        Listing: {listing ? `${listing.foodName} (${listing.quantityKg} kg)` : req.listingId.slice(0, 10)}
                      </span>
                    </div>
                    {req.message && (
                      <p className="text-sm text-[#202A26]">{req.message}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <span
                      className={`text-xs font-semibold px-3 py-1 rounded-lg border ${
                        req.status === 'ACCEPTED'
                          ? 'bg-[#EAF2EE] text-[#123D32] border-[#16866A]/30'
                          : req.status === 'REJECTED'
                            ? 'bg-red-50 text-red-800 border-red-200'
                            : 'bg-amber-50 text-amber-900 border-amber-200'
                      }`}
                    >
                      {req.status}
                    </span>

                    {req.status === 'PENDING' && (isAdmin || req.donorId === uid) && (
                      <>
                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() => handleDonationRequestDecision(req, 'ACCEPTED')}
                          className="px-4 py-2 bg-[#123D32] text-white text-xs font-semibold rounded-xl hover:bg-[#195042] cursor-pointer"
                        >
                          Accept Request
                        </button>
                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() => handleDonationRequestDecision(req, 'REJECTED')}
                          className="px-3.5 py-2 border border-red-200 text-red-700 bg-white text-xs font-semibold rounded-xl hover:bg-red-50 cursor-pointer"
                        >
                          Reject
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. NGO Outreach & Connection Requests (From NGO Finder & Manual Leads) */}
      <div className="bg-white border border-[#123D32]/12 rounded-2xl p-6 sm:p-7 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#123D32]/10 pb-4">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-semibold text-[#202A26] flex items-center gap-2">
              <Clock className="w-5 h-5 text-[#D9B66F]" />
              NGO Finder Outreach &amp; Connection Requests
            </h2>
            <p className="text-xs sm:text-sm text-[#52605A] mt-0.5">
              Tracks outreach requests sent from NGO Finder. Updating status here records an <strong>Admin Outreach Action</strong> in this browser workspace and does not imply external NGO account confirmation until they register on FoodBridge AI.
            </p>
          </div>
          <span className="text-xs font-mono text-[#123D32] tabular-nums">
            {filteredOutreach.length} request(s)
          </span>
        </div>

        {filteredOutreach.length === 0 ? (
          <div className="py-10 text-center border border-dashed border-[#123D32]/15 rounded-xl bg-[#F7F8F3]">
            <p className="text-sm font-semibold text-[#202A26]">
              No outreach connection requests in this view
            </p>
            <p className="text-xs text-[#52605A] mt-1 max-w-md mx-auto">
              Open NGO Finder to select an organization and click &ldquo;Send Connection Request&rdquo;, or add an NGO lead manually.
            </p>
          </div>
        ) : (
          <div className="space-y-3.5">
            {filteredOutreach.map((req) => (
              <div
                key={req.id}
                className="p-5 rounded-xl bg-[#F7F8F3] border border-[#123D32]/12 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#52605A]">
                    <span>{req.organizationType}</span>
                    <span aria-hidden="true">&middot;</span>
                    <span>{req.city}</span>
                    <span aria-hidden="true">&middot;</span>
                    <span>
                      {req.sourceKind === 'MANUAL_ADMIN_LEAD'
                        ? 'Admin-Added Lead (Local)'
                        : req.sourceKind === 'PUBLIC_DIRECTORY_LEAD'
                          ? 'Public Directory Listing (Unverified)'
                          : 'Verified Partner Account'}
                    </span>
                    <span aria-hidden="true">&middot;</span>
                    <span>Requested {new Date(req.requestedAt).toLocaleDateString()}</span>
                  </div>
                  <h3 className="font-display text-base font-bold text-[#202A26]">
                    {req.organizationName}
                  </h3>
                  <p className="text-xs text-[#52605A]">{req.address}</p>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-[#52605A] pt-1">
                    {req.publicPhone && (
                      <span className="inline-flex items-center gap-1">
                        <Phone className="w-3.5 h-3.5 text-[#16866A]" />
                        {req.publicPhone}
                      </span>
                    )}
                    {req.publicWebsite && (
                      <a
                        href={req.publicWebsite}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[#123D32] font-medium underline hover:text-[#16866A]"
                      >
                        Official Website <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border ${
                      req.status === 'ACCEPTED'
                        ? 'bg-[#EAF2EE] text-[#123D32] border-[#16866A]/30'
                        : req.status === 'REJECTED'
                          ? 'bg-red-50 text-red-800 border-red-200'
                          : 'bg-amber-50 text-amber-900 border-amber-200'
                    }`}
                  >
                    {req.status === 'ACCEPTED' && <CheckCircle2 className="w-3.5 h-3.5 text-[#16866A]" />}
                    {req.status === 'REJECTED' && <XCircle className="w-3.5 h-3.5 text-red-700" />}
                    {req.status === 'PENDING' && <Clock className="w-3.5 h-3.5 text-amber-700" />}
                    {req.status === 'ACCEPTED' ? 'Accepted (Admin Recorded)' : req.status}
                  </span>

                  {req.status !== 'ACCEPTED' && (
                    <button
                      type="button"
                      onClick={() => handleOutreachStatus(req.id, 'ACCEPTED')}
                      className="px-3.5 py-2 bg-[#16866A] text-white text-xs font-semibold rounded-xl hover:bg-[#126D56] cursor-pointer"
                    >
                      Confirm Connection (Admin Action)
                    </button>
                  )}
                  {req.status !== 'REJECTED' && (
                    <button
                      type="button"
                      onClick={() => handleOutreachStatus(req.id, 'REJECTED')}
                      className="px-3.5 py-2 bg-white border border-red-200 text-red-700 text-xs font-semibold rounded-xl hover:bg-red-50 cursor-pointer"
                    >
                      Mark Rejected
                    </button>
                  )}
                  {req.status !== 'PENDING' && (
                    <button
                      type="button"
                      onClick={() => handleOutreachStatus(req.id, 'PENDING')}
                      className="px-3.5 py-2 bg-white border border-[#123D32]/15 text-[#123D32] text-xs font-semibold rounded-xl hover:bg-[#EAF2EE] cursor-pointer"
                    >
                      Reset Pending
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function ConnectedNgosView({
  onStartDonation,
  onOpenFinder,
}: {
  onStartDonation?: () => void;
  onOpenFinder?: () => void;
}) {
  const { profile } = useAuth();
  const uid = profile?.uid || '';
  const [verifiedNgos, setVerifiedNgos] = useState<NgoProfile[]>([]);
  const [outreachAccepted, setOutreachAccepted] = useState<NgoOutreachConnectionRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!uid) return;
    setLoading(true);
    listDocs<NgoProfile>('ngo_profiles', [where('verified', '==', true)])
      .then((rows) => setVerifiedNgos(rows))
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load verified NGOs.')
      )
      .finally(() => setLoading(false));

    setOutreachAccepted(
      getNgoOutreachRequests().filter((r) => r.status === 'ACCEPTED')
    );

    const syncOutreach = () =>
      setOutreachAccepted(
        getNgoOutreachRequests().filter((r) => r.status === 'ACCEPTED')
      );
    window.addEventListener(NGO_NETWORK_SYNC_EVENT, syncOutreach);
    return () => window.removeEventListener(NGO_NETWORK_SYNC_EVENT, syncOutreach);
  }, [uid]);

  return (
    <div className="space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#202A26]">
            Connected NGOs
          </h1>
          <p className="text-sm sm:text-base text-[#52605A] mt-1">
            Verified partner organizations ready to receive surplus donations, cleanly separated from pending requests and external outreach leads.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {onOpenFinder && (
            <button
              type="button"
              onClick={onOpenFinder}
              className="px-4 py-2.5 text-xs sm:text-sm font-semibold bg-white border border-[#123D32]/15 text-[#123D32] rounded-xl hover:bg-[#EAF2EE] cursor-pointer"
            >
              Find More NGOs
            </button>
          )}
          {onStartDonation && (
            <button
              type="button"
              onClick={onStartDonation}
              className="px-4 py-2.5 text-xs sm:text-sm font-semibold bg-[#16866A] text-white rounded-xl hover:bg-[#126D56] cursor-pointer"
            >
              Create Donation
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Verified Firestore Partner NGOs */}
      <div className="bg-white border border-[#123D32]/12 rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="flex items-center justify-between gap-3 border-b border-[#123D32]/10 pb-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#202A26] flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#16866A]" />
              Verified Platform Partner NGOs ({verifiedNgos.length})
            </h2>
            <p className="text-xs sm:text-sm text-[#52605A] mt-0.5">
              Organizations with active verified FoodBridge AI accounts eligible for live donation assignment and QR verification.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {[1, 2].map((i) => (
              <div key={i} className="h-40 rounded-2xl bg-[#F7F8F3] animate-pulse" />
            ))}
          </div>
        ) : verifiedNgos.length === 0 ? (
          <div className="py-12 px-6 text-center border border-dashed border-[#123D32]/15 rounded-2xl bg-[#F7F8F3] space-y-3">
            <Building2 className="w-9 h-9 text-[#52605A]/50 mx-auto" />
            <p className="text-base font-semibold text-[#202A26]">
              No verified NGO accounts connected yet
            </p>
            <p className="text-xs sm:text-sm text-[#52605A] max-w-lg mx-auto leading-relaxed">
              When an NGO registers on FoodBridge AI and is verified by a Platform Administrator, it appears here automatically as an active rescue partner.
            </p>
            {onOpenFinder && (
              <button
                type="button"
                onClick={onOpenFinder}
                className="px-5 py-2.5 bg-[#123D32] text-white text-xs sm:text-sm font-semibold rounded-xl hover:bg-[#195042] cursor-pointer"
              >
                Explore Nagpur Directory &amp; Add Leads
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {verifiedNgos.map((ngo) => (
              <div
                key={ngo.id}
                className="p-6 rounded-2xl bg-[#F7F8F3] border border-[#123D32]/12 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#16866A]">
                      Verified Partner &middot; {ngo.organizationType}
                    </span>
                    <span className="font-mono font-semibold text-[#123D32] tabular-nums">
                      {ngo.dailyCapacityKg} kg/day
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-bold text-[#202A26]">
                    {ngo.organizationName}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#52605A] flex items-start gap-2">
                    <MapPin className="w-4 h-4 text-[#16866A] shrink-0 mt-0.5" />
                    <span>{ngo.address}</span>
                  </p>
                  <div className="text-xs text-[#52605A] space-y-1">
                    {ngo.publicPhone && (
                      <p className="flex items-center gap-2">
                        <Phone className="w-3.5 h-3.5 text-[#16866A]" />
                        <span>{ngo.publicPhone}</span>
                      </p>
                    )}
                    {ngo.publicEmail && (
                      <p className="flex items-center gap-2 break-all">
                        <Mail className="w-3.5 h-3.5 text-[#16866A]" />
                        <span>{ngo.publicEmail}</span>
                      </p>
                    )}
                  </div>
                  {(ngo.acceptedCategories?.length ?? 0) > 0 && (
                    <p className="text-xs text-[#52605A]">
                      <strong className="text-[#202A26]">Accepts:</strong>{' '}
                      {ngo.acceptedCategories?.join(', ')}
                    </p>
                  )}
                </div>

                {onStartDonation && (
                  <button
                    type="button"
                    onClick={onStartDonation}
                    className="w-full py-2.5 px-4 bg-[#123D32] text-white text-xs sm:text-sm font-semibold rounded-xl hover:bg-[#195042] cursor-pointer"
                  >
                    Assign / Donate Surplus
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Outreach Confirmed Leads (Explicitly Separated from Verified Platform Accounts) */}
      {outreachAccepted.length > 0 && (
        <div className="bg-white border border-[#D9B66F]/40 rounded-2xl p-6 sm:p-8 space-y-4">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display text-lg font-semibold text-[#202A26]">
                Admin-Recorded Outreach Partnerships ({outreachAccepted.length})
              </h2>
              <p className="text-xs sm:text-sm text-[#52605A] mt-0.5">
                These organizations were marked Accepted by an administrator during outreach tracking, but still require their own registered &amp; verified FoodBridge AI NGO account to claim live listings or scan QR codes.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {outreachAccepted.map((item) => (
              <div
                key={item.id}
                className="p-5 rounded-xl bg-[#F7F8F3] border border-[#123D32]/12 space-y-2 text-xs sm:text-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#123D32]">
                    Outreach Accepted (Awaiting Platform Signup)
                  </span>
                  <span className="text-xs text-[#52605A]">{item.city}</span>
                </div>
                <p className="font-display text-base font-bold text-[#202A26]">
                  {item.organizationName}
                </p>
                <p className="text-xs text-[#52605A]">{item.address}</p>
                {item.publicWebsite && (
                  <a
                    href={item.publicWebsite}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#123D32] underline"
                  >
                    {item.publicWebsite.replace(/^https?:\/\//, '')}
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
