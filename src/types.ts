export type UserRole =
  | 'household'
  | 'restaurant'
  | 'supermarket'
  | 'ngo'
  | 'volunteer'
  | 'recovery_partner'
  | 'admin';

export const ROLE_LABELS: Record<UserRole, string> = {
  household: 'Household / Individual',
  restaurant: 'Restaurant / Hotel / Canteen',
  supermarket: 'Supermarket / Grocery / Produce Shop',
  ngo: 'NGO / Food Bank / Community Kitchen',
  volunteer: 'Volunteer / Delivery Partner',
  recovery_partner: 'Composting / Biogas / Processing Partner',
  admin: 'Platform Admin',
};

export const FOOD_CATEGORIES = [
  'Fresh Fruits',
  'Fresh Vegetables',
  'Cooked Meals',
  'Bakery & Bread',
  'Dairy & Eggs',
  'Grains & Dry Staples',
  'Packaged Pantry',
  'Beverages',
  'Meat & Seafood',
  'Other',
];

export const WASTE_CATEGORIES = [
  'Fruit waste',
  'Vegetable waste',
  'Food scraps',
  'Spoiled food',
  'Cooked food waste',
  'Bread waste',
  'Dairy waste',
  'Meat and fish waste',
  'Used cooking oil',
  'Recyclable packaging',
  'Non-recyclable waste',
];

export const STORAGE_LOCATIONS = [
  'Refrigerator',
  'Freezer',
  'Dry Pantry',
  'Countertop',
  'Cold Room',
];

export const FIELD_LIMITS = {
  displayName: 120,
  organizationName: 160,
  address: 280,
  city: 100,
  foodName: 140,
  category: 80,
  notes: 500,
  instructions: 500,
  allergens: 200,
  storageConditions: 200,
};

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  role: UserRole;
  organizationName?: string;
  phone?: string;
  address?: string;
  city?: string;
  lat?: number;
  lng?: number;
  isVerified: boolean;
  suspended?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface HouseholdInventoryItem {
  id: string;
  ownerId: string;
  name: string;
  category: string;
  quantity: number;
  unit: string;
  purchaseDate?: string;
  expiryDate?: string;
  storageLocation?: string;
  storageConditions?: string;
  imageUrl?: string;
  notes?: string;
  lowStockThreshold?: number;
  status: 'ACTIVE' | 'CONSUMED' | 'DONATED' | 'DISCARDED';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LeftoverFoodItem {
  id: string;
  ownerId: string;
  name: string;
  quantity: number;
  unit: string;
  preparedAt: string;
  storageMethod: string;
  refrigerationTempC?: number;
  ingredients?: string;
  allergens?: string;
  humanConditionCheck: 'UNCHECKED' | 'CHECKED_OK' | 'UNCERTAIN' | 'SPOILED';
  notes?: string;
  status: 'STORED' | 'REUSED' | 'DONATED' | 'DISCARDED';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WasteRecord {
  id: string;
  ownerId: string;
  actorType: 'household' | 'business';
  foodName: string;
  quantityKg: number;
  category: string;
  reason: string;
  disposalMethod: string;
  estimatedValue?: number;
  recordedDate: string;
  imageUrl?: string;
  createdAt?: unknown;
}

export type DonationStatus =
  | 'AVAILABLE'
  | 'REQUESTED'
  | 'ACCEPTED'
  | 'PICKUP_ASSIGNED'
  | 'PICKED_UP'
  | 'DELIVERED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'EXPIRED';

export interface DonationListing {
  id: string;
  donorId: string;
  donorName: string;
  donorRole: 'household' | 'restaurant' | 'supermarket';
  foodName: string;
  category: string;
  quantity: number;
  unit: string;
  quantityKg: number;
  preparedAt?: string;
  storageConditions: string;
  allergens?: string;
  collectionDeadline: string;
  pickupAddress: string;
  lat?: number;
  lng?: number;
  imageUrl?: string;
  instructions?: string;
  humanSafetyConfirmed: boolean;
  status: DonationStatus;
  acceptedNgoId?: string;
  acceptedNgoName?: string;
  assignedVolunteerId?: string;
  handoverCode?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DonationRequest {
  id: string;
  listingId: string;
  donorId: string;
  ngoId: string;
  ngoName: string;
  message?: string;
  matchReason?: string;
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'CANCELLED';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DeliveryAssignment {
  id: string;
  listingId: string;
  donorId: string;
  ngoId: string;
  volunteerId?: string;
  volunteerName?: string;
  foodName: string;
  quantityKg: number;
  pickupAddress: string;
  deliveryAddress: string;
  handoverCode: string;
  proofNote?: string;
  beneficiariesServed?: number;
  status: 'OPEN' | 'ASSIGNED' | 'PICKED_UP' | 'DELIVERED' | 'CANCELLED';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NgoProfile {
  id: string;
  ownerId: string;
  organizationName: string;
  organizationType: 'NGO' | 'Food Bank' | 'Community Kitchen';
  acceptedCategories?: string[];
  dailyCapacityKg: number;
  city: string;
  address: string;
  lat?: number;
  lng?: number;
  publicPhone?: string;
  publicEmail?: string;
  operatingHours?: string;
  availabilityStatus?: 'AVAILABLE' | 'LIMITED' | 'FULL';
  verified: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FoodBankInventoryItem {
  id: string;
  partnerId: string;
  listingId?: string;
  foodName: string;
  category: string;
  quantityKg: number;
  distributedKg: number;
  beneficiariesServed: number;
  status: 'IN_STOCK' | 'PARTIALLY_DISTRIBUTED' | 'DISTRIBUTED';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VolunteerProfile {
  id: string;
  ownerId: string;
  displayName: string;
  vehicleType: string;
  city: string;
  lat?: number;
  lng?: number;
  available: boolean;
  verified: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RecoveryPartner {
  id: string;
  ownerId: string;
  organizationName: string;
  partnerType: 'Food Processing' | 'Composting' | 'Biogas' | 'Authorized Waste Treatment';
  acceptedWasteTypes?: string[];
  capacityKgPerDay: number;
  city: string;
  address: string;
  lat?: number;
  lng?: number;
  verified: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CollectionRequest {
  id: string;
  generatorId: string;
  generatorName: string;
  partnerId?: string;
  partnerName?: string;
  routeType: 'PROCESSING' | 'COMPOSTING' | 'BIOGAS' | 'AUTHORIZED_TREATMENT';
  wasteCategory: string;
  quantityKg: number;
  acceptedQuantityKg?: number;
  pickupAddress: string;
  lat?: number;
  lng?: number;
  notes?: string;
  status: 'PENDING' | 'ACCEPTED' | 'COLLECTED' | 'PROCESSED' | 'REJECTED' | 'CANCELLED';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProcessingRecord {
  id: string;
  partnerId: string;
  sourceUserId?: string;
  collectionRequestId?: string;
  produceName: string;
  receivedKg: number;
  processedKg: number;
  processingMethod: 'Puree' | 'Pulp' | 'Dehydration' | 'Preserves' | 'Cold Juice';
  hygieneConfirmed: boolean;
  outputSummary?: string;
  createdAt?: unknown;
}

export interface CompostRecord {
  id: string;
  partnerId: string;
  sourceUserId?: string;
  collectionRequestId?: string;
  recoveryType: 'COMPOST' | 'BIOGAS';
  inputKg: number;
  outputAmount: number;
  outputUnit: string;
  recipientDestination?: string;
  notes?: string;
  createdAt?: unknown;
}

export interface NotificationItem {
  id: string;
  recipientId: string;
  title: string;
  message: string;
  category: 'DONATION' | 'DELIVERY' | 'EXPIRY' | 'WASTE_RECOVERY' | 'VERIFICATION' | 'SAFETY_WARNING';
  read: boolean;
  createdAt?: unknown;
}

export interface ImpactRecord {
  id: string;
  actorId: string;
  actorRole: string;
  activityType: 'FOOD_RESCUED' | 'FOOD_PROCESSED' | 'COMPOST_PRODUCED' | 'BIOGAS_RECOVERED';
  category: string;
  quantityKg: number;
  beneficiariesServed?: number;
  outputReported?: number;
  isVerifiedImpact: boolean;
  recordedDate: string;
  createdAt?: unknown;
}

export interface AiRecommendationRecord {
  id: string;
  ownerId: string;
  foodIdentification: string;
  category: string;
  estimatedQuantity?: string;
  recommendedRoute:
    | 'ROUTE_A_EDIBLE_SURPLUS'
    | 'ROUTE_B_FRESH_PROCESSING'
    | 'ROUTE_C_ORGANIC_RECOVERY'
    | 'ROUTE_D_UNSUITABLE_HOLD';
  explanation: string;
  safetyWarning?: string;
  confirmationStatus: 'PENDING_HUMAN_REVIEW' | 'CONFIRMED' | 'REJECTED';
  createdAt?: unknown;
}

export interface Complaint {
  id: string;
  reporterId: string;
  subject: string;
  details: string;
  targetId?: string;
  status: 'OPEN' | 'REVIEWING' | 'RESOLVED';
  createdAt?: unknown;
}

export type QrVerificationStatus =
  | 'PENDING'
  | 'VERIFIED'
  | 'COLLECTED'
  | 'EXPIRED'
  | 'INVALIDATED';

export interface DonationVerificationRecord {
  id: string;
  donationId: string;
  listingId: string;
  donorId: string;
  donorName: string;
  foodName: string;
  category: string;
  quantity: number;
  unit: string;
  quantityKg: number;
  pickupAddress: string;
  collectionDeadline: string;
  qrToken: string;
  qrSignature: string;
  verificationStatus: QrVerificationStatus;
  expiresAt: string;
  donationDate: string;
  assignedNgoId?: string;
  assignedNgoName?: string;
  verifiedByNgoId?: string;
  verifiedByNgoName?: string;
  verifiedAt?: string;
  collectedByNgoId?: string;
  collectedByNgoName?: string;
  collectedAt?: string;
  certificateId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DonationCertificateRecord {
  id: string;
  certificateId: string;
  donationId: string;
  listingId: string;
  donorId: string;
  donorName: string;
  ngoId: string;
  ngoName: string;
  foodName: string;
  category: string;
  quantity: number;
  unit: string;
  quantityKg: number;
  donationDate: string;
  collectedAt: string;
  platformName: string;
  verificationCode: string;
  status: 'ISSUED' | 'REVOKED';
  createdAt?: unknown;
}
