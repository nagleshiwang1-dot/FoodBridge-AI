import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { where } from 'firebase/firestore';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  Globe2,
  LocateFixed,
  Mail,
  MapPin,
  Navigation,
  Phone,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { listDocs } from '../lib/firestoreService';
import {
  addManualNgoLead,
  createNgoOutreachRequest,
  getManualNgoLeads,
  getNgoOutreachRequests,
  ManualNgoLead,
  NGO_NETWORK_SYNC_EVENT,
  NgoOutreachConnectionRequest,
  removeManualNgoLead,
} from '../lib/ngoConnections';
import { NgoFinderAiResult, verificationApi } from '../lib/verificationApi';
import { FOOD_CATEGORIES, NgoProfile } from '../types';
import { EcoGlobe3DCanvas, GlobeNodePoint, Tilt3DStage } from './CinematicMotion';

export interface FinderNgoItem extends NgoProfile {
  isDemoSample?: boolean;
  isPublicListing?: boolean;
  isManualLead?: boolean;
  publicWebsite?: string;
  distanceKm: number | null;
}

const PUBLIC_NAGPUR_NGOS: Omit<FinderNgoItem, 'distanceKm'>[] = [
  {
    id: 'public-nagpur-akshaya-patra',
    ownerId: 'public-nagpur-akshaya-patra',
    organizationName: 'The Akshaya Patra Foundation',
    organizationType: 'Community Kitchen',
    acceptedCategories: [],
    dailyCapacityKg: 0,
    city: 'Nagpur',
    address:
      'Plot No. 1, Near Vinit Restaurant, Anmol Nagar, Wathoda Square, Nagpur, Maharashtra 440008, India',
    lat: 21.136464,
    lng: 79.136325,
    publicPhone: '+91 84648552 / 1800-425-8622',
    publicEmail: 'manager.operationnagpur@akshayapatra.org',
    publicWebsite: 'https://www.akshayapatra.org',
    verified: false,
    isDemoSample: true,
    isPublicListing: true,
  },
  {
    id: 'public-nagpur-shanti-bhavan',
    ownerId: 'public-nagpur-shanti-bhavan',
    organizationName: "Shanti Bhavan – Mother Teresa's Home",
    organizationType: 'NGO',
    acceptedCategories: [],
    dailyCapacityKg: 0,
    city: 'Nagpur',
    address: '3, Katol Road, Dalal Compound, Rajnagar, Nagpur, Maharashtra 440013, India',
    lat: 21.172567,
    lng: 79.070753,
    publicPhone: '0712-2591935',
    verified: false,
    isDemoSample: true,
    isPublicListing: true,
  },
  {
    id: 'public-nagpur-seva-kitchen',
    ownerId: 'public-nagpur-seva-kitchen',
    organizationName: 'Seva Kitchen',
    organizationType: 'Community Kitchen',
    acceptedCategories: [],
    dailyCapacityKg: 0,
    city: 'Nagpur',
    address: '127, New Colony, Nagpur, Maharashtra 440001, India',
    lat: 21.167054,
    lng: 79.084741,
    publicPhone: '+91 95610 11264',
    publicWebsite: 'https://sevakitchen.org',
    verified: false,
    isDemoSample: true,
    isPublicListing: true,
  },
];

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Number((R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2));
}

export function NgoFinderModule({
  onStartDonation,
  onOpenRequests,
}: {
  onStartDonation?: () => void;
  onOpenRequests?: () => void;
}) {
  const { profile } = useAuth();
  const isAdmin = profile?.role === 'admin';
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersRef = useRef<Record<string, L.CircleMarker>>({});

  const [verifiedNgos, setVerifiedNgos] = useState<NgoProfile[]>([]);
  const [manualLeads, setManualLeads] = useState<ManualNgoLead[]>(() => getManualNgoLeads());
  const [outreachReqs, setOutreachReqs] = useState<NgoOutreachConnectionRequest[]>(() =>
    getNgoOutreachRequests()
  );
  const [showAddLeadForm, setShowAddLeadForm] = useState(false);
  const [leadForm, setLeadForm] = useState({
    organizationName: '',
    organizationType: 'NGO' as 'NGO' | 'Food Bank' | 'Community Kitchen',
    city: 'Nagpur',
    address: '',
    publicWebsite: '',
    publicPhone: '',
    publicEmail: '',
    lat: '',
    lng: '',
  });
  const [connectFeedback, setConnectFeedback] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // User reference coordinates (from profile or GPS)
  const [userLat, setUserLat] = useState<number | null>(
    typeof profile?.lat === 'number' ? profile.lat : null
  );
  const [userLng, setUserLng] = useState<number | null>(
    typeof profile?.lng === 'number' ? profile.lng : null
  );
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);

  // Search and location-based filters
  const [searchQuery, setSearchQuery] = useState('');
  const [cityFilter, setCityFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [availabilityFilter, setAvailabilityFilter] = useState('ALL');
  const [maxDistanceKm, setMaxDistanceKm] = useState<string>('ALL');
  const [includeDemoSamples, setIncludeDemoSamples] = useState(false);

  // Selected NGO (from map marker or card click)
  const [selectedNgoId, setSelectedNgoId] = useState<string | null>(null);
  const [mapViewMode, setMapViewMode] = useState<'map' | 'globe'>('map');

  // AI NGO Finder matching inputs
  const [aiFoodName, setAiFoodName] = useState('Surplus Cooked Meals & Produce');
  const [aiCategory, setAiCategory] = useState(FOOD_CATEGORIES[2]);
  const [aiWeightKg, setAiWeightKg] = useState('12');
  const [aiUrgencyHours, setAiUrgencyHours] = useState('4');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<NgoFinderAiResult | null>(null);

  useEffect(() => {
    if (!profile?.uid) return;
    setLoading(true);
    listDocs<NgoProfile>('ngo_profiles', [where('verified', '==', true)])
      .then((rows) => {
        setVerifiedNgos(rows);
        if (rows.length === 0) {
          setIncludeDemoSamples(true);
        }
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Could not load verified NGO directory.')
      )
      .finally(() => setLoading(false));
  }, [profile?.uid]);

  useEffect(() => {
    const syncNetwork = () => {
      setManualLeads(getManualNgoLeads());
      setOutreachReqs(getNgoOutreachRequests());
    };
    window.addEventListener(NGO_NETWORK_SYNC_EVENT, syncNetwork);
    return () => window.removeEventListener(NGO_NETWORK_SYNC_EVENT, syncNetwork);
  }, []);

  // If user has no saved coords and includes sample demos, allow optional center reference around demo region only for distance display if GPS isn't set
  const refLat = userLat;
  const refLng = userLng;

  const combinedNgos = useMemo<FinderNgoItem[]>(() => {
    const realItems: FinderNgoItem[] = verifiedNgos.map((n) => ({
      ...n,
      isDemoSample: false,
      availabilityStatus: n.availabilityStatus || 'AVAILABLE',
      distanceKm:
        refLat !== null && refLng !== null && typeof n.lat === 'number' && typeof n.lng === 'number'
          ? haversineKm(refLat, refLng, n.lat, n.lng)
          : null,
    }));

    const manualItems: FinderNgoItem[] = manualLeads.map((m) => ({
      id: m.id,
      ownerId: m.id,
      organizationName: m.organizationName,
      organizationType: m.organizationType,
      acceptedCategories: [],
      dailyCapacityKg: 0,
      city: m.city,
      address: m.address,
      lat: m.lat,
      lng: m.lng,
      publicPhone: m.publicPhone,
      publicEmail: m.publicEmail,
      publicWebsite: m.publicWebsite,
      verified: false,
      isManualLead: true,
      isPublicListing: true,
      distanceKm:
        refLat !== null && refLng !== null && typeof m.lat === 'number' && typeof m.lng === 'number'
          ? haversineKm(refLat, refLng, m.lat, m.lng)
          : null,
    }));

    const demoItems: FinderNgoItem[] = includeDemoSamples
      ? PUBLIC_NAGPUR_NGOS.map((d) => ({
          ...d,
          distanceKm:
            refLat !== null && refLng !== null && typeof d.lat === 'number' && typeof d.lng === 'number'
              ? haversineKm(refLat, refLng, d.lat, d.lng)
              : null,
        }))
      : [];

    const all = [...realItems, ...manualItems, ...demoItems];
    return all.sort((a, b) => {
      if (Boolean(a.isPublicListing || a.isDemoSample) !== Boolean(b.isPublicListing || b.isDemoSample)) {
        return a.isPublicListing || a.isDemoSample ? 1 : -1;
      }
      if (a.distanceKm !== null && b.distanceKm !== null) {
        return a.distanceKm - b.distanceKm;
      }
      return a.organizationName.localeCompare(b.organizationName);
    });
  }, [verifiedNgos, manualLeads, includeDemoSamples, refLat, refLng]);

  const outreachByNgoId = useMemo(() => {
    const map: Record<string, NgoOutreachConnectionRequest> = {};
    outreachReqs.forEach((r) => {
      map[r.ngoId] = r;
    });
    return map;
  }, [outreachReqs]);

  const availableCities = useMemo(() => {
    const set = new Set<string>();
    combinedNgos.forEach((n) => {
      if (n.city) set.add(n.city);
    });
    return Array.from(set).sort();
  }, [combinedNgos]);

  const filteredNgos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const maxKm = maxDistanceKm === 'ALL' ? null : Number(maxDistanceKm);

    return combinedNgos.filter((n) => {
      if (q) {
        const hay = [
          n.organizationName,
          n.city,
          n.address,
          n.organizationType,
          ...(n.acceptedCategories || []),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (cityFilter !== 'ALL' && n.city !== cityFilter) return false;
      if (
        categoryFilter !== 'ALL' &&
        !(n.acceptedCategories || []).includes(categoryFilter)
      ) {
        return false;
      }
      if (
        availabilityFilter !== 'ALL' &&
        (n.isPublicListing ? '' : n.availabilityStatus || 'AVAILABLE') !== availabilityFilter
      ) {
        return false;
      }
      if (maxKm !== null && n.distanceKm !== null && n.distanceKm > maxKm) {
        return false;
      }
      return true;
    });
  }, [
    combinedNgos,
    searchQuery,
    cityFilter,
    categoryFilter,
    availabilityFilter,
    maxDistanceKm,
  ]);

  const selectedNgo = useMemo(
    () => combinedNgos.find((n) => n.id === selectedNgoId) || filteredNgos[0] || null,
    [combinedNgos, filteredNgos, selectedNgoId]
  );

  // Initialize & update Leaflet interactive map with glowing connection networks & pulsing markers
  useEffect(() => {
    if (mapViewMode !== 'map' || !mapContainerRef.current) return;
    if (!mapInstanceRef.current) {
      const firstPlotted = filteredNgos.find(
        (n) => typeof n.lat === 'number' && typeof n.lng === 'number'
      );
      const initCenter: [number, number] = firstPlotted
        ? [firstPlotted.lat!, firstPlotted.lng!]
        : [21.158, 79.097];
      const map = L.map(mapContainerRef.current).setView(initCenter, 12);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
      }).addTo(map);
      mapInstanceRef.current = map;
    }

    const map = mapInstanceRef.current;
    map.eachLayer((layer) => {
      if (
        layer instanceof L.CircleMarker ||
        layer instanceof L.Polyline ||
        layer instanceof L.Marker
      ) {
        map.removeLayer(layer);
      }
    });
    markersRef.current = {};

    const boundsPoints: [number, number][] = [];
    const hasNearbyRef =
      refLat !== null &&
      refLng !== null &&
      filteredNgos.some(
        (n) =>
          typeof n.lat === 'number' &&
          typeof n.lng === 'number' &&
          haversineKm(refLat, refLng, n.lat, n.lng) <= 150
      );

    if (refLat !== null && refLng !== null) {
      if (hasNearbyRef || filteredNgos.length === 0) {
        boundsPoints.push([refLat, refLng]);
      }
      const selfMarker = L.circleMarker([refLat, refLng], {
        radius: 8,
        fillColor: '#123D32',
        color: '#D9B66F',
        weight: 2.5,
        opacity: 1,
        fillOpacity: 0.95,
      }).addTo(map);
      selfMarker.bindPopup('<strong>Your Location</strong><br/>Reference point for distance');
    }

    // Glowing NGO connection network arcs from nearby reference point (or between NGOs)
    const hubLatLng: [number, number] | null =
      hasNearbyRef && refLat !== null && refLng !== null
        ? [refLat, refLng]
        : filteredNgos[0] && typeof filteredNgos[0].lat === 'number' && typeof filteredNgos[0].lng === 'number'
        ? [filteredNgos[0].lat, filteredNgos[0].lng]
        : null;

    filteredNgos.forEach((ngo) => {
      if (typeof ngo.lat !== 'number' || typeof ngo.lng !== 'number') return;
      boundsPoints.push([ngo.lat, ngo.lng]);
      const isSelected = selectedNgo?.id === ngo.id;
      const isUnverifiedPublic = Boolean(ngo.isPublicListing || ngo.isDemoSample);
      const fillColor = isUnverifiedPublic
        ? '#D9B66F'
        : ngo.availabilityStatus === 'FULL'
        ? '#64748B'
        : '#123D32';

      if (hubLatLng && (hubLatLng[0] !== ngo.lat || hubLatLng[1] !== ngo.lng)) {
        L.polyline([hubLatLng, [ngo.lat, ngo.lng]], {
          color: isSelected ? '#D9B66F' : isUnverifiedPublic ? '#D97706' : '#16866A',
          weight: isSelected ? 2.6 : 1.5,
          opacity: isSelected ? 0.9 : 0.45,
          className: 'fb-network-arc',
        }).addTo(map);
      }

      // Animated pulse beacon on selected or verified active NGOs
      if (isSelected || !isUnverifiedPublic) {
        const pulseColor = isUnverifiedPublic ? '#D9B66F' : '#16866A';
        const beacon = L.divIcon({
          className: '',
          iconSize: [34, 34],
          iconAnchor: [17, 17],
          html: `<div class="fb-map-pulse-wrap" style="width:34px;height:34px;color:${pulseColor}"><span class="fb-map-pulse-ring"></span></div>`,
        });
        L.marker([ngo.lat, ngo.lng], { icon: beacon, interactive: false }).addTo(map);
      }

      const marker = L.circleMarker([ngo.lat, ngo.lng], {
        radius: isSelected ? 15 : 11,
        fillColor,
        color: isSelected ? '#D9B66F' : '#ffffff',
        weight: isSelected ? 3.5 : 2.5,
        opacity: 1,
        fillOpacity: 0.95,
      }).addTo(map);

      const badgeLabel = isUnverifiedPublic
        ? 'PUBLICLY LISTED – PARTNERSHIP NOT YET VERIFIED'
        : 'VERIFIED NGO';
      const distText = ngo.distanceKm !== null ? `${ngo.distanceKm} km away` : ngo.city;
      marker.bindPopup(
        `<div style="font-family:sans-serif;min-width:220px;line-height:1.45">` +
          `<div style="font-size:10px;font-weight:700;color:${isUnverifiedPublic ? '#B45309' : '#123D32'};margin-bottom:3px">${badgeLabel}</div>` +
          `<strong style="font-size:14px">${ngo.organizationName}</strong><br/>` +
          `<span style="font-size:12px;color:#52605A">${ngo.organizationType} · ${distText}</span><br/>` +
          `<span style="font-size:11px;color:#52605A">${ngo.address}</span>` +
        `</div>`
      );
      marker.on('click', () => {
        setSelectedNgoId(ngo.id);
      });
      markersRef.current[ngo.id] = marker;
      if (selectedNgoId && ngo.id === selectedNgoId) {
        marker.openPopup();
      }
    });

    if (boundsPoints.length > 0 && !selectedNgoId) {
      const bounds = L.latLngBounds(boundsPoints);
      map.fitBounds(bounds, { padding: [55, 55], maxZoom: 13 });
    }

    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 120);
    return () => window.clearTimeout(resizeTimer);
  }, [filteredNgos, refLat, refLng, selectedNgo?.id, selectedNgoId, mapViewMode]);

  useEffect(() => {
    if (mapViewMode !== 'map' && mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }
  }, [mapViewMode]);

  useEffect(() => {
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  const globeNodes = useMemo<GlobeNodePoint[]>(() => {
    const pts: GlobeNodePoint[] = [];
    if (refLat !== null && refLng !== null) {
      pts.push({
        id: 'self-hub',
        label: profile?.city || 'Your Hub',
        lat: refLat,
        lng: refLng,
        kind: 'donor',
      });
    }
    filteredNgos.forEach((n) => {
      if (typeof n.lat === 'number' && typeof n.lng === 'number') {
        pts.push({
          id: n.id,
          label: n.organizationName,
          lat: n.lat,
          lng: n.lng,
          kind: n.isDemoSample ? 'demo' : 'verified',
        });
      }
    });
    return pts;
  }, [filteredNgos, refLat, refLng, profile?.city]);

  const handleSelectNgo = (ngo: FinderNgoItem) => {
    setSelectedNgoId(ngo.id);
    if (
      mapViewMode === 'map' &&
      mapInstanceRef.current &&
      typeof ngo.lat === 'number' &&
      typeof ngo.lng === 'number'
    ) {
      mapInstanceRef.current.flyTo([ngo.lat, ngo.lng], 14, { animate: true, duration: 0.7 });
      markersRef.current[ngo.id]?.openPopup();
    }
  };

  const handleResetMapBounds = () => {
    setSelectedNgoId(null);
    if (!mapInstanceRef.current) return;
    const pts = filteredNgos
      .filter((n) => typeof n.lat === 'number' && typeof n.lng === 'number')
      .map((n) => [n.lat!, n.lng!] as [number, number]);
    if (pts.length > 0) {
      mapInstanceRef.current.flyToBounds(L.latLngBounds(pts), {
        padding: [55, 55],
        maxZoom: 13,
        duration: 0.65,
      });
    } else {
      mapInstanceRef.current.flyTo([21.158, 79.097], 12, { duration: 0.65 });
    }
  };

  const handleDetectGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus('Geolocation is not supported in this browser.');
      return;
    }
    setGpsStatus('Detecting your GPS location...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLat(Number(pos.coords.latitude.toFixed(6)));
        setUserLng(Number(pos.coords.longitude.toFixed(6)));
        setGpsStatus(
          `GPS active (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`
        );
      },
      () => {
        setGpsStatus('Location permission denied. Using saved profile or city filters.');
      }
    );
  };

  const handleRunAiFinder = async (e: React.FormEvent) => {
    e.preventDefault();
    setAiLoading(true);
    setError(null);
    try {
      const res = await verificationApi.findSuitableNgos({
        foodName: aiFoodName,
        category: aiCategory,
        quantityKg: Number(aiWeightKg) || 5,
        urgencyHours: Number(aiUrgencyHours) || 4,
        donorLat: refLat ?? undefined,
        donorLng: refLng ?? undefined,
        donorCity: profile?.city,
        ngos: filteredNgos.length > 0 ? filteredNgos : combinedNgos,
      });
      setAiResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI NGO Finder failed.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSendConnectRequest = (ngo: FinderNgoItem) => {
    if (!profile?.uid) return;
    const req = createNgoOutreachRequest({
      ngo,
      requestedByUid: profile.uid,
      requestedByName: profile.organizationName || profile.displayName || 'FoodBridge Admin',
      isAdmin,
    });
    setOutreachReqs(getNgoOutreachRequests());
    setConnectFeedback(
      `Connection request sent to ${req.organizationName} (Status: Pending). Track or manage this request in NGO Requests.`
    );
  };

  const handleAddManualLeadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!leadForm.organizationName.trim() || !leadForm.address.trim() || !profile?.uid) return;
    const parsedLat = leadForm.lat.trim() ? Number(leadForm.lat) : undefined;
    const parsedLng = leadForm.lng.trim() ? Number(leadForm.lng) : undefined;
    const created = addManualNgoLead({
      organizationName: leadForm.organizationName.trim().slice(0, 160),
      organizationType: leadForm.organizationType,
      city: leadForm.city.trim().slice(0, 100) || 'Nagpur',
      address: leadForm.address.trim().slice(0, 280),
      publicWebsite: leadForm.publicWebsite.trim() || undefined,
      publicPhone: leadForm.publicPhone.trim() || undefined,
      publicEmail: leadForm.publicEmail.trim() || undefined,
      lat: typeof parsedLat === 'number' && !Number.isNaN(parsedLat) ? parsedLat : undefined,
      lng: typeof parsedLng === 'number' && !Number.isNaN(parsedLng) ? parsedLng : undefined,
      addedByUid: profile.uid,
    });
    setManualLeads(getManualNgoLeads());
    setSelectedNgoId(created.id);
    setLeadForm({
      organizationName: '',
      organizationType: 'NGO',
      city: 'Nagpur',
      address: '',
      publicWebsite: '',
      publicPhone: '',
      publicEmail: '',
      lat: '',
      lng: '',
    });
    setShowAddLeadForm(false);
    setConnectFeedback(
      `Added "${created.organizationName}" as an unverified local NGO lead. You can now send a Connection Request from its card.`
    );
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#202A26]">
            NGO Finder &amp; Connect Directory
          </h1>
          <p className="text-sm sm:text-base text-[#52605A] mt-1">
            Discover nearby NGOs on the interactive map, inspect public contact details, add new NGO leads, and send partnership connection requests.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setShowAddLeadForm((prev) => !prev)}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold bg-[#123D32] text-white rounded-xl hover:bg-[#195042] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#D9B66F]" />
            {showAddLeadForm ? 'Close Lead Form' : 'Add NGO Lead Manually'}
          </button>
          <button
            type="button"
            onClick={handleDetectGps}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold bg-white border border-[#123D32]/15 rounded-xl text-[#123D32] hover:bg-[#EAF2EE] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LocateFixed className="w-4 h-4 text-[#16866A]" />
            Use My GPS Location
          </button>
          <label className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-medium bg-white border border-[#123D32]/15 rounded-xl text-[#52605A] cursor-pointer">
            <input
              type="checkbox"
              checked={includeDemoSamples}
              onChange={(e) => setIncludeDemoSamples(e.target.checked)}
              className="accent-[#D9B66F]"
            />
            Show Publicly Listed Nagpur NGOs
          </label>
        </div>
      </div>

      {showAddLeadForm && (
        <form
          onSubmit={handleAddManualLeadSubmit}
          className="bg-white border border-[#123D32]/15 rounded-2xl p-6 sm:p-7 shadow-sm space-y-4"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-bold text-[#202A26]">
                Add NGO Lead with Official Details
              </h2>
              <p className="text-xs sm:text-sm text-[#52605A] mt-0.5">
                Saves a local outreach lead in this workspace. Organizations become Verified Partner NGOs in the backend only after registering their own FoodBridge AI NGO account and receiving admin approval.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddLeadForm(false)}
              className="p-1.5 rounded-lg border border-[#123D32]/15 text-[#52605A] hover:bg-[#F7F8F3] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <input
              type="text"
              required
              value={leadForm.organizationName}
              onChange={(e) => setLeadForm({ ...leadForm, organizationName: e.target.value })}
              placeholder="Official NGO Name *"
              className="px-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl"
            />
            <select
              value={leadForm.organizationType}
              onChange={(e) =>
                setLeadForm({
                  ...leadForm,
                  organizationType: e.target.value as 'NGO' | 'Food Bank' | 'Community Kitchen',
                })
              }
              className="px-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl bg-white"
            >
              <option value="NGO">NGO</option>
              <option value="Food Bank">Food Bank</option>
              <option value="Community Kitchen">Community Kitchen</option>
            </select>
            <input
              type="text"
              required
              value={leadForm.city}
              onChange={(e) => setLeadForm({ ...leadForm, city: e.target.value })}
              placeholder="City *"
              className="px-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl"
            />
            <input
              type="text"
              required
              value={leadForm.address}
              onChange={(e) => setLeadForm({ ...leadForm, address: e.target.value })}
              placeholder="Full Street Address *"
              className="sm:col-span-2 px-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl"
            />
            <input
              type="url"
              value={leadForm.publicWebsite}
              onChange={(e) => setLeadForm({ ...leadForm, publicWebsite: e.target.value })}
              placeholder="Official Website (https://...)"
              className="px-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl"
            />
            <input
              type="text"
              value={leadForm.publicPhone}
              onChange={(e) => setLeadForm({ ...leadForm, publicPhone: e.target.value })}
              placeholder="Public Phone"
              className="px-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl"
            />
            <input
              type="email"
              value={leadForm.publicEmail}
              onChange={(e) => setLeadForm({ ...leadForm, publicEmail: e.target.value })}
              placeholder="Public Email"
              className="px-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                step="any"
                value={leadForm.lat}
                onChange={(e) => setLeadForm({ ...leadForm, lat: e.target.value })}
                placeholder="Lat (opt.)"
                className="px-3 py-2.5 text-sm font-mono border border-[#123D32]/15 rounded-xl"
              />
              <input
                type="number"
                step="any"
                value={leadForm.lng}
                onChange={(e) => setLeadForm({ ...leadForm, lng: e.target.value })}
                placeholder="Lng (opt.)"
                className="px-3 py-2.5 text-sm font-mono border border-[#123D32]/15 rounded-xl"
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-3">
            <button
              type="submit"
              className="px-5 py-2.5 bg-[#16866A] text-white text-sm font-semibold rounded-xl hover:bg-[#126D56] cursor-pointer"
            >
              Save NGO Lead
            </button>
          </div>
        </form>
      )}

      {verifiedNgos.length === 0 && !loading && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-900 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
          <div>
            <strong>No verified partner NGOs in the live database yet.</strong> Real publicly listed Nagpur organizations are shown below with clear{' '}
            <span className="font-semibold">Publicly Listed Organization – Partnership Not Yet Verified</span> labels for location discovery. Live in-app donations can only be routed to admin-verified NGO accounts.
          </div>
        </div>
      )}

      {connectFeedback && (
        <div className="p-4 rounded-xl bg-[#EAF2EE] border border-[#16866A]/30 text-xs sm:text-sm text-[#123D32] flex flex-wrap items-center justify-between gap-3">
          <span>{connectFeedback}</span>
          {onOpenRequests && (
            <button
              type="button"
              onClick={onOpenRequests}
              className="px-3 py-1.5 bg-[#123D32] text-white text-xs font-semibold rounded-lg hover:bg-[#195042] cursor-pointer"
            >
              Manage in NGO Requests &rarr;
            </button>
          )}
        </div>
      )}

      {gpsStatus && (
        <div className="px-4 py-2.5 rounded-xl bg-[#EAF2EE] border border-[#123D32]/15 text-xs sm:text-sm text-[#123D32]">
          {gpsStatus}
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800">{error}</div>
      )}

      {/* Prominent Search & Category Filter Bar */}
      <div className="bg-white border border-[#123D32]/12 rounded-2xl p-5 shadow-2xs grid grid-cols-1 md:grid-cols-2 xl:grid-cols-6 gap-3.5 items-center">
        <div className="relative md:col-span-2 xl:col-span-2">
          <Search className="w-4 h-4 text-[#52605A] absolute left-3.5 top-3" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search NGO name, street, city, or food category..."
            className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl focus:outline-none focus:border-[#16866A]"
          />
        </div>
        <select
          value={cityFilter}
          onChange={(e) => setCityFilter(e.target.value)}
          className="px-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl bg-white focus:outline-none focus:border-[#16866A]"
        >
          <option value="ALL">All Locations / Cities</option>
          {availableCities.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl bg-white focus:outline-none focus:border-[#16866A]"
        >
          <option value="ALL">All Food Categories</option>
          {FOOD_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={availabilityFilter}
          onChange={(e) => setAvailabilityFilter(e.target.value)}
          className="px-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl bg-white focus:outline-none focus:border-[#16866A]"
        >
          <option value="ALL">Any Status</option>
          <option value="AVAILABLE">Available</option>
          <option value="LIMITED">Limited</option>
        </select>
        <select
          value={maxDistanceKm}
          onChange={(e) => setMaxDistanceKm(e.target.value)}
          className="px-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl bg-white focus:outline-none focus:border-[#16866A]"
        >
          <option value="ALL">Any Distance</option>
          <option value="5">Within 5 km</option>
          <option value="10">Within 10 km</option>
          <option value="25">Within 25 km</option>
          <option value="50">Within 50 km</option>
        </select>
      </div>

      {/* 70% Full-Scale Interactive Map / 3D Globe + 30% Selected NGO Details Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,7fr)_minmax(340px,3fr)] gap-6 items-stretch">
        {/* 70% Immersive Map Stage */}
        <div className="bg-white border border-[#123D32]/15 rounded-2xl overflow-hidden shadow-sm flex flex-col">
          <div className="px-5 py-3.5 border-b border-[#123D32]/10 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm bg-[#F7F8F3]/60">
            <span className="font-semibold text-[#202A26] flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#16866A]" />
              Interactive NGO Map ({filteredNgos.length} plotted)
            </span>
            <div className="flex flex-wrap items-center gap-3.5 text-xs text-[#52605A]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-[#123D32]" /> Verified NGO
              </span>
              {includeDemoSamples && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-full bg-[#D9B66F]" /> Publicly Listed (Unverified)
                </span>
              )}
              {mapViewMode === 'map' && (
                <button
                  type="button"
                  onClick={handleResetMapBounds}
                  className="px-3 py-1.5 text-xs font-semibold bg-white border border-[#123D32]/20 text-[#123D32] rounded-lg hover:bg-[#EAF2EE] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Fit All Markers
                </button>
              )}
              <div className="flex items-center gap-1 p-1 bg-white border border-[#123D32]/15 rounded-xl">
                <button
                  type="button"
                  onClick={() => setMapViewMode('map')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    mapViewMode === 'map' ? 'bg-[#123D32] text-white' : 'text-[#52605A] hover:text-[#202A26]'
                  }`}
                >
                  Street Map
                </button>
                <button
                  type="button"
                  onClick={() => setMapViewMode('globe')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    mapViewMode === 'globe' ? 'bg-[#123D32] text-white' : 'text-[#52605A] hover:text-[#202A26]'
                  }`}
                >
                  <Globe2 className="w-3.5 h-3.5" />
                  3D Globe
                </button>
              </div>
            </div>
          </div>

          <AnimatePresence mode="wait">
            {mapViewMode === 'map' ? (
              <motion.div
                key="leaflet-view"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
                className="flex-1"
              >
                <div ref={mapContainerRef} className="w-full h-[460px] sm:h-[560px] lg:h-[700px]" />
              </motion.div>
            ) : (
              <motion.div
                key="globe-view"
                initial={{ opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.97 }}
                transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                className="relative bg-gradient-to-br from-[#092019] via-[#123D32] to-[#0B241E] text-white h-[460px] sm:h-[560px] lg:h-[700px] flex items-center justify-center"
              >
                <EcoGlobe3DCanvas
                  nodes={globeNodes}
                  selectedId={selectedNgo?.id}
                  className="w-full h-full"
                  height="100%"
                  theme="dark"
                  interactive
                />
                <div className="absolute bottom-4 left-5 right-5 flex items-center justify-between text-xs font-mono text-[#D9B66F] bg-[#0B241E]/85 backdrop-blur-xs px-4 py-2 rounded-xl border border-[#D9B66F]/25 pointer-events-none">
                  <span>3D GLOBAL RESCUE TOPOLOGY</span>
                  <span>DRAG TO ROTATE &middot; CLICK CARDS TO FOCUS</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* 30% Selected NGO Information Panel */}
        <div className="flex flex-col">
          <Tilt3DStage maxTilt={2.5} glareOpacity={0.05} className="h-full">
            <div className="bg-white border border-[#123D32]/15 rounded-2xl p-6 sm:p-7 shadow-sm h-full flex flex-col justify-between space-y-5">
              {!selectedNgo ? (
                <div className="py-20 text-center space-y-3 my-auto">
                  <Building2 className="w-10 h-10 text-stone-300 mx-auto" />
                  <p className="text-base font-semibold text-[#202A26]">Select an NGO marker or card</p>
                  <p className="text-sm text-[#52605A] leading-relaxed">
                    Click any marker on the map to inspect the full address, organization category, public contact details, and directions.
                  </p>
                </div>
              ) : (
                <AnimatePresence mode="wait">
                  <motion.div
                    key={selectedNgo.id}
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -10 }}
                    transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                    className="flex flex-col justify-between h-full space-y-5"
                  >
                    <div className="space-y-5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span
                              className={`font-semibold ${
                                selectedNgo.isPublicListing || selectedNgo.isDemoSample
                                  ? 'text-amber-800'
                                  : 'text-[#16866A]'
                              }`}
                            >
                              {selectedNgo.isManualLead
                                ? 'Manual Lead (Local) · Unverified'
                                : selectedNgo.isPublicListing || selectedNgo.isDemoSample
                                  ? 'Publicly Listed · Partnership Not Yet Verified'
                                  : 'Verified Partner NGO'}
                            </span>
                            <span aria-hidden="true">&middot;</span>
                            <span className="font-semibold text-[#123D32]">
                              {!(selectedNgo.isPublicListing || selectedNgo.isDemoSample)
                                ? 'Connected Partner'
                                : outreachByNgoId[selectedNgo.id]?.status === 'ACCEPTED'
                                  ? 'Outreach Accepted (Admin Recorded)'
                                  : outreachByNgoId[selectedNgo.id]?.status === 'PENDING'
                                    ? 'Connection Pending'
                                    : outreachByNgoId[selectedNgo.id]?.status === 'REJECTED'
                                      ? 'Connection Rejected'
                                      : 'Not Connected'}
                            </span>
                          </div>
                          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#202A26] leading-snug">
                            {selectedNgo.organizationName}
                          </h2>
                          <p className="text-sm text-[#52605A]">
                            {selectedNgo.organizationType} &middot; {selectedNgo.city}
                            {selectedNgo.distanceKm !== null ? ` · ${selectedNgo.distanceKm} km away` : ''}
                          </p>
                        </div>
                        {!(selectedNgo.isPublicListing || selectedNgo.isDemoSample) && (
                          <span
                            className={`text-xs font-semibold px-3 py-1 rounded-lg border shrink-0 ${
                              selectedNgo.availabilityStatus === 'AVAILABLE'
                                ? 'bg-[#EAF2EE] text-[#123D32] border-[#16866A]/25'
                                : selectedNgo.availabilityStatus === 'LIMITED'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-stone-100 text-stone-600 border-stone-200'
                            }`}
                          >
                            {selectedNgo.availabilityStatus || 'AVAILABLE'}
                          </span>
                        )}
                      </div>

                      <div className="p-4 sm:p-5 rounded-xl bg-[#F7F8F3] border border-[#123D32]/10 space-y-3 text-sm">
                        <p className="flex items-start gap-2.5 text-[#202A26] leading-relaxed">
                          <MapPin className="w-4 h-4 text-[#16866A] shrink-0 mt-1" />
                          <span>{selectedNgo.address}</span>
                        </p>
                        {!(selectedNgo.isPublicListing || selectedNgo.isDemoSample) && (
                          <p className="flex items-center gap-2.5 text-[#52605A]">
                            <Clock className="w-4 h-4 text-[#16866A] shrink-0" />
                            <span>{selectedNgo.operatingHours || 'Standard daytime food intake hours'}</span>
                          </p>
                        )}
                        <p className="flex items-center gap-2.5 text-[#52605A]">
                          <Phone className="w-4 h-4 text-[#16866A] shrink-0" />
                          <span>
                            {selectedNgo.publicPhone ||
                              (selectedNgo.isPublicListing
                                ? 'Public phone not listed'
                                : 'Available via in-app donation request')}
                          </span>
                        </p>
                        {(selectedNgo.publicEmail || !(selectedNgo.isPublicListing || selectedNgo.isDemoSample)) && (
                          <p className="flex items-center gap-2.5 text-[#52605A] break-all">
                            <Mail className="w-4 h-4 text-[#16866A] shrink-0" />
                            <span>{selectedNgo.publicEmail || 'Protected — coordinate through FoodBridge'}</span>
                          </p>
                        )}
                        {selectedNgo.publicWebsite && (
                          <div className="space-y-1">
                            <p className="flex items-center gap-2.5 text-[#52605A]">
                              <Globe2 className="w-4 h-4 text-[#16866A] shrink-0" />
                              <a
                                href={selectedNgo.publicWebsite}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-[#123D32] font-medium underline hover:text-[#16866A]"
                              >
                                {selectedNgo.publicWebsite.replace(/^https?:\/\//, '')}
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            </p>
                            <p className="text-[11px] text-[#52605A] pl-6">
                              External website for reference only — visiting does not verify or connect this NGO.
                            </p>
                          </div>
                        )}
                        {!(selectedNgo.isPublicListing || selectedNgo.isDemoSample) && (
                          <p className="text-[#202A26] pt-2 border-t border-[#123D32]/10">
                            Daily Intake Capacity:{' '}
                            <strong className="tabular-nums">{selectedNgo.dailyCapacityKg} kg/day</strong>
                          </p>
                        )}
                      </div>

                      {!(selectedNgo.isPublicListing || selectedNgo.isDemoSample) ? (
                        <div>
                          <p className="text-xs sm:text-sm font-semibold text-[#202A26] mb-2">Accepted Food Categories</p>
                          <div className="flex flex-wrap gap-2">
                            {(selectedNgo.acceptedCategories && selectedNgo.acceptedCategories.length > 0
                              ? selectedNgo.acceptedCategories
                              : ['Cooked Meals', 'Fresh Produce']
                            ).map((cat) => (
                              <span
                                key={cat}
                                className="px-3 py-1 text-xs font-medium bg-[#EAF2EE] text-[#123D32] rounded-lg"
                              >
                                {cat}
                              </span>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs sm:text-sm text-[#52605A] leading-relaxed">
                          Operational intake hours, daily capacity, and food acceptance status are not claimed here because this organization has not yet joined or verified an account on FoodBridge AI.
                        </p>
                      )}
                    </div>

                    <div className="space-y-4 pt-2 border-t border-[#123D32]/10">
                      <div className="flex flex-wrap gap-3">
                        {!(selectedNgo.isPublicListing || selectedNgo.isDemoSample) && onStartDonation && (
                          <button
                            type="button"
                            onClick={onStartDonation}
                            className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#123D32] text-white text-sm font-semibold rounded-xl hover:bg-[#195042] cursor-pointer"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            Donate Surplus to This Network
                          </button>
                        )}
                        {(selectedNgo.isPublicListing || selectedNgo.isDemoSample) && (
                          <button
                            type="button"
                            onClick={() => handleSendConnectRequest(selectedNgo)}
                            className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#123D32] text-white text-sm font-semibold rounded-xl hover:bg-[#195042] cursor-pointer"
                          >
                            <Send className="w-4 h-4 text-[#D9B66F]" />
                            {outreachByNgoId[selectedNgo.id]
                              ? `Request Sent (${outreachByNgoId[selectedNgo.id].status})`
                              : 'Connect Request'}
                          </button>
                        )}
                        {typeof selectedNgo.lat === 'number' && typeof selectedNgo.lng === 'number' && (
                          <a
                            href={`https://www.google.com/maps/dir/?api=1&destination=${selectedNgo.lat},${selectedNgo.lng}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#16866A] text-white text-sm font-semibold rounded-xl hover:bg-[#126D56] shadow-xs transition-colors"
                          >
                            <Navigation className="w-4 h-4" />
                            Get Directions
                          </a>
                        )}
                        {selectedNgo.isManualLead && (
                          <button
                            type="button"
                            onClick={() => {
                              removeManualNgoLead(selectedNgo.id);
                              setManualLeads(getManualNgoLeads());
                              setSelectedNgoId(null);
                            }}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-red-700 bg-white border border-red-200 rounded-xl hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Remove Lead
                          </button>
                        )}
                      </div>

                      {(selectedNgo.isPublicListing || selectedNgo.isDemoSample) && (
                        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-900 leading-relaxed">
                          <strong>Partnership Not Yet Verified.</strong> Sending a Connect Request places this organization in <strong>Pending</strong> inside NGO Requests for outreach tracking until they register &amp; confirm an account.
                        </div>
                      )}
                    </div>
                  </motion.div>
                </AnimatePresence>
              )}
            </div>
          </Tilt3DStage>
        </div>
      </div>

      {/* Large Readable NGO Directory Cards */}
      <div className="bg-white border border-[#123D32]/12 rounded-2xl p-6 sm:p-8 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#202A26]">
              Matching NGO Directory ({filteredNgos.length})
            </h2>
            <p className="text-xs sm:text-sm text-[#52605A] mt-0.5">
              Select any organization card to focus its marker on the map and inspect full location details.
            </p>
          </div>
        </div>
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {[1, 2, 3].map((s) => (
              <div key={s} className="h-44 rounded-2xl bg-stone-100 animate-pulse" />
            ))}
          </div>
        ) : filteredNgos.length === 0 ? (
          <div className="py-12 text-center border border-dashed border-[#123D32]/20 rounded-2xl bg-[#F7F8F3]">
            <p className="text-base font-medium text-[#202A26]">No NGOs match your current filters</p>
            <p className="text-xs sm:text-sm text-[#52605A] mt-1">
              Broaden your distance or category filters, or toggle &ldquo;Show Publicly Listed Nagpur NGOs&rdquo;.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {filteredNgos.map((ngo) => {
              const active = selectedNgo?.id === ngo.id;
              const isUnverifiedPublic = Boolean(ngo.isPublicListing || ngo.isDemoSample);
              const outreach = outreachByNgoId[ngo.id];
              return (
                <div
                  key={ngo.id}
                  onClick={() => handleSelectNgo(ngo)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleSelectNgo(ngo);
                    }
                  }}
                  className={`text-left p-6 rounded-2xl border transition-all space-y-3 cursor-pointer flex flex-col justify-between ${
                    active
                      ? 'bg-[#EAF2EE] border-[#16866A] shadow-sm'
                      : 'bg-[#F7F8F3] border-[#123D32]/12 hover:border-[#16866A]/45 hover:bg-white'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span
                        className={`font-semibold ${
                          isUnverifiedPublic ? 'text-amber-800' : 'text-[#16866A]'
                        }`}
                      >
                        {ngo.isManualLead
                          ? 'Manual Lead · Unverified'
                          : isUnverifiedPublic
                            ? 'Publicly Listed · Unverified'
                            : 'Verified Partner NGO'}
                      </span>
                      <span className="font-mono font-semibold text-[#52605A] shrink-0 tabular-nums">
                        {ngo.distanceKm !== null ? `${ngo.distanceKm} km` : ngo.city}
                      </span>
                    </div>
                    <p className="font-display font-bold text-lg text-[#202A26] leading-snug">
                      {ngo.organizationName}
                    </p>
                    <p className="text-sm text-[#52605A] leading-relaxed">{ngo.address}</p>
                    <div className="text-xs text-[#52605A] space-y-1">
                      {ngo.publicPhone && <p>Phone: {ngo.publicPhone}</p>}
                      {ngo.publicWebsite && (
                        <p>
                          Website:{' '}
                          <a
                            href={ngo.publicWebsite}
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="text-[#123D32] underline hover:text-[#16866A]"
                          >
                            {ngo.publicWebsite.replace(/^https?:\/\//, '')}
                          </a>
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="pt-3 border-t border-[#123D32]/10 flex flex-wrap items-center justify-between gap-2 text-xs text-[#52605A]">
                    <span>
                      Status:{' '}
                      <strong className="text-[#123D32]">
                        {!isUnverifiedPublic
                          ? 'Connected Partner'
                          : outreach
                            ? outreach.status
                            : 'Not Connected'}
                      </strong>
                    </span>
                    {isUnverifiedPublic ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSendConnectRequest(ngo);
                        }}
                        className="px-3 py-1.5 bg-[#123D32] text-white text-xs font-semibold rounded-lg hover:bg-[#195042] cursor-pointer"
                      >
                        {outreach ? `Status: ${outreach.status}` : 'Connect Request'}
                      </button>
                    ) : (
                      <span className="font-semibold text-[#123D32] shrink-0">View on map &rarr;</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* AI-Powered NGO Suitability Matcher */}
      <div className="bg-white border border-[#123D32]/12 rounded-2xl p-6 sm:p-8 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#202A26] flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#16866A]" />
              AI NGO Suitability Matcher
            </h2>
            <p className="text-xs sm:text-sm text-[#52605A] mt-0.5">
              Describe your surplus food batch to rank nearby NGOs by distance, capacity, category compatibility, and availability.
            </p>
          </div>
        </div>

        <form onSubmit={handleRunAiFinder} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-[#202A26] mb-1.5">Food Item Description</label>
            <input
              type="text"
              value={aiFoodName}
              onChange={(e) => setAiFoodName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl focus:outline-none focus:border-[#16866A]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#202A26] mb-1.5">Category</label>
            <select
              value={aiCategory}
              onChange={(e) => setAiCategory(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl bg-white"
            >
              {FOOD_CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-[#202A26] mb-1.5">Weight (kg)</label>
              <input
                type="number"
                min="1"
                value={aiWeightKg}
                onChange={(e) => setAiWeightKg(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-[#123D32]/15 rounded-xl tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#202A26] mb-1.5">Window (hrs)</label>
              <input
                type="number"
                min="1"
                value={aiUrgencyHours}
                onChange={(e) => setAiUrgencyHours(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-[#123D32]/15 rounded-xl tabular-nums"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={aiLoading || (filteredNgos.length === 0 && combinedNgos.length === 0)}
            className="px-5 py-2.5 bg-[#16866A] text-white text-sm font-semibold rounded-xl hover:bg-[#126D56] disabled:opacity-50 cursor-pointer"
          >
            {aiLoading ? 'Analyzing...' : 'Find Best NGOs'}
          </button>
        </form>

        {aiResult && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="p-5 rounded-xl bg-[#EAF2EE] border border-[#123D32]/12 space-y-4"
          >
            <p className="text-sm font-medium text-[#123D32]">{aiResult.summary}</p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {aiResult.matches.map((m, idx) => {
                const matchedObj = combinedNgos.find(
                  (n) => n.id === m.ngoId || n.organizationName === m.organizationName
                );
                const pct = Math.min(100, Math.max(0, Math.round(m.matchScore)));
                return (
                  <motion.button
                    key={`${m.ngoId}-${idx}`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.35, delay: idx * 0.08 }}
                    type="button"
                    onClick={() => matchedObj && handleSelectNgo(matchedObj)}
                    className="text-left p-4 rounded-xl bg-white border border-[#123D32]/12 hover:border-[#16866A] transition-colors space-y-2 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#123D32] tabular-nums">
                        Match Score: {pct}%
                      </span>
                      {m.isDemoSample && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-100 text-amber-900">
                          PUBLIC LISTING (UNVERIFIED)
                        </span>
                      )}
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-stone-100 overflow-hidden">
                      <motion.div
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: pct / 100 }}
                        transition={{ duration: 0.7, delay: idx * 0.1, ease: [0.16, 1, 0.3, 1] }}
                        style={{ transformOrigin: '0% 50%' }}
                        className="h-full bg-gradient-to-r from-[#123D32] to-[#16866A]"
                      />
                    </div>
                    <p className="font-semibold text-sm text-[#202A26]">{m.organizationName}</p>
                    <p className="text-xs font-medium text-[#16866A]">{m.suitabilityLabel}</p>
                    <p className="text-xs text-[#52605A] leading-relaxed">{m.reason}</p>
                  </motion.button>
                );
              })}
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}
