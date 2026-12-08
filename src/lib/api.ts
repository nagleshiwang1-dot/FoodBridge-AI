import { auth } from '../firebase';

async function postAi<T>(endpoint: string, payload: Record<string, unknown>): Promise<T> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to access FoodBridge AI intelligence features.');
  }
  const token = await user.getIdToken();
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  let data: any = {};
  try {
    data = await res.json();
  } catch {
    data = {};
  }
  if (!res.ok) {
    throw new Error(data?.error || `Request failed with status ${res.status}`);
  }
  return data as T;
}

export interface FoodScanResult {
  identifiedFood: string;
  category: string;
  confidenceNote: string;
  needsManualCorrection: boolean;
  estimatedQuantity: string;
  estimatedFreshness?: string;
  visibleAppearanceNotes: string;
  suggestedWasteCategory: string;
  safetyLimitationNotice: string;
  suggestedDisposalOrDonationOptions?: string[];
  recommendedNextSteps: string[];
}

export interface ConversionRouteOption {
  routeCode: string;
  label: string;
  suitability: string;
  reason: string;
}

export interface ConversionEngineResult {
  foodIdentification: string;
  category: string;
  approximateQuantity: string;
  conditionAssessmentLimitations: string;
  possibleRoutes: ConversionRouteOption[];
  recommendedRoute:
    | 'ROUTE_A_EDIBLE_SURPLUS'
    | 'ROUTE_B_FRESH_PROCESSING'
    | 'ROUTE_C_ORGANIC_RECOVERY'
    | 'ROUTE_D_UNSUITABLE_HOLD';
  explanation: string;
  safetyWarning: string;
  suitablePartnerOptions: string[];
  confirmationStatus:
    | 'CONFIRMED_FOR_ROUTING'
    | 'HOLD_FOR_SAFETY_REVIEW'
    | 'UNSUITABLE_FOR_CONSUMPTION';
}

export interface RecipeSuggestion {
  name: string;
  cookingTime: string;
  servings: number;
  availableIngredients: string[];
  missingIngredients: string[];
  instructions: string[];
}

export interface GroceryPlanResult {
  duplicateWarnings: string[];
  useSoonIngredients: string[];
  recommendedShoppingList: { item: string; suggestedQty: string; reason: string }[];
  planningAdvice: string;
}

export interface NgoMatchResult {
  note: string;
  recommendations: {
    ngoId: string;
    organizationName: string;
    fitSummary: string;
    explanation: string;
    distanceKm: number | null;
  }[];
}

export interface WastePredictionResult {
  hasEnoughHistory: boolean;
  actualDataSummary: string;
  aiPredictions: {
    pattern: string;
    basisInRecords: string;
    recommendedAction: string;
  }[];
  recommendations: string[];
}

export const aiApi = {
  scanFood: (imageBase64: string, mimeType: string, userNotes: string) =>
    postAi<FoodScanResult>('/api/ai/scan-food', { imageBase64, mimeType, userNotes }),

  runConversionEngine: (payload: Record<string, unknown>) =>
    postAi<ConversionEngineResult>('/api/ai/conversion-engine', payload),

  suggestRecipes: (inventoryItems: unknown[], leftovers: unknown[]) =>
    postAi<{ notice: string; recipes: RecipeSuggestion[] }>('/api/ai/recipes', {
      inventoryItems,
      leftovers,
    }),

  planGroceries: (inventoryItems: unknown[], wasteRecords: unknown[]) =>
    postAi<GroceryPlanResult>('/api/ai/grocery-plan', { inventoryItems, wasteRecords }),

  matchNgos: (listing: unknown, ngos: unknown[]) =>
    postAi<NgoMatchResult>('/api/ai/match-ngo', { listing, ngos }),

  predictWaste: (wasteRecords: unknown[], inventoryItems: unknown[], userRole: string) =>
    postAi<WastePredictionResult>('/api/ai/waste-predictions', {
      wasteRecords,
      inventoryItems,
      userRole,
    }),

  chatAssistant: (
    messages: { role: 'user' | 'assistant'; content: string }[],
    userRole: string,
    contextSummary: string
  ) =>
    postAi<{ reply: string }>('/api/ai/assistant', { messages, userRole, contextSummary }),
};
