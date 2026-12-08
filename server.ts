import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const MODEL_NAME = 'gemini-4-hydrogen';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function safeJsonParse(raw: string | undefined, fallback: Record<string, unknown> = {}) {
  const text = (raw ?? '').trim();
  if (!text) return fallback;
  try {
    return JSON.parse(text);
  } catch {
    const cleaned = text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    return JSON.parse(cleaned || '{}');
  }
}

function handleGeminiError(err: unknown, res: Response, fallbackMessage: string) {
  const message = err instanceof Error ? err.message : String(err || fallbackMessage);
  const statusMatch =
    (typeof (err as any)?.status === 'number' ? (err as any).status : null) ||
    (typeof (err as any)?.code === 'number' ? (err as any).code : null);
  const upper = message.toUpperCase();

  if (
    statusMatch === 400 && upper.includes('API_KEY') ||
    upper.includes('API_KEY_INVALID') ||
    upper.includes('API KEY NOT VALID')
  ) {
    res.status(400).json({
      error:
        'Invalid Gemini API key. Please check your GEMINI_API_KEY in AI Studio Settings > Secrets.',
    });
    return;
  }
  if (statusMatch === 403 || upper.includes('PERMISSION_DENIED')) {
    res.status(403).json({
      error:
        'Gemini API permission denied. Please verify your GEMINI_API_KEY in AI Studio Settings > Secrets.',
    });
    return;
  }
  if (statusMatch === 429 || upper.includes('RESOURCE_EXHAUSTED') || upper.includes('QUOTA')) {
    res.status(429).json({
      error:
        'Gemini API quota limit reached. Please try again shortly or check billing/quota in Settings > Secrets.',
    });
    return;
  }
  if (statusMatch === 404 || upper.includes('NOT_FOUND')) {
    res.status(404).json({
      error: 'The configured Gemini model could not be found. Please contact platform support.',
    });
    return;
  }
  if (
    upper.includes('FETCH FAILED') ||
    upper.includes('ECONNREFUSED') ||
    upper.includes('ETIMEDOUT') ||
    upper.includes('NETWORK')
  ) {
    res.status(503).json({
      error: 'Unable to reach Gemini AI services right now. Please check your connection and retry.',
    });
    return;
  }

  res.status(500).json({ error: message || fallbackMessage });
}

function getFirebaseProjectId(): string | null {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const raw = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
      return typeof raw.projectId === 'string' ? raw.projectId : null;
    }
  } catch {
    // ignore
  }
  return null;
}

function requireFirebaseAuthHeader(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in to use AI features.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 3) {
    res.status(401).json({ error: 'Invalid authentication token format.' });
    return;
  }
  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf-8'));
    const projectId = getFirebaseProjectId();
    if (projectId && payload.aud && payload.aud !== projectId) {
      res.status(401).json({ error: 'Authentication token project mismatch.' });
      return;
    }
    if (typeof payload.exp === 'number' && payload.exp * 1000 < Date.now() - 60_000) {
      res.status(401).json({ error: 'Session token expired. Please refresh your session.' });
      return;
    }
    next();
  } catch {
    res.status(401).json({ error: 'Malformed authentication token.' });
  }
}

function getFirebaseConfigMeta(): { projectId: string; databaseId: string } | null {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const raw = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
      if (typeof raw.projectId === 'string') {
        return {
          projectId: raw.projectId,
          databaseId:
            typeof raw.firestoreDatabaseId === 'string' && raw.firestoreDatabaseId
              ? raw.firestoreDatabaseId
              : '(default)',
        };
      }
    }
  } catch {
    // ignore
  }
  return null;
}

const EPHEMERAL_QR_FALLBACK_KEY = crypto.randomBytes(32).toString('hex');

function getQrSigningSecret(): string {
  const envSecret = process.env.QR_SIGNING_SECRET?.trim();
  if (envSecret) return envSecret;
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const fbMeta = getFirebaseConfigMeta();
  if (geminiKey && geminiKey !== 'MY_GEMINI_API_KEY') {
    return crypto
      .createHmac('sha256', geminiKey)
      .update(`foodbridge-qr:${fbMeta?.projectId || 'local'}:${fbMeta?.databaseId || 'default'}`)
      .digest('hex');
  }
  return EPHEMERAL_QR_FALLBACK_KEY;
}

function computeHmacHex(payload: string): string {
  return crypto.createHmac('sha256', getQrSigningSecret()).update(payload).digest('hex');
}

function safeEqualHex(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length || a.length === 0) {
    return false;
  }
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'utf-8'), Buffer.from(b, 'utf-8'));
  } catch {
    return false;
  }
}

function isSafeDocId(id: unknown): id is string {
  return typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id);
}

function extractAuthTokenAndClaims(req: Request): {
  idToken: string;
  uid: string;
  emailVerified: boolean;
  email?: string;
} | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  const parts = idToken.split('.');
  if (parts.length !== 3) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf-8'));
    const uid = String(payload.user_id || payload.sub || '').trim();
    if (!isSafeDocId(uid)) return null;
    return {
      idToken,
      uid,
      emailVerified: Boolean(payload.email_verified),
      email: typeof payload.email === 'string' ? payload.email : undefined,
    };
  } catch {
    return null;
  }
}

function toFirestoreValue(val: unknown): Record<string, unknown> {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'string') return { stringValue: val };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map((item) => toFirestoreValue(item)) } };
  }
  if (typeof val === 'object') {
    const fields: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) fields[k] = toFirestoreValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function fromFirestoreValue(v: any): unknown {
  if (!v || typeof v !== 'object') return null;
  if ('stringValue' in v) return v.stringValue;
  if ('booleanValue' in v) return Boolean(v.booleanValue);
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('timestampValue' in v) return v.timestampValue;
  if ('nullValue' in v) return null;
  if ('arrayValue' in v) {
    const arr = Array.isArray(v.arrayValue?.values) ? v.arrayValue.values : [];
    return arr.map((item: any) => fromFirestoreValue(item));
  }
  if ('mapValue' in v) {
    return fromFirestoreFields(v.mapValue?.fields || {});
  }
  return null;
}

function fromFirestoreFields(fields: Record<string, any> | undefined): Record<string, any> {
  const out: Record<string, any> = {};
  if (!fields) return out;
  for (const [k, v] of Object.entries(fields)) {
    out[k] = fromFirestoreValue(v);
  }
  return out;
}

async function firestoreGetDoc(
  collectionName: string,
  docId: string,
  idToken: string
): Promise<{ exists: boolean; data?: Record<string, any>; updateTime?: string; error?: string; status?: number }> {
  const meta = getFirebaseConfigMeta();
  if (!meta) return { exists: false, error: 'Firebase configuration missing.', status: 500 };
  if (!isSafeDocId(collectionName) || !isSafeDocId(docId)) {
    return { exists: false, error: 'Invalid document identifier.', status: 400 };
  }
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    meta.projectId
  )}/databases/${encodeURIComponent(meta.databaseId)}/documents/${encodeURIComponent(
    collectionName
  )}/${encodeURIComponent(docId)}`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (res.status === 404) return { exists: false, status: 404 };
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    return {
      exists: false,
      status: res.status,
      error: json?.error?.message || `Firestore read error (${res.status})`,
    };
  }
  return {
    exists: true,
    data: fromFirestoreFields(json.fields),
    updateTime: json.updateTime,
  };
}

async function firestoreCommitWrites(
  writes: Record<string, unknown>[],
  idToken: string
): Promise<{ ok: boolean; status: number; error?: string }> {
  const meta = getFirebaseConfigMeta();
  if (!meta) return { ok: false, status: 500, error: 'Firebase configuration missing.' };
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    meta.projectId
  )}/databases/${encodeURIComponent(meta.databaseId)}/documents:commit`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ writes }),
  });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      error: json?.error?.message || `Firestore commit failed (${res.status})`,
    };
  }
  return { ok: true, status: 200 };
}

function makeFirestoreDocPath(collectionName: string, docId: string): string {
  const meta = getFirebaseConfigMeta();
  if (!meta) throw new Error('Firebase configuration missing.');
  return `projects/${meta.projectId}/databases/${meta.databaseId}/documents/${collectionName}/${docId}`;
}

function buildFirestoreFields(obj: Record<string, unknown>): Record<string, unknown> {
  const fields: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) fields[k] = toFirestoreValue(v);
  }
  return fields;
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Number((R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2));
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    const ai = getGeminiClient();
    res.json({
      ok: true,
      geminiConfigured: ai !== null,
      firebaseConfigured: fs.existsSync(path.resolve(__dirname, 'firebase-applet-config.json')),
    });
  });

  // 1. Gemini Vision Food Image Scanner
  app.post('/api/ai/scan-food', requireFirebaseAuthHeader, async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'Gemini API key is not configured in Settings > Secrets.' });
      return;
    }
    const { imageBase64, mimeType, userNotes } = req.body ?? {};
    if (typeof imageBase64 !== 'string' || !imageBase64.length || imageBase64.length > 8_000_000) {
      res.status(400).json({ error: 'Please provide a valid food image under 6 MB.' });
      return;
    }
    const safeMime =
      typeof mimeType === 'string' && ['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)
        ? mimeType
        : 'image/jpeg';

    try {
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: {
          parts: [
            { inlineData: { mimeType: safeMime, data: imageBase64 } },
            {
              text:
                `Analyze this uploaded food image for FoodBridge AI. User context notes: ${String(userNotes || 'None provided').slice(0, 400)}. ` +
                `Identify visible food items, best matching food category, estimated quantity ONLY if visually measurable (otherwise state "Requires user weight/count input"), ` +
                `visible appearance notes (color, bruising, mold, wilting, packaging condition), estimatedFreshness ONLY where visually supportable (if cooked/packaged/ambiguous, state clearly why visual estimation is limited), ` +
                `suggested waste/food category, suitable donation or responsible disposal/recovery options (never recommend donating spoiled or uncertain food), and recommended verification next steps. ` +
                `CRITICAL: Clearly communicate uncertainty and NEVER claim visual analysis proves food is safe to eat.`,
            },
          ],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              identifiedFood: { type: Type.STRING },
              category: { type: Type.STRING },
              confidenceNote: { type: Type.STRING },
              needsManualCorrection: { type: Type.BOOLEAN },
              estimatedQuantity: { type: Type.STRING },
              estimatedFreshness: { type: Type.STRING },
              visibleAppearanceNotes: { type: Type.STRING },
              suggestedWasteCategory: { type: Type.STRING },
              safetyLimitationNotice: { type: Type.STRING },
              suggestedDisposalOrDonationOptions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              recommendedNextSteps: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: [
              'identifiedFood',
              'category',
              'confidenceNote',
              'needsManualCorrection',
              'estimatedQuantity',
              'estimatedFreshness',
              'visibleAppearanceNotes',
              'suggestedWasteCategory',
              'safetyLimitationNotice',
              'suggestedDisposalOrDonationOptions',
              'recommendedNextSteps',
            ],
          },
        },
      });
      res.json(safeJsonParse(response.text));
    } catch (err) {
      console.error('scan-food error:', err);
      handleGeminiError(err, res, 'Failed to analyze food image.');
    }
  });

  // 2. AI Food Waste Conversion Engine (4 Routes)
  app.post('/api/ai/conversion-engine', requireFirebaseAuthHeader, async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'Gemini API key is not configured in Settings > Secrets.' });
      return;
    }
    const {
      foodName,
      category,
      quantity,
      unit,
      condition,
      preparedAt,
      storageHistory,
      handlingInfo,
      humanVerified,
      availablePartners,
    } = req.body ?? {};

    if (typeof foodName !== 'string' || !foodName.trim()) {
      res.status(400).json({ error: 'Food name is required for conversion analysis.' });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: JSON.stringify({
          foodName: String(foodName).slice(0, 140),
          category: String(category || 'Other').slice(0, 80),
          quantity: Number(quantity) || 0,
          unit: String(unit || 'kg').slice(0, 30),
          condition: String(condition || 'Uncertain').slice(0, 120),
          preparedAt: String(preparedAt || 'Not provided').slice(0, 60),
          storageHistory: String(storageHistory || 'Not provided').slice(0, 200),
          handlingInfo: String(handlingInfo || 'Not provided').slice(0, 200),
          humanVerified: Boolean(humanVerified),
          availablePartners: Array.isArray(availablePartners) ? availablePartners.slice(0, 15) : [],
        }),
        config: {
          systemInstruction:
            `You are the FoodBridge AI Food Waste Conversion Engine. Evaluate the provided food record strictly using food safety principles:
1. NEVER recommend Route A (ROUTE_A_EDIBLE_SURPLUS) if condition is spoiled, moldy, unsafe, uncertain, or if humanVerified is false.
2. Route A (ROUTE_A_EDIBLE_SURPLUS): Only for verified edible surplus food within safe storage/handling parameters.
3. Route B (ROUTE_B_FRESH_PROCESSING): For wholesome but cosmetically imperfect or surplus fresh fruits/vegetables suitable for hygienic puree, pulp, dehydration, or preserves via verified food processing partners.
4. Route C (ROUTE_C_ORGANIC_RECOVERY): For suitable organic food scraps/waste. IMPORTANT: Warn explicitly if cooked food, meat, fish, or dairy is unsuitable for ordinary home composting and must go to commercial composting or anaerobic biogas digestion.
5. Route D (ROUTE_D_UNSUITABLE_HOLD): For spoiled, contaminated, or uncertain food. Hold out of donation pipeline and direct to authorized waste treatment or safety review.
Explain condition assessment limitations honestly.`,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              foodIdentification: { type: Type.STRING },
              category: { type: Type.STRING },
              approximateQuantity: { type: Type.STRING },
              conditionAssessmentLimitations: { type: Type.STRING },
              possibleRoutes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    routeCode: { type: Type.STRING },
                    label: { type: Type.STRING },
                    suitability: { type: Type.STRING },
                    reason: { type: Type.STRING },
                  },
                },
              },
              recommendedRoute: {
                type: Type.STRING,
                enum: [
                  'ROUTE_A_EDIBLE_SURPLUS',
                  'ROUTE_B_FRESH_PROCESSING',
                  'ROUTE_C_ORGANIC_RECOVERY',
                  'ROUTE_D_UNSUITABLE_HOLD',
                ],
              },
              explanation: { type: Type.STRING },
              safetyWarning: { type: Type.STRING },
              suitablePartnerOptions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              confirmationStatus: {
                type: Type.STRING,
                enum: ['CONFIRMED_FOR_ROUTING', 'HOLD_FOR_SAFETY_REVIEW', 'UNSUITABLE_FOR_CONSUMPTION'],
              },
            },
            required: [
              'foodIdentification',
              'category',
              'approximateQuantity',
              'conditionAssessmentLimitations',
              'possibleRoutes',
              'recommendedRoute',
              'explanation',
              'safetyWarning',
              'suitablePartnerOptions',
              'confirmationStatus',
            ],
          },
        },
      });
      res.json(safeJsonParse(response.text));
    } catch (err) {
      console.error('conversion-engine error:', err);
      handleGeminiError(err, res, 'Conversion engine failed.');
    }
  });

  // 3. AI Recipe Assistant
  app.post('/api/ai/recipes', requireFirebaseAuthHeader, async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'Gemini API key is not configured in Settings > Secrets.' });
      return;
    }
    const { inventoryItems, leftovers } = req.body ?? {};
    const safeInventory = Array.isArray(inventoryItems)
      ? inventoryItems.filter((i) => i && i.status === 'ACTIVE').slice(0, 40)
      : [];
    const safeLeftovers = Array.isArray(leftovers)
      ? leftovers.filter((l) => l && l.humanConditionCheck === 'CHECKED_OK' && l.status === 'STORED').slice(0, 20)
      : [];

    if (safeInventory.length === 0 && safeLeftovers.length === 0) {
      res.json({
        recipes: [],
        notice: 'Add active pantry/fridge items or condition-checked leftovers first so AI can build safe recipes from your real inventory.',
      });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: JSON.stringify({ availableInventory: safeInventory, verifiedLeftovers: safeLeftovers }),
        config: {
          systemInstruction:
            'Suggest 3 practical recipes prioritizing items close to expiry. Never suggest spoiled or unverified ingredients. List exact ingredients already available vs missing.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              notice: { type: Type.STRING },
              recipes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    cookingTime: { type: Type.STRING },
                    servings: { type: Type.NUMBER },
                    availableIngredients: { type: Type.ARRAY, items: { type: Type.STRING } },
                    missingIngredients: { type: Type.ARRAY, items: { type: Type.STRING } },
                    instructions: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                },
              },
            },
            required: ['notice', 'recipes'],
          },
        },
      });
      res.json(safeJsonParse(response.text));
    } catch (err) {
      console.error('recipes error:', err);
      handleGeminiError(err, res, 'Recipe generation failed.');
    }
  });

  // 4. Smart Grocery Planner
  app.post('/api/ai/grocery-plan', requireFirebaseAuthHeader, async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'Gemini API key is not configured in Settings > Secrets.' });
      return;
    }
    const { inventoryItems, wasteRecords } = req.body ?? {};
    const items = Array.isArray(inventoryItems) ? inventoryItems.slice(0, 50) : [];
    const waste = Array.isArray(wasteRecords) ? wasteRecords.slice(0, 30) : [];

    try {
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: JSON.stringify({ inventoryItems: items, historicalWaste: waste }),
        config: {
          systemInstruction:
            'Review the household inventory and actual waste history. Detect duplicate items already in stock, identify near-expiry ingredients to use first, and generate a right-sized shopping list. Be honest if history is sparse.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              duplicateWarnings: { type: Type.ARRAY, items: { type: Type.STRING } },
              useSoonIngredients: { type: Type.ARRAY, items: { type: Type.STRING } },
              recommendedShoppingList: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    item: { type: Type.STRING },
                    suggestedQty: { type: Type.STRING },
                    reason: { type: Type.STRING },
                  },
                },
              },
              planningAdvice: { type: Type.STRING },
            },
            required: ['duplicateWarnings', 'useSoonIngredients', 'recommendedShoppingList', 'planningAdvice'],
          },
        },
      });
      res.json(safeJsonParse(response.text));
    } catch (err) {
      console.error('grocery-plan error:', err);
      handleGeminiError(err, res, 'Grocery planner failed.');
    }
  });

  // 5. AI NGO Matching Engine
  app.post('/api/ai/match-ngo', requireFirebaseAuthHeader, async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'Gemini API key is not configured in Settings > Secrets.' });
      return;
    }
    const { listing, ngos } = req.body ?? {};
    if (!listing || !Array.isArray(ngos)) {
      res.status(400).json({ error: 'Listing and NGO directory data are required.' });
      return;
    }

    const enrichedNgos = ngos.slice(0, 20).map((ngo: any) => {
      const hasCoords =
        typeof listing.lat === 'number' &&
        typeof listing.lng === 'number' &&
        typeof ngo.lat === 'number' &&
        typeof ngo.lng === 'number';
      return {
        ownerId: ngo.ownerId,
        organizationName: ngo.organizationName,
        organizationType: ngo.organizationType,
        dailyCapacityKg: ngo.dailyCapacityKg,
        acceptedCategories: ngo.acceptedCategories || [],
        city: ngo.city,
        verified: Boolean(ngo.verified),
        distanceKm: hasCoords ? haversineKm(listing.lat, listing.lng, ngo.lat, ngo.lng) : null,
      };
    });

    if (enrichedNgos.length === 0) {
      res.json({
        recommendations: [],
        note: 'No verified NGOs or community kitchens are currently registered in the database. Recommendations will appear once verified organizations onboard.',
      });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: JSON.stringify({ listing, candidateNgos: enrichedNgos }),
        config: {
          systemInstruction:
            'Rank suitable verified NGOs for this surplus donation based on proximity (distanceKm if present), food category match, capacity vs quantityKg, and urgency. Only recommend from the provided candidateNgos. State clearly that matches are proposed recommendations and NOT confirmed until the NGO accepts.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              note: { type: Type.STRING },
              recommendations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    ngoId: { type: Type.STRING },
                    organizationName: { type: Type.STRING },
                    fitSummary: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                    distanceKm: { type: Type.NUMBER, nullable: true },
                  },
                },
              },
            },
            required: ['note', 'recommendations'],
          },
        },
      });
      res.json(safeJsonParse(response.text));
    } catch (err) {
      console.error('match-ngo error:', err);
      handleGeminiError(err, res, 'NGO matching failed.');
    }
  });

  // 6. AI Waste Prevention & Prediction
  app.post('/api/ai/waste-predictions', requireFirebaseAuthHeader, async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'Gemini API key is not configured in Settings > Secrets.' });
      return;
    }
    const { wasteRecords, inventoryItems, userRole } = req.body ?? {};
    const records = Array.isArray(wasteRecords) ? wasteRecords.slice(0, 60) : [];
    const items = Array.isArray(inventoryItems) ? inventoryItems.slice(0, 60) : [];

    if (records.length === 0) {
      res.json({
        hasEnoughHistory: false,
        actualDataSummary: '0 waste records recorded in the database so far.',
        aiPredictions: [],
        recommendations: [
          'Record discarded food in the Waste Tracker to unlock personalized pattern analysis.',
          'Keep inventory expiry dates up to date so FoodBridge AI can alert you before surplus spoils.',
        ],
      });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: JSON.stringify({ userRole, wasteRecords: records, inventoryItems: items }),
        config: {
          systemInstruction:
            'Analyze ONLY the provided historical waste records and inventory. Clearly separate actual observed data counts/totals from AI predictive suggestions. Do NOT fabricate numbers, accuracy percentages, or unrecorded days.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              hasEnoughHistory: { type: Type.BOOLEAN },
              actualDataSummary: { type: Type.STRING },
              aiPredictions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    pattern: { type: Type.STRING },
                    basisInRecords: { type: Type.STRING },
                    recommendedAction: { type: Type.STRING },
                  },
                },
              },
              recommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['hasEnoughHistory', 'actualDataSummary', 'aiPredictions', 'recommendations'],
          },
        },
      });
      res.json(safeJsonParse(response.text));
    } catch (err) {
      console.error('waste-predictions error:', err);
      handleGeminiError(err, res, 'Prediction analysis failed.');
    }
  });

  // 7. AI FoodBridge Assistant Chat
  app.post('/api/ai/assistant', requireFirebaseAuthHeader, async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'Gemini API key is not configured in Settings > Secrets.' });
      return;
    }
    const { messages, userRole, contextSummary } = req.body ?? {};
    if (!Array.isArray(messages) || messages.length === 0) {
      res.status(400).json({ error: 'Messages array is required.' });
      return;
    }

    const rawHistory = messages
      .slice(-12)
      .map((m: any) => ({
        role: m?.role === 'assistant' ? 'model' : 'user',
        text: String(m?.content || '').trim().slice(0, 1500),
      }))
      .filter((m) => m.text.length > 0);

    // Strip any leading assistant greeting turns so Gemini contents always start with a 'user' turn
    const firstUserIdx = rawHistory.findIndex((m) => m.role === 'user');
    if (firstUserIdx === -1) {
      res.status(400).json({ error: 'Please send a question or prompt for the AI Assistant.' });
      return;
    }

    const formattedHistory: { role: 'user' | 'model'; parts: { text: string }[] }[] = [];
    for (const item of rawHistory.slice(firstUserIdx)) {
      const role = item.role as 'user' | 'model';
      const last = formattedHistory[formattedHistory.length - 1];
      if (last && last.role === role) {
        last.parts[0].text = `${last.parts[0].text}\n\n${item.text}`;
      } else {
        formattedHistory.push({ role, parts: [{ text: item.text }] });
      }
    }

    try {
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: formattedHistory,
        config: {
          systemInstruction:
            `You are the FoodBridge AI Assistant helping a user with role "${String(userRole || 'member')}". ` +
            `Context from their workspace: ${String(contextSummary || 'No extra context').slice(0, 800)}. ` +
            `You help with food inventory, leftovers, safe recipes, donation eligibility, organic waste segregation, composting/biogas routing, and navigating FoodBridge AI. ` +
            `Format practical guidance clearly with short sections or numbered steps when helpful. ` +
            `STRICT SAFETY RULES: Never advise anyone to eat spoiled food or donate unsafe/unverified food. Never pretend an image proves safety. Explain uncertainty transparently instead of inventing answers.`,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });
      res.json({ reply: response.text ?? 'I could not generate a response right now. Please try again.' });
    } catch (err) {
      console.error('assistant error:', err);
      handleGeminiError(err, res, 'Assistant request failed.');
    }
  });

  // 8. AI-Powered NGO Finder Matching Endpoint
  app.post('/api/ai/ngo-finder', requireFirebaseAuthHeader, async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'Gemini API key is not configured in Settings > Secrets.' });
      return;
    }
    const { foodName, category, quantityKg, urgencyHours, donorLat, donorLng, donorCity, ngos } = req.body ?? {};
    if (!Array.isArray(ngos) || ngos.length === 0) {
      res.json({
        summary: 'No matching NGOs available in the current filter.',
        matches: [],
      });
      return;
    }

    const candidates = ngos.slice(0, 25).map((n: any) => {
      const hasCoords =
        typeof donorLat === 'number' &&
        typeof donorLng === 'number' &&
        typeof n.lat === 'number' &&
        typeof n.lng === 'number';
      return {
        id: String(n.id || n.ownerId || '').slice(0, 128),
        organizationName: String(n.organizationName || '').slice(0, 160),
        organizationType: String(n.organizationType || 'NGO').slice(0, 60),
        city: String(n.city || '').slice(0, 100),
        dailyCapacityKg: Number(n.dailyCapacityKg) || 0,
        acceptedCategories: Array.isArray(n.acceptedCategories) ? n.acceptedCategories.slice(0, 12) : [],
        availabilityStatus: String(n.availabilityStatus || 'AVAILABLE'),
        isDemoSample: Boolean(n.isDemoSample),
        verified: Boolean(n.verified),
        distanceKm: hasCoords ? haversineKm(donorLat, donorLng, n.lat, n.lng) : null,
      };
    });

    try {
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: JSON.stringify({
          surplusDonation: {
            foodName: String(foodName || 'Surplus Food').slice(0, 140),
            category: String(category || 'Cooked Meals').slice(0, 80),
            quantityKg: Number(quantityKg) || 5,
            urgencyHours: Number(urgencyHours) || 4,
            donorCity: String(donorCity || 'Unspecified').slice(0, 100),
          },
          candidates,
        }),
        config: {
          systemInstruction:
            'Rank the best NGOs from the provided candidates for this donor food batch. Prioritize verified organizations over sample/demo entries, consider distanceKm, availabilityStatus (AVAILABLE > LIMITED > FULL), dailyCapacityKg vs quantityKg, and acceptedCategories match. Never invent NGOs outside the provided candidates, and explicitly note when an entry is Sample/Demo.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              matches: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    ngoId: { type: Type.STRING },
                    organizationName: { type: Type.STRING },
                    matchScore: { type: Type.NUMBER },
                    suitabilityLabel: { type: Type.STRING },
                    reason: { type: Type.STRING },
                    isDemoSample: { type: Type.BOOLEAN },
                  },
                },
              },
            },
            required: ['summary', 'matches'],
          },
        },
      });
      res.json(safeJsonParse(response.text));
    } catch (err) {
      console.error('ngo-finder error:', err);
      handleGeminiError(err, res, 'AI NGO Finder analysis failed.');
    }
  });

  // 9. QR Verification System: Issue Unique Donation ID & Signed QR Token
  app.post('/api/qr/issue', requireFirebaseAuthHeader, async (req: Request, res: Response) => {
    const authInfo = extractAuthTokenAndClaims(req);
    if (!authInfo || !authInfo.emailVerified) {
      res.status(401).json({ error: 'Verified user session is required to issue a donation QR code.' });
      return;
    }

    const { listingId } = req.body ?? {};
    if (!isSafeDocId(listingId)) {
      res.status(400).json({ error: 'A valid donation listing ID is required.' });
      return;
    }

    try {
      const existingVer = await firestoreGetDoc('donation_verifications', listingId, authInfo.idToken);
      if (existingVer.exists && existingVer.data) {
        const rec = existingVer.data;
        if (rec.donorId !== authInfo.uid) {
          res.status(403).json({ error: 'Only the listing donor can access this QR issuance endpoint.' });
          return;
        }
        const qrPayload = JSON.stringify({
          v: 1,
          type: 'FOODBRIDGE_DONATION',
          donationId: rec.donationId,
          listingId: rec.listingId,
          token: rec.qrToken,
          sig: rec.qrSignature,
        });
        res.json({ verification: { id: listingId, ...rec }, qrPayload, alreadyIssued: true });
        return;
      }

      const listingRes = await firestoreGetDoc('donation_listings', listingId, authInfo.idToken);
      if (!listingRes.exists || !listingRes.data) {
        res.status(404).json({ error: 'Donation listing not found in database.' });
        return;
      }
      const listing = listingRes.data;
      if (listing.donorId !== authInfo.uid) {
        res.status(403).json({ error: 'You are not authorized to issue a QR code for this donation.' });
        return;
      }
      if (['CANCELLED', 'REJECTED', 'EXPIRED'].includes(String(listing.status))) {
        res.status(400).json({ error: `Cannot issue a QR pass for a ${listing.status} donation.` });
        return;
      }

      const dateTag = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const randHex = crypto.randomBytes(3).toString('hex').toUpperCase();
      const donationId = `FB-DON-${dateTag}-${randHex}`;
      const qrToken = crypto.randomBytes(16).toString('hex');

      const parsedDeadline = Date.parse(String(listing.collectionDeadline || ''));
      const expiresAt =
        !Number.isNaN(parsedDeadline) && parsedDeadline > Date.now()
          ? new Date(parsedDeadline).toISOString()
          : new Date(Date.now() + 24 * 3600 * 1000).toISOString();

      const donationDate =
        typeof listing.createdAt === 'string' && listing.createdAt.length >= 10
          ? listing.createdAt.slice(0, 10)
          : new Date().toISOString().slice(0, 10);

      const qrSignature = computeHmacHex(
        `QR|${donationId}|${listingId}|${authInfo.uid}|${qrToken}|${expiresAt}`
      );

      const verificationDoc: Record<string, unknown> = {
        donationId,
        listingId,
        donorId: authInfo.uid,
        donorName: String(listing.donorName || 'Donor').slice(0, 140),
        foodName: String(listing.foodName || 'Surplus Food').slice(0, 140),
        category: String(listing.category || 'Other').slice(0, 80),
        quantity: Number(listing.quantity) > 0 ? Number(listing.quantity) : 1,
        unit: String(listing.unit || 'kg').slice(0, 30),
        quantityKg: Number(listing.quantityKg) > 0 ? Number(listing.quantityKg) : 1,
        pickupAddress: String(listing.pickupAddress || 'Address on file').slice(0, 280),
        collectionDeadline: String(listing.collectionDeadline || expiresAt).slice(0, 60),
        qrToken,
        qrSignature,
        verificationStatus: 'PENDING',
        expiresAt,
        donationDate,
      };
      if (typeof listing.acceptedNgoId === 'string' && listing.acceptedNgoId) {
        verificationDoc.assignedNgoId = listing.acceptedNgoId;
        if (typeof listing.acceptedNgoName === 'string' && listing.acceptedNgoName) {
          verificationDoc.assignedNgoName = listing.acceptedNgoName;
        }
      }

      const commitRes = await firestoreCommitWrites(
        [
          {
            update: {
              name: makeFirestoreDocPath('donation_verifications', listingId),
              fields: buildFirestoreFields(verificationDoc),
            },
            updateTransforms: [
              { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
              { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
            ],
            currentDocument: { exists: false },
          },
        ],
        authInfo.idToken
      );

      if (!commitRes.ok) {
        res.status(commitRes.status).json({ error: commitRes.error || 'Failed to save QR verification record.' });
        return;
      }

      const qrPayload = JSON.stringify({
        v: 1,
        type: 'FOODBRIDGE_DONATION',
        donationId,
        listingId,
        token: qrToken,
        sig: qrSignature,
      });

      res.json({
        verification: { id: listingId, ...verificationDoc },
        qrPayload,
        alreadyIssued: false,
      });
    } catch (err) {
      console.error('qr/issue error:', err);
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to issue donation QR.' });
    }
  });

  // 10. QR Verification System: Verify Scanned QR Token (Pending -> Verified)
  app.post('/api/qr/verify', requireFirebaseAuthHeader, async (req: Request, res: Response) => {
    const authInfo = extractAuthTokenAndClaims(req);
    if (!authInfo || !authInfo.emailVerified) {
      res.status(401).json({ error: 'Verified account sign-in is required.' });
      return;
    }

    const { rawQrData } = req.body ?? {};
    let parsed: any = null;
    if (typeof rawQrData === 'string') {
      try {
        parsed = JSON.parse(rawQrData.trim());
      } catch {
        res.status(400).json({ error: 'Invalid QR code format. Please scan an official FoodBridge AI Donation QR.' });
        return;
      }
    } else if (rawQrData && typeof rawQrData === 'object') {
      parsed = rawQrData;
    }

    if (
      !parsed ||
      parsed.type !== 'FOODBRIDGE_DONATION' ||
      !isSafeDocId(parsed.listingId) ||
      typeof parsed.token !== 'string' ||
      typeof parsed.sig !== 'string' ||
      typeof parsed.donationId !== 'string'
    ) {
      res.status(400).json({ error: 'Unrecognized QR payload. Please scan a valid FoodBridge donation QR code.' });
      return;
    }

    try {
      const userRes = await firestoreGetDoc('users', authInfo.uid, authInfo.idToken);
      if (!userRes.exists || !userRes.data) {
        res.status(403).json({ error: 'User profile not found. Complete onboarding before verifying donations.' });
        return;
      }
      const userProfile = userRes.data;
      if (userProfile.suspended) {
        res.status(403).json({ error: 'Account is suspended and cannot verify donations.' });
        return;
      }
      if (userProfile.role !== 'ngo' && userProfile.role !== 'admin') {
        res.status(403).json({
          error: 'Authorization required: Only registered NGO / Food Bank accounts can scan and verify donations.',
        });
        return;
      }

      const ngoRes = await firestoreGetDoc('ngo_profiles', authInfo.uid, authInfo.idToken);
      const ngoOrgName = String(
        ngoRes.data?.organizationName || userProfile.organizationName || userProfile.displayName || 'Authorized NGO'
      ).slice(0, 140);
      const ngoVerified = Boolean(ngoRes.data?.verified || userProfile.isVerified);

      const verRes = await firestoreGetDoc('donation_verifications', parsed.listingId, authInfo.idToken);
      if (!verRes.exists || !verRes.data) {
        res.status(404).json({ error: 'Invalid QR code: no matching donation verification record exists.' });
        return;
      }
      const rec = verRes.data;

      if (rec.donorId === authInfo.uid && userProfile.role !== 'admin') {
        res.status(403).json({ error: 'Donors cannot verify or collect their own food donations.' });
        return;
      }
      if (rec.assignedNgoId && rec.assignedNgoId !== authInfo.uid && userProfile.role !== 'admin') {
        res.status(403).json({
          error: `This donation is assigned to ${rec.assignedNgoName || 'another NGO'}.`,
        });
        return;
      }

      const expectedSig = computeHmacHex(
        `QR|${rec.donationId}|${rec.listingId}|${rec.donorId}|${rec.qrToken}|${rec.expiresAt}`
      );
      if (
        rec.donationId !== parsed.donationId ||
        !safeEqualHex(String(rec.qrToken), String(parsed.token)) ||
        !safeEqualHex(String(rec.qrSignature), String(parsed.sig)) ||
        !safeEqualHex(expectedSig, String(parsed.sig))
      ) {
        res.status(400).json({ error: 'Invalid or tampered QR security token.' });
        return;
      }

      if (rec.verificationStatus === 'COLLECTED') {
        res.status(409).json({
          error: `Duplicate scan blocked: Donation ${rec.donationId} was already collected on ${rec.collectedAt || 'earlier'}.`,
          alreadyCollected: true,
          verification: { id: parsed.listingId, ...rec },
        });
        return;
      }
      if (rec.verificationStatus === 'INVALIDATED') {
        res.status(410).json({ error: 'This donation QR code was cancelled or invalidated by the donor.' });
        return;
      }

      const expiredByTime = !Number.isNaN(Date.parse(String(rec.expiresAt))) && Date.now() > Date.parse(String(rec.expiresAt));
      if (rec.verificationStatus === 'EXPIRED' || expiredByTime) {
        if (rec.verificationStatus !== 'EXPIRED') {
          await firestoreCommitWrites(
            [
              {
                update: {
                  name: makeFirestoreDocPath('donation_verifications', parsed.listingId),
                  fields: buildFirestoreFields({ verificationStatus: 'EXPIRED' }),
                },
                updateMask: { fieldPaths: ['verificationStatus'] },
                updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
                currentDocument: verRes.updateTime ? { updateTime: verRes.updateTime } : { exists: true },
              },
            ],
            authInfo.idToken
          );
        }
        res.status(410).json({ error: 'This donation QR code has expired past its collection window.' });
        return;
      }

      if (rec.verificationStatus === 'VERIFIED') {
        if (rec.verifiedByNgoId !== authInfo.uid && userProfile.role !== 'admin') {
          res.status(403).json({
            error: `This QR code has already been verified by ${rec.verifiedByNgoName || 'another NGO'}.`,
          });
          return;
        }
        res.json({
          status: 'VERIFIED',
          ngoVerified,
          message: 'Donation QR is already verified and ready to be marked as collected.',
          verification: { id: parsed.listingId, ...rec },
        });
        return;
      }

      // Transition PENDING -> VERIFIED
      const verifiedAt = new Date().toISOString();
      const updateFields = {
        verificationStatus: 'VERIFIED',
        verifiedByNgoId: authInfo.uid,
        verifiedByNgoName: ngoOrgName,
        verifiedAt,
      };
      const commitRes = await firestoreCommitWrites(
        [
          {
            update: {
              name: makeFirestoreDocPath('donation_verifications', parsed.listingId),
              fields: buildFirestoreFields(updateFields),
            },
            updateMask: {
              fieldPaths: ['verificationStatus', 'verifiedByNgoId', 'verifiedByNgoName', 'verifiedAt'],
            },
            updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
            currentDocument: verRes.updateTime ? { updateTime: verRes.updateTime } : { exists: true },
          },
        ],
        authInfo.idToken
      );

      if (!commitRes.ok) {
        res.status(commitRes.status).json({ error: commitRes.error || 'Failed to verify donation QR.' });
        return;
      }

      res.json({
        status: 'VERIFIED',
        ngoVerified,
        message: 'QR verified! Status updated to Verified. Confirm handover to mark as Collected.',
        verification: { id: parsed.listingId, ...rec, ...updateFields },
      });
    } catch (err) {
      console.error('qr/verify error:', err);
      res.status(500).json({ error: err instanceof Error ? err.message : 'QR verification failed.' });
    }
  });

  // 11. QR Verification System: Mark Verified Donation as Collected + Auto-Generate Certificate
  app.post('/api/qr/collect', requireFirebaseAuthHeader, async (req: Request, res: Response) => {
    const authInfo = extractAuthTokenAndClaims(req);
    if (!authInfo || !authInfo.emailVerified) {
      res.status(401).json({ error: 'Verified account sign-in is required.' });
      return;
    }

    const { listingId, token } = req.body ?? {};
    if (!isSafeDocId(listingId) || typeof token !== 'string' || !token) {
      res.status(400).json({ error: 'Valid listingId and verification token are required.' });
      return;
    }

    try {
      const userRes = await firestoreGetDoc('users', authInfo.uid, authInfo.idToken);
      if (!userRes.exists || !userRes.data) {
        res.status(403).json({ error: 'User profile not found.' });
        return;
      }
      const userProfile = userRes.data;
      if (userProfile.suspended || (userProfile.role !== 'ngo' && userProfile.role !== 'admin')) {
        res.status(403).json({ error: 'Only authorized NGO accounts can confirm donation collection.' });
        return;
      }

      const ngoRes = await firestoreGetDoc('ngo_profiles', authInfo.uid, authInfo.idToken);
      const ngoOrgName = String(
        ngoRes.data?.organizationName || userProfile.organizationName || userProfile.displayName || 'Authorized NGO'
      ).slice(0, 160);

      const [verRes, listingRes] = await Promise.all([
        firestoreGetDoc('donation_verifications', listingId, authInfo.idToken),
        firestoreGetDoc('donation_listings', listingId, authInfo.idToken),
      ]);

      if (!verRes.exists || !verRes.data) {
        res.status(404).json({ error: 'Donation verification record not found.' });
        return;
      }
      const rec = verRes.data;

      if (!safeEqualHex(String(rec.qrToken), String(token))) {
        res.status(400).json({ error: 'Invalid verification token.' });
        return;
      }
      if (rec.verificationStatus === 'COLLECTED') {
        res.status(409).json({
          error: 'Duplicate collection prevented: this donation has already been collected.',
          alreadyCollected: true,
        });
        return;
      }
      if (rec.verificationStatus !== 'VERIFIED') {
        res.status(400).json({
          error: `Donation must be in VERIFIED state before collection (current state: ${rec.verificationStatus}).`,
        });
        return;
      }
      if (rec.verifiedByNgoId !== authInfo.uid && userProfile.role !== 'admin') {
        res.status(403).json({ error: 'Only the NGO that verified this QR code can mark it collected.' });
        return;
      }
      if (!Number.isNaN(Date.parse(String(rec.expiresAt))) && Date.now() > Date.parse(String(rec.expiresAt))) {
        res.status(410).json({ error: 'Cannot collect: donation QR code has expired.' });
        return;
      }

      const collectedAt = new Date().toISOString();
      const dateTag = collectedAt.slice(0, 10).replace(/-/g, '');
      const certId = `FB-CERT-${dateTag}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const verificationCode = computeHmacHex(
        `CERT|${certId}|${rec.donationId}|${listingId}`
      ).slice(0, 32);

      const verUpdateFields = {
        verificationStatus: 'COLLECTED',
        collectedByNgoId: authInfo.uid,
        collectedByNgoName: ngoOrgName.slice(0, 140),
        collectedAt,
        certificateId: certId,
      };

      const certDoc: Record<string, unknown> = {
        certificateId: certId,
        donationId: rec.donationId,
        listingId,
        donorId: rec.donorId,
        donorName: String(rec.donorName).slice(0, 140),
        ngoId: authInfo.uid,
        ngoName: ngoOrgName,
        foodName: String(rec.foodName).slice(0, 140),
        category: String(rec.category).slice(0, 80),
        quantity: Number(rec.quantity) > 0 ? Number(rec.quantity) : 1,
        unit: String(rec.unit || 'kg').slice(0, 30),
        quantityKg: Number(rec.quantityKg) > 0 ? Number(rec.quantityKg) : 1,
        donationDate: String(rec.donationDate || collectedAt.slice(0, 10)).slice(0, 40),
        collectedAt,
        platformName: 'FoodBridge AI',
        verificationCode,
        status: 'ISSUED',
      };

      const writes: Record<string, unknown>[] = [
        {
          update: {
            name: makeFirestoreDocPath('donation_verifications', listingId),
            fields: buildFirestoreFields(verUpdateFields),
          },
          updateMask: {
            fieldPaths: [
              'verificationStatus',
              'collectedByNgoId',
              'collectedByNgoName',
              'collectedAt',
              'certificateId',
            ],
          },
          updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
          currentDocument: verRes.updateTime ? { updateTime: verRes.updateTime } : { exists: true },
        },
        {
          update: {
            name: makeFirestoreDocPath('donation_certificates', certId),
            fields: buildFirestoreFields(certDoc),
          },
          updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
          currentDocument: { exists: false },
        },
      ];

      const listingStatus = String(listingRes.data?.status || '');
      if (
        listingRes.exists &&
        !['DELIVERED', 'CANCELLED', 'EXPIRED', 'REJECTED'].includes(listingStatus)
      ) {
        writes.push({
          update: {
            name: makeFirestoreDocPath('donation_listings', listingId),
            fields: buildFirestoreFields({
              status: 'DELIVERED',
              acceptedNgoId: authInfo.uid,
              acceptedNgoName: ngoOrgName.slice(0, 140),
            }),
          },
          updateMask: { fieldPaths: ['status', 'acceptedNgoId', 'acceptedNgoName'] },
          updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
          currentDocument: listingRes.updateTime ? { updateTime: listingRes.updateTime } : { exists: true },
        });

        const impactId = `imp_${crypto.randomBytes(8).toString('hex')}`;
        writes.push({
          update: {
            name: makeFirestoreDocPath('impact_records', impactId),
            fields: buildFirestoreFields({
              actorId: authInfo.uid,
              actorRole: 'ngo',
              activityType: 'FOOD_RESCUED',
              category: String(rec.category || 'Surplus Food').slice(0, 80),
              quantityKg: Number(rec.quantityKg) > 0 ? Number(rec.quantityKg) : 1,
              beneficiariesServed: Math.max(1, Math.round((Number(rec.quantityKg) || 1) * 2.5)),
              isVerifiedImpact: true,
              recordedDate: collectedAt.slice(0, 10),
            }),
          },
          updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
          currentDocument: { exists: false },
        });
      }

      const notifId = `notif_${crypto.randomBytes(8).toString('hex')}`;
      writes.push({
        update: {
          name: makeFirestoreDocPath('notifications', notifId),
          fields: buildFirestoreFields({
            recipientId: rec.donorId,
            title: 'Donation collected & certificate issued',
            message: `${ngoOrgName} verified & collected "${rec.foodName}" (${rec.quantityKg} kg). Certificate ${certId} is ready.`,
            category: 'VERIFICATION',
            read: false,
          }),
        },
        updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
        currentDocument: { exists: false },
      });

      const commitRes = await firestoreCommitWrites(writes, authInfo.idToken);
      if (!commitRes.ok) {
        res.status(commitRes.status).json({
          error: commitRes.error || 'Collection confirmation failed database security verification.',
        });
        return;
      }

      res.json({
        status: 'COLLECTED',
        message: 'Donation marked as Collected and Digital Certificate automatically generated!',
        verification: { id: listingId, ...rec, ...verUpdateFields },
        certificate: { id: certId, ...certDoc },
      });
    } catch (err) {
      console.error('qr/collect error:', err);
      res.status(500).json({ error: err instanceof Error ? err.message : 'Collection confirmation failed.' });
    }
  });

  // 12. Digital Donation Certificate Verification Mechanism
  app.post('/api/certificates/verify', async (req: Request, res: Response) => {
    const { certificateId, verificationCode, donationId, listingId } = req.body ?? {};
    const cleanCertId = String(certificateId || '').trim();
    if (!isSafeDocId(cleanCertId)) {
      res.status(400).json({ valid: false, error: 'Please enter a valid Certificate ID.' });
      return;
    }

    const authInfo = extractAuthTokenAndClaims(req);

    try {
      if (authInfo) {
        const certRes = await firestoreGetDoc('donation_certificates', cleanCertId, authInfo.idToken);
        if (certRes.exists && certRes.data) {
          const cert = certRes.data;
          if (cert.status !== 'ISSUED') {
            res.json({
              valid: false,
              error: `Certificate ${cleanCertId} has status ${cert.status}.`,
              certificate: { id: cleanCertId, ...cert },
            });
            return;
          }
          if (verificationCode && !safeEqualHex(String(cert.verificationCode), String(verificationCode).trim())) {
            res.json({
              valid: false,
              error: 'Verification code does not match the official certificate record.',
            });
            return;
          }
          res.json({
            valid: true,
            source: 'database',
            message: 'Verified authentic FoodBridge AI Digital Donation Certificate.',
            certificate: { id: cleanCertId, ...cert },
          });
          return;
        }
      }

      // Cryptographic offline/share-link signature check if code + donationId + listingId were provided
      if (
        typeof verificationCode === 'string' &&
        verificationCode.trim() &&
        typeof donationId === 'string' &&
        isSafeDocId(listingId)
      ) {
        const expectedCode = computeHmacHex(
          `CERT|${cleanCertId}|${donationId.trim()}|${listingId}`
        ).slice(0, 32);
        if (safeEqualHex(expectedCode, verificationCode.trim())) {
          res.json({
            valid: true,
            source: 'cryptographic_signature',
            message: authInfo
              ? 'Cryptographic signature valid, though no matching live ledger record was found.'
              : 'Cryptographic certificate signature is authentic. Sign in to view full ledger details.',
          });
          return;
        }
        res.json({ valid: false, error: 'Invalid certificate verification signature.' });
        return;
      }

      res.status(404).json({
        valid: false,
        error: authInfo
          ? `No issued donation certificate found for ID "${cleanCertId}".`
          : 'Sign in or scan the certificate verification QR code to verify.',
      });
    } catch (err) {
      console.error('certificates/verify error:', err);
      res.status(500).json({ valid: false, error: 'Certificate verification check failed.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FoodBridge AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
