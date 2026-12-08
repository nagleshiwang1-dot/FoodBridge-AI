import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { ExternalLink, Layers, MapPin } from 'lucide-react';
import { PUNE_HUB_COORDS } from '../../data/mockData';
import type { CircuitBranchKey } from './CircuitBackground';
import type {
  DonationListing,
  NgoProfile,
  RecoveryPartner,
  VolunteerProfile,
} from '../../types';

interface EcosystemNode {
  id: string;
  label: string;
  kind: 'NGO' | 'Donation' | 'Volunteer' | 'Recovery';
  lat: number;
  lng: number;
  detail: string;
  color: string;
  activePickup?: boolean;
  targetNgoLat?: number;
  targetNgoLng?: number;
}

interface EcosystemMapProps {
  title: string;
  donations: DonationListing[];
  ngos: NgoProfile[];
  volunteers: VolunteerProfile[];
  recoveryPartners: RecoveryPartner[];
  userLat?: number;
  userLng?: number;
  loading?: boolean;
  onOpenFullMap: () => void;
  onHoverCircuit: (branch: CircuitBranchKey) => void;
}

export function EcosystemMap({
  title,
  donations,
  ngos,
  volunteers,
  recoveryPartners,
  userLat,
  userLng,
  loading,
  onOpenFullMap,
  onHoverCircuit,
}: EcosystemMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const [filterKind, setFilterKind] = useState<'ALL' | EcosystemNode['kind']>('ALL');
  const [clustered, setClustered] = useState(false);

  const nodes = useMemo<EcosystemNode[]>(() => {
    const pts: EcosystemNode[] = [];
    const ngoCoords = new Map<string, { lat: number; lng: number }>();

    ngos.forEach((n) => {
      if (typeof n.lat === 'number' && typeof n.lng === 'number') {
        ngoCoords.set(n.id, { lat: n.lat, lng: n.lng });
        pts.push({
          id: `ngo-${n.id}`,
          label: n.organizationName,
          kind: 'NGO',
          lat: n.lat,
          lng: n.lng,
          detail: `${n.organizationType} · ${n.city}${n.verified ? ' · Verified' : ''}`,
          color: '#10b981',
        });
      }
    });

    donations.forEach((d, idx) => {
      if (typeof d.lat === 'number' && typeof d.lng === 'number') {
        const linkedNgo = d.acceptedNgoId ? ngoCoords.get(d.acceptedNgoId) : undefined;
        const fallbackNgo = ngos[idx % Math.max(1, ngos.length)];
        const target =
          linkedNgo ||
          (fallbackNgo && typeof fallbackNgo.lat === 'number' && typeof fallbackNgo.lng === 'number'
            ? { lat: fallbackNgo.lat, lng: fallbackNgo.lng }
            : undefined);

        pts.push({
          id: `don-${d.id}`,
          label: d.foodName,
          kind: 'Donation',
          lat: d.lat,
          lng: d.lng,
          detail: `${d.quantityKg} kg · ${d.status} · ${d.pickupAddress}`,
          color: '#22d3ee',
          activePickup: ['PICKUP_ASSIGNED', 'PICKED_UP', 'AVAILABLE', 'REQUESTED'].includes(
            d.status
          ),
          targetNgoLat: target?.lat,
          targetNgoLng: target?.lng,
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
          color: '#f59e0b',
          activePickup: true,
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
          color: '#34d399',
        });
      }
    });

    return pts;
  }, [donations, ngos, volunteers, recoveryPartners]);

  const visibleNodes = useMemo(
    () => (filterKind === 'ALL' ? nodes : nodes.filter((n) => n.kind === filterKind)),
    [nodes, filterKind]
  );

  // Simple spatial grid clustering when enabled
  const displayItems = useMemo(() => {
    if (!clustered) return visibleNodes.map((n) => ({ node: n, count: 1 }));
    const buckets = new Map<string, EcosystemNode[]>();
    visibleNodes.forEach((n) => {
      const key = `${n.lat.toFixed(2)}:${n.lng.toFixed(2)}`;
      const arr = buckets.get(key) || [];
      arr.push(n);
      buckets.set(key, arr);
    });
    return Array.from(buckets.values()).map((group) => ({
      node: group[0],
      count: group.length,
    }));
  }, [visibleNodes, clustered]);

  useEffect(() => {
    if (!containerRef.current) return;

    if (!mapRef.current) {
      const initialCenter: [number, number] =
        typeof userLat === 'number' && typeof userLng === 'number'
          ? [userLat, userLng]
          : [PUNE_HUB_COORDS.lat, PUNE_HUB_COORDS.lng];

      const map = L.map(containerRef.current, {
        scrollWheelZoom: false,
      }).setView(initialCenter, 12);

      L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; OpenStreetMap &copy; CARTO',
        maxZoom: 19,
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

    // Draw animated route arcs between donations & matched NGOs
    visibleNodes.forEach((pt) => {
      if (
        pt.kind === 'Donation' &&
        typeof pt.targetNgoLat === 'number' &&
        typeof pt.targetNgoLng === 'number'
      ) {
        const midLat = (pt.lat + pt.targetNgoLat) / 2 + 0.006;
        const midLng = (pt.lng + pt.targetNgoLng) / 2;
        const routeLine = L.polyline(
          [
            [pt.lat, pt.lng],
            [midLat, midLng],
            [pt.targetNgoLat, pt.targetNgoLng],
          ],
          {
            color: '#10b981',
            weight: 2.2,
            opacity: 0.75,
            className: 'fb-network-arc',
          }
        ).addTo(map);
        routeLine.bindTooltip(`Active Rescue Corridor · ${pt.label}`);
      }
    });

    // Plot markers (with pulse ring DivIcon on active pickups / clusters)
    displayItems.forEach(({ node: pt, count }) => {
      if (count > 1) {
        const clusterIcon = L.divIcon({
          className: '',
          html: `<div style="width:32px;height:32px;border-radius:9999px;background:rgba(16,185,129,0.28);border:2px solid #34d399;color:#ffffff;font-family:monospace;font-weight:700;font-size:12px;display:flex;align-items:center;justify-content:center;box-shadow:0 0 18px rgba(16,185,129,0.55);">${count}</div>`,
          iconSize: [32, 32],
          iconAnchor: [16, 16],
        });
        const m = L.marker([pt.lat, pt.lng], { icon: clusterIcon }).addTo(map);
        m.bindPopup(`<strong>${count} Network Nodes Clustered</strong><br/>Click to inspect zone`);
      } else if (pt.activePickup) {
        const pulseIcon = L.divIcon({
          className: '',
          html: `<div class="fb-map-pulse-wrap" style="color:${pt.color};width:18px;height:18px;"><span class="fb-map-pulse-ring"></span><span style="width:11px;height:11px;border-radius:9999px;background:${pt.color};border:2px solid #050b0a;box-shadow:0 0 14px ${pt.color};"></span></div>`,
          iconSize: [18, 18],
          iconAnchor: [9, 9],
        });
        const m = L.marker([pt.lat, pt.lng], { icon: pulseIcon }).addTo(map);
        m.bindPopup(`<strong>${pt.label}</strong><br/>${pt.kind}<br/>${pt.detail}`);
        m.on('click', () => onHoverCircuit('map'));
      } else {
        const marker = L.circleMarker([pt.lat, pt.lng], {
          radius: 7,
          fillColor: pt.color,
          color: '#050b0a',
          weight: 2,
          opacity: 1,
          fillOpacity: 0.95,
        }).addTo(map);
        marker.bindPopup(`<strong>${pt.label}</strong><br/>${pt.kind}<br/>${pt.detail}`);
        marker.on('click', () => onHoverCircuit('map'));
      }
    });

    if (visibleNodes.length > 0) {
      const coords = visibleNodes.map((n) => [n.lat, n.lng] as [number, number]);
      map.fitBounds(L.latLngBounds(coords), { padding: [36, 36], maxZoom: 13 });
    }

    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => window.clearTimeout(timer);
  }, [visibleNodes, displayItems, userLat, userLng, onHoverCircuit]);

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
    <div
      onMouseEnter={() => onHoverCircuit('map')}
      onMouseLeave={() => onHoverCircuit(null)}
      className="rounded-[20px] p-5 bg-[#091915]/88 border border-emerald-400/20 shadow-[inset_0_1px_0_rgba(52,211,153,0.14),0_12px_36px_rgba(0,0,0,0.45)] flex flex-col justify-between gap-3.5 h-full"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
          <MapPin className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{title}</span>
        </h2>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setClustered((c) => !c)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-lg border transition-colors cursor-pointer ${
              clustered
                ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-200'
                : 'bg-[#06120F] border-emerald-400/20 text-emerald-100/70 hover:text-white'
            }`}
          >
            <Layers className="w-3 h-3" />
            {clustered ? 'Clustered' : 'Cluster'}
          </button>

          <button
            type="button"
            onClick={onOpenFullMap}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300 hover:text-emerald-200 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Full screen</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Interactive Layer Filter Chips */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            { id: 'ALL', label: `All (${counts.ALL})`, dot: '#94a3b8' },
            { id: 'NGO', label: `NGOs (${counts.NGO})`, dot: '#10b981' },
            { id: 'Donation', label: `Donations (${counts.Donation})`, dot: '#22d3ee' },
            { id: 'Volunteer', label: `Volunteers (${counts.Volunteer})`, dot: '#f59e0b' },
            { id: 'Recovery', label: `Recovery (${counts.Recovery})`, dot: '#34d399' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilterKind(tab.id)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              filterKind === tab.id
                ? 'bg-emerald-500/25 border-emerald-400/50 text-white font-semibold'
                : 'bg-[#06120F] border-emerald-400/15 text-emerald-100/70 hover:text-white'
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

      {/* Dark Map Viewport */}
      <div className="relative rounded-2xl overflow-hidden border border-emerald-400/20 bg-[#050B0A] flex-1 min-h-[380px]">
        {loading && (
          <div className="absolute inset-0 z-30 bg-[#050B0A]/65 flex items-center justify-center text-xs text-emerald-200">
            Syncing live coordinates...
          </div>
        )}
        <div ref={containerRef} className="w-full h-full min-h-[380px] z-10" />

        <div className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5 z-20 flex flex-wrap items-center justify-between gap-2 bg-[#050B0A]/90 border border-emerald-400/20 text-emerald-100 rounded-xl px-3 py-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#10b981]" />
              NGO Partner
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#22d3ee]" />
              Active Surplus
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#f59e0b]" />
              Live Rider
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#34d399]" />
              Recovery Grid
            </span>
          </div>
          <span className="font-mono text-[10px] text-emerald-300/80">
            Pune · Animated Dispatch Corridors
          </span>
        </div>
      </div>
    </div>
  );
}
