import { NgoProfile } from '../types';

export type NgoConnectionStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED';

export interface ManualNgoLead {
  id: string;
  organizationName: string;
  organizationType: 'NGO' | 'Food Bank' | 'Community Kitchen';
  city: string;
  address: string;
  publicWebsite?: string;
  publicPhone?: string;
  publicEmail?: string;
  lat?: number;
  lng?: number;
  notes?: string;
  createdAt: string;
  addedByUid: string;
}

export interface NgoOutreachConnectionRequest {
  id: string;
  ngoId: string;
  organizationName: string;
  organizationType: 'NGO' | 'Food Bank' | 'Community Kitchen';
  city: string;
  address: string;
  publicWebsite?: string;
  publicPhone?: string;
  publicEmail?: string;
  sourceKind: 'VERIFIED_NGO' | 'PUBLIC_DIRECTORY_LEAD' | 'MANUAL_ADMIN_LEAD';
  status: NgoConnectionStatus;
  requestedByUid: string;
  requestedByName: string;
  requestedAt: string;
  updatedAt: string;
  notes?: string;
  lastActionActor: 'ADMIN_RECORDED' | 'DONOR_OUTREACH';
}

const LEADS_KEY = 'foodbridge_manual_ngo_leads_v1';
const CONNECTIONS_KEY = 'foodbridge_ngo_connection_requests_v1';
export const NGO_NETWORK_SYNC_EVENT = 'foodbridge-ngo-network-updated';

function emitSync(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(NGO_NETWORK_SYNC_EVENT));
  }
}

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    emitSync();
  } catch {
    // ignore storage quota errors gracefully
  }
}

export function getManualNgoLeads(): ManualNgoLead[] {
  const rows = readJson<ManualNgoLead[]>(LEADS_KEY, []);
  return Array.isArray(rows) ? rows : [];
}

export function addManualNgoLead(
  lead: Omit<ManualNgoLead, 'id' | 'createdAt'>
): ManualNgoLead {
  const existing = getManualNgoLeads();
  const created: ManualNgoLead = {
    ...lead,
    id: `manual-lead-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
  };
  writeJson(LEADS_KEY, [created, ...existing]);
  return created;
}

export function removeManualNgoLead(id: string): void {
  const next = getManualNgoLeads().filter((l) => l.id !== id);
  writeJson(LEADS_KEY, next);
}

export function getNgoOutreachRequests(): NgoOutreachConnectionRequest[] {
  const rows = readJson<NgoOutreachConnectionRequest[]>(CONNECTIONS_KEY, []);
  return Array.isArray(rows) ? rows : [];
}

export function getOutreachRequestForNgo(
  ngoId: string
): NgoOutreachConnectionRequest | undefined {
  return getNgoOutreachRequests().find((r) => r.ngoId === ngoId);
}

export function createNgoOutreachRequest(input: {
  ngo: NgoProfile & {
    isPublicListing?: boolean;
    isDemoSample?: boolean;
    isManualLead?: boolean;
    publicWebsite?: string;
  };
  requestedByUid: string;
  requestedByName: string;
  isAdmin: boolean;
  notes?: string;
}): NgoOutreachConnectionRequest {
  const current = getNgoOutreachRequests();
  const existingIdx = current.findIndex((r) => r.ngoId === input.ngo.id);
  const now = new Date().toISOString();
  const sourceKind: NgoOutreachConnectionRequest['sourceKind'] = input.ngo.isManualLead
    ? 'MANUAL_ADMIN_LEAD'
    : input.ngo.isPublicListing || input.ngo.isDemoSample
      ? 'PUBLIC_DIRECTORY_LEAD'
      : 'VERIFIED_NGO';

  const record: NgoOutreachConnectionRequest = {
    id:
      existingIdx >= 0
        ? current[existingIdx].id
        : `ngo-conn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    ngoId: input.ngo.id,
    organizationName: input.ngo.organizationName,
    organizationType: input.ngo.organizationType,
    city: input.ngo.city,
    address: input.ngo.address,
    publicWebsite: input.ngo.publicWebsite,
    publicPhone: input.ngo.publicPhone,
    publicEmail: input.ngo.publicEmail,
    sourceKind,
    status: 'PENDING',
    requestedByUid: input.requestedByUid,
    requestedByName: input.requestedByName,
    requestedAt: existingIdx >= 0 ? current[existingIdx].requestedAt : now,
    updatedAt: now,
    notes: input.notes?.trim() || undefined,
    lastActionActor: input.isAdmin ? 'ADMIN_RECORDED' : 'DONOR_OUTREACH',
  };

  const next =
    existingIdx >= 0
      ? current.map((item, idx) => (idx === existingIdx ? record : item))
      : [record, ...current];
  writeJson(CONNECTIONS_KEY, next);
  return record;
}

export function updateNgoOutreachRequestStatus(
  id: string,
  status: NgoConnectionStatus,
  notes?: string
): void {
  const current = getNgoOutreachRequests();
  const now = new Date().toISOString();
  const next = current.map((item) =>
    item.id === id
      ? {
          ...item,
          status,
          updatedAt: now,
          notes: notes !== undefined ? notes : item.notes,
          lastActionActor: 'ADMIN_RECORDED' as const,
        }
      : item
  );
  writeJson(CONNECTIONS_KEY, next);
}
