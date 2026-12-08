import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { where } from 'firebase/firestore';
import { motion, AnimatePresence } from 'motion/react';
import { Globe2, MapPin } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { listDocs } from '../lib/firestoreService';
import {
  DonationListing,
  NgoProfile,
  RecoveryPartner,
  VolunteerProfile,
} from '../types';
import { EcoGlobe3DCanvas, GlobeNodePoint } from './CinematicMotion';

interface MapPoint {
  id: string;
  label: string;
  kind: 'Donation' | 'NGO / Food Bank' | 'Volunteer' | 'Recovery Partner' | 'Your Location';
  lat: number;
  lng: number;
  details: string;
  color: string;
}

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

export function MapNetworkModule() {
  const { profile } = useAuth();
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);

  const [donations, setDonations] = useState<DonationListing[]>([]);
  const [ngos, setNgos] = useState<NgoProfile[]>([]);
  const [volunteers, setVolunteers] = useState<VolunteerProfile[]>([]);
  const [partners, setPartners] = useState<RecoveryPartner[]>([]);
  const [filterKind, setFilterKind] = useState<string>('ALL');
  const [viewMode, setViewMode] = useState<'map' | 'globe'>('map');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!profile?.uid) return;
    Promise.all([
      listDocs<DonationListing>('donation_listings', [where('status', '==', 'AVAILABLE')]),
      listDocs<NgoProfile>('ngo_profiles', [where('verified', '==', true)]),
      listDocs<VolunteerProfile>('volunteers', [where('verified', '==', true)]),
      listDocs<RecoveryPartner>('recovery_partners', [where('verified', '==', true)]),
    ])
      .then(([d, n, v, p]) => {
        setDonations(d);
        setNgos(n);
        setVolunteers(v);
        setPartners(p);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load map locations.'));
  }, [profile?.uid]);

  const points = useMemo<MapPoint[]>(() => {
    const pts: MapPoint[] = [];
    if (typeof profile?.lat === 'number' && typeof profile?.lng === 'number') {
      pts.push({
        id: 'self',
        label: profile.organizationName || profile.displayName,
        kind: 'Your Location',
        lat: profile.lat,
        lng: profile.lng,
        details: profile.address || profile.city || 'Saved profile coordinates',
        color: '#123D32',
      });
    }
    donations.forEach((d) => {
      if (typeof d.lat === 'number' && typeof d.lng === 'number') {
        pts.push({
          id: d.id,
          label: d.foodName,
          kind: 'Donation',
          lat: d.lat,
          lng: d.lng,
          details: `${d.quantityKg} kg · ${d.pickupAddress}`,
          color: '#16866A',
        });
      }
    });
    ngos.forEach((n) => {
      if (typeof n.lat === 'number' && typeof n.lng === 'number') {
        pts.push({
          id: n.id,
          label: n.organizationName,
          kind: 'NGO / Food Bank',
          lat: n.lat,
          lng: n.lng,
          details: `${n.organizationType} · ${n.city} (${n.dailyCapacityKg} kg/day)`,
          color: '#123D32',
        });
      }
    });
    volunteers.forEach((v) => {
      if (typeof v.lat === 'number' && typeof v.lng === 'number') {
        pts.push({
          id: v.id,
          label: v.displayName,
          kind: 'Volunteer',
          lat: v.lat,
          lng: v.lng,
          details: `${v.vehicleType} · ${v.city}`,
          color: '#D9B66F',
        });
      }
    });
    partners.forEach((p) => {
      if (typeof p.lat === 'number' && typeof p.lng === 'number') {
        pts.push({
          id: p.id,
          label: p.organizationName,
          kind: 'Recovery Partner',
          lat: p.lat,
          lng: p.lng,
          details: `${p.partnerType} · ${p.city}`,
          color: '#0D9488',
        });
      }
    });
    return pts;
  }, [profile, donations, ngos, volunteers, partners]);

  const visiblePoints = useMemo(() => {
    if (filterKind === 'ALL') return points;
    return points.filter((p) => p.kind === filterKind);
  }, [points, filterKind]);

  const globeNodes = useMemo<GlobeNodePoint[]>(
    () =>
      visiblePoints.map((pt) => ({
        id: `${pt.kind}-${pt.id}`,
        label: pt.label,
        lat: pt.lat,
        lng: pt.lng,
        kind:
          pt.kind === 'Your Location'
            ? 'donor'
            : pt.kind === 'Recovery Partner'
            ? 'partner'
            : 'verified',
      })),
    [visiblePoints]
  );

  useEffect(() => {
    if (viewMode !== 'map' || !mapContainerRef.current) return;
    if (!mapInstanceRef.current) {
      const center: [number, number] =
        typeof profile?.lat === 'number' && typeof profile?.lng === 'number'
          ? [profile.lat, profile.lng]
          : visiblePoints[0]
          ? [visiblePoints[0].lat, visiblePoints[0].lng]
          : [20, 0];
      const zoom = visiblePoints.length > 0 ? 11 : 2;
      const map = L.map(mapContainerRef.current).setView(center, zoom);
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

    const anchor = visiblePoints.find((p) => p.id === 'self') || visiblePoints[0];

    visiblePoints.forEach((pt) => {
      if (anchor && (anchor.lat !== pt.lat || anchor.lng !== pt.lng)) {
        L.polyline(
          [
            [anchor.lat, anchor.lng],
            [pt.lat, pt.lng],
          ],
          {
            color: pt.color,
            weight: 1.6,
            opacity: 0.55,
            className: 'fb-network-arc',
          }
        ).addTo(map);
      }

      const beacon = L.divIcon({
        className: '',
        iconSize: [28, 28],
        iconAnchor: [14, 14],
        html: `<div class="fb-map-pulse-wrap" style="width:28px;height:28px;color:${pt.color}"><span class="fb-map-pulse-ring"></span></div>`,
      });
      L.marker([pt.lat, pt.lng], { icon: beacon, interactive: false }).addTo(map);

      const marker = L.circleMarker([pt.lat, pt.lng], {
        radius: 11,
        fillColor: pt.color,
        color: '#ffffff',
        weight: 2.5,
        opacity: 1,
        fillOpacity: 0.92,
      }).addTo(map);
      marker.bindPopup(`<strong>${pt.label}</strong><br/>${pt.kind}<br/>${pt.details}`);
    });

    if (visiblePoints.length > 0) {
      const bounds = L.latLngBounds(visiblePoints.map((p) => [p.lat, p.lng]));
      map.fitBounds(bounds, { padding: [48, 48], maxZoom: 13 });
    }
    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [visiblePoints, profile?.lat, profile?.lng, viewMode]);

  useEffect(() => {
    if (viewMode !== 'map' && mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }
  }, [viewMode]);

  useEffect(() => {
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  return (
    <div className="space-y-8">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#202A26]">
            Ecosystem Map &amp; Proximity Network
          </h1>
          <p className="text-sm sm:text-base text-[#52605A] mt-1">
            OpenStreetMap view using only real saved coordinates from verified organizations, donations, and volunteers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 p-1 bg-white border border-[#123D32]/15 rounded-xl">
            <button
              type="button"
              onClick={() => setViewMode('map')}
              className={`px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                viewMode === 'map' ? 'bg-[#123D32] text-white' : 'text-[#52605A]'
              }`}
            >
              Live Map
            </button>
            <button
              type="button"
              onClick={() => setViewMode('globe')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                viewMode === 'globe' ? 'bg-[#123D32] text-white' : 'text-[#52605A]'
              }`}
            >
              <Globe2 className="w-4 h-4" />
              3D Globe
            </button>
          </div>

          <select
            value={filterKind}
            onChange={(e) => setFilterKind(e.target.value)}
            className="px-4 py-2.5 text-xs sm:text-sm font-medium border border-[#123D32]/15 rounded-xl bg-white w-fit"
          >
            <option value="ALL">All Saved Locations ({points.length})</option>
            <option value="Donation">Available Donations</option>
            <option value="NGO / Food Bank">Verified NGOs &amp; Food Banks</option>
            <option value="Volunteer">Verified Volunteers</option>
            <option value="Recovery Partner">Verified Recovery Partners</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">{error}</div>
      )}

      <div className="bg-white border border-[#123D32]/12 rounded-2xl overflow-hidden shadow-xs">
        <AnimatePresence mode="wait">
          {viewMode === 'map' ? (
            <motion.div
              key="map-mode"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
            >
              <div ref={mapContainerRef} className="w-full h-[460px] sm:h-[560px] lg:h-[680px]" />
            </motion.div>
          ) : (
            <motion.div
              key="globe-mode"
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              className="relative bg-gradient-to-br from-[#092019] via-[#123D32] to-[#0B241E] h-[460px] sm:h-[560px] lg:h-[680px]"
            >
              <EcoGlobe3DCanvas nodes={globeNodes} height="100%" className="w-full h-full" theme="dark" interactive />
              <div className="absolute bottom-4 left-5 right-5 flex items-center justify-between text-xs font-mono text-[#D9B66F] bg-[#0B241E]/85 backdrop-blur-xs px-4 py-2 rounded-xl border border-[#D9B66F]/25 pointer-events-none">
                <span>ECOSYSTEM 3D NETWORK GLOBE</span>
                <span>{visiblePoints.length} LIVE GEOLOCATED NODES</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="bg-white border border-[#123D32]/12 rounded-2xl p-6 sm:p-8 shadow-xs space-y-5">
        <h2 className="font-display text-xl font-bold text-[#202A26] flex items-center gap-2.5">
          <MapPin className="w-5 h-5 text-[#16866A]" />
          Saved Locations &amp; Distance Matching ({visiblePoints.length})
        </h2>
        {visiblePoints.length === 0 ? (
          <div className="py-10 text-center border border-dashed border-[#123D32]/20 rounded-xl bg-[#F7F8F3]">
            <p className="text-base font-medium text-[#202A26]">No saved geographic coordinates yet</p>
            <p className="text-sm text-[#52605A] mt-1">
              Add latitude/longitude in Profile Settings or when creating donations and verified partner
              accounts to enable live distance matching.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {visiblePoints.map((pt) => {
              const dist =
                pt.id !== 'self' && typeof profile?.lat === 'number' && typeof profile?.lng === 'number'
                  ? haversineKm(profile.lat, profile.lng, pt.lat, pt.lng)
                  : null;
              return (
                <div
                  key={`${pt.kind}-${pt.id}`}
                  className="p-5 rounded-2xl bg-[#F7F8F3] border border-[#123D32]/10 space-y-1.5 text-xs sm:text-sm"
                >
                  <p className="font-display font-bold text-base text-[#202A26]">{pt.label}</p>
                  <p className="font-semibold text-[#16866A]">
                    {pt.kind}
                    {dist !== null ? ` · ${dist} km from you` : ''}
                  </p>
                  <p className="text-[#52605A]">{pt.details}</p>
                  <p className="font-mono text-xs text-[#52605A] tabular-nums">
                    {pt.lat.toFixed(4)}, {pt.lng.toFixed(4)}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
