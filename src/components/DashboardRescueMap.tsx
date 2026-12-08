import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { ExternalLink, MapPin } from 'lucide-react';
import {
  DonationListing,
  NgoProfile,
  RecoveryPartner,
  VolunteerProfile,
} from '../types';

interface RescueMapNode {
  id: string;
  label: string;
  kind: 'NGO' | 'Donation' | 'Volunteer' | 'Recovery';
  lat: number;
  lng: number;
  detail: string;
  color: string;
}

interface DashboardRescueMapProps {
  donations: DonationListing[];
  ngos: NgoProfile[];
  volunteers: VolunteerProfile[];
  recoveryPartners: RecoveryPartner[];
  userLat?: number;
  userLng?: number;
  loading?: boolean;
  onOpenFullMap: () => void;
  onOpenNgoFinder: () => void;
}

export function DashboardRescueMap({
  donations,
  ngos,
  volunteers,
  recoveryPartners,
  userLat,
  userLng,
  loading,
  onOpenFullMap,
  onOpenNgoFinder,
}: DashboardRescueMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const [filterKind, setFilterKind] = useState<'ALL' | RescueMapNode['kind']>('ALL');

  const nodes = useMemo<RescueMapNode[]>(() => {
    const pts: RescueMapNode[] = [];

    ngos.forEach((n) => {
      if (typeof n.lat === 'number' && typeof n.lng === 'number') {
        pts.push({
          id: `ngo-${n.id}`,
          label: n.organizationName,
          kind: 'NGO',
          lat: n.lat,
          lng: n.lng,
          detail: `${n.organizationType} · ${n.city}${n.verified ? ' · Verified' : ' · Pending'}`,
          color: '#123D32',
        });
      }
    });

    donations.forEach((d) => {
      if (typeof d.lat === 'number' && typeof d.lng === 'number') {
        pts.push({
          id: `don-${d.id}`,
          label: d.foodName,
          kind: 'Donation',
          lat: d.lat,
          lng: d.lng,
          detail: `${d.quantityKg} kg · ${d.status} · ${d.pickupAddress}`,
          color: '#16866A',
        });
      }
    });

    volunteers.forEach((v) => {
      if (typeof v.lat === 'number' && typeof v.lng === 'number') {
        pts.push({
          id: `vol-${v.id}`,
          label: v.displayName,
          kind: 'Volunteer',
          lat: v.lat,
          lng: v.lng,
          detail: `${v.vehicleType} · ${v.city}`,
          color: '#D9B66F',
        });
      }
    });

    recoveryPartners.forEach((p) => {
      if (typeof p.lat === 'number' && typeof p.lng === 'number') {
        pts.push({
          id: `rec-${p.id}`,
          label: p.organizationName,
          kind: 'Recovery',
          lat: p.lat,
          lng: p.lng,
          detail: `${p.partnerType} · ${p.city}`,
          color: '#0D9488',
        });
      }
    });

    return pts;
  }, [donations, ngos, volunteers, recoveryPartners]);

  const visibleNodes = useMemo(
    () => (filterKind === 'ALL' ? nodes : nodes.filter((n) => n.kind === filterKind)),
    [nodes, filterKind]
  );

  useEffect(() => {
    if (!containerRef.current) return;

    if (!mapRef.current) {
      const initialCenter: [number, number] =
        typeof userLat === 'number' && typeof userLng === 'number'
          ? [userLat, userLng]
          : visibleNodes[0]
            ? [visibleNodes[0].lat, visibleNodes[0].lng]
            : [21.1458, 79.0882];

      const map = L.map(containerRef.current, {
        scrollWheelZoom: false,
      }).setView(initialCenter, visibleNodes.length > 0 ? 11 : 12);

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
      }).addTo(map);

      mapRef.current = map;
    }

    const map = mapRef.current;
    map.eachLayer((layer) => {
      if (
        layer instanceof L.CircleMarker ||
        layer instanceof L.Polyline ||
        layer instanceof L.Marker
      ) {
        map.removeLayer(layer);
      }
    });

    if (typeof userLat === 'number' && typeof userLng === 'number') {
      const hubMarker = L.circleMarker([userLat, userLng], {
        radius: 9,
        fillColor: '#123D32',
        color: '#D9B66F',
        weight: 3,
        opacity: 1,
        fillOpacity: 0.95,
      }).addTo(map);
      hubMarker.bindPopup('<strong>Admin Hub Coordinates</strong>');
    }

    visibleNodes.forEach((pt) => {
      const marker = L.circleMarker([pt.lat, pt.lng], {
        radius: 8,
        fillColor: pt.color,
        color: '#FFFFFF',
        weight: 2.5,
        opacity: 1,
        fillOpacity: 0.94,
      }).addTo(map);
      marker.bindPopup(`<strong>${pt.label}</strong><br/>${pt.kind}<br/>${pt.detail}`);
    });

    if (visibleNodes.length > 0) {
      const coords = visibleNodes.map((n) => [n.lat, n.lng] as [number, number]);
      if (typeof userLat === 'number' && typeof userLng === 'number') {
        coords.push([userLat, userLng]);
      }
      map.fitBounds(L.latLngBounds(coords), { padding: [40, 40], maxZoom: 13 });
    }

    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 120);

    return () => window.clearTimeout(timer);
  }, [visibleNodes, userLat, userLng]);

  useEffect(() => {
    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, []);

  const counts = useMemo(
    () => ({
      ALL: nodes.length,
      NGO: nodes.filter((n) => n.kind === 'NGO').length,
      Donation: nodes.filter((n) => n.kind === 'Donation').length,
      Volunteer: nodes.filter((n) => n.kind === 'Volunteer').length,
      Recovery: nodes.filter((n) => n.kind === 'Recovery').length,
    }),
    [nodes]
  );

  return (
    <div className="bg-white border border-[#202A26]/10 rounded-xl p-4 sm:p-5 shadow-2xs flex flex-col justify-between h-full space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-base font-semibold text-[#202A26] flex items-center gap-2 truncate">
          <MapPin className="w-4 h-4 text-[#16866A] shrink-0" />
          <span className="truncate">Food Rescue &amp; NGO Ecosystem Map</span>
        </h2>

        <button
          type="button"
          onClick={onOpenFullMap}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#16866A] hover:text-[#123D32] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>View full map</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Inline Layer Filter Strip */}
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        {(
          [
            { id: 'ALL', label: `All Layers (${counts.ALL})`, dot: '#52605A' },
            { id: 'NGO', label: `NGOs (${counts.NGO})`, dot: '#123D32' },
            { id: 'Donation', label: `Donations (${counts.Donation})`, dot: '#16866A' },
            { id: 'Volunteer', label: `Volunteers (${counts.Volunteer})`, dot: '#D9B66F' },
            { id: 'Recovery', label: `Recovery (${counts.Recovery})`, dot: '#0D9488' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilterKind(tab.id)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              filterKind === tab.id
                ? 'bg-[#EAF2EE] border-[#16866A]/35 text-[#123D32] font-semibold'
                : 'bg-[#F7F8F3] border-[#202A26]/10 text-[#52605A] hover:text-[#202A26]'
            }`}
          >
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: tab.dot }}
            />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Map Viewport with Inside Bottom Dark Legend */}
      <div className="relative rounded-xl overflow-hidden border border-[#123D32]/15 bg-[#EAF2EE] flex-1 min-h-[340px]">
        <div ref={containerRef} className="w-full h-full min-h-[340px] z-10" />

        <div className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5 z-20 flex flex-wrap items-center justify-between gap-2 bg-[#0B231D]/88 backdrop-blur-xs text-white rounded-lg px-3 py-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#123D32] ring-1 ring-white/60" />
              NGO Partner
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#16866A]" />
              Surplus Donation
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#D9B66F]" />
              Volunteer
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#0D9488]" />
              Recovery Facility
            </span>
          </div>

          {!loading && visibleNodes.length === 0 && (
            <button
              type="button"
              onClick={onOpenNgoFinder}
              className="pointer-events-auto text-[#D9B66F] font-semibold hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open NGO Finder &rarr;
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
