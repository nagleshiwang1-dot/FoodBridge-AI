import React, { useEffect, useState } from 'react';
import { limit, collection, getDocs, query, doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { AlertCircle, CheckCircle2, Settings, ShieldCheck, Users } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { sendNotification, updateRecord } from '../lib/firestoreService';
import {
  CollectionRequest,
  Complaint,
  DonationListing,
  FOOD_CATEGORIES,
  NgoProfile,
  RecoveryPartner,
  UserProfile,
  VolunteerProfile,
  WASTE_CATEGORIES,
} from '../types';

export function AdminModule() {
  const { profile } = useAuth();
  const [tab, setTab] = useState<'verification' | 'users' | 'moderation' | 'settings'>('verification');

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [ngos, setNgos] = useState<NgoProfile[]>([]);
  const [volunteers, setVolunteers] = useState<VolunteerProfile[]>([]);
  const [partners, setPartners] = useState<RecoveryPartner[]>([]);
  const [listings, setListings] = useState<DonationListing[]>([]);
  const [collections, setCollections] = useState<CollectionRequest[]>([]);
  const [complaints, setComplaints] = useState<Complaint[]>([]);

  const [foodCatsText, setFoodCatsText] = useState(FOOD_CATEGORIES.join(', '));
  const [wasteCatsText, setWasteCatsText] = useState(WASTE_CATEGORIES.join(', '));
  const [requireVerification, setRequireVerification] = useState(true);

  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const adminLoad = async <T,>(colName: string): Promise<(T & { id: string })[]> => {
    try {
      const snap = await getDocs(query(collection(db, colName), limit(100)));
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as T) }));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, colName);
    }
  };

  const loadAll = async () => {
    if (profile?.role !== 'admin') return;
    setError(null);
    try {
      const [u, n, v, p, l, c, cmp] = await Promise.all([
        adminLoad<UserProfile>('users'),
        adminLoad<NgoProfile>('ngo_profiles'),
        adminLoad<VolunteerProfile>('volunteers'),
        adminLoad<RecoveryPartner>('recovery_partners'),
        adminLoad<DonationListing>('donation_listings'),
        adminLoad<CollectionRequest>('collection_requests'),
        adminLoad<Complaint>('complaints'),
      ]);
      setUsers(u);
      setNgos(n);
      setVolunteers(v);
      setPartners(p);
      setListings(l);
      setCollections(c);
      setComplaints(cmp);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin records.');
    }
  };

  useEffect(() => {
    loadAll();
  }, [profile?.role]);

  if (profile?.role !== 'admin') {
    return (
      <div className="bg-white border border-[#123D32]/12 rounded-xl p-8 text-center">
        <p className="text-sm font-medium text-[#202A26]">Admin permissions required</p>
        <p className="text-xs text-[#52605A] mt-1">
          Only verified platform administrators can access partner verification and moderation tools.
        </p>
      </div>
    );
  }

  const verifyPartnerEntity = async (
    colName: 'ngo_profiles' | 'volunteers' | 'recovery_partners',
    docId: string,
    ownerId: string,
    verified: boolean,
    label: string
  ) => {
    setError(null);
    try {
      await updateRecord(colName, docId, { verified });
      await updateRecord('users', ownerId, { isVerified: verified });
      await sendNotification(
        ownerId,
        verified ? 'Account verified by Admin' : 'Verification status updated',
        `${label} verification status is now ${verified ? 'Verified' : 'Pending'}.`,
        'VERIFICATION'
      );
      setStatusMsg(`${label} updated to ${verified ? 'Verified' : 'Unverified'}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification update failed.');
    }
  };

  const toggleSuspendUser = async (u: UserProfile) => {
    try {
      await updateRecord('users', u.uid, { suspended: !u.suspended });
      setStatusMsg(`User ${u.displayName} ${u.suspended ? 'restored' : 'suspended'}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update user state.');
    }
  };

  const cancelListingAdmin = async (listingId: string) => {
    try {
      await updateRecord('donation_listings', listingId, { status: 'CANCELLED' });
      setStatusMsg('Donation listing cancelled by admin moderation.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not cancel listing.');
    }
  };

  const resolveComplaint = async (c: Complaint, nextStatus: Complaint['status']) => {
    try {
      await updateRecord('complaints', c.id, { status: nextStatus }, false);
      setStatusMsg(`Complaint marked ${nextStatus}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update complaint.');
    }
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await setDoc(doc(db, 'platform_settings', 'global'), {
        foodCategories: foodCatsText.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 30),
        wasteCategories: wasteCatsText.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 30),
        requireOrgVerification: requireVerification,
        updatedAt: serverTimestamp(),
      });
      setStatusMsg('Global platform settings saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save platform settings.');
    }
  };

  // Simple duplicate listing detector
  const duplicateListingKeys = new Set<string>();
  const seenKeys = new Set<string>();
  listings.forEach((l) => {
    if (l.status === 'AVAILABLE') {
      const k = `${l.donorId}::${l.foodName.toLowerCase().trim()}`;
      if (seenKeys.has(k)) duplicateListingKeys.add(l.id);
      seenKeys.add(k);
    }
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#202A26]">
            Platform Administration &amp; Verification
          </h1>
          <p className="text-sm text-[#52605A]">
            Verify NGOs, volunteers, and recovery facilities; moderate listings and complaints.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-white border border-stone-200 rounded-xl shadow-2xs w-fit">
          {[
            { id: 'verification', label: 'Partner Verification' },
            { id: 'users', label: `Users (${users.length})` },
            { id: 'moderation', label: 'Listings & Complaints' },
            { id: 'settings', label: 'Settings' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as any)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                tab === t.id ? 'bg-[#123D32] text-white' : 'text-[#52605A] hover:text-[#202A26]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">{error}</div>
      )}
      {statusMsg && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-[#123D32]">
          {statusMsg}
        </div>
      )}

      {/* VERIFICATION */}
      {tab === 'verification' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white border border-[#123D32]/12 rounded-xl p-6 space-y-3">
            <h2 className="font-display text-base font-semibold text-[#202A26] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#123D32]" />
              NGOs &amp; Food Banks ({ngos.length})
            </h2>
            {ngos.length === 0 ? (
              <p className="text-xs text-[#52605A]">No NGO registrations yet.</p>
            ) : (
              ngos.map((n) => (
                <div key={n.id} className="p-3 rounded-lg bg-[#F7F8F3] border border-[#123D32]/12 text-xs space-y-2">
                  <p className="font-semibold text-[#202A26]">{n.organizationName}</p>
                  <p className="text-[#52605A]">
                    {n.organizationType} &middot; {n.city}
                  </p>
                  <button
                    onClick={() =>
                      verifyPartnerEntity('ngo_profiles', n.id, n.ownerId, !n.verified, n.organizationName)
                    }
                    className={`px-3 py-1 rounded font-medium cursor-pointer ${
                      n.verified ? 'bg-emerald-100 text-[#123D32]' : 'bg-[#123D32] text-white'
                    }`}
                  >
                    {n.verified ? 'Verified (Click to Revoke)' : 'Approve & Verify'}
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="bg-white border border-[#123D32]/12 rounded-xl p-6 space-y-3">
            <h2 className="font-display text-base font-semibold text-[#202A26]">
              Recovery Partners ({partners.length})
            </h2>
            {partners.length === 0 ? (
              <p className="text-xs text-[#52605A]">No recovery partner registrations yet.</p>
            ) : (
              partners.map((p) => (
                <div key={p.id} className="p-3 rounded-lg bg-[#F7F8F3] border border-[#123D32]/12 text-xs space-y-2">
                  <p className="font-semibold text-[#202A26]">{p.organizationName}</p>
                  <p className="text-[#52605A]">
                    {p.partnerType} &middot; {p.city}
                  </p>
                  <button
                    onClick={() =>
                      verifyPartnerEntity('recovery_partners', p.id, p.ownerId, !p.verified, p.organizationName)
                    }
                    className={`px-3 py-1 rounded font-medium cursor-pointer ${
                      p.verified ? 'bg-emerald-100 text-[#123D32]' : 'bg-[#123D32] text-white'
                    }`}
                  >
                    {p.verified ? 'Verified (Click to Revoke)' : 'Approve & Verify'}
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="bg-white border border-[#123D32]/12 rounded-xl p-6 space-y-3">
            <h2 className="font-display text-base font-semibold text-[#202A26]">
              Volunteers ({volunteers.length})
            </h2>
            {volunteers.length === 0 ? (
              <p className="text-xs text-[#52605A]">No volunteer registrations yet.</p>
            ) : (
              volunteers.map((v) => (
                <div key={v.id} className="p-3 rounded-lg bg-[#F7F8F3] border border-[#123D32]/12 text-xs space-y-2">
                  <p className="font-semibold text-[#202A26]">{v.displayName}</p>
                  <p className="text-[#52605A]">
                    {v.vehicleType} &middot; {v.city}
                  </p>
                  <button
                    onClick={() =>
                      verifyPartnerEntity('volunteers', v.id, v.ownerId, !v.verified, v.displayName)
                    }
                    className={`px-3 py-1 rounded font-medium cursor-pointer ${
                      v.verified ? 'bg-emerald-100 text-[#123D32]' : 'bg-[#123D32] text-white'
                    }`}
                  >
                    {v.verified ? 'Verified (Click to Revoke)' : 'Approve & Verify'}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* USERS */}
      {tab === 'users' && (
        <div className="bg-white border border-[#123D32]/12 rounded-xl p-6 overflow-x-auto">
          <h2 className="font-display text-lg font-semibold text-[#202A26] mb-4 flex items-center gap-2">
            <Users className="w-5 h-5 text-[#123D32]" />
            Registered Platform Users
          </h2>
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#123D32]/12 text-xs text-[#52605A]">
                <th className="py-2 pr-4">Name</th>
                <th className="py-2 pr-4">Email</th>
                <th className="py-2 pr-4">Role</th>
                <th className="py-2 pr-4">Verified</th>
                <th className="py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#123D32]/10">
              {users.map((u) => (
                <tr key={u.uid}>
                  <td className="py-2.5 pr-4 font-medium">{u.displayName}</td>
                  <td className="py-2.5 pr-4 text-xs text-[#52605A]">{u.email}</td>
                  <td className="py-2.5 pr-4 text-xs font-mono">{u.role}</td>
                  <td className="py-2.5 pr-4 text-xs">{u.isVerified ? 'Yes' : 'Pending'}</td>
                  <td className="py-2.5 text-right">
                    {u.role !== 'admin' && (
                      <button
                        onClick={() => toggleSuspendUser(u)}
                        className="text-xs text-red-700 hover:underline cursor-pointer"
                      >
                        {u.suspended ? 'Restore' : 'Suspend'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* MODERATION */}
      {tab === 'moderation' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-[#123D32]/12 rounded-xl p-6 space-y-3">
            <h2 className="font-display text-lg font-semibold text-[#202A26]">
              Donation Listings &amp; Duplicate Audit ({listings.length})
            </h2>
            {listings.length === 0 ? (
              <p className="text-xs text-[#52605A]">No donation listings recorded yet.</p>
            ) : (
              listings.map((l) => (
                <div key={l.id} className="p-3 rounded-lg bg-[#F7F8F3] border border-[#123D32]/12 text-xs flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-[#202A26]">
                      {l.foodName} ({l.quantityKg} kg)
                    </p>
                    <p className="text-[#52605A]">
                      {l.donorName} &middot; {l.status}
                    </p>
                    {duplicateListingKeys.has(l.id) && (
                      <p className="text-amber-800 font-medium flex items-center gap-1 mt-0.5">
                        <AlertCircle className="w-3.5 h-3.5" /> Potential duplicate active listing
                      </p>
                    )}
                  </div>
                  {l.status !== 'CANCELLED' && l.status !== 'DELIVERED' && (
                    <button
                      onClick={() => cancelListingAdmin(l.id)}
                      className="px-2.5 py-1 text-red-700 border border-red-200 rounded bg-white cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              ))
            )}
            <p className="text-xs text-[#52605A] pt-2">
              Active collection requests monitored: {collections.length}
            </p>
          </div>

          <div className="bg-white border border-[#123D32]/12 rounded-xl p-6 space-y-3">
            <h2 className="font-display text-lg font-semibold text-[#202A26]">
              Complaints &amp; Safety Reports ({complaints.length})
            </h2>
            {complaints.length === 0 ? (
              <p className="text-xs text-[#52605A]">No complaints submitted.</p>
            ) : (
              complaints.map((c) => (
                <div key={c.id} className="p-3 rounded-lg bg-[#F7F8F3] border border-[#123D32]/12 text-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-[#202A26]">{c.subject}</p>
                    <span className="font-mono text-[#123D32]">{c.status}</span>
                  </div>
                  <p className="text-[#52605A]">{c.details}</p>
                  {c.status !== 'RESOLVED' && (
                    <button
                      onClick={() => resolveComplaint(c, 'RESOLVED')}
                      className="inline-flex items-center gap-1 px-3 py-1 bg-[#123D32] text-white rounded cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Mark Resolved
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* SETTINGS */}
      {tab === 'settings' && (
        <form onSubmit={saveSettings} className="bg-white border border-[#123D32]/12 rounded-xl p-6 space-y-4 max-w-2xl">
          <h2 className="font-display text-lg font-semibold text-[#202A26] flex items-center gap-2">
            <Settings className="w-5 h-5 text-[#123D32]" />
            Platform Categories &amp; Verification Policy
          </h2>
          <div>
            <label className="block text-xs font-medium text-[#202A26] mb-1">Food Categories (comma-separated)</label>
            <textarea
              rows={2}
              value={foodCatsText}
              onChange={(e) => setFoodCatsText(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-[#123D32]/15 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#202A26] mb-1">Waste Categories (comma-separated)</label>
            <textarea
              rows={2}
              value={wasteCatsText}
              onChange={(e) => setWasteCatsText(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-[#123D32]/15 rounded-lg"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-[#202A26] cursor-pointer">
            <input
              type="checkbox"
              checked={requireVerification}
              onChange={(e) => setRequireVerification(e.target.checked)}
            />
            <span>Require admin verification before NGOs and recovery partners appear in public matching</span>
          </label>
          <button
            type="submit"
            className="px-5 py-2.5 bg-[#123D32] text-white text-sm font-medium rounded-lg cursor-pointer"
          >
            Save Platform Settings
          </button>
        </form>
      )}
    </div>
  );
}
