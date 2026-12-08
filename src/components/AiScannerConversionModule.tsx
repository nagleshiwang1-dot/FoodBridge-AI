import React, { useEffect, useRef, useState } from 'react';
import { where } from 'firebase/firestore';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  Camera,
  CheckCircle2,
  Cpu,
  ImagePlus,
  RefreshCw,
  ScanLine,
  ShieldAlert,
  Sparkles,
  Trash2,
  TrendingUp,
  Upload,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  aiApi,
  ConversionEngineResult,
  FoodScanResult,
  WastePredictionResult,
} from '../lib/api';
import { createRecord, listDocs, updateRecord } from '../lib/firestoreService';
import {
  AiRecommendationRecord,
  FOOD_CATEGORIES,
  HouseholdInventoryItem,
  RecoveryPartner,
  WasteRecord,
} from '../types';
import { NexoActivityWave, NexoOrbLogo } from './BrandVisuals';
import { Tilt3DStage } from './CinematicMotion';

interface AiScannerConversionModuleProps {
  onNavigateToSection?: (section: string) => void;
}

const ACCEPTED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const ACCEPTED_EXT_REGEX = /\.(jpe?g|png|webp)$/i;

async function readAndOptimizeImage(
  file: File
): Promise<{ dataUrl: string; base64: string; mimeType: string }> {
  const mime = ACCEPTED_MIME_TYPES.includes(file.type)
    ? file.type
    : file.name.toLowerCase().endsWith('.png')
      ? 'image/png'
      : file.name.toLowerCase().endsWith('.webp')
        ? 'image/webp'
        : 'image/jpeg';

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read the selected image file.'));
    reader.readAsDataURL(file);
  });

  if (file.size <= 2_500_000) {
    return {
      dataUrl: rawDataUrl,
      base64: rawDataUrl.split(',')[1] || '',
      mimeType: mime,
    };
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1600;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({
          dataUrl: rawDataUrl,
          base64: rawDataUrl.split(',')[1] || '',
          mimeType: mime,
        });
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const outMime = mime === 'image/png' ? 'image/png' : 'image/jpeg';
      const compressedUrl = canvas.toDataURL(outMime, 0.86);
      resolve({
        dataUrl: compressedUrl,
        base64: compressedUrl.split(',')[1] || '',
        mimeType: outMime,
      });
    };
    img.onerror = () => {
      resolve({
        dataUrl: rawDataUrl,
        base64: rawDataUrl.split(',')[1] || '',
        mimeType: mime,
      });
    };
    img.src = rawDataUrl;
  });
}

export function AiScannerConversionModule({ onNavigateToSection }: AiScannerConversionModuleProps) {
  const { profile } = useAuth();
  const uid = profile?.uid || '';

  const [view, setView] = useState<'conversion' | 'predictions'>('conversion');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [selectedFileSizeKb, setSelectedFileSizeKb] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMime, setImageMime] = useState<string>('image/jpeg');
  const [scanNotes, setScanNotes] = useState('');
  const [scanResult, setScanResult] = useState<FoodScanResult | null>(null);
  const [scanBusy, setScanBusy] = useState(false);

  const [foodName, setFoodName] = useState('');
  const [category, setCategory] = useState(FOOD_CATEGORIES[0]);
  const [quantity, setQuantity] = useState('5');
  const [unit, setUnit] = useState('kg');
  const [condition, setCondition] = useState('Fresh, unspoiled, firm texture');
  const [preparedAt, setPreparedAt] = useState('');
  const [storageHistory, setStorageHistory] = useState('Refrigerated continuously at 4°C');
  const [handlingInfo, setHandlingInfo] = useState('Sealed food-grade container');
  const [humanVerified, setHumanVerified] = useState(false);

  const [engineResult, setEngineResult] = useState<ConversionEngineResult | null>(null);
  const [savedRecId, setSavedRecId] = useState<string | null>(null);
  const [engineBusy, setEngineBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const [partners, setPartners] = useState<RecoveryPartner[]>([]);
  const [savedRecs, setSavedRecs] = useState<AiRecommendationRecord[]>([]);
  const [predictions, setPredictions] = useState<WastePredictionResult | null>(null);
  const [predBusy, setPredBusy] = useState(false);
  const prefersReduced = useReducedMotion();
  const [scanStageIdx, setScanStageIdx] = useState(0);

  const SCAN_STAGES = [
    'Calibrating optical frame...',
    'Mapping surface texture & produce geometry...',
    'Evaluating freshness & spoilage indicators...',
    'Synthesizing safety-first triage notes...',
  ];

  useEffect(() => {
    if (!scanBusy) {
      setScanStageIdx(0);
      return;
    }
    const timer = window.setInterval(() => {
      setScanStageIdx((prev) => (prev + 1) % SCAN_STAGES.length);
    }, 1100);
    return () => window.clearInterval(timer);
  }, [scanBusy]);

  useEffect(() => {
    if (!uid) return;
    Promise.all([
      listDocs<RecoveryPartner>('recovery_partners', [where('verified', '==', true)]),
      listDocs<AiRecommendationRecord>('ai_recommendations', [where('ownerId', '==', uid)]),
    ])
      .then(([p, r]) => {
        setPartners(p);
        setSavedRecs(r);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load partner data.'));
  }, [uid]);

  const handleImagePick = async (file: File | null) => {
    if (!file) return;
    setError(null);
    setActionMsg(null);

    const isValidType =
      ACCEPTED_MIME_TYPES.includes(file.type) || ACCEPTED_EXT_REGEX.test(file.name);
    if (!isValidType) {
      setError('Unsupported file format. Please upload a JPG, JPEG, PNG, or WEBP image.');
      return;
    }
    if (file.size > 15_000_000) {
      setError('Image is larger than 15 MB. Please choose a smaller photo.');
      return;
    }

    try {
      const processed = await readAndOptimizeImage(file);
      if (!processed.base64) {
        throw new Error('Could not process the selected image. Please try another file.');
      }
      setImagePreview(processed.dataUrl);
      setImageBase64(processed.base64);
      setImageMime(processed.mimeType);
      setSelectedFileName(file.name);
      setSelectedFileSizeKb(Math.max(1, Math.round(file.size / 1024)));
      setScanResult(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read image file.');
    }
  };

  const handleRemoveImage = () => {
    setImagePreview(null);
    setImageBase64(null);
    setSelectedFileName(null);
    setSelectedFileSizeKb(null);
    setScanResult(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  };

  const handleOpenFilePicker = () => {
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const handleOpenCameraPicker = () => {
    if (cameraInputRef.current) {
      cameraInputRef.current.value = '';
      cameraInputRef.current.click();
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0] || null;
    if (file) {
      void handleImagePick(file);
    }
  };

  const handleRunScan = async () => {
    if (!imageBase64) {
      setError('Please upload a JPG, PNG, or WEBP food image first.');
      return;
    }
    setScanBusy(true);
    setError(null);
    setScanResult(null);
    try {
      const res = await aiApi.scanFood(imageBase64, imageMime, scanNotes);
      setScanResult(res);
      if (res.identifiedFood) {
        setFoodName(res.identifiedFood);
      }
      if (res.category && FOOD_CATEGORIES.includes(res.category)) {
        setCategory(res.category);
      }
      if (res.visibleAppearanceNotes) {
        setCondition(res.visibleAppearanceNotes);
      }
      setHumanVerified(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image scan failed.');
    } finally {
      setScanBusy(false);
    }
  };

  const handleRunEngine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid || !foodName.trim()) return;
    setEngineBusy(true);
    setError(null);
    setActionMsg(null);
    try {
      const res = await aiApi.runConversionEngine({
        foodName,
        category,
        quantity: Number(quantity) || 1,
        unit,
        condition,
        preparedAt,
        storageHistory,
        handlingInfo,
        humanVerified,
        availablePartners: partners.map((p) => `${p.organizationName} (${p.partnerType} - ${p.city})`),
      });
      setEngineResult(res);
      const recId = await createRecord(
        'ai_recommendations',
        {
          ownerId: uid,
          foodIdentification: res.foodIdentification.slice(0, 140),
          category: res.category.slice(0, 80),
          estimatedQuantity: res.approximateQuantity.slice(0, 80),
          recommendedRoute: res.recommendedRoute,
          explanation: res.explanation.slice(0, 1000),
          safetyWarning: res.safetyWarning.slice(0, 500),
          confirmationStatus: 'PENDING_HUMAN_REVIEW',
        },
        false
      );
      setSavedRecId(recId);
      const freshRecs = await listDocs<AiRecommendationRecord>('ai_recommendations', [
        where('ownerId', '==', uid),
      ]);
      setSavedRecs(freshRecs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Conversion Engine failed.');
    } finally {
      setEngineBusy(false);
    }
  };

  const handleConfirmDecision = async (status: 'CONFIRMED' | 'REJECTED') => {
    if (!savedRecId) return;
    try {
      await updateRecord('ai_recommendations', savedRecId, { confirmationStatus: status }, false);
      setActionMsg(
        status === 'CONFIRMED'
          ? 'Routing recommendation confirmed by human review.'
          : 'Recommendation marked rejected—please revise inputs.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update confirmation status.');
    }
  };

  const handleRunPredictions = async () => {
    if (!uid) return;
    setPredBusy(true);
    setError(null);
    try {
      const [waste, inv] = await Promise.all([
        listDocs<WasteRecord>('waste_records', [where('ownerId', '==', uid)]),
        listDocs<HouseholdInventoryItem>('household_inventory', [where('ownerId', '==', uid)]),
      ]);
      const res = await aiApi.predictWaste(waste, inv, profile?.role || 'household');
      setPredictions(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Prediction analysis failed.');
    } finally {
      setPredBusy(false);
    }
  };

  const routeBadgeLabel: Record<ConversionEngineResult['recommendedRoute'], string> = {
    ROUTE_A_EDIBLE_SURPLUS: 'Route A · Edible Surplus Food',
    ROUTE_B_FRESH_PROCESSING: 'Route B · Fresh Produce Processing',
    ROUTE_C_ORGANIC_RECOVERY: 'Route C · Organic Waste Recovery',
    ROUTE_D_UNSUITABLE_HOLD: 'Route D · Unsuitable / Safety Hold',
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#202A26]">
            Optical AI Food Scanner &amp; Conversion Engine
          </h1>
          <p className="text-sm sm:text-base text-[#52605A] mt-1">
            Upload real food photos into the NEXO optical visor for Gemini Vision analysis and Routes A–D safety routing.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white border border-[#123D32]/12 rounded-xl shadow-2xs w-fit">
          <button
            type="button"
            onClick={() => setView('conversion')}
            className={`px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              view === 'conversion' ? 'bg-[#123D32] text-white' : 'text-[#52605A] hover:text-[#202A26]'
            }`}
          >
            Scanner &amp; Conversion Engine
          </button>
          <button
            type="button"
            onClick={() => setView('predictions')}
            className={`px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              view === 'predictions' ? 'bg-[#123D32] text-white' : 'text-[#52605A] hover:text-[#202A26]'
            }`}
          >
            Waste Predictions
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800 flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
      {actionMsg && (
        <div className="p-4 rounded-xl bg-[#EAF2EE] border border-[#16866A]/30 text-xs sm:text-sm text-[#123D32] flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#16866A]" />
          <span>{actionMsg}</span>
        </div>
      )}

      <AnimatePresence mode="wait">
      {view === 'conversion' ? (
        <motion.div
          key="view-conversion"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start"
        >
          {/* Left: Large Central Optical Visor Food Scanner */}
          <div className="xl:col-span-6 space-y-6">
            <Tilt3DStage maxTilt={3.5} glareOpacity={0.09} disabled={isDragging || scanBusy}>
            <div className="p-2.5 rounded-[30px] bg-gradient-to-b from-[#123D32]/25 via-[#D9B66F]/30 to-[#123D32]/30 shadow-xl">
              <div className="rounded-[24px] bg-[#0B241E] text-white p-6 sm:p-7 space-y-5 relative overflow-hidden border border-[#16866A]/30">
                {/* Visor HUD Header */}
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <NexoOrbLogo size="sm" active={scanBusy} />
                    <div>
                      <p className="font-display text-sm font-semibold tracking-tight text-white">
                        NEXO Optical Visor
                      </p>
                      <p className="text-[11px] font-mono text-[#D9B66F]/90">
                        GEMINI VISION &middot; JPG / PNG / WEBP
                      </p>
                    </div>
                  </div>
                  <motion.span
                    animate={scanBusy ? { opacity: [1, 0.5, 1] } : { opacity: 1 }}
                    transition={scanBusy ? { duration: 1, repeat: Infinity } : undefined}
                    className="text-[10px] font-mono px-2.5 py-1 rounded-md border border-[#D9B66F]/40 text-[#D9B66F] bg-[#D9B66F]/10"
                  >
                    {scanBusy ? 'SCANNING' : imagePreview ? 'TARGET LOCKED' : 'READY'}
                  </motion.span>
                </div>

                {/* Hidden reliable file pickers */}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;
                    if (file) void handleImagePick(file);
                  }}
                  className="hidden"
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;
                    if (file) void handleImagePick(file);
                  }}
                  className="hidden"
                />

                {/* Optical HUD Viewport / Dropzone (3D Holographic Rings + Volumetric Scan Beam) */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  className={`relative rounded-2xl overflow-hidden border transition-all hud-grid-bg ${
                    isDragging
                      ? 'border-[#D9B66F] bg-[#123D32]'
                      : 'border-[#16866A]/45 bg-[#091D17]'
                  }`}
                >
                  {/* Animated Corner targeting brackets */}
                  <motion.div
                    animate={scanBusy && !prefersReduced ? { scale: [1, 0.88, 1] } : { scale: 1 }}
                    transition={scanBusy ? { duration: 1.2, repeat: Infinity } : undefined}
                    className="pointer-events-none absolute top-3 left-3 w-5 h-5 border-t-2 border-l-2 border-[#D9B66F]/90 rounded-tl-sm z-20"
                  />
                  <motion.div
                    animate={scanBusy && !prefersReduced ? { scale: [1, 0.88, 1] } : { scale: 1 }}
                    transition={scanBusy ? { duration: 1.2, repeat: Infinity } : undefined}
                    className="pointer-events-none absolute top-3 right-3 w-5 h-5 border-t-2 border-r-2 border-[#D9B66F]/90 rounded-tr-sm z-20"
                  />
                  <motion.div
                    animate={scanBusy && !prefersReduced ? { scale: [1, 0.88, 1] } : { scale: 1 }}
                    transition={scanBusy ? { duration: 1.2, repeat: Infinity } : undefined}
                    className="pointer-events-none absolute bottom-3 left-3 w-5 h-5 border-b-2 border-l-2 border-[#D9B66F]/90 rounded-bl-sm z-20"
                  />
                  <motion.div
                    animate={scanBusy && !prefersReduced ? { scale: [1, 0.88, 1] } : { scale: 1 }}
                    transition={scanBusy ? { duration: 1.2, repeat: Infinity } : undefined}
                    className="pointer-events-none absolute bottom-3 right-3 w-5 h-5 border-b-2 border-r-2 border-[#D9B66F]/90 rounded-br-sm z-20"
                  />

                  {imagePreview ? (
                    <div className="relative overflow-hidden">
                      <img
                        src={imagePreview}
                        alt="Selected food preview inside optical scanner visor"
                        className="w-full h-80 sm:h-96 lg:h-[420px] object-cover opacity-95"
                      />

                      {/* 3D Circular Holographic Reticle Overlay */}
                      <div
                        className="pointer-events-none absolute inset-0 shadow-[inset_0_0_44px_rgba(22,134,106,0.35)] flex items-center justify-center"
                        style={{ perspective: 700 }}
                      >
                        <motion.div
                          animate={
                            prefersReduced
                              ? undefined
                              : { rotateZ: 360 }
                          }
                          transition={{
                            duration: scanBusy ? 3.5 : 16,
                            repeat: Infinity,
                            ease: 'linear',
                          }}
                          style={{ transform: 'rotateX(54deg)' }}
                          className="w-60 h-60 rounded-full border border-dashed border-[#D9B66F]/70 shadow-[0_0_24px_rgba(217,182,111,0.28)]"
                        />
                        <motion.div
                          animate={
                            prefersReduced
                              ? undefined
                              : { rotateZ: -360 }
                          }
                          transition={{
                            duration: scanBusy ? 2.4 : 11,
                            repeat: Infinity,
                            ease: 'linear',
                          }}
                          className="absolute w-40 h-40 rounded-full border border-[#16866A]/75"
                        />
                        <div className="absolute w-20 h-20 rounded-full border border-[#D9B66F]/55" />
                      </div>

                      {/* Volumetric Emerald-Gold Laser Sweep Beam while scanning */}
                      {scanBusy && (
                        <div className="absolute inset-0 bg-[#091D17]/55 backdrop-blur-[1.5px] z-30 flex flex-col items-center justify-center overflow-hidden">
                          <motion.div
                            className="absolute left-0 right-0 pointer-events-none"
                            initial={{ y: -20 }}
                            animate={{ y: [0, 390, 0] }}
                            transition={{ duration: 1.75, repeat: Infinity, ease: 'easeInOut' }}
                          >
                            <div className="h-10 bg-gradient-to-b from-transparent via-[#16866A]/30 to-[#D9B66F]/55" />
                            <div className="h-[3px] bg-gradient-to-r from-transparent via-[#D9B66F] to-transparent shadow-[0_0_24px_#D9B66F,0_0_8px_#16866A]" />
                            <div className="h-8 bg-gradient-to-t from-transparent to-[#16866A]/25" />
                          </motion.div>

                          <motion.div
                            key={scanStageIdx}
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="relative z-10 px-5 py-3 rounded-xl bg-[#0B241E]/95 border border-[#D9B66F]/55 flex items-center gap-2.5 shadow-xl"
                          >
                            <ScanLine className="w-4 h-4 text-[#D9B66F] animate-pulse shrink-0" />
                            <span className="text-xs sm:text-sm font-mono text-[#D9B66F]">
                              {SCAN_STAGES[scanStageIdx]}
                            </span>
                          </motion.div>
                        </div>
                      )}

                      {/* Bottom HUD File Telemetry Bar */}
                      <div className="bg-[#0B241E]/95 border-t border-[#16866A]/25 px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
                        <div className="min-w-0">
                          <p className="font-medium text-white truncate">
                            {selectedFileName || 'Captured food image'}
                          </p>
                          {selectedFileSizeKb !== null && (
                            <p className="text-xs font-mono text-[#D9B66F]/85 tabular-nums">
                              {selectedFileSizeKb} KB &middot; READY FOR SCAN
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0">
                          <button
                            type="button"
                            onClick={handleOpenFilePicker}
                            disabled={scanBusy}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#D9B66F] bg-[#123D32] border border-[#D9B66F]/35 rounded-lg hover:bg-[#174A3D] whitespace-nowrap cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            Replace
                          </button>
                          <button
                            type="button"
                            onClick={handleRemoveImage}
                            disabled={scanBusy}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-red-300 bg-red-950/40 border border-red-400/30 rounded-lg hover:bg-red-900/50 whitespace-nowrap cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Remove
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="min-h-[340px] sm:min-h-[390px] lg:min-h-[420px] flex flex-col items-center justify-center py-14 px-8 text-center space-y-6 relative z-10">
                      <div className="relative w-32 h-32 mx-auto flex items-center justify-center" style={{ perspective: 400 }}>
                        <motion.div
                          animate={prefersReduced ? undefined : { rotateZ: 360 }}
                          transition={{ duration: 14, repeat: Infinity, ease: 'linear' }}
                          style={{ transform: 'rotateX(52deg)' }}
                          className="absolute inset-0 rounded-full border border-[#16866A]/65 shadow-[0_0_24px_rgba(22,134,106,0.28)]"
                        />
                        <motion.div
                          animate={prefersReduced ? undefined : { rotateZ: -360 }}
                          transition={{ duration: 9, repeat: Infinity, ease: 'linear' }}
                          className="absolute inset-3 rounded-full border border-dashed border-[#D9B66F]/60"
                        />
                        <ImagePlus className="w-9 h-9 text-[#D9B66F] relative z-10" />
                      </div>
                      <div className="space-y-1.5 max-w-md">
                        <p className="text-base sm:text-lg font-semibold text-white">
                          Drag and drop a food photo into the optical visor
                        </p>
                        <p className="text-xs sm:text-sm text-white/70">
                          Supports high-resolution JPG, JPEG, PNG, and WEBP images on desktop &amp; mobile
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-3">
                        <motion.button
                          whileHover={{ scale: 1.03 }}
                          whileTap={{ scale: 0.98 }}
                          type="button"
                          onClick={handleOpenFilePicker}
                          className="inline-flex items-center gap-2 px-6 py-3 bg-[#D9B66F] text-[#123D32] text-sm font-bold rounded-xl hover:bg-[#e5c787] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Upload className="w-4 h-4" />
                          Upload Food Image
                        </motion.button>
                        <button
                          type="button"
                          onClick={handleOpenCameraPicker}
                          className="inline-flex items-center gap-2 px-5 py-3 bg-[#123D32] border border-[#16866A]/55 text-white text-sm font-medium rounded-xl hover:bg-[#16493C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Camera className="w-4 h-4 text-[#D9B66F]" />
                          Take Photo
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Notes & Trigger inside dark visor */}
                <div className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-medium text-white/80 mb-1.5">
                      Visual / Handling Context (Optional)
                    </label>
                    <input
                      type="text"
                      value={scanNotes}
                      onChange={(e) => setScanNotes(e.target.value)}
                      placeholder="e.g., Cooked 2 hours ago, kept chilled at 4°C"
                      className="w-full px-4 py-3 text-sm text-white placeholder:text-white/40 border border-[#16866A]/35 rounded-xl bg-[#091D17] focus:outline-none focus:border-[#D9B66F]"
                    />
                  </div>

                  <motion.button
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.99 }}
                    type="button"
                    onClick={handleRunScan}
                    disabled={scanBusy || !imageBase64}
                    className="w-full py-3.5 px-6 bg-gradient-to-r from-[#16866A] to-[#D9B66F] text-white text-base font-semibold rounded-xl hover:brightness-105 transition-all disabled:opacity-45 inline-flex items-center justify-center gap-2.5 shadow-md cursor-pointer"
                  >
                    <Sparkles className="w-5 h-5" />
                    {scanBusy ? 'Scanning Food...' : 'Scan Food'}
                  </motion.button>
                </div>
              </div>
            </div>
            </Tilt3DStage>

            {/* Structured AI Food Inspection Report */}
            <AnimatePresence>
              {scanResult && (() => {
                const wasteCatLower = String(scanResult.suggestedWasteCategory || '').toLowerCase();
                const appearanceLower = String(scanResult.visibleAppearanceNotes || '').toLowerCase();
                const freshnessLower = String(scanResult.estimatedFreshness || '').toLowerCase();
                const hasSpoilageCue =
                  /(mold|mould|rotten|spoiled|spoilage|inedible|compost|biogas|discard|disposal|decay)/.test(
                    `${wasteCatLower} ${appearanceLower} ${freshnessLower}`
                  );
                const quantityText = String(scanResult.estimatedQuantity || '').trim();
                const showQuantity =
                  quantityText.length > 0 &&
                  !/^(unknown|n\/a|none|not visible)$/i.test(quantityText);

                return (
                  <motion.div
                    initial={{ opacity: 0, y: 18, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                    className="bg-white border border-[#16866A]/35 rounded-2xl overflow-hidden shadow-md text-xs relative"
                  >
                    <motion.div
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                      style={{ transformOrigin: '0% 50%' }}
                      className="h-1 bg-gradient-to-r from-[#123D32] via-[#16866A] to-[#D9B66F]"
                    />
                    <div className="bg-[#123D32] text-white px-6 py-4 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-[11px] uppercase tracking-wider text-white/70">
                          AI Food Inspection Report
                        </p>
                        <p className="font-display text-lg font-semibold text-[#D9B66F]">
                          {scanResult.identifiedFood}
                        </p>
                      </div>
                      <span
                        className={`text-[11px] font-semibold px-3 py-1 rounded-lg border shrink-0 ${
                          hasSpoilageCue
                            ? 'bg-amber-950/60 border-[#D9B66F]/55 text-[#D9B66F]'
                            : 'bg-[#16866A]/30 border-[#16866A] text-white'
                        }`}
                      >
                        {hasSpoilageCue
                          ? 'Not Suitable for Donation'
                          : 'Potentially Suitable (Verify First)'}
                      </span>
                    </div>

                    <div className="p-6 space-y-4 text-sm">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="p-3.5 rounded-xl bg-[#F7F8F3] border border-[#123D32]/10">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#52605A]">
                            Food Category
                          </p>
                          <p className="font-semibold text-[#202A26] mt-0.5">{scanResult.category}</p>
                        </div>
                        <div className="p-3.5 rounded-xl bg-[#F7F8F3] border border-[#123D32]/10">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#52605A]">
                            Freshness Assessment
                          </p>
                          <p className="font-semibold text-[#202A26] mt-0.5">
                            {scanResult.estimatedFreshness || 'Requires physical inspection'}
                          </p>
                        </div>
                        {showQuantity && (
                          <div className="p-3.5 rounded-xl bg-[#F7F8F3] border border-[#123D32]/10">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#52605A]">
                              Estimated Quantity
                            </p>
                            <p className="font-semibold text-[#202A26] mt-0.5">{quantityText}</p>
                          </div>
                        )}
                        <div className="p-3.5 rounded-xl bg-[#F7F8F3] border border-[#123D32]/10">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#52605A]">
                            Donation Suitability
                          </p>
                          <p
                            className={`font-semibold mt-0.5 ${
                              hasSpoilageCue ? 'text-amber-800' : 'text-[#123D32]'
                            }`}
                          >
                            {hasSpoilageCue
                              ? 'Route to Waste Recovery / Safe Disposal'
                              : 'Potentially Edible (Pending Physical Check)'}
                          </p>
                        </div>
                      </div>

                      <div className="p-4 rounded-xl bg-[#F7F8F3] border border-[#123D32]/10 space-y-1.5">
                        <p className="text-xs font-semibold uppercase tracking-wider text-[#202A26]">
                          Visible Quality Concerns &amp; Appearance Notes
                        </p>
                        <p className="text-xs sm:text-sm text-[#52605A] leading-relaxed">
                          {scanResult.visibleAppearanceNotes}
                        </p>
                        {scanResult.confidenceNote && (
                          <p className="text-xs text-[#52605A]">
                            <strong className="text-[#202A26]">Confidence Note:</strong>{' '}
                            {scanResult.confidenceNote}
                          </p>
                        )}
                      </div>

                      {(scanResult.recommendedNextSteps?.length > 0 ||
                        (scanResult.suggestedDisposalOrDonationOptions &&
                          scanResult.suggestedDisposalOrDonationOptions.length > 0)) && (
                        <div className="p-4 rounded-xl bg-white border border-[#123D32]/12 space-y-2">
                          <p className="text-xs font-semibold uppercase tracking-wider text-[#123D32]">
                            Recommended Next Action
                          </p>
                          {scanResult.suggestedDisposalOrDonationOptions &&
                            scanResult.suggestedDisposalOrDonationOptions.length > 0 && (
                              <ul className="list-disc list-inside space-y-1 text-xs sm:text-sm text-[#52605A]">
                                {scanResult.suggestedDisposalOrDonationOptions.map((opt, idx) => (
                                  <li key={`opt-${idx}`}>{opt}</li>
                                ))}
                              </ul>
                            )}
                          {scanResult.recommendedNextSteps?.length > 0 && (
                            <ul className="list-disc list-inside space-y-1 text-xs sm:text-sm text-[#52605A]">
                              {scanResult.recommendedNextSteps.map((step, idx) => (
                                <li key={`step-${idx}`}>{step}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}

                      <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-900 leading-relaxed flex items-start gap-2.5">
                        <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-800" />
                        <div>
                          <strong>Food Safety Warning (Visual AI Only):</strong>{' '}
                          {scanResult.safetyLimitationNotice} Visual scanning cannot detect smell,
                          temperature history, or internal microbial spoilage and does not certify food
                          safety.
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#123D32]/10">
                        <p className="text-[#123D32] font-semibold text-xs">
                          Triage fields pre-filled in the Conversion Engine on the right.
                        </p>
                        {onNavigateToSection && (
                          <button
                            type="button"
                            onClick={() =>
                              onNavigateToSection(hasSpoilageCue ? 'waste' : 'donations')
                            }
                            className="px-3.5 py-2 text-xs font-semibold bg-[#123D32] text-white rounded-xl hover:bg-[#195042] cursor-pointer"
                          >
                            {hasSpoilageCue ? 'Open Waste Recovery' : 'Open Donations & Rescue'}
                          </button>
                        )}
                      </div>
                    </div>
                  </motion.div>
                );
              })()}
            </AnimatePresence>
          </div>

          {/* Right: Spacious Editable Triage + Conversion Engine */}
          <div className="xl:col-span-6 space-y-6">
            <form
              onSubmit={handleRunEngine}
              className="bg-white border border-[#123D32]/12 rounded-2xl p-6 sm:p-8 shadow-xs space-y-5"
            >
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-xl font-semibold text-[#202A26] flex items-center gap-2.5">
                  <Cpu className="w-5 h-5 text-[#16866A]" />
                  2. Safety-Governed Conversion Engine
                </h2>
                {engineBusy && <NexoActivityWave label="Routing..." />}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#202A26] mb-1">
                    Food Identification (Editable) *
                  </label>
                  <input
                    type="text"
                    required
                    value={foodName}
                    onChange={(e) => setFoodName(e.target.value)}
                    placeholder="e.g., Overripe Tomatoes / Leftover Rice"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl bg-[#F7F8F3]/40 focus:outline-none focus:border-[#16866A] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#202A26] mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl bg-white focus:outline-none focus:border-[#16866A]"
                  >
                    {FOOD_CATEGORIES.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-[#202A26] mb-1">Quantity</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0.1"
                      value={quantity}
                      onChange={(e) => setQuantity(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl tabular-nums focus:outline-none focus:border-[#16866A]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#202A26] mb-1">Unit</label>
                    <input
                      type="text"
                      value={unit}
                      onChange={(e) => setUnit(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl focus:outline-none focus:border-[#16866A]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#202A26] mb-1">
                    Prepared Date/Time (if cooked)
                  </label>
                  <input
                    type="text"
                    value={preparedAt}
                    onChange={(e) => setPreparedAt(e.target.value)}
                    placeholder="e.g., Today 11:00 AM or Raw"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl focus:outline-none focus:border-[#16866A]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#202A26] mb-1">
                  Observed Condition (Smell, Texture, Spoilage Signs) *
                </label>
                <input
                  type="text"
                  required
                  value={condition}
                  onChange={(e) => setCondition(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl focus:outline-none focus:border-[#16866A]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#202A26] mb-1">Storage History</label>
                  <input
                    type="text"
                    value={storageHistory}
                    onChange={(e) => setStorageHistory(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl focus:outline-none focus:border-[#16866A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#202A26] mb-1">Handling &amp; Hygiene</label>
                  <input
                    type="text"
                    value={handlingInfo}
                    onChange={(e) => setHandlingInfo(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#123D32]/15 rounded-xl focus:outline-none focus:border-[#16866A]"
                  />
                </div>
              </div>

              <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#EAF2EE] border border-[#123D32]/12 text-xs text-[#202A26] cursor-pointer">
                <input
                  type="checkbox"
                  checked={humanVerified}
                  onChange={(e) => setHumanVerified(e.target.checked)}
                  className="mt-0.5 accent-[#16866A]"
                />
                <span>
                  I have physically inspected this item (smell, temperature, packaging, and storage
                  history) and confirm the condition description above is accurate.
                </span>
              </label>

              <motion.button
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.99 }}
                type="submit"
                disabled={engineBusy}
                className="w-full py-3 px-4 bg-[#16866A] text-white text-sm font-semibold rounded-xl hover:bg-[#126D56] transition-colors disabled:opacity-50 cursor-pointer"
              >
                {engineBusy ? 'Evaluating Safest Route...' : 'Determine Safest Recovery Route'}
              </motion.button>
            </form>

            {engineResult && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white border border-[#123D32]/12 rounded-2xl p-6 shadow-xs space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#123D32]/10 pb-4">
                  <div>
                    <p className="text-xs font-semibold text-[#16866A]">
                      {routeBadgeLabel[engineResult.recommendedRoute]}
                    </p>
                    <h3 className="font-display text-xl font-semibold text-[#202A26] mt-0.5">
                      {engineResult.foodIdentification} &middot; {engineResult.approximateQuantity}
                    </h3>
                  </div>
                  <span className="text-xs font-mono font-semibold text-[#123D32] bg-[#EAF2EE] px-2.5 py-1 rounded-md">
                    {engineResult.confirmationStatus}
                  </span>
                </div>

                {engineResult.safetyWarning && (
                  <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{engineResult.safetyWarning}</span>
                  </div>
                )}

                <div className="space-y-2 text-sm text-[#52605A]">
                  <p>
                    <strong className="text-[#202A26]">Assessment:</strong> {engineResult.explanation}
                  </p>
                  <p className="text-xs">
                    <strong className="text-[#202A26]">Condition Assessment Limitations:</strong>{' '}
                    {engineResult.conditionAssessmentLimitations}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {engineResult.possibleRoutes.map((route, i) => (
                    <motion.div
                      key={i}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.35, delay: i * 0.08 }}
                      className="p-3.5 rounded-xl bg-[#F7F8F3] border border-[#123D32]/10 text-xs"
                    >
                      <p className="font-semibold text-[#202A26]">
                        {route.label} &middot; {route.suitability}
                      </p>
                      <p className="text-[#52605A] mt-1">{route.reason}</p>
                    </motion.div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#123D32]/10">
                  <button
                    type="button"
                    onClick={() => handleConfirmDecision('CONFIRMED')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#123D32] text-white text-xs font-semibold rounded-xl hover:bg-[#195042] cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Confirm Recommendation
                  </button>
                  {engineResult.recommendedRoute === 'ROUTE_A_EDIBLE_SURPLUS' && onNavigateToSection && (
                    <button
                      type="button"
                      onClick={() => onNavigateToSection('donations')}
                      className="px-4 py-2 bg-white border border-[#123D32]/15 text-xs font-semibold text-[#123D32] rounded-xl hover:bg-[#F7F8F3] cursor-pointer"
                    >
                      Go to Donation Rescue &rarr;
                    </button>
                  )}
                  {(engineResult.recommendedRoute === 'ROUTE_B_FRESH_PROCESSING' ||
                    engineResult.recommendedRoute === 'ROUTE_C_ORGANIC_RECOVERY' ||
                    engineResult.recommendedRoute === 'ROUTE_D_UNSUITABLE_HOLD') &&
                    onNavigateToSection && (
                      <button
                        type="button"
                        onClick={() => onNavigateToSection('waste')}
                        className="px-4 py-2 bg-white border border-[#123D32]/15 text-xs font-semibold text-[#123D32] rounded-xl hover:bg-[#F7F8F3] cursor-pointer"
                      >
                        Create Recovery Collection Request &rarr;
                      </button>
                    )}
                </div>
              </motion.div>
            )}

            {savedRecs.length > 0 && (
              <div className="bg-white border border-[#123D32]/12 rounded-2xl p-6 shadow-xs space-y-3">
                <h3 className="font-display text-base font-semibold text-[#202A26]">
                  Recent Conversion Engine History ({savedRecs.length})
                </h3>
                <div className="divide-y divide-stone-100 text-xs">
                  {savedRecs.slice(0, 5).map((r) => (
                    <div key={r.id} className="py-2.5 flex items-center justify-between gap-4">
                      <div>
                        <p className="font-medium text-[#202A26]">{r.foodIdentification}</p>
                        <p className="text-[#52605A]">{r.recommendedRoute}</p>
                      </div>
                      <span className="font-mono text-[#123D32] bg-[#EAF2EE] px-2 py-0.5 rounded">
                        {r.confirmationStatus}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </motion.div>
      ) : (
        <motion.div
          key="view-predictions"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="bg-white border border-[#123D32]/12 rounded-2xl p-6 shadow-xs space-y-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#202A26] flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-[#16866A]" />
                AI Waste Prevention &amp; Pattern Predictions
              </h2>
              <p className="text-xs text-[#52605A] mt-1">
                Strictly separates actual recorded historical logs from AI predictions—no fabricated metrics.
              </p>
            </div>
            <button
              type="button"
              onClick={handleRunPredictions}
              disabled={predBusy}
              className="px-4 py-2.5 bg-[#16866A] text-white text-sm font-semibold rounded-xl hover:bg-[#126D56] whitespace-nowrap cursor-pointer"
            >
              {predBusy ? 'Analyzing Historical Records...' : 'Run Prediction Analysis'}
            </button>
          </div>

          {!predictions ? (
            <div className="py-12 text-center border border-dashed border-[#123D32]/20 rounded-xl bg-[#F7F8F3]">
              <p className="text-sm font-medium text-[#202A26]">Click &ldquo;Run Prediction Analysis&rdquo;</p>
              <p className="text-xs text-[#52605A] mt-1">
                FoodBridge AI will inspect your real Firestore waste_records and inventory history.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="p-4 rounded-xl bg-[#EAF2EE] border border-[#123D32]/12">
                <p className="text-xs font-semibold text-[#123D32]">Actual Recorded Database Summary</p>
                <p className="text-sm text-[#52605A] mt-1">{predictions.actualDataSummary}</p>
              </div>

              {predictions.aiPredictions.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {predictions.aiPredictions.map((p, idx) => (
                    <div key={idx} className="p-4 rounded-xl border border-[#123D32]/12 bg-[#F7F8F3] space-y-2">
                      <p className="text-xs font-semibold text-[#16866A]">AI Prediction</p>
                      <p className="font-semibold text-sm text-[#202A26]">{p.pattern}</p>
                      <p className="text-xs text-[#52605A]">
                        <strong>Basis in records:</strong> {p.basisInRecords}
                      </p>
                      <p className="text-xs text-[#123D32]">
                        <strong>Action:</strong> {p.recommendedAction}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#202A26]">Personalized Prevention Recommendations</p>
                <ul className="list-disc list-inside text-sm text-[#52605A] space-y-1">
                  {predictions.recommendations.map((rec, i) => (
                    <li key={i}>{rec}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
}
