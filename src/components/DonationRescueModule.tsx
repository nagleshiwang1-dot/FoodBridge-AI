import React, { useEffect, useMemo, useRef, useState } from 'react';
import { where } from 'firebase/firestore';
import { motion, AnimatePresence } from 'motion/react';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  HeartHandshake,
  ImagePlus,
  PackageCheck,
  QrCode,
  Search,
  Sparkles,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { AnimatedCounter, ParticleSuccessBurst } from './CinematicMotion';
import { useAuth } from '../context/AuthContext';
import { aiApi, NgoMatchResult } from '../lib/api';
import { verificationApi } from '../lib/verificationApi';
import {
  createRecord,
  listDocs,
  sendNotification,
  updateRecord,
  uploadFoodImage,
} from '../lib/firestoreService';
import {
  DeliveryAssignment,
  DonationListing,
  DonationRequest,
  DonationStatus,
  FOOD_CATEGORIES,
  FoodBankInventoryItem,
  NgoProfile,
} from '../types';

const STATUS_DISPLAY: Record<DonationStatus, { label: string; style: string }> = {
  AVAILABLE: { label: 'Available', style: 'text-[#123D32] bg-[#EAF2EE] border-[#16866A]/25' },
  REQUESTED: { label: 'Request Received', style: 'text-amber-800 bg-amber-50 border-amber-200' },
  ACCEPTED: { label: 'Accepted', style: 'text-[#123D32] bg-[#EAF2EE] border-[#16866A]/25' },
  PICKUP_ASSIGNED: { label: 'Pickup Scheduled', style: 'text-sky-900 bg-sky-50 border-sky-200' },
  PICKED_UP: { label: 'Collected', style: 'text-sky-900 bg-sky-50 border-sky-200' },
  DELIVERED: { label: 'Completed', style: 'text-[#123D32] bg-[#EAF2EE] border-[#16866A]/40' },
  REJECTED: { label: 'Rejected', style: 'text-red-800 bg-red-50 border-red-200' },
  CANCELLED: { label: 'Cancelled', style: 'text-stone-600 bg-stone-100 border-stone-200' },
  EXPIRED: { label: 'Expired', style: 'text-stone-600 bg-stone-100 border-stone-200' },
};

const LIFECYCLE_STAGES = [
  'Available',
  'Request Received',
  'Accepted',
  'Pickup Scheduled',
  'Collected',
  'Completed',
];

function getStageIndex(status: DonationStatus): number {
  switch (status) {
    case 'AVAILABLE':
      return 0;
    case 'REQUESTED':
      return 1;
    case 'ACCEPTED':
      return 2;
    case 'PICKUP_ASSIGNED':
      return 3;
    case 'PICKED_UP':
      return 4;
    case 'DELIVERED':
      return 5;
    default:
      return -1;
  }
}

function DonationStageProgress({ status }: { status: DonationStatus }) {
  const idx = getStageIndex(status);
  if (idx < 0) return null;
  const pct = (idx / (LIFECYCLE_STAGES.length - 1)) * 100;

  return (
    <div className="pt-3 space-y-2">
      <div className="relative h-2 rounded-full bg-stone-200 overflow-hidden">
        <motion.div
          initial={{ scaleX: 0 }}
          animate={{ scaleX: Math.max(0.08, pct / 100) }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          style={{ transformOrigin: '0% 50%' }}
          className="h-full bg-gradient-to-r from-[#16866A] to-[#123D32] rounded-full"
        />
      </div>
      <div className="flex items-center justify-between text-xs">
        {LIFECYCLE_STAGES.map((label, sIdx) => (
          <span
            key={label}
            className={
              sIdx <= idx ? 'font-semibold text-[#123D32]' : 'text-stone-400'
            }
          >
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}

export function DonationRescueModule({
  onOpenQrVerify,
}: {
  onOpenQrVerify?: () => void;
}) {
  const { profile } = useAuth();
  const uid = profile?.uid || '';
  const role = profile?.role || 'household';

  const defaultTab =
    role === 'ngo' ? 'ngo' : role === 'volunteer' ? 'volunteer' : 'donor';

  const [tab, setTab] = useState<'donor' | 'ngo' | 'volunteer'>(defaultTab);
  const [donorListFilter, setDonorListFilter] = useState<'active' | 'history'>('active');
  const [myListings, setMyListings] = useState<DonationListing[]>([]);
  const [availableListings, setAvailableListings] = useState<DonationListing[]>([]);
  const [ngoAcceptedListings, setNgoAcceptedListings] = useState<DonationListing[]>([]);
  const [donorRequests, setDonorRequests] = useState<DonationRequest[]>([]);
  const [ngoRequests, setNgoRequests] = useState<DonationRequest[]>([]);
  const [openDeliveries, setOpenDeliveries] = useState<DeliveryAssignment[]>([]);
  const [myDeliveries, setMyDeliveries] = useState<DeliveryAssignment[]>([]);
  const [verifiedNgos, setVerifiedNgos] = useState<NgoProfile[]>([]);
  const [foodBankStock, setFoodBankStock] = useState<FoodBankInventoryItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Donor form
  const donorPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const [foodName, setFoodName] = useState('');
  const [category, setCategory] = useState(FOOD_CATEGORIES[2]);
  const [quantity, setQuantity] = useState('10');
  const [unit, setUnit] = useState('meals');
  const [quantityKg, setQuantityKg] = useState('4');
  const [preparedAt, setPreparedAt] = useState('');
  const [storageConditions, setStorageConditions] = useState(
    'Kept chilled below 5°C in sealed food-grade trays'
  );
  const [allergens, setAllergens] = useState('');
  const [collectionDeadline, setCollectionDeadline] = useState(
    new Date(Date.now() + 4 * 3600 * 1000).toISOString().slice(0, 16)
  );
  const [pickupAddress, setPickupAddress] = useState(profile?.address || '');
  const [instructions, setInstructions] = useState('');
  const [selectedNgoId, setSelectedNgoId] = useState('');
  const [safetyConfirmed, setSafetyConfirmed] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // AI NGO Matching state
  const [matchingForId, setMatchingForId] = useState<string | null>(null);
  const [matchResult, setMatchResult] = useState<NgoMatchResult | null>(null);

  // NGO search & filters
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [minKgFilter, setMinKgFilter] = useState('0');
  const [distributeItem, setDistributeItem] = useState<{
    id: string;
    kg: string;
    beneficiaries: string;
  } | null>(null);

  // Volunteer handover QR & confirmation
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [enteredCode, setEnteredCode] = useState('');
  const [proofNote, setProofNote] = useState('');
  const [beneficiariesCount, setBeneficiariesCount] = useState('15');
  const [celebration, setCelebration] = useState<{
    id: string;
    kind: 'published' | 'delivered';
    title: string;
    subtitle: string;
    donationId?: string | null;
    quantityKg: number;
  } | null>(null);

  const loadAll = async () => {
    if (!uid) return;
    setLoading(true);
    setError(null);
    try {
      const [avail, mine, ngos, openDel] = await Promise.all([
        listDocs<DonationListing>('donation_listings', [where('status', '==', 'AVAILABLE')]),
        listDocs<DonationListing>('donation_listings', [where('donorId', '==', uid)]),
        listDocs<NgoProfile>('ngo_profiles', [where('verified', '==', true)]),
        listDocs<DeliveryAssignment>('delivery_assignments', [where('status', '==', 'OPEN')]),
      ]);
      setAvailableListings(avail);
      setMyListings(mine);
      setVerifiedNgos(ngos);
      setOpenDeliveries(openDel);

      const [dReqs, nReqs, ngoAcc, myDel, stock] = await Promise.all([
        listDocs<DonationRequest>('donation_requests', [where('donorId', '==', uid)]),
        listDocs<DonationRequest>('donation_requests', [where('ngoId', '==', uid)]),
        listDocs<DonationListing>('donation_listings', [where('acceptedNgoId', '==', uid)]),
        listDocs<DeliveryAssignment>('delivery_assignments', [where('volunteerId', '==', uid)]),
        listDocs<FoodBankInventoryItem>('food_bank_inventory', [where('partnerId', '==', uid)]),
      ]);
      setDonorRequests(dReqs);
      setNgoRequests(nReqs);
      setNgoAcceptedListings(ngoAcc);
      setMyDeliveries(myDel);
      setFoodBankStock(stock);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load donation network records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [uid]);

  // Generate QR codes for delivery assignments
  useEffect(() => {
    const allDel = [...openDeliveries, ...myDeliveries];
    allDel.forEach((d) => {
      if (d.handoverCode && !qrMap[d.id]) {
        QRCode.toDataURL(
          JSON.stringify({ assignmentId: d.id, listingId: d.listingId, handoverCode: d.handoverCode }),
          { width: 140, margin: 1 }
        )
          .then((url) => setQrMap((prev) => ({ ...prev, [d.id]: url })))
          .catch(() => {});
      }
    });
  }, [openDeliveries, myDeliveries]);

  const handleSelectDonorPhoto = (file: File | null) => {
    if (!file) return;
    setImageFile(file);
    const reader = new FileReader();
    reader.onload = () => setImagePreviewUrl(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const handleClearDonorPhoto = () => {
    setImageFile(null);
    setImagePreviewUrl(null);
    if (donorPhotoInputRef.current) donorPhotoInputRef.current.value = '';
  };

  const filteredAvailable = useMemo(() => {
    const minKg = Number(minKgFilter) || 0;
    return availableListings.filter((l) => {
      const matchesSearch =
        !searchTerm.trim() ||
        l.foodName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        l.pickupAddress.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesCat = categoryFilter === 'ALL' || l.category === categoryFilter;
      const matchesKg = l.quantityKg >= minKg;
      return matchesSearch && matchesCat && matchesKg;
    });
  }, [availableListings, searchTerm, categoryFilter, minKgFilter]);

  const filteredMyListings = useMemo(() => {
    const activeStatuses: DonationStatus[] = [
      'AVAILABLE',
      'REQUESTED',
      'ACCEPTED',
      'PICKUP_ASSIGNED',
      'PICKED_UP',
    ];
    return myListings.filter((l) =>
      donorListFilter === 'active'
        ? activeStatuses.includes(l.status)
        : !activeStatuses.includes(l.status)
    );
  }, [myListings, donorListFilter]);

  const handleCreateListing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid) return;
    if (!safetyConfirmed) {
      setError('You must confirm the food has been inspected and handled safely before donating.');
      return;
    }
    setSaving(true);
    setError(null);
    setStatusMsg(null);
    try {
      let imageUrl: string | undefined;
      if (imageFile) {
        imageUrl = await uploadFoodImage(uid, imageFile);
      }
      const handoverCode = `FB-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
      const donorRole =
        role === 'restaurant' || role === 'supermarket' ? role : 'household';
      const payload: Record<string, unknown> = {
        donorId: uid,
        donorName: (profile?.organizationName || profile?.displayName || 'Donor').slice(0, 140),
        donorRole,
        foodName: foodName.trim().slice(0, 140),
        category,
        quantity: Number(quantity) || 1,
        unit: unit.trim().slice(0, 30) || 'kg',
        quantityKg: Number(quantityKg) > 0 ? Number(quantityKg) : 1,
        storageConditions: storageConditions.trim().slice(0, 200),
        collectionDeadline,
        pickupAddress: (pickupAddress || profile?.address || 'Address provided on request').trim().slice(0, 280),
        humanSafetyConfirmed: true,
        status: 'AVAILABLE',
        handoverCode,
      };
      const targetNgo = selectedNgoId
        ? verifiedNgos.find((n) => n.ownerId === selectedNgoId)
        : undefined;
      if (targetNgo) {
        payload.acceptedNgoId = targetNgo.ownerId;
        payload.acceptedNgoName = targetNgo.organizationName.slice(0, 140);
      }
      if (preparedAt.trim()) payload.preparedAt = preparedAt.trim().slice(0, 60);
      if (allergens.trim()) payload.allergens = allergens.trim().slice(0, 200);
      if (instructions.trim()) payload.instructions = instructions.trim().slice(0, 500);
      if (typeof profile?.lat === 'number') payload.lat = profile.lat;
      if (typeof profile?.lng === 'number') payload.lng = profile.lng;
      if (imageUrl) payload.imageUrl = imageUrl;

      const listingId = await createRecord('donation_listings', payload);
      if (targetNgo) {
        try {
          await sendNotification(
            targetNgo.ownerId,
            'Direct surplus food shared with your NGO',
            `${profile?.organizationName || profile?.displayName || 'A donor'} listed "${foodName.trim()}" (${Number(quantityKg) || 1} kg) selecting ${targetNgo.organizationName}.`,
            'DONATION'
          );
        } catch {
          // Notification failure should not block listing publication
        }
      }
      let issuedDonationId: string | null = null;
      try {
        const qrRes = await verificationApi.issueQrPass(listingId);
        issuedDonationId = qrRes.verification?.donationId || null;
      } catch (qrErr) {
        console.warn('QR pass auto-issue deferred:', qrErr);
      }
      const submittedName = foodName.trim();
      const submittedKg = Number(quantityKg) > 0 ? Number(quantityKg) : 1;
      setFoodName('');
      setAllergens('');
      setInstructions('');
      setSelectedNgoId('');
      setSafetyConfirmed(false);
      handleClearDonorPhoto();
      setDonorListFilter('active');
      setStatusMsg(
        issuedDonationId
          ? `Surplus donation listing published (Donation ID: ${issuedDonationId}). Dynamic QR pass saved to QR Verification.`
          : 'Surplus donation listing published and visible to verified NGOs and charities.'
      );
      setCelebration({
        id: listingId,
        kind: 'published',
        title: 'Surplus Food Listed for Rescue',
        subtitle: `${submittedName} (${submittedKg} kg) is now live for verified NGOs.`,
        donationId: issuedDonationId,
        quantityKg: submittedKg,
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create donation listing.');
    } finally {
      setSaving(false);
    }
  };

  const handleRunNgoMatch = async (listing: DonationListing) => {
    setMatchingForId(listing.id);
    setMatchResult(null);
    setError(null);
    try {
      const res = await aiApi.matchNgos(listing, verifiedNgos);
      setMatchResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'NGO matching failed.');
    }
  };

  const handleCancelListing = async (listing: DonationListing) => {
    try {
      await updateRecord('donation_listings', listing.id, { status: 'CANCELLED' });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to cancel listing.');
    }
  };

  const handleNgoRequestDonation = async (listing: DonationListing) => {
    if (!uid) return;
    setError(null);
    setStatusMsg(null);
    try {
      await createRecord('donation_requests', {
        listingId: listing.id,
        donorId: listing.donorId,
        ngoId: uid,
        ngoName: (profile?.organizationName || profile?.displayName || 'Community Kitchen').slice(0, 140),
        message: 'We have capacity and cold storage to distribute this surplus today.',
        status: 'PENDING',
      });
      await updateRecord('donation_listings', listing.id, { status: 'REQUESTED' });
      await sendNotification(
        listing.donorId,
        'New donation request received',
        `${profile?.organizationName || profile?.displayName} requested "${listing.foodName}".`,
        'DONATION'
      );
      setStatusMsg(`Request sent for "${listing.foodName}". Awaiting donor confirmation.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to request donation.');
    }
  };

  const handleRespondToRequest = async (
    req: DonationRequest,
    decision: 'ACCEPTED' | 'REJECTED'
  ) => {
    setError(null);
    setStatusMsg(null);
    try {
      await updateRecord('donation_requests', req.id, { status: decision });
      const listing = myListings.find((l) => l.id === req.listingId);
      if (listing) {
        if (decision === 'ACCEPTED') {
          await updateRecord('donation_listings', listing.id, {
            status: 'ACCEPTED',
            acceptedNgoId: req.ngoId,
            acceptedNgoName: req.ngoName,
          });
          const ngoObj = verifiedNgos.find((n) => n.ownerId === req.ngoId);
          await createRecord('delivery_assignments', {
            listingId: listing.id,
            donorId: listing.donorId,
            ngoId: req.ngoId,
            foodName: listing.foodName,
            quantityKg: listing.quantityKg,
            pickupAddress: listing.pickupAddress,
            deliveryAddress: ngoObj?.address || `${req.ngoName} Receiving Center`,
            handoverCode: listing.handoverCode || `FB-${listing.id.slice(0, 6).toUpperCase()}`,
            status: 'OPEN',
          });
          await sendNotification(
            req.ngoId,
            'Donation request accepted',
            `Your request for "${listing.foodName}" was accepted. A volunteer pickup task is open.`,
            'DONATION'
          );
          setStatusMsg('Donation accepted and volunteer delivery assignment created.');
        } else {
          await updateRecord('donation_listings', listing.id, { status: 'AVAILABLE' });
          await sendNotification(
            req.ngoId,
            'Donation request declined',
            `Request for "${listing.foodName}" was declined by the donor.`,
            'DONATION'
          );
        }
      }
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update request.');
    }
  };

  const handleVolunteerAccept = async (assignment: DeliveryAssignment) => {
    if (!uid) return;
    setError(null);
    try {
      await updateRecord('delivery_assignments', assignment.id, {
        volunteerId: uid,
        volunteerName: (profile?.displayName || 'Volunteer').slice(0, 120),
        status: 'ASSIGNED',
      });
      await updateRecord('donation_listings', assignment.listingId, {
        assignedVolunteerId: uid,
        status: 'PICKUP_ASSIGNED',
      });
      await sendNotification(
        assignment.donorId,
        'Volunteer assigned for pickup',
        `${profile?.displayName || 'A volunteer'} accepted pickup for "${assignment.foodName}".`,
        'DELIVERY'
      );
      setStatusMsg('Pickup assignment accepted! Show or scan the QR handover code upon pickup/delivery.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to accept assignment.');
    }
  };

  const handleVolunteerPickedUp = async (assignment: DeliveryAssignment) => {
    setError(null);
    try {
      await updateRecord('delivery_assignments', assignment.id, { status: 'PICKED_UP' });
      await updateRecord('donation_listings', assignment.listingId, { status: 'PICKED_UP' });
      await sendNotification(
        assignment.ngoId,
        'Surplus food picked up',
        `"${assignment.foodName}" is now in transit to your facility.`,
        'DELIVERY'
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to mark picked up.');
    }
  };

  const handleConfirmDelivery = async (assignment: DeliveryAssignment) => {
    if (enteredCode.trim().toUpperCase() !== assignment.handoverCode.toUpperCase()) {
      setError('Handover code does not match the QR code for this delivery.');
      return;
    }
    setError(null);
    try {
      const served = Number(beneficiariesCount) || 0;
      await updateRecord('delivery_assignments', assignment.id, {
        status: 'DELIVERED',
        proofNote: (proofNote || 'QR handover verified by recipient').slice(0, 400),
        beneficiariesServed: served,
      });
      await updateRecord('donation_listings', assignment.listingId, { status: 'DELIVERED' });
      await createRecord(
        'impact_records',
        {
          actorId: uid,
          actorRole: profile?.role || 'volunteer',
          activityType: 'FOOD_RESCUED',
          category: 'Surplus Food',
          quantityKg: assignment.quantityKg,
          beneficiariesServed: served,
          isVerifiedImpact: true,
          recordedDate: new Date().toISOString().slice(0, 10),
        },
        false
      );
      await sendNotification(
        assignment.donorId,
        'Donation delivered & confirmed',
        `Handover confirmed for "${assignment.foodName}" (${assignment.quantityKg} kg).`,
        'DELIVERY'
      );
      await sendNotification(
        assignment.ngoId,
        'Delivery completed',
        `"${assignment.foodName}" delivered and verified with handover code.`,
        'DELIVERY'
      );
      setConfirmingId(null);
      setEnteredCode('');
      setProofNote('');
      setStatusMsg('Delivery confirmed via QR code and recorded in Impact Analytics!');
      setCelebration({
        id: assignment.id,
        kind: 'delivered',
        title: 'Food Rescue Handover Verified',
        subtitle: `${assignment.foodName} (${assignment.quantityKg} kg) safely delivered (${served} people served).`,
        quantityKg: assignment.quantityKg,
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to confirm delivery.');
    }
  };

  const handleLogNgoStockFromDelivery = async (listing: DonationListing) => {
    if (!uid) return;
    try {
      await createRecord('food_bank_inventory', {
        partnerId: uid,
        listingId: listing.id,
        foodName: listing.foodName,
        category: listing.category,
        quantityKg: listing.quantityKg,
        distributedKg: 0,
        beneficiariesServed: 0,
        status: 'IN_STOCK',
      });
      setStatusMsg(`Added "${listing.foodName}" to your Food Bank inventory.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not log food bank stock.');
    }
  };

  const handleRecordDistribution = async (item: FoodBankInventoryItem) => {
    if (!distributeItem || distributeItem.id !== item.id) return;
    const addKg = Number(distributeItem.kg) || 0;
    const addBeneficiaries = Number(distributeItem.beneficiaries) || 0;
    const newDistKg = Math.min(item.quantityKg, item.distributedKg + addKg);
    const newStatus = newDistKg >= item.quantityKg ? 'DISTRIBUTED' : 'PARTIALLY_DISTRIBUTED';

    try {
      await updateRecord('food_bank_inventory', item.id, {
        distributedKg: newDistKg,
        beneficiariesServed: item.beneficiariesServed + addBeneficiaries,
        status: newStatus,
      });
      if (addBeneficiaries > 0) {
        await createRecord(
          'impact_records',
          {
            actorId: uid,
            actorRole: 'ngo',
            activityType: 'FOOD_RESCUED',
            category: item.category,
            quantityKg: addKg > 0 ? addKg : 0.1,
            beneficiariesServed: addBeneficiaries,
            isVerifiedImpact: true,
            recordedDate: new Date().toISOString().slice(0, 10),
          },
          false
        );
      }
      setDistributeItem(null);
      setStatusMsg('Distribution recorded (beneficiary privacy protected—counts only).');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Distribution update failed.');
    }
  };

  const activeAvailableKg = Number(
    availableListings.reduce((sum, item) => sum + (Number(item.quantityKg) || 0), 0).toFixed(1)
  );
  const completedCount = myListings.filter((item) => item.status === 'DELIVERED').length;

  return (
    <div className="space-y-8">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-5">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#202A26]">
            Food Donation &amp; Community Rescue Network
          </h1>
          <p className="text-sm sm:text-base text-[#52605A] mt-1">
            Surplus listings for restaurants, cafés, hotels, grocery stores, and individuals—connected to NGOs, charities, and volunteer dispatch.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-white border border-[#123D32]/12 rounded-2xl shadow-2xs w-fit">
          <button
            type="button"
            onClick={() => setTab('donor')}
            className={`px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'donor' ? 'bg-[#123D32] text-white' : 'text-[#52605A] hover:text-[#202A26]'
            }`}
          >
            Donor Console
          </button>
          <button
            type="button"
            onClick={() => setTab('ngo')}
            className={`px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'ngo' ? 'bg-[#123D32] text-white' : 'text-[#52605A] hover:text-[#202A26]'
            }`}
          >
            NGO &amp; Charity Hub
          </button>
          <button
            type="button"
            onClick={() => setTab('volunteer')}
            className={`px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'volunteer' ? 'bg-[#123D32] text-white' : 'text-[#52605A] hover:text-[#202A26]'
            }`}
          >
            Volunteer Delivery
          </button>
        </div>
      </div>

      {/* NGO Emerald Summary Strip */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="bg-[#EAF2EE] border border-[#123D32]/12 rounded-2xl p-5 sm:p-6 grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5"
      >
        <div className="bg-white rounded-xl p-5 border border-[#123D32]/10 shadow-2xs">
          <p className="font-display text-2xl sm:text-3xl font-bold text-[#202A26] tabular-nums">
            <AnimatedCounter value={availableListings.length} />
          </p>
          <p className="text-xs sm:text-sm text-[#52605A] mt-1">Available Listings Now</p>
        </div>
        <div className="bg-white rounded-xl p-5 border border-[#123D32]/10 shadow-2xs">
          <p className="font-display text-2xl sm:text-3xl font-bold text-[#123D32] tabular-nums">
            <AnimatedCounter value={activeAvailableKg} decimals={1} suffix=" kg" />
          </p>
          <p className="text-xs sm:text-sm text-[#52605A] mt-1">Surplus Ready for Rescue</p>
        </div>
        <div className="bg-white rounded-xl p-5 border border-[#123D32]/10 shadow-2xs">
          <p className="font-display text-2xl sm:text-3xl font-bold text-[#202A26] tabular-nums">
            <AnimatedCounter value={donorRequests.filter((r) => r.status === 'PENDING').length + openDeliveries.length} />
          </p>
          <p className="text-xs sm:text-sm text-[#52605A] mt-1">Pending Requests &amp; Pickups</p>
        </div>
        <div className="bg-white rounded-xl p-5 border border-[#123D32]/10 shadow-2xs">
          <p className="font-display text-2xl sm:text-3xl font-bold text-[#16866A] tabular-nums">
            <AnimatedCounter value={completedCount} />
          </p>
          <p className="text-xs sm:text-sm text-[#52605A] mt-1">Completed Deliveries</p>
        </div>
      </motion.div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">{error}</div>
      )}
      {statusMsg && (
        <div className="p-3.5 rounded-xl bg-[#EAF2EE] border border-[#16866A]/30 text-xs text-[#123D32]">
          {statusMsg}
        </div>
      )}

      {/* Cinematic Donation Celebration Overlay */}
      <AnimatePresence>
        {celebration && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-[#092019]/75 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setCelebration(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20, rotateX: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0, rotateX: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="relative bg-white border border-[#123D32]/20 rounded-2xl max-w-md w-full p-7 shadow-2xl text-center space-y-4 overflow-hidden"
            >
              <ParticleSuccessBurst triggerKey={celebration.id} />

              <button
                type="button"
                onClick={() => setCelebration(null)}
                aria-label="Close celebration"
                className="absolute top-3.5 right-3.5 p-1.5 rounded-lg text-stone-500 hover:bg-stone-100 cursor-pointer z-40"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="relative w-16 h-16 mx-auto rounded-full bg-[#EAF2EE] border-2 border-[#16866A] flex items-center justify-center">
                <svg viewBox="0 0 36 36" className="w-9 h-9 text-[#123D32]" fill="none">
                  <motion.path
                    d="M8 18.5 L15 25.5 L28 11.5"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.55, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
                  />
                </svg>
              </div>

              <div className="space-y-1 relative z-10">
                <p className="text-[11px] font-semibold uppercase tracking-widest text-[#16866A]">
                  {celebration.kind === 'published' ? 'Donation Pipeline Activated' : 'Impact Verified'}
                </p>
                <h3 className="font-display text-xl font-bold text-[#202A26]">
                  {celebration.title}
                </h3>
                <p className="text-xs text-[#52605A] leading-relaxed">{celebration.subtitle}</p>
                {celebration.donationId && (
                  <p className="text-xs font-mono font-bold text-[#123D32] pt-1">
                    Donation ID: {celebration.donationId}
                  </p>
                )}
              </div>

              <div className="bg-[#F7F8F3] border border-[#123D32]/12 rounded-xl p-3 text-[11px] text-[#52605A] space-y-2 relative z-10">
                <div className="flex items-center justify-between font-medium text-[#202A26]">
                  <span>1. Listed</span>
                  <span>2. QR Pass</span>
                  <span>3. NGO Match</span>
                  <span>4. Collected</span>
                </div>
                <div className="h-1.5 rounded-full bg-stone-200 overflow-hidden">
                  <motion.div
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: celebration.kind === 'published' ? 0.5 : 1 }}
                    transition={{ duration: 0.8, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    style={{ transformOrigin: '0% 50%' }}
                    className="h-full bg-gradient-to-r from-[#16866A] to-[#123D32]"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => setCelebration(null)}
                className="relative z-10 w-full py-2.5 bg-[#123D32] text-white text-xs font-semibold rounded-xl hover:bg-[#195042] cursor-pointer"
              >
                Continue
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence mode="wait">
      {/* DONOR CONSOLE */}
      {tab === 'donor' && (
        <motion.div
          key="tab-donor"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start"
        >
          <form
            onSubmit={handleCreateListing}
            className="xl:col-span-5 bg-white border border-[#123D32]/12 rounded-2xl p-6 sm:p-8 shadow-sm space-y-6 h-fit"
          >
            <div>
              <h2 className="font-display text-xl font-bold text-[#202A26] flex items-center gap-2.5">
                <HeartHandshake className="w-5 h-5 text-[#123D32]" />
                Create Surplus Food Donation
              </h2>
              <p className="text-xs text-[#52605A] mt-1">
                Guided 4-step workflow from surplus listing to QR-verified NGO completion.
              </p>
            </div>

            {/* Step 1: Food Details & Category */}
            <div className="space-y-4 pt-2 border-t border-[#123D32]/10">
              <p className="text-xs font-bold uppercase tracking-wider text-[#16866A]">
                1. Food Name &amp; Category
              </p>
              <div>
                <label className="block text-xs font-semibold text-[#202A26] mb-1.5">Food Name *</label>
                <input
                  type="text"
                  required
                  value={foodName}
                  onChange={(e) => setFoodName(e.target.value)}
                  placeholder="e.g., Fresh Vegetable Pulao Trays"
                  className="w-full px-4 py-2.5 text-sm border border-[#123D32]/15 rounded-xl focus:outline-none focus:border-[#123D32]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#202A26] mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg bg-white"
                  >
                    {FOOD_CATEGORIES.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#202A26] mb-1">Est. Weight (kg) *</label>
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
                <label className="block text-xs font-semibold text-[#202A26] mb-1.5">Food Photo (Optional)</label>
                <input
                  ref={donorPhotoInputRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  onChange={(e) => handleSelectDonorPhoto(e.target.files?.[0] || null)}
                  className="hidden"
                />
                {imagePreviewUrl ? (
                  <div className="p-3 rounded-2xl bg-[#F7F8F3] border border-[#123D32]/15 space-y-3">
                    <img
                      src={imagePreviewUrl}
                      alt="Donation preview"
                      className="w-full h-44 rounded-xl object-cover border border-stone-200"
                    />
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-medium text-[#202A26] truncate">{imageFile?.name}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => donorPhotoInputRef.current?.click()}
                          className="px-3 py-1.5 text-xs font-semibold text-[#123D32] bg-white border border-[#123D32]/15 rounded-lg hover:bg-stone-100 cursor-pointer"
                        >
                          Replace
                        </button>
                        <button
                          type="button"
                          onClick={handleClearDonorPhoto}
                          className="p-1.5 text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
                          aria-label="Remove photo"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => donorPhotoInputRef.current?.click()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#123D32] bg-[#F7F8F3] border border-[#123D32]/15 rounded-xl hover:bg-stone-100 cursor-pointer"
                  >
                    <ImagePlus className="w-4 h-4" />
                    Attach Food Photo
                  </button>
                )}
              </div>
            </div>

            {/* Step 2: Quantity & Freshness Timing */}
            <div className="space-y-4 pt-4 border-t border-[#123D32]/10">
              <p className="text-xs font-bold uppercase tracking-wider text-[#16866A]">
                2. Quantity, Prepared Time &amp; Expiry Window
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#202A26] mb-1">Quantity *</label>
                  <input
                    type="number"
                    step="1"
                    min="1"
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#202A26] mb-1">Unit *</label>
                  <input
                    type="text"
                    required
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="meals / crates / kg"
                    className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#202A26] mb-1">Prepared At (if cooked)</label>
                  <input
                    type="text"
                    value={preparedAt}
                    onChange={(e) => setPreparedAt(e.target.value)}
                    placeholder="e.g., 12:30 PM today"
                    className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#202A26] mb-1">Expiry / Collection Deadline *</label>
                  <input
                    type="datetime-local"
                    required
                    value={collectionDeadline}
                    onChange={(e) => setCollectionDeadline(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-[#123D32]/15 rounded-lg"
                  />
                </div>
              </div>
            </div>

            {/* Step 3: Pickup Location & Safety Check */}
            <div className="space-y-4 pt-4 border-t border-[#123D32]/10">
              <p className="text-xs font-bold uppercase tracking-wider text-[#16866A]">
                3. Pickup Location &amp; Safety Check
              </p>
              <div>
                <label className="block text-xs font-medium text-[#202A26] mb-1">Pickup Address *</label>
                <input
                  type="text"
                  required
                  value={pickupAddress}
                  onChange={(e) => setPickupAddress(e.target.value)}
                  placeholder="Full street address for pickup"
                  className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#202A26] mb-1">Storage Conditions *</label>
                <input
                  type="text"
                  required
                  value={storageConditions}
                  onChange={(e) => setStorageConditions(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#202A26] mb-1">Allergens</label>
                <input
                  type="text"
                  value={allergens}
                  onChange={(e) => setAllergens(e.target.value)}
                  placeholder="e.g., Dairy, Peanuts, Gluten, None known"
                  className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#202A26] mb-1.5">Pickup Instructions</label>
                <textarea
                  rows={2}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl"
                />
              </div>

              <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#F7F8F3] border border-stone-200 text-xs sm:text-sm text-[#202A26] cursor-pointer">
                <input
                  type="checkbox"
                  checked={safetyConfirmed}
                  onChange={(e) => setSafetyConfirmed(e.target.checked)}
                  className="mt-1 accent-[#123D32]"
                />
                <span>
                  I confirm this food is wholesome, unspoiled, hygienically stored, and eligible for
                  human donation.
                </span>
              </label>
            </div>

            {/* Step 4: Eligible Connected NGO Selection */}
            <div className="space-y-3 pt-4 border-t border-[#123D32]/10">
              <p className="text-xs font-bold uppercase tracking-wider text-[#16866A]">
                4. Preferred Verified NGO (Optional)
              </p>
              <select
                value={selectedNgoId}
                onChange={(e) => setSelectedNgoId(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl bg-white"
              >
                <option value="">Open to all verified NGOs on the network</option>
                {verifiedNgos.map((ngo) => (
                  <option key={ngo.id} value={ngo.ownerId}>
                    {ngo.organizationName} ({ngo.address})
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-[#52605A] leading-relaxed">
                {verifiedNgos.length > 0
                  ? `${verifiedNgos.length} verified NGO partner${verifiedNgos.length === 1 ? '' : 's'} eligible. Only verified NGO accounts appear here; completion requires QR handover verification.`
                  : 'No verified platform NGOs registered yet—your listing will still publish as Available to incoming verified NGOs.'}
              </p>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-3.5 px-5 bg-[#16866A] text-white text-base font-semibold rounded-xl hover:bg-[#126D56] transition-colors shadow-sm cursor-pointer"
            >
              {saving ? 'Publishing...' : 'Publish Donation & Generate QR Pass'}
            </button>
          </form>

          <div className="xl:col-span-7 space-y-6">
            {/* Incoming NGO requests */}
            {donorRequests.filter((r) => r.status === 'PENDING').length > 0 && (
              <div className="bg-white border border-[#123D32]/12 rounded-2xl p-6 sm:p-7 shadow-sm space-y-4">
                <h2 className="font-display text-xl font-bold text-[#202A26]">
                  Incoming NGO Requests ({donorRequests.filter((r) => r.status === 'PENDING').length})
                </h2>
                <div className="space-y-3.5">
                  {donorRequests
                    .filter((r) => r.status === 'PENDING')
                    .map((req) => (
                      <div
                        key={req.id}
                        className="p-4 sm:p-5 rounded-xl bg-[#F7F8F3] border border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div>
                          <p className="font-semibold text-base text-[#202A26]">{req.ngoName}</p>
                          <p className="text-xs sm:text-sm text-[#52605A] mt-0.5">{req.message}</p>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleRespondToRequest(req, 'ACCEPTED')}
                            className="px-4 py-2.5 text-xs sm:text-sm font-semibold bg-[#123D32] text-white rounded-xl hover:bg-[#195042] cursor-pointer whitespace-nowrap"
                          >
                            Accept &amp; Dispatch
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRespondToRequest(req, 'REJECTED')}
                            className="px-4 py-2.5 text-xs sm:text-sm font-semibold border border-red-200 text-red-700 bg-white rounded-xl hover:bg-red-50 cursor-pointer whitespace-nowrap"
                          >
                            Decline
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {/* My Donation Listings */}
            <div className="bg-white border border-[#123D32]/12 rounded-2xl p-6 sm:p-7 shadow-sm space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="font-display text-xl font-bold text-[#202A26]">
                  My Surplus Donations ({filteredMyListings.length})
                </h2>
                <div className="flex items-center gap-1 p-1 bg-[#F7F8F3] border border-stone-200 rounded-xl w-fit">
                  <button
                    type="button"
                    onClick={() => setDonorListFilter('active')}
                    className={`px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-lg cursor-pointer whitespace-nowrap ${
                      donorListFilter === 'active'
                        ? 'bg-white text-[#123D32] shadow-xs'
                        : 'text-[#52605A]'
                    }`}
                  >
                    Active &amp; Available
                  </button>
                  <button
                    type="button"
                    onClick={() => setDonorListFilter('history')}
                    className={`px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-lg cursor-pointer whitespace-nowrap ${
                      donorListFilter === 'history'
                        ? 'bg-white text-[#123D32] shadow-xs'
                        : 'text-[#52605A]'
                    }`}
                  >
                    Completed &amp; History
                  </button>
                </div>
              </div>

              {loading ? (
                <div className="space-y-4">
                  {[1, 2].map((skeleton) => (
                    <div
                      key={skeleton}
                      className="h-32 rounded-2xl bg-stone-100 animate-pulse border border-stone-200"
                    />
                  ))}
                </div>
              ) : filteredMyListings.length === 0 ? (
                <div className="py-12 text-center border border-dashed border-[#123D32]/15 rounded-2xl bg-[#F7F8F3]/50">
                  <p className="text-base font-medium text-[#202A26]">
                    {donorListFilter === 'active'
                      ? 'No active surplus donations listed yet'
                      : 'No completed or historical donations yet'}
                  </p>
                  <p className="text-sm text-[#52605A] mt-1">
                    {donorListFilter === 'active'
                      ? 'Publish edible surplus food on the left to match with nearby verified NGOs.'
                      : 'Completed, cancelled, or declined donations will appear here for auditing.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredMyListings.map((l) => {
                    const badge = STATUS_DISPLAY[l.status] || {
                      label: l.status,
                      style: 'text-stone-700 bg-stone-100 border-stone-200',
                    };
                    return (
                      <motion.div
                        key={l.id}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="p-5 sm:p-6 rounded-2xl bg-[#F7F8F3]/75 border border-stone-200 space-y-4"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                          <div className="flex items-start gap-4 min-w-0">
                            {l.imageUrl && (
                              <img
                                src={l.imageUrl}
                                alt={l.foodName}
                                className="w-28 h-24 sm:w-40 sm:h-28 rounded-xl object-cover border border-stone-200 shrink-0 shadow-2xs"
                              />
                            )}
                            <div className="min-w-0 space-y-1">
                              <p className="font-display font-bold text-base sm:text-lg text-[#202A26]">
                                {l.foodName} &middot; {l.quantity} {l.unit} ({l.quantityKg} kg)
                              </p>
                              <p className="text-xs sm:text-sm text-[#52605A]">
                                {l.category} &middot; Deadline: {l.collectionDeadline.replace('T', ' ')}
                              </p>
                              <p className="text-xs sm:text-sm text-[#52605A]">
                                Pickup: {l.pickupAddress}
                              </p>
                              {l.acceptedNgoName && (
                                <p className="text-xs sm:text-sm font-medium text-[#16866A]">
                                  NGO Partner: {l.acceptedNgoName}
                                </p>
                              )}
                              {l.handoverCode && (
                                <p className="text-xs sm:text-sm font-mono font-semibold text-[#123D32] pt-0.5">
                                  Handover Code: {l.handoverCode}
                                </p>
                              )}
                            </div>
                          </div>
                          <span
                            className={`text-xs sm:text-sm font-semibold px-3 py-1 rounded-lg border w-fit shrink-0 ${badge.style}`}
                          >
                            {badge.label}
                          </span>
                        </div>

                        <DonationStageProgress status={l.status} />

                        <div className="flex flex-wrap items-center gap-3">
                          {l.status === 'AVAILABLE' && (
                            <button
                              type="button"
                              onClick={() => handleRunNgoMatch(l)}
                              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold bg-white border border-[#123D32]/15 rounded-xl hover:bg-emerald-50 cursor-pointer"
                            >
                              <Sparkles className="w-4 h-4 text-[#123D32]" />
                              AI Match NGOs
                            </button>
                          )}
                          {onOpenQrVerify &&
                            !['DELIVERED', 'CANCELLED', 'EXPIRED', 'REJECTED'].includes(l.status) && (
                              <button
                                type="button"
                                onClick={onOpenQrVerify}
                                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold bg-[#123D32] text-white rounded-xl hover:bg-[#195042] cursor-pointer"
                              >
                                <QrCode className="w-4 h-4 text-[#D9B66F]" />
                                Verify via QR
                              </button>
                            )}
                          {['AVAILABLE', 'REQUESTED'].includes(l.status) && (
                            <button
                              type="button"
                              onClick={() => handleCancelListing(l)}
                              className="px-4 py-2.5 text-xs sm:text-sm font-semibold text-red-700 bg-white border border-red-200 rounded-xl hover:bg-red-50 cursor-pointer"
                            >
                              Cancel Listing
                            </button>
                          )}
                        </div>

                        {matchingForId === l.id && matchResult && (
                          <div className="p-4 sm:p-5 rounded-xl bg-white border border-emerald-200 space-y-2.5 text-xs sm:text-sm">
                            <p className="font-semibold text-[#123D32]">
                              AI NGO Recommendations (Provisional until NGO accepts)
                            </p>
                            <p className="text-[#52605A]">{matchResult.note}</p>
                            {matchResult.recommendations.map((rec, i) => (
                              <div key={i} className="pt-2 border-t border-stone-200">
                                <p className="font-semibold text-[#202A26]">
                                  {rec.organizationName}
                                  {typeof rec.distanceKm === 'number' ? ` · ${rec.distanceKm} km away` : ''}
                                </p>
                                <p className="text-[#52605A]">{rec.explanation}</p>
                              </div>
                            ))}
                          </div>
                        )}
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </motion.div>
      )}

      {/* NGO / FOOD BANK CONSOLE */}
      {tab === 'ngo' && (
        <motion.div
          key="tab-ngo"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-6"
        >
          <div className="bg-white border border-[#123D32]/12 rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
              <h2 className="font-display text-xl font-bold text-[#202A26]">
                Available Surplus Donations ({filteredAvailable.length})
              </h2>
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative flex-1 sm:flex-initial min-w-[220px]">
                  <Search className="w-4 h-4 text-[#52605A] absolute left-3.5 top-3" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search food or location..."
                    className="w-full pl-10 pr-4 py-2.5 text-sm border border-[#123D32]/15 rounded-xl"
                  />
                </div>
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="px-4 py-2.5 text-sm border border-[#123D32]/15 rounded-xl bg-white"
                >
                  <option value="ALL">All Categories</option>
                  {FOOD_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min="0"
                  value={minKgFilter}
                  onChange={(e) => setMinKgFilter(e.target.value)}
                  placeholder="Min kg"
                  className="w-28 px-4 py-2.5 text-sm border border-[#123D32]/15 rounded-xl tabular-nums"
                />
              </div>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                {[1, 2].map((s) => (
                  <div key={s} className="h-44 rounded-2xl bg-stone-100 animate-pulse border border-stone-200" />
                ))}
              </div>
            ) : filteredAvailable.length === 0 ? (
              <div className="py-12 text-center border border-dashed border-[#123D32]/15 rounded-2xl bg-[#F7F8F3]/50">
                <p className="text-base font-medium text-[#202A26]">No matching available donations right now</p>
                <p className="text-sm text-[#52605A] mt-1">
                  New verified listings from households, restaurants, cafés, and supermarkets appear here automatically.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                {filteredAvailable.map((l, idx) => (
                  <motion.div
                    key={l.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.04 }}
                    whileHover={{ y: -2 }}
                    className="p-6 rounded-2xl bg-[#F7F8F3] border border-stone-200 hover:border-[#16866A]/40 shadow-2xs space-y-4 transition-colors"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                      <div className="flex items-start gap-4 min-w-0">
                        {l.imageUrl && (
                          <img
                            src={l.imageUrl}
                            alt={l.foodName}
                            className="w-28 h-24 sm:w-40 sm:h-28 rounded-xl object-cover border border-stone-200 shrink-0 shadow-2xs"
                          />
                        )}
                        <div className="min-w-0 space-y-1">
                          <p className="font-display font-bold text-base sm:text-lg text-[#202A26]">
                            {l.foodName}
                          </p>
                          <p className="text-xs sm:text-sm text-[#52605A]">
                            From: {l.donorName} &middot; {l.category}
                          </p>
                          <p className="text-xs sm:text-sm text-[#52605A]">
                            Quantity: {l.quantity} {l.unit}
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-sm font-bold text-[#123D32] bg-[#EAF2EE] px-3 py-1.5 rounded-lg tabular-nums w-fit shrink-0">
                        {l.quantityKg} kg
                      </span>
                    </div>
                    <div className="space-y-1 text-xs sm:text-sm text-[#52605A]">
                      <p>
                        <span className="font-semibold text-[#202A26]">Storage:</span> {l.storageConditions} &middot; <span className="font-semibold text-[#202A26]">Allergens:</span> {l.allergens || 'None listed'}
                      </p>
                      <p>
                        <span className="font-semibold text-[#202A26]">Pickup:</span> {l.pickupAddress} &middot; <span className="font-semibold text-[#202A26]">Deadline:</span> {l.collectionDeadline.replace('T', ' ')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleNgoRequestDonation(l)}
                      className="px-5 py-3 bg-[#16866A] text-white text-sm font-semibold rounded-xl hover:bg-[#126D56] transition-colors cursor-pointer"
                    >
                      Request This Donation
                    </button>
                  </motion.div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
            <div className="bg-white border border-[#123D32]/12 rounded-2xl p-6 sm:p-7 shadow-sm space-y-4">
              <h2 className="font-display text-xl font-bold text-[#202A26]">
                NGO Requests &amp; Accepted Deliveries ({ngoRequests.length + ngoAcceptedListings.length})
              </h2>
              {ngoAcceptedListings.length === 0 && ngoRequests.length === 0 ? (
                <p className="text-xs text-[#52605A]">No donation requests or accepted deliveries yet.</p>
              ) : (
                <div className="space-y-3">
                  {ngoAcceptedListings.map((l) => {
                    const badge = STATUS_DISPLAY[l.status];
                    return (
                      <div
                        key={l.id}
                        className="p-3.5 rounded-xl bg-[#F7F8F3] border border-stone-200 flex items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-[#202A26]">
                            {l.foodName} ({l.quantityKg} kg)
                          </p>
                          <p className="text-[#52605A]">
                            {badge?.label || l.status} &middot; Code: {l.handoverCode || 'N/A'}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {l.status !== 'DELIVERED' && onOpenQrVerify && (
                            <button
                              type="button"
                              onClick={onOpenQrVerify}
                              className="px-3 py-1.5 bg-[#16866A] text-white rounded-lg cursor-pointer"
                            >
                              Verify QR
                            </button>
                          )}
                          {l.status === 'DELIVERED' && (
                            <button
                              type="button"
                              onClick={() => handleLogNgoStockFromDelivery(l)}
                              className="px-3 py-1.5 bg-[#123D32] text-white rounded-lg cursor-pointer"
                            >
                              Add to Stock
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {ngoRequests.map((r) => (
                    <div
                      key={r.id}
                      className="p-3 rounded-lg border border-stone-200 flex items-center justify-between text-xs"
                    >
                      <span>Request for listing {r.listingId.slice(0, 8)}</span>
                      <span className="font-mono font-semibold text-[#123D32]">{r.status}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-[#123D32]/12 rounded-2xl p-6 shadow-sm space-y-4">
              <h2 className="font-display text-lg font-semibold text-[#202A26] flex items-center gap-2">
                <PackageCheck className="w-5 h-5 text-[#123D32]" />
                Food Bank Inventory &amp; Beneficiary Distribution
              </h2>
              <p className="text-xs text-[#52605A]">
                Privacy rule: Record aggregate distributed kg and beneficiary counts only—never personal details.
              </p>
              {foodBankStock.length === 0 ? (
                <p className="text-xs text-[#52605A] py-4">
                  Received donations appear here once added to stock after delivery.
                </p>
              ) : (
                <div className="space-y-3">
                  {foodBankStock.map((item) => (
                    <div
                      key={item.id}
                      className="p-3.5 rounded-xl bg-[#F7F8F3] border border-stone-200 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <p className="font-semibold text-[#202A26]">
                          {item.foodName} ({item.distributedKg}/{item.quantityKg} kg distributed)
                        </p>
                        <span className="font-mono text-[#123D32]">{item.status}</span>
                      </div>
                      <p className="text-[#52605A]">
                        Beneficiaries served: <strong className="tabular-nums">{item.beneficiariesServed}</strong>
                      </p>
                      {distributeItem?.id === item.id ? (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <input
                            type="number"
                            step="0.5"
                            value={distributeItem.kg}
                            onChange={(e) =>
                              setDistributeItem({ ...distributeItem, kg: e.target.value })
                            }
                            placeholder="kg"
                            className="w-20 px-2 py-1 border rounded bg-white"
                          />
                          <input
                            type="number"
                            value={distributeItem.beneficiaries}
                            onChange={(e) =>
                              setDistributeItem({ ...distributeItem, beneficiaries: e.target.value })
                            }
                            placeholder="People served"
                            className="w-28 px-2 py-1 border rounded bg-white"
                          />
                          <button
                            type="button"
                            onClick={() => handleRecordDistribution(item)}
                            className="px-3 py-1 bg-[#123D32] text-white rounded cursor-pointer"
                          >
                            Save
                          </button>
                        </div>
                      ) : (
                        item.status !== 'DISTRIBUTED' && (
                          <button
                            type="button"
                            onClick={() =>
                              setDistributeItem({ id: item.id, kg: '2', beneficiaries: '10' })
                            }
                            className="px-3 py-1.5 bg-white border border-[#123D32]/15 rounded-lg cursor-pointer"
                          >
                            Record Distribution
                          </button>
                        )
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </motion.div>
      )}

      {/* VOLUNTEER DELIVERY CONSOLE */}
      {tab === 'volunteer' && (
        <motion.div
          key="tab-volunteer"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="grid grid-cols-1 xl:grid-cols-2 gap-8"
        >
          <div className="bg-white border border-[#123D32]/12 rounded-2xl p-6 sm:p-8 shadow-sm space-y-5">
            <h2 className="font-display text-xl font-bold text-[#202A26] flex items-center gap-2.5">
              <Truck className="w-5 h-5 text-[#123D32]" />
              Open Rescue Pickup Tasks ({openDeliveries.length})
            </h2>
            {openDeliveries.length === 0 ? (
              <div className="py-12 text-center border border-dashed border-[#123D32]/15 rounded-2xl bg-[#F7F8F3]/50">
                <p className="text-base font-medium text-[#202A26]">No open pickups at the moment</p>
                <p className="text-sm text-[#52605A] mt-1">
                  Accepted donations awaiting volunteer transport appear here.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {openDeliveries.map((d) => (
                  <div
                    key={d.id}
                    className="p-5 rounded-2xl bg-[#F7F8F3] border border-stone-200 space-y-3 text-xs sm:text-sm"
                  >
                    <p className="font-display font-bold text-base text-[#202A26]">
                      {d.foodName} ({d.quantityKg} kg)
                    </p>
                    <p className="text-[#52605A]">Pickup: {d.pickupAddress}</p>
                    <p className="text-[#52605A]">Deliver to: {d.deliveryAddress}</p>
                    <button
                      type="button"
                      onClick={() => handleVolunteerAccept(d)}
                      className="px-5 py-2.5 bg-[#123D32] text-white font-semibold rounded-xl hover:bg-[#195042] cursor-pointer"
                    >
                      Accept Pickup Assignment
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-[#123D32]/12 rounded-2xl p-6 sm:p-8 shadow-sm space-y-5">
            <h2 className="font-display text-xl font-bold text-[#202A26] flex items-center gap-2.5">
              <QrCode className="w-5 h-5 text-[#123D32]" />
              My Active &amp; Completed Deliveries ({myDeliveries.length})
            </h2>
            {myDeliveries.length === 0 ? (
              <p className="text-sm text-[#52605A] py-8">
                Accept an open pickup on the left to view route details and QR handover verification.
              </p>
            ) : (
              <div className="space-y-4">
                {myDeliveries.map((d) => (
                  <div
                    key={d.id}
                    className="p-5 rounded-2xl bg-[#F7F8F3] border border-stone-200 space-y-3.5 text-xs sm:text-sm"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="space-y-1">
                        <p className="font-display font-bold text-base text-[#202A26]">
                          {d.foodName} ({d.quantityKg} kg)
                        </p>
                        <p className="text-[#52605A]">From: {d.pickupAddress}</p>
                        <p className="text-[#52605A]">To: {d.deliveryAddress}</p>
                        <p className="font-mono text-[#123D32] font-semibold">
                          Status: {d.status} &middot; Code: {d.handoverCode}
                        </p>
                      </div>
                      {qrMap[d.id] && (
                        <img
                          src={qrMap[d.id]}
                          alt={`Handover QR for ${d.handoverCode}`}
                          className="w-28 h-28 rounded-xl border border-stone-200 bg-white p-1.5 shrink-0"
                        />
                      )}
                    </div>

                    {d.status === 'ASSIGNED' && (
                      <button
                        type="button"
                        onClick={() => handleVolunteerPickedUp(d)}
                        className="px-5 py-2.5 bg-[#123D32] text-white font-semibold rounded-xl hover:bg-[#195042] cursor-pointer"
                      >
                        Confirm Picked Up from Donor
                      </button>
                    )}

                    {d.status === 'PICKED_UP' && (
                      <div className="pt-3 border-t border-stone-200 space-y-2.5">
                        {confirmingId === d.id ? (
                          <div className="space-y-2.5">
                            <input
                              type="text"
                              value={enteredCode}
                              onChange={(e) => setEnteredCode(e.target.value)}
                              placeholder={`Enter handover code (${d.handoverCode})`}
                              className="w-full px-3.5 py-2.5 border rounded-xl bg-white font-mono"
                            />
                            <div className="grid grid-cols-2 gap-2.5">
                              <input
                                type="number"
                                value={beneficiariesCount}
                                onChange={(e) => setBeneficiariesCount(e.target.value)}
                                placeholder="People served"
                                className="px-3.5 py-2.5 border rounded-xl bg-white tabular-nums"
                              />
                              <input
                                type="text"
                                value={proofNote}
                                onChange={(e) => setProofNote(e.target.value)}
                                placeholder="Recipient handover note"
                                className="px-3.5 py-2.5 border rounded-xl bg-white"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => handleConfirmDelivery(d)}
                              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#123D32] text-white font-semibold rounded-xl hover:bg-[#195042] cursor-pointer"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              Complete &amp; Verify Handover
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmingId(d.id)}
                            className="px-5 py-2.5 bg-[#123D32] text-white font-semibold rounded-xl hover:bg-[#195042] cursor-pointer"
                          >
                            Confirm Delivery via Handover QR / Code
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
}
