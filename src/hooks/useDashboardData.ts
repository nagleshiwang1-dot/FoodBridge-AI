import { useCallback, useEffect, useMemo, useState } from 'react';
import { where } from 'firebase/firestore';
import { listDocs, updateRecord } from '../lib/firestoreService';
import { getNgoOutreachRequests, NGO_NETWORK_SYNC_EVENT } from '../lib/ngoConnections';
import {
  CO2_KG_PER_KG_FOOD,
  MEALS_PER_KG,
  MOCK_CATEGORY_SLICES,
  MOCK_LEADERBOARD,
  MOCK_LIVE_PICKUPS,
  MOCK_NOTIFICATIONS,
  MOCK_PUNE_DONATIONS,
  MOCK_PUNE_NGOS,
  MOCK_PUNE_RECOVERY,
  MOCK_PUNE_VOLUNTEERS,
  MOCK_URGENT_ALERTS,
  MOCK_WEEKLY_SERIES,
  PUNE_HUB_COORDS,
  type CategorySlice,
  type LeaderboardEntry,
  type LivePickupTelemetry,
  type SmartMatchCandidate,
  type TimeSeriesPoint,
  type UrgentExpiryAlert,
} from '../data/mockData';
import type {
  Complaint,
  DeliveryAssignment,
  DonationListing,
  DonationRequest,
  DonationVerificationRecord,
  ImpactRecord,
  NgoProfile,
  NotificationItem,
  RecoveryPartner,
  UserRole,
  VolunteerProfile,
} from '../types';

export interface ActivityTimelineEvent {
  id: string;
  title: string;
  detail: string;
  status: 'DELIVERED' | 'ACCEPTED' | 'PENDING' | 'CANCELLED' | string;
  timeMs: number;
  timeLabel: string;
  targetSection: string;
}

export interface PendingAdminActionItem {
  id: string;
  title: string;
  detail: string;
  cta: string;
  targetSection: string;
  severity: 'amber' | 'emerald';
}

export interface DashboardMetricsState {
  availableListings: DonationListing[];
  recentDonations: DonationListing[];
  totalUserDonations: number;
  completedUserDonations: number;
  pendingRequests: number;
  verifiedDistributedKg: number;
  verifiedRecoveredKg: number;
  verifiedProcessedKg: number;
  verifiedCompostKg: number;
  verifiedBiogasKg: number;
  verifiedBeneficiaries: number;
  verifiedNgosCount: number;
  totalPlatformDonations: number;
  activePickupsCount: number;
  completedPlatformDonations: number;
  pendingNgoVerifications: number;
  openComplaintsCount: number;
  collectedQrCount: number;
  outreachPendingCount: number;
  adminTimeline: ActivityTimelineEvent[];
  pendingAdminActions: PendingAdminActionItem[];
  mapDonations: DonationListing[];
  mapNgos: NgoProfile[];
  mapVolunteers: VolunteerProfile[];
  mapRecoveryPartners: RecoveryPartner[];
}

function getTsMs(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'string') {
    const ms = Date.parse(ts);
    return Number.isNaN(ms) ? 0 : ms;
  }
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'toDate' in ts &&
    typeof (ts as { toDate: () => Date }).toDate === 'function'
  ) {
    return (ts as { toDate: () => Date }).toDate().getTime();
  }
  return 0;
}

function formatTsLabel(ts: unknown): string {
  const ms = getTsMs(ts);
  if (!ms) return 'Live';
  return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Number((R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(1));
}

export function computeSmartNgoMatches(
  alert: UrgentExpiryAlert,
  ngos: NgoProfile[]
): SmartMatchCandidate[] {
  const pool = ngos.length > 0 ? ngos : MOCK_PUNE_NGOS;
  return pool
    .map((ngo) => {
      const distKm =
        typeof ngo.lat === 'number' && typeof ngo.lng === 'number'
          ? haversineKm(alert.lat, alert.lng, ngo.lat, ngo.lng)
          : 3.4;
      const categoryOk =
        !ngo.acceptedCategories ||
        ngo.acceptedCategories.length === 0 ||
        ngo.acceptedCategories.some((c) =>
          c.toLowerCase().includes(alert.category.toLowerCase().split(' ')[0])
        );
      const capacityRatio = Math.min(1, (ngo.dailyCapacityKg || 120) / Math.max(20, alert.quantityKg * 2));
      const distanceScore = Math.max(0, 45 - distKm * 4.5);
      const capacityScore = capacityRatio * 30;
      const categoryScore = categoryOk ? 25 : 10;
      const matchScore = Math.min(99, Math.max(58, Math.round(distanceScore + capacityScore + categoryScore)));
      return {
        ngoId: ngo.id,
        ngoName: ngo.organizationName,
        distanceKm: distKm,
        capacityKg: ngo.dailyCapacityKg || 150,
        matchScore,
        reason: `${distKm} km away · ${ngo.dailyCapacityKg || 150} kg cap · ${categoryOk ? 'Category match' : 'Flexible pantry'}`,
      };
    })
    .sort((a, b) => b.matchScore - a.matchScore)
    .slice(0, 3);
}

const INITIAL_METRICS: DashboardMetricsState = {
  availableListings: [],
  recentDonations: [],
  totalUserDonations: 0,
  completedUserDonations: 0,
  pendingRequests: 0,
  verifiedDistributedKg: 0,
  verifiedRecoveredKg: 0,
  verifiedProcessedKg: 0,
  verifiedCompostKg: 0,
  verifiedBiogasKg: 0,
  verifiedBeneficiaries: 0,
  verifiedNgosCount: 0,
  totalPlatformDonations: 0,
  activePickupsCount: 0,
  completedPlatformDonations: 0,
  pendingNgoVerifications: 0,
  openComplaintsCount: 0,
  collectedQrCount: 0,
  outreachPendingCount: 0,
  adminTimeline: [],
  pendingAdminActions: [],
  mapDonations: [],
  mapNgos: [],
  mapVolunteers: [],
  mapRecoveryPartners: [],
};

export function useDashboardData(uid: string, role: UserRole, activeSection: string) {
  const isAdmin = role === 'admin';
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<Date>(() => new Date());
  const [refreshTick, setRefreshTick] = useState(0);
  const [metrics, setMetrics] = useState<DashboardMetricsState>(INITIAL_METRICS);
  const [notifications, setNotifications] = useState<NotificationItem[]>(MOCK_NOTIFICATIONS);
  const [assignedOverrides, setAssignedOverrides] = useState<
    Record<string, { ngoId: string; ngoName: string }>
  >({});
  const [livePickups, setLivePickups] = useState<LivePickupTelemetry[]>(MOCK_LIVE_PICKUPS);

  const refresh = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  // Load notifications
  useEffect(() => {
    if (!uid) return;
    let active = true;
    listDocs<NotificationItem>('notifications', [where('recipientId', '==', uid)])
      .then((items) => {
        if (!active) return;
        setNotifications(items.length > 0 ? items.slice(0, 8) : MOCK_NOTIFICATIONS);
      })
      .catch(() => {
        if (active) setNotifications(MOCK_NOTIFICATIONS);
      });
    return () => {
      active = false;
    };
  }, [uid, activeSection, refreshTick]);

  // Load main overview data
  useEffect(() => {
    if (!uid || activeSection !== 'overview') return;
    let active = true;
    setLoading(true);
    setError(null);

    const outreachPendingCount = getNgoOutreachRequests().filter(
      (r) => r.status === 'PENDING'
    ).length;

    const load = async () => {
      try {
        if (isAdmin) {
          const [
            allListings,
            allRequests,
            allDeliveries,
            allNgos,
            allVolunteers,
            allRecoveryPartners,
            allImpactRecs,
            allComplaints,
            allVerifications,
          ] = await Promise.all([
            listDocs<DonationListing>('donation_listings', []),
            listDocs<DonationRequest>('donation_requests', []),
            listDocs<DeliveryAssignment>('delivery_assignments', []),
            listDocs<NgoProfile>('ngo_profiles', []),
            listDocs<VolunteerProfile>('volunteers', []),
            listDocs<RecoveryPartner>('recovery_partners', []),
            listDocs<ImpactRecord>('impact_records', []),
            listDocs<Complaint>('complaints', []),
            listDocs<DonationVerificationRecord>('donation_verifications', []),
          ]);
          if (!active) return;

          const verifiedImpact = allImpactRecs.filter((r) => r.isVerifiedImpact);
          const foodImpact = verifiedImpact.filter((r) => r.activityType === 'FOOD_RESCUED');
          const processedImpact = verifiedImpact.filter((r) => r.activityType === 'FOOD_PROCESSED');
          const compostImpact = verifiedImpact.filter((r) => r.activityType === 'COMPOST_PRODUCED');
          const biogasImpact = verifiedImpact.filter((r) => r.activityType === 'BIOGAS_RECOVERED');

          const verifiedDistributedKg = Number(
            foodImpact.reduce((sum, r) => sum + (Number(r.quantityKg) || 0), 0).toFixed(1)
          );
          const verifiedProcessedKg = Number(
            processedImpact.reduce((sum, r) => sum + (Number(r.quantityKg) || 0), 0).toFixed(1)
          );
          const verifiedCompostKg = Number(
            compostImpact.reduce((sum, r) => sum + (Number(r.quantityKg) || 0), 0).toFixed(1)
          );
          const verifiedBiogasKg = Number(
            biogasImpact.reduce((sum, r) => sum + (Number(r.quantityKg) || 0), 0).toFixed(1)
          );
          const verifiedRecoveredKg = Number(
            (verifiedProcessedKg + verifiedCompostKg + verifiedBiogasKg).toFixed(1)
          );
          const verifiedBeneficiaries = foodImpact.reduce(
            (sum, r) => sum + (Number(r.beneficiariesServed) || 0),
            0
          );

          const avail = allListings.filter((l) => l.status === 'AVAILABLE');
          const verifiedNgos = allNgos.filter((n) => n.verified);
          const unverifiedNgos = allNgos.filter((n) => !n.verified);
          const unverifiedVols = allVolunteers.filter((v) => !v.verified);
          const unverifiedPartners = allRecoveryPartners.filter((p) => !p.verified);
          const pendingDonationReqs = allRequests.filter((r) => r.status === 'PENDING');
          const openComplaints = allComplaints.filter((c) => c.status !== 'RESOLVED');
          const collectedQrCount = allVerifications.filter(
            (v) => v.verificationStatus === 'COLLECTED'
          ).length;

          const activePickupsCount = Math.max(
            allListings.filter((l) => ['PICKUP_ASSIGNED', 'PICKED_UP'].includes(l.status)).length,
            allDeliveries.filter((d) => ['OPEN', 'ASSIGNED', 'PICKED_UP'].includes(d.status)).length
          );
          const completedPlatformDonations = allListings.filter(
            (l) => l.status === 'DELIVERED'
          ).length;

          const pendingAdminActions: PendingAdminActionItem[] = [];
          unverifiedNgos.forEach((n) => {
            pendingAdminActions.push({
              id: `act-ngo-${n.id}`,
              title: `Verify NGO: ${n.organizationName}`,
              detail: `${n.organizationType} in ${n.city} awaiting approval.`,
              cta: 'Review in NGO Requests',
              targetSection: 'ngo-requests',
              severity: 'amber',
            });
          });
          pendingDonationReqs.slice(0, 4).forEach((r) => {
            pendingAdminActions.push({
              id: `act-req-${r.id}`,
              title: `Claim Request: ${r.ngoName}`,
              detail: r.message || `Listing ${r.listingId.slice(0, 8)}`,
              cta: 'Manage Request',
              targetSection: 'ngo-requests',
              severity: 'emerald',
            });
          });
          openComplaints.slice(0, 3).forEach((c) => {
            pendingAdminActions.push({
              id: `act-cmp-${c.id}`,
              title: `Safety Alert: ${c.subject}`,
              detail: c.details.slice(0, 100),
              cta: 'Open Admin Console',
              targetSection: 'admin',
              severity: 'amber',
            });
          });
          if (unverifiedVols.length + unverifiedPartners.length > 0) {
            pendingAdminActions.push({
              id: 'act-partners-queue',
              title: `${unverifiedVols.length} Volunteers & ${unverifiedPartners.length} Partners`,
              detail: 'Onboarding verification queue.',
              cta: 'Verify in Admin Console',
              targetSection: 'admin',
              severity: 'emerald',
            });
          }

          const timelineEvents: ActivityTimelineEvent[] = [
            ...allListings.slice(0, 6).map((l) => ({
              id: `tl-lst-${l.id}`,
              title: `${l.foodName}`,
              detail: `${l.donorName} · ${l.quantityKg} kg`,
              status: l.status === 'DELIVERED' ? 'DELIVERED' : l.status === 'ACCEPTED' || l.status === 'PICKUP_ASSIGNED' ? 'ACCEPTED' : l.status === 'CANCELLED' ? 'CANCELLED' : 'PENDING',
              timeMs: getTsMs(l.updatedAt || l.createdAt),
              timeLabel: formatTsLabel(l.updatedAt || l.createdAt),
              targetSection: 'donations',
            })),
            ...allVerifications.slice(0, 4).map((v) => ({
              id: `tl-qr-${v.id}`,
              title: `QR Pass ${v.donationId}: ${v.foodName}`,
              detail: `Stage: ${v.verificationStatus}`,
              status: v.verificationStatus === 'COLLECTED' ? 'DELIVERED' : 'ACCEPTED',
              timeMs: getTsMs(v.updatedAt || v.createdAt),
              timeLabel: formatTsLabel(v.updatedAt || v.createdAt),
              targetSection: 'qr-verify',
            })),
            ...allRequests.slice(0, 4).map((r) => ({
              id: `tl-req-${r.id}`,
              title: `NGO Claim: ${r.ngoName}`,
              detail: r.message || `Listing ${r.listingId.slice(0, 8)}`,
              status: r.status,
              timeMs: getTsMs(r.updatedAt || r.createdAt),
              timeLabel: formatTsLabel(r.updatedAt || r.createdAt),
              targetSection: 'ngo-requests',
            })),
          ]
            .sort((a, b) => b.timeMs - a.timeMs)
            .slice(0, 8);

          // Sync live pickups if real deliveries exist
          const realDeliveries = allDeliveries.filter((d) =>
            ['ASSIGNED', 'PICKED_UP', 'OPEN'].includes(d.status)
          );
          if (realDeliveries.length > 0) {
            setLivePickups(
              realDeliveries.slice(0, 3).map((d, i) => ({
                id: d.id,
                volunteerName: d.volunteerName || 'Pune Assigned Rider',
                vehicleType: 'Verified Rescue Fleet',
                donorName: d.pickupAddress,
                ngoName: d.deliveryAddress,
                foodSummary: `${d.quantityKg} kg ${d.foodName}`,
                etaMinutes: Math.max(4, 14 - i * 4),
                progressPct: d.status === 'PICKED_UP' ? 74 : d.status === 'ASSIGNED' ? 42 : 18,
                stepIndex: d.status === 'PICKED_UP' ? 2 : d.status === 'ASSIGNED' ? 1 : 0,
                currentLat: PUNE_HUB_COORDS.lat + (i * 0.01 - 0.005),
                currentLng: PUNE_HUB_COORDS.lng + (i * 0.015 - 0.008),
              }))
            );
          }

          setMetrics({
            availableListings: avail,
            recentDonations: allListings.slice(0, 6),
            totalUserDonations: allListings.length,
            completedUserDonations: completedPlatformDonations,
            pendingRequests: pendingDonationReqs.length,
            verifiedDistributedKg,
            verifiedRecoveredKg,
            verifiedProcessedKg,
            verifiedCompostKg,
            verifiedBiogasKg,
            verifiedBeneficiaries,
            verifiedNgosCount: verifiedNgos.length,
            totalPlatformDonations: allListings.length,
            activePickupsCount,
            completedPlatformDonations,
            pendingNgoVerifications: unverifiedNgos.length,
            openComplaintsCount: openComplaints.length,
            collectedQrCount,
            outreachPendingCount,
            adminTimeline: timelineEvents,
            pendingAdminActions,
            mapDonations: allListings,
            mapNgos: allNgos,
            mapVolunteers: allVolunteers,
            mapRecoveryPartners: allRecoveryPartners,
          });
        } else {
          const [avail, donorMine, ngoMine, volMine, donorReqs, ngoReqs, impactRecs, verifiedNgos] =
            await Promise.all([
              listDocs<DonationListing>('donation_listings', [where('status', '==', 'AVAILABLE')]),
              listDocs<DonationListing>('donation_listings', [where('donorId', '==', uid)]),
              listDocs<DonationListing>('donation_listings', [where('acceptedNgoId', '==', uid)]),
              listDocs<DonationListing>('donation_listings', [where('assignedVolunteerId', '==', uid)]),
              listDocs<DonationRequest>('donation_requests', [where('donorId', '==', uid)]),
              listDocs<DonationRequest>('donation_requests', [where('ngoId', '==', uid)]),
              listDocs<ImpactRecord>('impact_records', [where('isVerifiedImpact', '==', true)]),
              listDocs<NgoProfile>('ngo_profiles', [where('verified', '==', true)]),
            ]);
          if (!active) return;

          const userMap = new Map<string, DonationListing>();
          [...donorMine, ...ngoMine, ...volMine].forEach((d) => userMap.set(d.id, d));
          const userDonations = Array.from(userMap.values());

          const combinedMap = new Map<string, DonationListing>();
          [...userDonations, ...avail].forEach((d) => combinedMap.set(d.id, d));
          const recentDonations = Array.from(combinedMap.values()).slice(0, 6);

          const reqMap = new Map<string, DonationRequest>();
          [...donorReqs, ...ngoReqs].forEach((r) => reqMap.set(r.id, r));
          const pendingRequests = Array.from(reqMap.values()).filter(
            (r) => r.status === 'PENDING'
          ).length;

          const foodImpact = impactRecs.filter((r) => r.activityType === 'FOOD_RESCUED');
          const processedImpact = impactRecs.filter((r) => r.activityType === 'FOOD_PROCESSED');
          const compostImpact = impactRecs.filter((r) => r.activityType === 'COMPOST_PRODUCED');
          const biogasImpact = impactRecs.filter((r) => r.activityType === 'BIOGAS_RECOVERED');

          const verifiedDistributedKg = Number(
            foodImpact.reduce((sum, r) => sum + (Number(r.quantityKg) || 0), 0).toFixed(1)
          );
          const verifiedProcessedKg = Number(
            processedImpact.reduce((sum, r) => sum + (Number(r.quantityKg) || 0), 0).toFixed(1)
          );
          const verifiedCompostKg = Number(
            compostImpact.reduce((sum, r) => sum + (Number(r.quantityKg) || 0), 0).toFixed(1)
          );
          const verifiedBiogasKg = Number(
            biogasImpact.reduce((sum, r) => sum + (Number(r.quantityKg) || 0), 0).toFixed(1)
          );
          const verifiedRecoveredKg = Number(
            (verifiedProcessedKg + verifiedCompostKg + verifiedBiogasKg).toFixed(1)
          );
          const verifiedBeneficiaries = foodImpact.reduce(
            (sum, r) => sum + (Number(r.beneficiariesServed) || 0),
            0
          );

          const timelineEvents: ActivityTimelineEvent[] = recentDonations.slice(0, 6).map((l) => ({
            id: `tl-u-${l.id}`,
            title: l.foodName,
            detail: `${l.donorName} · ${l.quantityKg} kg`,
            status: l.status === 'DELIVERED' ? 'DELIVERED' : l.status === 'ACCEPTED' ? 'ACCEPTED' : 'PENDING',
            timeMs: getTsMs(l.updatedAt || l.createdAt),
            timeLabel: formatTsLabel(l.updatedAt || l.createdAt),
            targetSection: 'donations',
          }));

          setMetrics({
            availableListings: avail,
            recentDonations,
            totalUserDonations: userDonations.length,
            completedUserDonations: userDonations.filter((d) => d.status === 'DELIVERED').length,
            pendingRequests,
            verifiedDistributedKg,
            verifiedRecoveredKg,
            verifiedProcessedKg,
            verifiedCompostKg,
            verifiedBiogasKg,
            verifiedBeneficiaries,
            verifiedNgosCount: verifiedNgos.length,
            totalPlatformDonations: userDonations.length,
            activePickupsCount: userDonations.filter((d) =>
              ['PICKUP_ASSIGNED', 'PICKED_UP'].includes(d.status)
            ).length,
            completedPlatformDonations: userDonations.filter((d) => d.status === 'DELIVERED').length,
            pendingNgoVerifications: 0,
            openComplaintsCount: 0,
            collectedQrCount: 0,
            outreachPendingCount,
            adminTimeline: timelineEvents,
            pendingAdminActions: [],
            mapDonations: avail,
            mapNgos: verifiedNgos,
            mapVolunteers: [],
            mapRecoveryPartners: [],
          });
        }
        if (active) setLastRefreshedAt(new Date());
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to sync live network telemetry.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, [uid, isAdmin, activeSection, refreshTick]);

  // Listen to NGO outreach local event
  useEffect(() => {
    const syncOutreach = () => {
      setMetrics((prev) => ({
        ...prev,
        outreachPendingCount: getNgoOutreachRequests().filter((r) => r.status === 'PENDING').length,
      }));
    };
    window.addEventListener(NGO_NETWORK_SYNC_EVENT, syncOutreach);
    return () => window.removeEventListener(NGO_NETWORK_SYNC_EVENT, syncOutreach);
  }, []);

  // Derive combined display figures (prefer real DB when > 0, else show mock Pune baseline clearly)
  const rawSavedKg = Number(
    (metrics.verifiedDistributedKg + metrics.verifiedRecoveredKg).toFixed(1)
  );
  const usingDemoBaseline = rawSavedKg === 0 && metrics.mapDonations.length === 0;
  const totalFoodSavedKg = rawSavedKg > 0 ? rawSavedKg : 1248.5;
  const totalMealsServed =
    metrics.verifiedBeneficiaries > 0
      ? metrics.verifiedBeneficiaries
      : Math.round(totalFoodSavedKg * MEALS_PER_KG);
  const co2AvoidedKg = Number((totalFoodSavedKg * CO2_KG_PER_KG_FOOD).toFixed(1));

  const effectiveNgos = useMemo(
    () => (metrics.mapNgos.length > 0 ? metrics.mapNgos : MOCK_PUNE_NGOS),
    [metrics.mapNgos]
  );
  const effectiveDonations = useMemo(
    () => (metrics.mapDonations.length > 0 ? metrics.mapDonations : MOCK_PUNE_DONATIONS),
    [metrics.mapDonations]
  );
  const effectiveVolunteers = useMemo(
    () => (metrics.mapVolunteers.length > 0 ? metrics.mapVolunteers : MOCK_PUNE_VOLUNTEERS),
    [metrics.mapVolunteers]
  );
  const effectiveRecovery = useMemo(
    () => (metrics.mapRecoveryPartners.length > 0 ? metrics.mapRecoveryPartners : MOCK_PUNE_RECOVERY),
    [metrics.mapRecoveryPartners]
  );

  const urgentAlerts: UrgentExpiryAlert[] = useMemo(() => {
    const now = Date.now();
    const liveExpiring = metrics.availableListings
      .map((l) => {
        const parsed = Date.parse(l.collectionDeadline);
        const expiresAtMs = !Number.isNaN(parsed) && parsed > now - 3600000 ? parsed : now + 120 * 60000;
        return {
          id: `live-exp-${l.id}`,
          listingId: l.id,
          foodName: l.foodName,
          category: l.category,
          donorName: l.donorName,
          quantityKg: l.quantityKg,
          pickupAddress: l.pickupAddress,
          lat: l.lat ?? PUNE_HUB_COORDS.lat,
          lng: l.lng ?? PUNE_HUB_COORDS.lng,
          expiresAtMs,
          assignedNgoId: assignedOverrides[`live-exp-${l.id}`]?.ngoId ?? l.acceptedNgoId,
          assignedNgoName: assignedOverrides[`live-exp-${l.id}`]?.ngoName ?? l.acceptedNgoName,
          isMock: false,
        };
      })
      .sort((a, b) => a.expiresAtMs - b.expiresAtMs)
      .slice(0, 4);

    if (liveExpiring.length > 0) return liveExpiring;

    return MOCK_URGENT_ALERTS.map((m) => ({
      ...m,
      assignedNgoId: assignedOverrides[m.id]?.ngoId ?? m.assignedNgoId,
      assignedNgoName: assignedOverrides[m.id]?.ngoName ?? m.assignedNgoName,
    }));
  }, [metrics.availableListings, assignedOverrides]);

  const weeklySeries: TimeSeriesPoint[] = useMemo(() => {
    if (rawSavedKg <= 0) return MOCK_WEEKLY_SERIES;
    const scale = Math.max(0.2, rawSavedKg / 1200);
    return MOCK_WEEKLY_SERIES.map((pt) => ({
      day: pt.day,
      rescuedKg: Number((pt.rescuedKg * scale).toFixed(1)),
      recoveredKg: Number((pt.recoveredKg * scale).toFixed(1)),
    }));
  }, [rawSavedKg]);

  const categorySlices: CategorySlice[] = useMemo(() => {
    const source = effectiveDonations;
    const map = new Map<string, number>();
    source.forEach((d) => {
      map.set(d.category, (map.get(d.category) || 0) + (Number(d.quantityKg) || 0));
    });
    if (map.size === 0) return MOCK_CATEGORY_SLICES;
    const palette = ['#10b981', '#34d399', '#06b6d4', '#f59e0b', '#14b8a6'];
    return Array.from(map.entries())
      .slice(0, 5)
      .map(([name, valueKg], idx) => ({
        name,
        valueKg: Number(valueKg.toFixed(1)),
        color: palette[idx % palette.length],
      }));
  }, [effectiveDonations]);

  const leaderboard: LeaderboardEntry[] = useMemo(() => {
    if (metrics.recentDonations.length < 2) return MOCK_LEADERBOARD;
    const donorTotals = new Map<string, { kg: number; count: number }>();
    metrics.mapDonations.forEach((d) => {
      const curr = donorTotals.get(d.donorName) || { kg: 0, count: 0 };
      donorTotals.set(d.donorName, {
        kg: curr.kg + (Number(d.quantityKg) || 0),
        count: curr.count + 1,
      });
    });
    const realDonors: LeaderboardEntry[] = Array.from(donorTotals.entries())
      .sort((a, b) => b[1].kg - a[1].kg)
      .slice(0, 2)
      .map(([name, info], idx) => ({
        id: `real-don-${idx}`,
        name,
        organization: 'Verified Pune Donor',
        role: 'donor',
        scoreKg: Number(info.kg.toFixed(1)),
        missions: info.count,
        badge: idx === 0 ? 'Zero-Waste Pioneer' : 'Surplus Champion',
      }));
    return [...realDonors, ...MOCK_LEADERBOARD.filter((x) => x.role === 'volunteer')];
  }, [metrics.recentDonations, metrics.mapDonations]);

  const assignNgoToAlert = useCallback(
    async (alert: UrgentExpiryAlert, ngoId: string, ngoName: string) => {
      setAssignedOverrides((prev) => ({
        ...prev,
        [alert.id]: { ngoId, ngoName },
      }));
      if (alert.listingId && !alert.isMock) {
        try {
          await updateRecord(
            'donation_listings',
            alert.listingId,
            {
              acceptedNgoId: ngoId,
              acceptedNgoName: ngoName,
              status: 'ACCEPTED',
            },
            false
          );
        } catch {
          // Keep optimistic assignment even if Firestore permissions block write for non-owner
        }
      }
    },
    []
  );

  const advanceLivePickupStep = useCallback((pickupId: string) => {
    setLivePickups((prev) =>
      prev.map((p) => {
        if (p.id !== pickupId) return p;
        const nextStep = ((p.stepIndex + 1) % 4) as 0 | 1 | 2 | 3;
        const pctMap = [20, 48, 76, 100];
        const etaMap = [18, 12, 5, 0];
        return {
          ...p,
          stepIndex: nextStep,
          progressPct: pctMap[nextStep],
          etaMinutes: etaMap[nextStep],
        };
      })
    );
  }, []);

  const markNotificationRead = useCallback(async (n: NotificationItem) => {
    setNotifications((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
    if (!n.id.startsWith('mock-')) {
      try {
        await updateRecord('notifications', n.id, { read: true }, false);
      } catch {
        // ignore
      }
    }
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const exportDashboardCsv = useCallback(() => {
    const rows: string[][] = [
      ['Section', 'Metric / Item', 'Value', 'Notes'],
      ['Summary', 'Total Food Saved (kg)', String(totalFoodSavedKg), usingDemoBaseline ? 'Demo Pune baseline' : 'Verified DB'],
      ['Summary', 'Estimated Meals Served', String(totalMealsServed), `${MEALS_PER_KG} meals/kg`],
      ['Summary', 'CO2 Avoided (kg)', String(co2AvoidedKg), `${CO2_KG_PER_KG_FOOD} kg CO2e/kg`],
      ['Summary', 'Active Pickups', String(metrics.activePickupsCount || livePickups.length), 'Live fleet'],
      ['Summary', 'Connected Verified NGOs', String(metrics.verifiedNgosCount || effectiveNgos.length), 'Pune network'],
      ...effectiveDonations.slice(0, 10).map((d) => [
        'Donation',
        d.foodName,
        `${d.quantityKg} kg`,
        `${d.donorName} | ${d.status} | ${d.pickupAddress}`,
      ]),
    ];
    const csv = rows
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `FoodBridge_Pune_Telemetry_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [
    totalFoodSavedKg,
    totalMealsServed,
    co2AvoidedKg,
    usingDemoBaseline,
    metrics.activePickupsCount,
    metrics.verifiedNgosCount,
    livePickups.length,
    effectiveNgos.length,
    effectiveDonations,
  ]);

  return {
    loading,
    error,
    refresh,
    lastRefreshedAt,
    metrics,
    usingDemoBaseline,
    totalFoodSavedKg,
    totalMealsServed,
    co2AvoidedKg,
    effectiveNgos,
    effectiveDonations,
    effectiveVolunteers,
    effectiveRecovery,
    urgentAlerts,
    weeklySeries,
    categorySlices,
    leaderboard,
    livePickups,
    notifications,
    unreadNotifCount: notifications.filter((n) => !n.read).length,
    assignNgoToAlert,
    advanceLivePickupStep,
    markNotificationRead,
    markAllNotificationsRead,
    exportDashboardCsv,
  };
}
