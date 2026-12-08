# Security Specification — FoodBridge AI

## 1. Data Invariants
1. **Identity Integrity**: Every user-owned document (`household_inventory`, `leftover_food`, `waste_records`, `ai_recommendations`) must carry `ownerId == request.auth.uid` on creation and preserve `ownerId` immutably on update.
2. **No Self-Privilege Escalation**: A user creating `/users/{userId}` can only choose among the six community/partner roles (`household`, `restaurant`, `supermarket`, `ngo`, `volunteer`, `recovery_partner`) and must set `isVerified: false`. Role promotion to `admin` and `isVerified: true` are exclusively admin actions.
3. **Email Verification Gate**: All standard write mutations require `request.auth.token.email_verified == true`.
4. **PII Isolation**: `/users/{userId}` documents (which contain `email`, `phone`, `address`) are readable ONLY by the account owner or an authenticated admin. Public partner directories (`ngo_profiles`, `recovery_partners`, `volunteers`) omit personal phone/email/beneficiary PII.
5. **Temporal Integrity**: All `createdAt` and `updatedAt` timestamps on Firestore writes are verified against `request.time`.
6. **Donation Lifecycle Integrity**: Donations cannot transition directly out of terminal states (`DELIVERED`, `CANCELLED`, `EXPIRED`, `REJECTED`) by non-admins.
7. **Server-Side AI Keys**: `GEMINI_API_KEY` is used exclusively on the Express backend (`/api/*`) and never shipped in frontend bundles.

## 2. The "Dirty Dozen" Payloads (Adversarial Checks)
1. **Self-Admin Registration**: `users/attacker` create with `{ role: "admin", isVerified: true }` -> MUST return `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: `users/spoof` write where `request.auth.token.email == "alkingsff29@gmail.com"` and `email_verified == false` -> MUST return `PERMISSION_DENIED`.
3. **Shadow Field Injection on Inventory**: `household_inventory/item1` create with extra ghost field `{ isApproved: true }` -> MUST return `PERMISSION_DENIED`.
4. **Cross-User Inventory Hijack**: `household_inventory/item1` create with `ownerId: "victim_uid"` -> MUST return `PERMISSION_DENIED`.
5. **PII Blanket Scrape**: `get /users/victim_uid` or `list /users` as non-admin -> MUST return `PERMISSION_DENIED`.
6. **Unfiltered Listing Scrape**: `list /household_inventory` without `where('ownerId', '==', uid)` -> MUST return `PERMISSION_DENIED`.
7. **Client Timestamp Forgery**: `donation_listings/d1` create with client-forged `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` -> MUST return `PERMISSION_DENIED`.
8. **Role Escalation Update**: `users/u1` update attempting to change `role` or `isVerified` as owner -> MUST return `PERMISSION_DENIED`.
9. **Terminal State Re-Open**: `donation_listings/d1` update changing `status` from `DELIVERED` back to `AVAILABLE` as non-admin -> MUST return `PERMISSION_DENIED`.
10. **ID Poisoning**: `donation_listings/<200-char-invalid-id!@#>` create -> MUST return `PERMISSION_DENIED`.
11. **Value Poisoning**: `donation_listings/d1` update setting `quantityKg: "not-a-number"` -> MUST return `PERMISSION_DENIED`.
12. **Unauthorized Partner Verification**: `ngo_profiles/ngo1` update setting `verified: true` by the NGO owner -> MUST return `PERMISSION_DENIED`.
13. **Duplicate Collection & Premature Certificate Prevention**: `donation_verifications/{id}` locks terminal state `COLLECTED` against re-collection, and `donation_certificates/{certId}` requires atomic `getAfter` verification that `verificationStatus == 'COLLECTED'` by the verifying NGO (`role == 'ngo'`), blocking certificates for pending, rejected, or unverified donations.

