import type {
  DonationListing,
  NgoProfile,
  NotificationItem,
  RecoveryPartner,
  VolunteerProfile,
} from '../types';

/**
 * Conversion constants used to derive meals served and avoided CO2e from rescued food weight:
 * - MEALS_PER_KG: Standard 400 g average cooked/packaged meal serving -> 2.5 meals per kg saved.
 * - CO2_KG_PER_KG_FOOD: Global FAO/UNEP average avoided lifecycle emissions -> 2.5 kg CO2e per kg food saved.
 */
export const MEALS_PER_KG = 2.5;
export const CO2_KG_PER_KG_FOOD = 2.5;

export type DashboardLang = 'en' | 'hi' | 'mr';

export const PUNE_HUB_COORDS = {
  lat: 18.5204,
  lng: 73.8567,
  city: 'Pune, India',
};

export interface UrgentExpiryAlert {
  id: string;
  listingId?: string;
  foodName: string;
  category: string;
  donorName: string;
  quantityKg: number;
  pickupAddress: string;
  lat: number;
  lng: number;
  expiresAtMs: number;
  assignedNgoId?: string;
  assignedNgoName?: string;
  isMock?: boolean;
}

export interface SmartMatchCandidate {
  ngoId: string;
  ngoName: string;
  distanceKm: number;
  capacityKg: number;
  matchScore: number;
  reason: string;
}

export interface LivePickupTelemetry {
  id: string;
  volunteerName: string;
  vehicleType: string;
  donorName: string;
  ngoName: string;
  foodSummary: string;
  etaMinutes: number;
  progressPct: number;
  stepIndex: 0 | 1 | 2 | 3; // 0: Listed, 1: Assigned, 2: Picked Up, 3: Delivered
  currentLat: number;
  currentLng: number;
  isMock?: boolean;
}

export interface LeaderboardEntry {
  id: string;
  name: string;
  organization: string;
  role: 'donor' | 'volunteer';
  scoreKg: number;
  missions: number;
  badge: string;
  isMock?: boolean;
}

export interface TimeSeriesPoint {
  day: string;
  rescuedKg: number;
  recoveredKg: number;
}

export interface CategorySlice {
  name: string;
  valueKg: number;
  color: string;
}

/**
 * Clearly marked fallback/demo dataset for Pune, India.
 * Used only when live Firestore collections do not yet contain sufficient records
 * for a panel, so the control room never collapses to a bare "0".
 */
export const MOCK_PUNE_NGOS: NgoProfile[] = [
  {
    id: 'mock-ngo-robinhood-pune',
    ownerId: 'mock-owner-1',
    organizationName: 'Robin Hood Army — Pune Chapter',
    organizationType: 'NGO',
    acceptedCategories: ['Cooked Meals', 'Fresh Vegetables', 'Bakery & Bread'],
    dailyCapacityKg: 260,
    city: 'Pune',
    address: 'FC Road, Shivajinagar, Pune 411004',
    lat: 18.5236,
    lng: 73.8414,
    publicPhone: '+91 20 2553 4100',
    availabilityStatus: 'AVAILABLE',
    verified: true,
  },
  {
    id: 'mock-ngo-annakshetra-pune',
    ownerId: 'mock-owner-2',
    organizationName: 'Seva Annakshetra Trust Pune',
    organizationType: 'Food Bank',
    acceptedCategories: ['Grains & Dry Staples', 'Fresh Fruits', 'Packaged Pantry', 'Cooked Meals'],
    dailyCapacityKg: 340,
    city: 'Pune',
    address: 'Koregaon Park Lane 5, Pune 411001',
    lat: 18.5362,
    lng: 73.8939,
    publicPhone: '+91 20 2615 8820',
    availabilityStatus: 'AVAILABLE',
    verified: true,
  },
  {
    id: 'mock-ngo-karunya-pune',
    ownerId: 'mock-owner-3',
    organizationName: 'Karunya Community Kitchen',
    organizationType: 'Community Kitchen',
    acceptedCategories: ['Cooked Meals', 'Dairy & Eggs', 'Fresh Vegetables'],
    dailyCapacityKg: 190,
    city: 'Pune',
    address: 'Kothrud Stand, Paud Road, Pune 411038',
    lat: 18.5074,
    lng: 73.8077,
    publicPhone: '+91 20 2546 7711',
    availabilityStatus: 'LIMITED',
    verified: true,
  },
  {
    id: 'mock-ngo-sankalp-pune',
    ownerId: 'mock-owner-4',
    organizationName: 'Sankalp Aahar Foundation',
    organizationType: 'NGO',
    acceptedCategories: ['Bakery & Bread', 'Fresh Fruits', 'Packaged Pantry'],
    dailyCapacityKg: 150,
    city: 'Pune',
    address: 'Viman Nagar Central, Pune 411014',
    lat: 18.5679,
    lng: 73.9143,
    publicPhone: '+91 20 2663 9940',
    availabilityStatus: 'AVAILABLE',
    verified: true,
  },
];

export const MOCK_PUNE_DONATIONS: DonationListing[] = [
  {
    id: 'mock-don-1',
    donorId: 'mock-donor-1',
    donorName: 'Vaishali Heritage Kitchen',
    donorRole: 'restaurant',
    foodName: 'Steamed Rice, Dal Tadka & Millet Rotis',
    category: 'Cooked Meals',
    quantity: 42,
    unit: 'kg',
    quantityKg: 42,
    storageConditions: 'Hot-box insulated steel containers (64°C)',
    collectionDeadline: new Date(Date.now() + 95 * 60 * 1000).toISOString(),
    pickupAddress: 'Fergusson College Road, Pune',
    lat: 18.5214,
    lng: 73.8419,
    humanSafetyConfirmed: true,
    status: 'AVAILABLE',
    acceptedNgoId: 'mock-ngo-robinhood-pune',
    acceptedNgoName: 'Robin Hood Army — Pune Chapter',
  },
  {
    id: 'mock-don-2',
    donorId: 'mock-donor-2',
    donorName: 'Sahyadri Fresh Mart',
    donorRole: 'supermarket',
    foodName: 'Grade-A Tomatoes, Spinach & Bananas',
    category: 'Fresh Vegetables',
    quantity: 68,
    unit: 'kg',
    quantityKg: 68,
    storageConditions: 'Chilled produce crates (8°C)',
    collectionDeadline: new Date(Date.now() + 210 * 60 * 1000).toISOString(),
    pickupAddress: 'Aundh ITI Road, Pune',
    lat: 18.558,
    lng: 73.8075,
    humanSafetyConfirmed: true,
    status: 'PICKUP_ASSIGNED',
    acceptedNgoId: 'mock-ngo-annakshetra-pune',
    acceptedNgoName: 'Seva Annakshetra Trust Pune',
  },
  {
    id: 'mock-don-3',
    donorId: 'mock-donor-3',
    donorName: 'Bakers Craft Baner',
    donorRole: 'restaurant',
    foodName: 'Multigrain Loaves & Whole-Wheat Rolls',
    category: 'Bakery & Bread',
    quantity: 26,
    unit: 'kg',
    quantityKg: 26,
    storageConditions: 'Sealed food-grade crates, ambient',
    collectionDeadline: new Date(Date.now() + 48 * 60 * 1000).toISOString(),
    pickupAddress: 'Baner High Street, Pune',
    lat: 18.559,
    lng: 73.7868,
    humanSafetyConfirmed: true,
    status: 'REQUESTED',
  },
  {
    id: 'mock-don-4',
    donorId: 'mock-donor-4',
    donorName: 'JW Green Canteen Hub',
    donorRole: 'restaurant',
    foodName: 'Vegetable Pulao & Paneer Curry Trays',
    category: 'Cooked Meals',
    quantity: 54,
    unit: 'kg',
    quantityKg: 54,
    storageConditions: 'Blast-chilled sealed GN pans (4°C)',
    collectionDeadline: new Date(Date.now() + 420 * 60 * 1000).toISOString(),
    pickupAddress: 'Senapati Bapat Road, Pune',
    lat: 18.5322,
    lng: 73.8295,
    humanSafetyConfirmed: true,
    status: 'DELIVERED',
    acceptedNgoId: 'mock-ngo-karunya-pune',
    acceptedNgoName: 'Karunya Community Kitchen',
  },
];

export const MOCK_PUNE_VOLUNTEERS: VolunteerProfile[] = [
  {
    id: 'mock-vol-1',
    ownerId: 'mock-vol-o1',
    displayName: 'Aarav Kulkarni',
    vehicleType: 'Insulated E-Van',
    city: 'Pune',
    lat: 18.5305,
    lng: 73.8642,
    available: true,
    verified: true,
  },
  {
    id: 'mock-vol-2',
    ownerId: 'mock-vol-o2',
    displayName: 'Meera Deshmukh',
    vehicleType: 'Cargo E-Scooter',
    city: 'Pune',
    lat: 18.515,
    lng: 73.825,
    available: true,
    verified: true,
  },
];

export const MOCK_PUNE_RECOVERY: RecoveryPartner[] = [
  {
    id: 'mock-rec-1',
    ownerId: 'mock-rec-o1',
    organizationName: 'Pune Bio-Energy & Compost Collective',
    partnerType: 'Biogas',
    acceptedWasteTypes: ['Vegetable waste', 'Cooked food waste'],
    capacityKgPerDay: 950,
    city: 'Pune',
    address: 'Hadapsar Industrial Estate, Pune',
    lat: 18.5018,
    lng: 73.926,
    verified: true,
  },
];

export const MOCK_URGENT_ALERTS: UrgentExpiryAlert[] = [
  {
    id: 'mock-exp-1',
    foodName: 'Multigrain Loaves & Whole-Wheat Rolls',
    category: 'Bakery & Bread',
    donorName: 'Bakers Craft Baner',
    quantityKg: 26,
    pickupAddress: 'Baner High Street, Pune',
    lat: 18.559,
    lng: 73.7868,
    expiresAtMs: Date.now() + 42 * 60 * 1000,
    isMock: true,
  },
  {
    id: 'mock-exp-2',
    foodName: 'Steamed Rice, Dal Tadka & Millet Rotis',
    category: 'Cooked Meals',
    donorName: 'Vaishali Heritage Kitchen',
    quantityKg: 42,
    pickupAddress: 'FC Road, Shivajinagar, Pune',
    lat: 18.5214,
    lng: 73.8419,
    expiresAtMs: Date.now() + 94 * 60 * 1000,
    isMock: true,
  },
  {
    id: 'mock-exp-3',
    foodName: 'Fresh Dairy Curd & Paneer Packs',
    category: 'Dairy & Eggs',
    donorName: 'Kothrud Dairy Co-op',
    quantityKg: 19,
    pickupAddress: 'Paud Road, Kothrud, Pune',
    lat: 18.5089,
    lng: 73.8122,
    expiresAtMs: Date.now() + 148 * 60 * 1000,
    isMock: true,
  },
];

export const MOCK_LIVE_PICKUPS: LivePickupTelemetry[] = [
  {
    id: 'mock-pickup-1',
    volunteerName: 'Aarav Kulkarni',
    vehicleType: 'Insulated E-Van · MH-12-EV-409',
    donorName: 'Sahyadri Fresh Mart (Aundh)',
    ngoName: 'Seva Annakshetra Trust (KP)',
    foodSummary: '68 kg Chilled Fresh Produce',
    etaMinutes: 11,
    progressPct: 68,
    stepIndex: 2,
    currentLat: 18.5441,
    currentLng: 73.8525,
    isMock: true,
  },
  {
    id: 'mock-pickup-2',
    volunteerName: 'Meera Deshmukh',
    vehicleType: 'Cargo E-Scooter · MH-12-EV-812',
    donorName: 'Vaishali Heritage Kitchen',
    ngoName: 'Robin Hood Army — Pune',
    foodSummary: '42 kg Hot Insulated Meals',
    etaMinutes: 6,
    progressPct: 42,
    stepIndex: 1,
    currentLat: 18.5228,
    currentLng: 73.8417,
    isMock: true,
  },
];

export const MOCK_LEADERBOARD: LeaderboardEntry[] = [
  {
    id: 'lb-1',
    name: 'Sahyadri Fresh Mart',
    organization: 'Aundh Produce Hub',
    role: 'donor',
    scoreKg: 482,
    missions: 29,
    badge: 'Zero-Waste Pioneer',
    isMock: true,
  },
  {
    id: 'lb-2',
    name: 'Vaishali Heritage Kitchen',
    organization: 'FC Road Kitchen',
    role: 'donor',
    scoreKg: 356,
    missions: 24,
    badge: 'Surplus Champion',
    isMock: true,
  },
  {
    id: 'lb-3',
    name: 'Aarav Kulkarni',
    organization: 'Pune Rapid Dispatch',
    role: 'volunteer',
    scoreKg: 410,
    missions: 34,
    badge: 'Cold-Chain Ace',
    isMock: true,
  },
  {
    id: 'lb-4',
    name: 'Meera Deshmukh',
    organization: 'Deccan Green Fleet',
    role: 'volunteer',
    scoreKg: 295,
    missions: 26,
    badge: 'Rapid Responder',
    isMock: true,
  },
];

export const MOCK_WEEKLY_SERIES: TimeSeriesPoint[] = [
  { day: 'Mon', rescuedKg: 142, recoveredKg: 48 },
  { day: 'Tue', rescuedKg: 186, recoveredKg: 62 },
  { day: 'Wed', rescuedKg: 164, recoveredKg: 54 },
  { day: 'Thu', rescuedKg: 218, recoveredKg: 71 },
  { day: 'Fri', rescuedKg: 254, recoveredKg: 84 },
  { day: 'Sat', rescuedKg: 312, recoveredKg: 96 },
  { day: 'Sun', rescuedKg: 288, recoveredKg: 88 },
];

export const MOCK_CATEGORY_SLICES: CategorySlice[] = [
  { name: 'Cooked Meals', valueKg: 420, color: '#10b981' },
  { name: 'Fresh Produce', valueKg: 340, color: '#34d399' },
  { name: 'Bakery & Bread', valueKg: 185, color: '#06b6d4' },
  { name: 'Grains & Dairy', valueKg: 155, color: '#f59e0b' },
];

export const MOCK_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'mock-notif-1',
    recipientId: 'demo',
    title: 'Urgent Bakery Window (Baner)',
    message: '26 kg Multigrain Loaves ready for immediate NGO assignment within 45 min.',
    category: 'EXPIRY',
    read: false,
  },
  {
    id: 'mock-notif-2',
    recipientId: 'demo',
    title: 'Active Cold-Chain Dispatch',
    message: 'Aarav Kulkarni is 11 min from Seva Annakshetra Trust with 68 kg fresh produce.',
    category: 'DELIVERY',
    read: false,
  },
  {
    id: 'mock-notif-3',
    recipientId: 'demo',
    title: 'QR Handover Verified',
    message: 'JW Green Canteen Hub batch (54 kg) confirmed delivered at Karunya Kitchen.',
    category: 'VERIFICATION',
    read: true,
  },
];

export const DASHBOARD_I18N: Record<
  DashboardLang,
  {
    searchPlaceholder: string;
    systemOnline: string;
    refreshed: string;
    exportCsv: string;
    heroTag: string;
    heroHeadline: string;
    heroSub: string;
    foodSaved: string;
    mealsServed: string;
    co2Avoided: string;
    kpiFoodSaved: string;
    kpiMeals: string;
    kpiPickups: string;
    kpiNgos: string;
    mapTitle: string;
    expiryTitle: string;
    assignNgo: string;
    chartsDonationsTitle: string;
    chartsCategoryTitle: string;
    chartsRecoveryTitle: string;
    timelineTitle: string;
    pendingRequestsTitle: string;
    inviteFirstNgo: string;
    livePickupTitle: string;
    leaderboardTitle: string;
    downloadCert: string;
    recentDonationsTitle: string;
    actionPhotoTitle: string;
    quickActionsLabel: string;
    activeHub: string;
  }
> = {
  en: {
    searchPlaceholder: 'Search modules, Pune NGOs, or commands...',
    systemOnline: 'System online',
    refreshed: 'Refreshed',
    exportCsv: 'Export CSV',
    heroTag: 'Pune Food-Rescue Command Network',
    heroHeadline: 'Living Rescue Telemetry',
    heroSub: 'Real-time surplus routing, AI expiry protection, and verified NGO handovers across Pune.',
    foodSaved: 'kg food saved',
    mealsServed: 'meals served',
    co2Avoided: 'kg CO2 avoided',
    kpiFoodSaved: 'Food Saved',
    kpiMeals: 'Meals Supported',
    kpiPickups: 'Active Pickups',
    kpiNgos: 'Connected NGOs',
    mapTitle: 'Pune Living Ecosystem Map',
    expiryTitle: 'Urgent Expiry Alerts & AI NGO Match',
    assignNgo: 'Assign NGO',
    chartsDonationsTitle: 'Donations Over Time',
    chartsCategoryTitle: 'Food Category Split',
    chartsRecoveryTitle: 'Recovery by Pathway',
    timelineTitle: 'Activity Timeline',
    pendingRequestsTitle: 'Pending NGO Requests',
    inviteFirstNgo: 'Invite your first NGO',
    livePickupTitle: 'Live Pickup Tracking',
    leaderboardTitle: 'Top Donors & Volunteers',
    downloadCert: 'Download Certificate',
    recentDonationsTitle: 'Recent Donations',
    actionPhotoTitle: 'Food Donation in Action',
    quickActionsLabel: 'Quick actions',
    activeHub: 'Active Hub',
  },
  hi: {
    searchPlaceholder: 'मॉड्यूल, पुणे एनजीओ या कमांड खोजें...',
    systemOnline: 'सिस्टम ऑनलाइन',
    refreshed: 'अपडेट समय',
    exportCsv: 'CSV निर्यात',
    heroTag: 'पुणे फूड-रेस्क्यू कमांड नेटवर्क',
    heroHeadline: 'लाइव रेस्क्यू टेलीमेट्री',
    heroSub: 'पुणे में रीयल-टाइम अधिशेष भोजन रूटिंग, AI एक्सपायरी अलर्ट और सत्यापित एनजीओ वितरण।',
    foodSaved: 'किग्रा भोजन बचाया',
    mealsServed: 'भोजन परोसे गए',
    co2Avoided: 'किग्रा CO2 रोका गया',
    kpiFoodSaved: 'बचाया गया भोजन',
    kpiMeals: 'भोजन सहायता',
    kpiPickups: 'सक्रिय पिकअप',
    kpiNgos: 'जुड़े एनजीओ',
    mapTitle: 'पुणे इकोसिस्टम लाइव मैप',
    expiryTitle: 'तत्काल एक्सपायरी अलर्ट और AI मैच',
    assignNgo: 'एनजीओ चुनें',
    chartsDonationsTitle: 'समय के साथ दान',
    chartsCategoryTitle: 'भोजन श्रेणी विभाजन',
    chartsRecoveryTitle: 'रिकवरी मार्ग',
    timelineTitle: 'गतिविधि टाइमलाइन',
    pendingRequestsTitle: 'लंबित एनजीओ अनुरोध',
    inviteFirstNgo: 'पहला एनजीओ आमंत्रित करें',
    livePickupTitle: 'लाइव पिकअप ट्रैकिंग',
    leaderboardTitle: 'शीर्ष दाता और स्वयंसेवक',
    downloadCert: 'प्रमाणपत्र डाउनलोड करें',
    recentDonationsTitle: 'हाल के दान',
    actionPhotoTitle: 'भोजन दान कार्य में',
    quickActionsLabel: 'त्वरित कार्य',
    activeHub: 'सक्रिय हब',
  },
  mr: {
    searchPlaceholder: 'मॉड्यूल, पुणे एनजीओ किंवा कमांड शोधा...',
    systemOnline: 'सिस्टम ऑनलाइन',
    refreshed: 'अद्ययावत वेळ',
    exportCsv: 'CSV डाउनलोड',
    heroTag: 'पुणे अन्न-बचाव कमांड नेटवर्क',
    heroHeadline: 'लाईव्ह रेस्क्यू टेलीमेट्री',
    heroSub: 'पुणे शहरातील रिअल-टाइम अतिरिक्त अन्न वितरण, AI एक्सपायरी इशारे आणि प्रमाणित एनजीओ समन्वय.',
    foodSaved: 'किलो अन्न वाचवले',
    mealsServed: 'जेवण दिले',
    co2Avoided: 'किलो CO2 टळला',
    kpiFoodSaved: 'वाचवलेले अन्न',
    kpiMeals: 'जेवण मदत',
    kpiPickups: 'सक्रिय पिकअप',
    kpiNgos: 'जोडलेल्या एनजीओ',
    mapTitle: 'पुणे इकोसिस्टम लाईव्ह नकाशा',
    expiryTitle: 'तातडीचे एक्सपायरी अलर्ट व AI मॅच',
    assignNgo: 'एनजीओ जोडा',
    chartsDonationsTitle: 'वेळेनुसार दान प्रवाह',
    chartsCategoryTitle: 'अन्न वर्गवारी',
    chartsRecoveryTitle: 'पुनर्वापर मार्ग',
    timelineTitle: 'क्रियाकलाप टाइमलाइन',
    pendingRequestsTitle: 'प्रलंबित एनजीओ विनंत्या',
    inviteFirstNgo: 'पहिली एनजीओ आमंत्रित करा',
    livePickupTitle: 'लाईव्ह पिकअप ट्रॅकिंग',
    leaderboardTitle: 'शीर्ष दाते आणि स्वयंसेवक',
    downloadCert: 'प्रमाणपत्र डाउनलोड करा',
    recentDonationsTitle: 'अलीकडील देणग्या',
    actionPhotoTitle: 'अन्नदान प्रत्यक्ष कृती',
    quickActionsLabel: 'त्वरित कृती',
    activeHub: 'सक्रिय केंद्र',
  },
};
