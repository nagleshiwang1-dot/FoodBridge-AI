import React, { useEffect, useState } from 'react';
import { where } from 'firebase/firestore';
import { Factory, Flame, Leaf, Recycle, Sprout } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { createRecord, listDocs, sendNotification, updateRecord } from '../lib/firestoreService';
import {
  CollectionRequest,
  CompostRecord,
  ProcessingRecord,
  RecoveryPartner,
  WASTE_CATEGORIES,
} from '../types';

const SEGREGATION_GUIDE: Record<string, { route: CollectionRequest['routeType']; guidance: string }> = {
  'Fruit waste': {
    route: 'PROCESSING',
    guidance: 'If fresh & unspoiled, send to Food Processing (puree/dehydration); otherwise Composting.',
  },
  'Vegetable waste': {
    route: 'COMPOSTING',
    guidance: 'Ideal green nitrogen input for aerobic composting or anaerobic biogas.',
  },
  'Food scraps': {
    route: 'COMPOSTING',
    guidance: 'Raw trimmings compost cleanly; keep plastics/stickers separated.',
  },
  'Spoiled food': {
    route: 'AUTHORIZED_TREATMENT',
    guidance: 'Never donate. Route spoiled batches to commercial biogas or authorized waste treatment.',
  },
  'Cooked food waste': {
    route: 'BIOGAS',
    guidance: 'Oils and cooked meals attract pests in home compost—route to anaerobic biogas or industrial composting.',
  },
  'Bread waste': {
    route: 'COMPOSTING',
    guidance: 'Dry bread can go to commercial composting or biogas feedstocks.',
  },
  'Dairy waste': {
    route: 'BIOGAS',
    guidance: 'Dairy is unsuitable for ordinary home composting—use anaerobic biogas digestion.',
  },
  'Meat and fish waste': {
    route: 'BIOGAS',
    guidance: 'Meat/fish require high-temperature industrial composting or biogas digesters, never home bins.',
  },
  'Used cooking oil': {
    route: 'BIOGAS',
    guidance: 'Never pour down drains. Collect in sealed drums for biodiesel or biogas recovery.',
  },
  'Recyclable packaging': {
    route: 'AUTHORIZED_TREATMENT',
    guidance: 'Rinse and route clean cardboard, glass, or rigid plastics to municipal recycling.',
  },
  'Non-recyclable waste': {
    route: 'AUTHORIZED_TREATMENT',
    guidance: 'Keep separated from organics so compost/biogas streams stay uncontaminated.',
  },
};

export function WasteRecoveryModule() {
  const { profile } = useAuth();
  const uid = profile?.uid || '';
  const isRecoveryPartner = profile?.role === 'recovery_partner';

  const [tab, setTab] = useState<'requests' | 'segregation' | 'partner'>(
    isRecoveryPartner ? 'partner' : 'requests'
  );
  const [partners, setPartners] = useState<RecoveryPartner[]>([]);
  const [myRequests, setMyRequests] = useState<CollectionRequest[]>([]);
  const [pendingRequests, setPendingRequests] = useState<CollectionRequest[]>([]);
  const [assignedRequests, setAssignedRequests] = useState<CollectionRequest[]>([]);
  const [processingRecords, setProcessingRecords] = useState<ProcessingRecord[]>([]);
  const [compostRecords, setCompostRecords] = useState<CompostRecord[]>([]);

  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Generator Request Form
  const [wasteCategory, setWasteCategory] = useState(WASTE_CATEGORIES[0]);
  const [routeType, setRouteType] = useState<CollectionRequest['routeType']>('COMPOSTING');
  const [quantityKg, setQuantityKg] = useState('12');
  const [pickupAddress, setPickupAddress] = useState(profile?.address || '');
  const [selectedPartnerId, setSelectedPartnerId] = useState('');
  const [notes, setNotes] = useState('');

  // Partner Processing Form
  const [produceName, setProduceName] = useState('');
  const [receivedKg, setReceivedKg] = useState('15');
  const [processedKg, setProcessedKg] = useState('11');
  const [processingMethod, setProcessingMethod] = useState<ProcessingRecord['processingMethod']>('Puree');
  const [hygieneConfirmed, setHygieneConfirmed] = useState(false);
  const [outputSummary, setOutputSummary] = useState('');

  // Partner Compost/Biogas Output Form
  const [recoveryType, setRecoveryType] = useState<'COMPOST' | 'BIOGAS'>('COMPOST');
  const [inputKg, setInputKg] = useState('25');
  const [outputAmount, setOutputAmount] = useState('10');
  const [outputUnit, setOutputUnit] = useState('kg compost');
  const [recipientDestination, setRecipientDestination] = useState('Local Community Gardens');

  const loadData = async () => {
    if (!uid) return;
    setError(null);
    try {
      const [verifiedPartners, mine, pending, assigned, proc, comp] = await Promise.all([
        listDocs<RecoveryPartner>('recovery_partners', [where('verified', '==', true)]),
        listDocs<CollectionRequest>('collection_requests', [where('generatorId', '==', uid)]),
        listDocs<CollectionRequest>('collection_requests', [where('status', '==', 'PENDING')]),
        listDocs<CollectionRequest>('collection_requests', [where('partnerId', '==', uid)]),
        listDocs<ProcessingRecord>('processing_records', [where('partnerId', '==', uid)]),
        listDocs<CompostRecord>('compost_records', [where('partnerId', '==', uid)]),
      ]);
      setPartners(verifiedPartners);
      setMyRequests(mine);
      setPendingRequests(pending);
      setAssignedRequests(assigned);
      setProcessingRecords(proc);
      setCompostRecords(comp);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load recovery records.');
    }
  };

  useEffect(() => {
    loadData();
  }, [uid]);

  const handleCategoryChange = (cat: string) => {
    setWasteCategory(cat);
    const guide = SEGREGATION_GUIDE[cat];
    if (guide) setRouteType(guide.route);
  };

  const handleCreateCollectionRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid) return;
    setSaving(true);
    setError(null);
    setStatusMsg(null);
    try {
      const chosenPartner = partners.find((p) => p.ownerId === selectedPartnerId);
      const payload: Record<string, unknown> = {
        generatorId: uid,
        generatorName: (profile?.organizationName || profile?.displayName || 'Generator').slice(0, 140),
        routeType,
        wasteCategory,
        quantityKg: Number(quantityKg) > 0 ? Number(quantityKg) : 1,
        pickupAddress: (pickupAddress || profile?.address || 'City pickup').trim().slice(0, 280),
        status: 'PENDING',
      };
      if (chosenPartner) {
        payload.partnerId = chosenPartner.ownerId;
        payload.partnerName = chosenPartner.organizationName;
      }
      if (notes.trim()) payload.notes = notes.trim().slice(0, 500);
      if (typeof profile?.lat === 'number') payload.lat = profile.lat;
      if (typeof profile?.lng === 'number') payload.lng = profile.lng;

      await createRecord('collection_requests', payload);
      if (chosenPartner) {
        await sendNotification(
          chosenPartner.ownerId,
          'New waste recovery collection request',
          `${profile?.displayName} offered ${quantityKg} kg of ${wasteCategory}.`,
          'WASTE_RECOVERY'
        );
      }
      setNotes('');
      setStatusMsg('Collection request submitted to recovery partners.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create collection request.');
    } finally {
      setSaving(false);
    }
  };

  const handlePartnerAction = async (
    req: CollectionRequest,
    nextStatus: CollectionRequest['status'],
    acceptedKg?: number
  ) => {
    if (!uid) return;
    setError(null);
    try {
      const updates: Record<string, unknown> = { status: nextStatus };
      if (nextStatus === 'ACCEPTED' || nextStatus === 'REJECTED') {
        updates.partnerId = uid;
        updates.partnerName = (profile?.organizationName || profile?.displayName || 'Partner').slice(0, 160);
      }
      if (typeof acceptedKg === 'number' && acceptedKg > 0) {
        updates.acceptedQuantityKg = acceptedKg;
      }
      await updateRecord('collection_requests', req.id, updates);
      await sendNotification(
        req.generatorId,
        `Collection request ${nextStatus.toLowerCase()}`,
        `${profile?.organizationName || 'Recovery partner'} updated ${req.wasteCategory} to ${nextStatus}.`,
        'WASTE_RECOVERY'
      );
      setStatusMsg(`Request updated to ${nextStatus}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Partner update failed.');
    }
  };

  const handleRecordProcessing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid || !hygieneConfirmed) {
      setError('Hygienic facility compliance must be confirmed before logging food processing.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const recKg = Number(receivedKg) || 1;
      const procKg = Number(processedKg) || 0;
      await createRecord(
        'processing_records',
        {
          partnerId: uid,
          produceName: produceName.trim().slice(0, 140),
          receivedKg: recKg,
          processedKg: procKg,
          processingMethod,
          hygieneConfirmed: true,
          outputSummary: outputSummary.trim().slice(0, 300),
        },
        false
      );
      await createRecord(
        'impact_records',
        {
          actorId: uid,
          actorRole: 'recovery_partner',
          activityType: 'FOOD_PROCESSED',
          category: 'Fresh Produce Processing',
          quantityKg: procKg > 0 ? procKg : recKg,
          outputReported: procKg,
          isVerifiedImpact: true,
          recordedDate: new Date().toISOString().slice(0, 10),
        },
        false
      );
      setProduceName('');
      setOutputSummary('');
      setHygieneConfirmed(false);
      setStatusMsg('Hygienic produce processing batch recorded and added to Impact Analytics.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save processing record.');
    } finally {
      setSaving(false);
    }
  };

  const handleRecordCompostOrBiogas = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid) return;
    setSaving(true);
    setError(null);
    try {
      const inKg = Number(inputKg) || 1;
      const outAmt = Number(outputAmount) || 0;
      await createRecord(
        'compost_records',
        {
          partnerId: uid,
          recoveryType,
          inputKg: inKg,
          outputAmount: outAmt,
          outputUnit: outputUnit.trim().slice(0, 30),
          recipientDestination: recipientDestination.trim().slice(0, 200),
        },
        false
      );
      await createRecord(
        'impact_records',
        {
          actorId: uid,
          actorRole: 'recovery_partner',
          activityType: recoveryType === 'COMPOST' ? 'COMPOST_PRODUCED' : 'BIOGAS_RECOVERED',
          category: recoveryType === 'COMPOST' ? 'Composting' : 'Biogas',
          quantityKg: inKg,
          outputReported: outAmt,
          isVerifiedImpact: true,
          recordedDate: new Date().toISOString().slice(0, 10),
        },
        false
      );
      setStatusMsg(`${recoveryType} recovery output saved and verified.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save recovery output.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#202A26]">
            Organic Waste &amp; Resource Recovery System
          </h1>
          <p className="text-sm text-[#52605A]">
            Segregation assistant, produce processing, composting, biogas digestion, and collection dispatch.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white border border-stone-200 rounded-xl shadow-2xs w-fit">
          <button
            onClick={() => setTab('requests')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              tab === 'requests' ? 'bg-[#123D32] text-white' : 'text-[#52605A] hover:text-[#202A26]'
            }`}
          >
            Collection Requests
          </button>
          <button
            onClick={() => setTab('segregation')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              tab === 'segregation' ? 'bg-[#123D32] text-white' : 'text-[#52605A] hover:text-[#202A26]'
            }`}
          >
            Segregation Assistant
          </button>
          <button
            onClick={() => setTab('partner')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              tab === 'partner' ? 'bg-[#123D32] text-white' : 'text-[#52605A] hover:text-[#202A26]'
            }`}
          >
            Partner Operations
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">{error}</div>
      )}
      {statusMsg && (
        <div className="p-3.5 rounded-xl bg-[#EAF2EE] border border-[#16866A]/30 text-xs text-[#123D32]">
          {statusMsg}
        </div>
      )}

      {/* TAB 1: COLLECTION REQUESTS */}
      {tab === 'requests' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleCreateCollectionRequest}
            className="lg:col-span-5 bg-white border border-[#123D32]/12 rounded-xl p-6 space-y-4 h-fit"
          >
            <h2 className="font-display text-lg font-semibold text-[#202A26] flex items-center gap-2">
              <Recycle className="w-5 h-5 text-[#123D32]" />
              Schedule Organic / Processing Collection
            </h2>
            <div>
              <label className="block text-xs font-medium text-[#202A26] mb-1">Waste / Produce Stream *</label>
              <select
                value={wasteCategory}
                onChange={(e) => handleCategoryChange(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg bg-white"
              >
                {WASTE_CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
            {SEGREGATION_GUIDE[wasteCategory] && (
              <p className="text-xs text-[#52605A] bg-[#F7F8F3] p-3 rounded-lg border border-[#123D32]/12">
                {SEGREGATION_GUIDE[wasteCategory].guidance}
              </p>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#202A26] mb-1">Recovery Route</label>
                <select
                  value={routeType}
                  onChange={(e) => setRouteType(e.target.value as any)}
                  className="w-full px-3 py-2 text-xs border border-[#123D32]/15 rounded-lg bg-white"
                >
                  <option value="PROCESSING">Fresh Produce Processing</option>
                  <option value="COMPOSTING">Composting Partner</option>
                  <option value="BIOGAS">Biogas Facility</option>
                  <option value="AUTHORIZED_TREATMENT">Authorized Waste Treatment</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#202A26] mb-1">Quantity (kg) *</label>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  required
                  value={quantityKg}
                  onChange={(e) => setQuantityKg(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg tabular-nums"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#202A26] mb-1">
                Verified Recovery Partner (optional)
              </label>
              <select
                value={selectedPartnerId}
                onChange={(e) => setSelectedPartnerId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg bg-white"
              >
                <option value="">Broadcast to all eligible partners</option>
                {partners.map((p) => (
                  <option key={p.ownerId} value={p.ownerId}>
                    {p.organizationName} ({p.partnerType} &middot; {p.city})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#202A26] mb-1">Pickup Address *</label>
              <input
                type="text"
                required
                value={pickupAddress}
                onChange={(e) => setPickupAddress(e.target.value)}
                placeholder="Street address for bin or crate pickup"
                className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#202A26] mb-1">Segregation Notes</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Contamination-free, sealed bins ready at loading dock"
                className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 px-4 bg-[#16866A] text-white text-sm font-semibold rounded-xl hover:bg-[#126D56] transition-colors cursor-pointer"
            >
              {saving ? 'Sending...' : 'Submit Collection Request'}
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-[#123D32]/12 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-[#202A26]">
              My Collection Requests ({myRequests.length})
            </h2>
            {myRequests.length === 0 ? (
              <div className="py-12 text-center border border-dashed border-[#123D32]/15 rounded-xl">
                <p className="text-sm font-medium text-[#202A26]">No waste collection requests yet</p>
                <p className="text-xs text-[#52605A] mt-1">
                  Submit segregated organic waste or surplus produce on the left to connect with partners.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {myRequests.map((r) => (
                  <div
                    key={r.id}
                    className="p-4 rounded-xl bg-[#F7F8F3] border border-[#123D32]/12 flex flex-wrap items-center justify-between gap-4 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-sm text-[#202A26]">
                        {r.wasteCategory} &middot; {r.quantityKg} kg
                      </p>
                      <p className="text-[#52605A]">
                        Route: {r.routeType} &middot; Partner: {r.partnerName || 'Open to verified partners'}
                      </p>
                    </div>
                    <span className="font-mono font-semibold text-[#123D32]">{r.status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: SEGREGATION ASSISTANT */}
      {tab === 'segregation' && (
        <div className="bg-white border border-[#123D32]/12 rounded-xl p-6 space-y-5">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#202A26] flex items-center gap-2">
              <Leaf className="w-5 h-5 text-[#123D32]" />
              11-Stream Waste Segregation Assistant
            </h2>
            <p className="text-xs text-[#52605A] mt-1">
              Proper separation prevents contamination and preserves composting, biogas, and food processing quality.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {WASTE_CATEGORIES.map((cat) => {
              const info = SEGREGATION_GUIDE[cat];
              return (
                <div key={cat} className="p-4 rounded-xl bg-[#F7F8F3] border border-[#123D32]/12 space-y-1.5">
                  <p className="font-semibold text-sm text-[#202A26]">{cat}</p>
                  <p className="text-xs font-mono text-[#195042]">{info?.route}</p>
                  <p className="text-xs text-[#52605A] leading-relaxed">{info?.guidance}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: PARTNER OPERATIONS (COLLECTION + PROCESSING + COMPOST/BIOGAS) */}
      {tab === 'partner' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-[#123D32]/12 rounded-xl p-6 space-y-4">
              <h2 className="font-display text-lg font-semibold text-[#202A26]">
                Incoming Collection Requests ({pendingRequests.length})
              </h2>
              {pendingRequests.length === 0 ? (
                <p className="text-xs text-[#52605A]">No pending collection requests right now.</p>
              ) : (
                <div className="space-y-3">
                  {pendingRequests.map((req) => (
                    <div
                      key={req.id}
                      className="p-4 rounded-xl bg-[#F7F8F3] border border-[#123D32]/12 space-y-2 text-xs"
                    >
                      <p className="font-semibold text-sm text-[#202A26]">
                        {req.wasteCategory} ({req.quantityKg} kg) &middot; {req.routeType}
                      </p>
                      <p className="text-[#52605A]">
                        From: {req.generatorName} &middot; {req.pickupAddress}
                      </p>
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          onClick={() => handlePartnerAction(req, 'ACCEPTED', req.quantityKg)}
                          className="px-3 py-1.5 bg-[#123D32] text-white rounded-lg cursor-pointer"
                        >
                          Accept Collection
                        </button>
                        <button
                          onClick={() => handlePartnerAction(req, 'REJECTED')}
                          className="px-3 py-1.5 bg-white border border-red-200 text-red-700 rounded-lg cursor-pointer"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-[#123D32]/12 rounded-xl p-6 space-y-4">
              <h2 className="font-display text-lg font-semibold text-[#202A26]">
                My Active &amp; Completed Collections ({assignedRequests.length})
              </h2>
              {assignedRequests.length === 0 ? (
                <p className="text-xs text-[#52605A]">Accept a request on the left to manage collection.</p>
              ) : (
                <div className="space-y-3">
                  {assignedRequests.map((req) => (
                    <div
                      key={req.id}
                      className="p-4 rounded-xl bg-[#F7F8F3] border border-[#123D32]/12 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <p className="font-semibold text-sm text-[#202A26]">
                          {req.wasteCategory} ({req.acceptedQuantityKg || req.quantityKg} kg)
                        </p>
                        <span className="font-mono text-[#123D32]">{req.status}</span>
                      </div>
                      <p className="text-[#52605A]">{req.pickupAddress}</p>
                      <div className="flex items-center gap-2">
                        {req.status === 'ACCEPTED' && (
                          <button
                            onClick={() => handlePartnerAction(req, 'COLLECTED', req.quantityKg)}
                            className="px-3 py-1.5 bg-[#123D32] text-white rounded-lg cursor-pointer"
                          >
                            Mark Collected
                          </button>
                        )}
                        {req.status === 'COLLECTED' && (
                          <button
                            onClick={() => handlePartnerAction(req, 'PROCESSED', req.acceptedQuantityKg || req.quantityKg)}
                            className="px-3 py-1.5 bg-[#123D32] text-white rounded-lg cursor-pointer"
                          >
                            Confirm Processing Completed
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Processing & Compost/Biogas Output Forms */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form
              onSubmit={handleRecordProcessing}
              className="bg-white border border-[#123D32]/12 rounded-xl p-6 space-y-4"
            >
              <h3 className="font-display text-lg font-semibold text-[#202A26] flex items-center gap-2">
                <Factory className="w-5 h-5 text-[#123D32]" />
                Log Fresh Produce Processing (Route B)
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#202A26] mb-1">Produce Name *</label>
                  <input
                    type="text"
                    required
                    value={produceName}
                    onChange={(e) => setProduceName(e.target.value)}
                    placeholder="e.g., Ripe Roma Tomatoes"
                    className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#202A26] mb-1">Method</label>
                  <select
                    value={processingMethod}
                    onChange={(e) => setProcessingMethod(e.target.value as any)}
                    className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg bg-white"
                  >
                    <option value="Puree">Puree</option>
                    <option value="Pulp">Pulp</option>
                    <option value="Dehydration">Dehydration</option>
                    <option value="Preserves">Preserves</option>
                    <option value="Cold Juice">Cold Juice</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#202A26] mb-1">Received (kg)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    value={receivedKg}
                    onChange={(e) => setReceivedKg(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#202A26] mb-1">Processed Output (kg)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={processedKg}
                    onChange={(e) => setProcessedKg(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg tabular-nums"
                  />
                </div>
              </div>
              <input
                type="text"
                value={outputSummary}
                onChange={(e) => setOutputSummary(e.target.value)}
                placeholder="Batch notes (e.g., 22 jars pasteurized tomato puree)"
                className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg"
              />
              <label className="flex items-start gap-2 text-xs text-[#202A26] cursor-pointer">
                <input
                  type="checkbox"
                  checked={hygieneConfirmed}
                  onChange={(e) => setHygieneConfirmed(e.target.checked)}
                  className="mt-0.5"
                />
                <span>Confirm food-grade hygienic processing facility &amp; quality inspection passed.</span>
              </label>
              <button
                type="submit"
                disabled={saving}
                className="w-full py-2.5 px-4 bg-[#16866A] text-white text-sm font-semibold rounded-xl hover:bg-[#126D56] transition-colors cursor-pointer"
              >
                Record Processing Output
              </button>
              {processingRecords.length > 0 && (
                <div className="pt-3 border-t border-[#123D32]/12 space-y-1 text-xs text-[#52605A]">
                  {processingRecords.slice(0, 3).map((p) => (
                    <p key={p.id}>
                      {p.produceName} &middot; {p.processingMethod} &middot; {p.processedKg} kg
                    </p>
                  ))}
                </div>
              )}
            </form>

            <form
              onSubmit={handleRecordCompostOrBiogas}
              className="bg-white border border-[#123D32]/12 rounded-xl p-6 space-y-4"
            >
              <h3 className="font-display text-lg font-semibold text-[#202A26] flex items-center gap-2">
                {recoveryType === 'COMPOST' ? (
                  <Sprout className="w-5 h-5 text-[#123D32]" />
                ) : (
                  <Flame className="w-5 h-5 text-[#123D32]" />
                )}
                Log Compost / Biogas Output (Route C)
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#202A26] mb-1">Recovery Type</label>
                  <select
                    value={recoveryType}
                    onChange={(e) => {
                      const val = e.target.value as 'COMPOST' | 'BIOGAS';
                      setRecoveryType(val);
                      setOutputUnit(val === 'COMPOST' ? 'kg compost' : 'm3 biogas');
                    }}
                    className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg bg-white"
                  >
                    <option value="COMPOST">Compost Production</option>
                    <option value="BIOGAS">Biogas Digestion</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#202A26] mb-1">Input Organic Waste (kg)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    value={inputKg}
                    onChange={(e) => setInputKg(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#202A26] mb-1">Reported Output</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={outputAmount}
                    onChange={(e) => setOutputAmount(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#202A26] mb-1">Output Unit</label>
                  <input
                    type="text"
                    value={outputUnit}
                    onChange={(e) => setOutputUnit(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#202A26] mb-1">
                  Recipient Farm / Garden / Energy Grid
                </label>
                <input
                  type="text"
                  value={recipientDestination}
                  onChange={(e) => setRecipientDestination(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="w-full py-2.5 px-4 bg-[#16866A] text-white text-sm font-semibold rounded-xl hover:bg-[#126D56] transition-colors cursor-pointer"
              >
                Save Recovery Output Record
              </button>
              {compostRecords.length > 0 && (
                <div className="pt-3 border-t border-[#123D32]/12 space-y-1 text-xs text-[#52605A]">
                  {compostRecords.slice(0, 3).map((c) => (
                    <p key={c.id}>
                      {c.recoveryType} &middot; {c.inputKg} kg in &rarr; {c.outputAmount} {c.outputUnit}
                    </p>
                  ))}
                </div>
              )}
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
