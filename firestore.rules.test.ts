// Phase 0 Security Rules Verification Reference (Dirty Dozen Adversarial Suite)
// Verifies that identity spoofing, privilege escalation, PII scraping, shadow fields,
// timestamp forgery, and terminal state re-opening are blocked by firestore.rules.

export interface DirtyDozenCheck {
  id: number;
  name: string;
  targetPath: string;
  operation: 'get' | 'list' | 'create' | 'update';
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CHECKS: DirtyDozenCheck[] = [
  { id: 1, name: 'Self-Admin Registration', targetPath: 'users/attacker', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Unverified Email Spoof', targetPath: 'users/spoof', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Shadow Field Injection', targetPath: 'household_inventory/item1', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Cross-User Inventory Hijack', targetPath: 'household_inventory/item1', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'PII Blanket Scrape', targetPath: 'users/victim', operation: 'get', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Unfiltered Listing Scrape', targetPath: 'household_inventory', operation: 'list', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Client Timestamp Forgery', targetPath: 'donation_listings/d1', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Role Escalation Update', targetPath: 'users/u1', operation: 'update', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Terminal State Re-Open', targetPath: 'donation_listings/d1', operation: 'update', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'ID Poisoning', targetPath: 'donation_listings/invalid!@#', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Value Poisoning', targetPath: 'donation_listings/d1', operation: 'update', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Unauthorized Partner Verification', targetPath: 'ngo_profiles/ngo1', operation: 'update', expected: 'PERMISSION_DENIED' },
  { id: 13, name: 'Duplicate QR Collection Replay', targetPath: 'donation_verifications/d1', operation: 'update', expected: 'PERMISSION_DENIED' },
  { id: 14, name: 'Premature Certificate Issuance', targetPath: 'donation_certificates/cert1', operation: 'create', expected: 'PERMISSION_DENIED' },
];
