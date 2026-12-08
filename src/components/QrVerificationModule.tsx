import React, { useEffect, useMemo, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { where } from 'firebase/firestore';
import {
  AlertTriangle,
  Award,
  Camera,
  CameraOff,
  CheckCircle2,
  ClipboardCopy,
  Download,
  Eye,
  FileUp,
  PackageCheck,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ParticleSuccessBurst } from './CinematicMotion';
import { useAuth } from '../context/AuthContext';
import { listDocs, updateRecord } from '../lib/firestoreService';
import {
  buildQrPayloadFromVerification,
  decodeQrFromImageFile,
  generateQrDataUrl,
  verificationApi,
} from '../lib/verificationApi';
import {
  DonationCertificateRecord,
  DonationListing,
  DonationVerificationRecord,
  QrVerificationStatus,
} from '../types';

const VERIFICATION_BADGE: Record<QrVerificationStatus, { label: string; style: string }> = {
  PENDING: { label: 'Pending Scan', style: 'bg-[#FBF6EA] text-[#8B6B28] border-[#D9B66F]/55' },
  VERIFIED: { label: 'Verified (Ready for Collection)', style: 'bg-[#EAF2EE] text-[#16866A] border-[#16866A]/35' },
  COLLECTED: { label: 'Collected & Certified', style: 'bg-[#123D32] text-white border-[#123D32]' },
  EXPIRED: { label: 'Expired', style: 'bg-[#F7F8F3] text-[#52605A] border-[#123D32]/15' },
  INVALIDATED: { label: 'Invalidated', style: 'bg-red-50 text-red-700 border-red-200' },
};

function QrStageProgress({ status }: { status: QrVerificationStatus }) {
  const stepIndex =
    status === 'COLLECTED' ? 2 : status === 'VERIFIED' ? 1 : status === 'PENDING' ? 0 : -1;
  const stages = ['Pending Scan', 'Verified', 'Collected'];
  const fillPercent = stepIndex === 2 ? '100%' : stepIndex === 1 ? '55%' : stepIndex === 0 ? '18%' : '0%';

  return (
    <div className="space-y-2 pt-1">
      <div className="h-2 w-full rounded-full bg-[#EAF2EE] overflow-hidden">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: fillPercent }}
          transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
          className={`h-full rounded-full ${
            stepIndex < 0
              ? 'bg-red-500'
              : 'bg-gradient-to-r from-[#16866A] to-[#123D32]'
          }`}
        />
      </div>
      <div className="flex items-center justify-between text-[11px] font-medium">
        {stages.map((label, idx) => {
          const reached = stepIndex >= idx;
          return (
            <span
              key={label}
              className={
                reached
                  ? 'text-[#123D32] font-semibold'
                  : 'text-[#52605A]/70'
              }
            >
              {label}
            </span>
          );
        })}
      </div>
    </div>
  );
}

export function QrVerificationModule({
  onOpenCertificates,
}: {
  onOpenCertificates?: () => void;
}) {
  const { profile } = useAuth();
  const uid = profile?.uid || '';
  const role = profile?.role || 'household';
  const isNgoAuthorized = role === 'ngo' || role === 'admin';

  const [tab, setTab] = useState<'donor_qr' | 'ngo_scanner'>(
    isNgoAuthorized ? 'ngo_scanner' : 'donor_qr'
  );

  // Data state
  const [myListings, setMyListings] = useState<DonationListing[]>([]);
  const [donorVerifications, setDonorVerifications] = useState<DonationVerificationRecord[]>([]);
  const [ngoVerifications, setNgoVerifications] = useState<DonationVerificationRecord[]>([]);
  const [qrImages, setQrImages] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [issuingId, setIssuingId] = useState<string | null>(null);

  // Modal QR preview
  const [previewRecord, setPreviewRecord] = useState<DonationVerificationRecord | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // NGO Scanner state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const qrFileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [manualPayload, setManualPayload] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [collecting, setCollecting] = useState(false);

  const [scanError, setScanError] = useState<string | null>(null);
  const [scanSuccess, setScanSuccess] = useState<string | null>(null);
  const [verifiedRecord, setVerifiedRecord] = useState<DonationVerificationRecord | null>(null);
  const [ngoVerifiedFlag, setNgoVerifiedFlag] = useState<boolean>(false);
  const [issuedCert, setIssuedCert] = useState<DonationCertificateRecord | null>(null);
  const [justCollectedId, setJustCollectedId] = useState<string | null>(null);

  const loadData = async () => {
    if (!uid) return;
    setLoading(true);
    try {
      const [listings, dVers, nVerified, nCollected] = await Promise.all([
        listDocs<DonationListing>('donation_listings', [where('donorId', '==', uid)]),
        listDocs<DonationVerificationRecord>('donation_verifications', [where('donorId', '==', uid)]),
        isNgoAuthorized
          ? listDocs<DonationVerificationRecord>('donation_verifications', [where('verifiedByNgoId', '==', uid)])
          : Promise.resolve([]),
        isNgoAuthorized
          ? listDocs<DonationVerificationRecord>('donation_verifications', [where('collectedByNgoId', '==', uid)])
          : Promise.resolve([]),
      ]);
      setMyListings(listings);
      setDonorVerifications(dVers);

      const ngoMap = new Map<string, DonationVerificationRecord>();
      [...nVerified, ...nCollected].forEach((r) => ngoMap.set(r.id, r));
      setNgoVerifications(Array.from(ngoMap.values()));
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Failed to load QR verification records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [uid]);

  // Dynamically generate QR images for every verification record
  useEffect(() => {
    const all = [...donorVerifications, ...ngoVerifications];
    all.forEach((v) => {
      if (!qrImages[v.id]) {
        const payload = buildQrPayloadFromVerification(v);
        generateQrDataUrl(payload, 240)
          .then((url) => setQrImages((prev) => ({ ...prev, [v.id]: url })))
          .catch(() => {});
      }
    });
  }, [donorVerifications, ngoVerifications]);

  const stopCamera = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const handleVerifyPayload = async (rawPayload: string) => {
    if (!rawPayload.trim()) return;
    setVerifying(true);
    setScanError(null);
    setScanSuccess(null);
    setIssuedCert(null);
    try {
      const res = await verificationApi.verifyQrScan(rawPayload);
      setVerifiedRecord(res.verification);
      setNgoVerifiedFlag(res.ngoVerified);
      setScanSuccess(res.message);
      await loadData();
    } catch (err: any) {
      setVerifiedRecord(err?.payload?.verification || null);
      setScanError(err instanceof Error ? err.message : 'QR verification failed.');
    } finally {
      setVerifying(false);
    }
  };

  const startCameraScanner = async () => {
    setScanError(null);
    setScanSuccess(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setScanError('Camera access is not supported in this browser. Use "Scan QR Image File" or paste the QR payload.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);

      setTimeout(() => {
        if (!videoRef.current) return;
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});

        timerRef.current = window.setInterval(() => {
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (!video || !canvas || video.readyState < 2) return;
          const w = video.videoWidth;
          const h = video.videoHeight;
          if (!w || !h) return;
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) return;
          ctx.drawImage(video, 0, 0, w, h);
          const imgData = ctx.getImageData(0, 0, w, h);
          const code = jsQR(imgData.data, imgData.width, imgData.height);
          if (code && code.data) {
            stopCamera();
            setManualPayload(code.data);
            void handleVerifyPayload(code.data);
          }
        }, 200);
      }, 100);
    } catch {
      setScanError(
        'Camera permission was denied or no webcam was found. You can upload a QR image PNG or paste the QR payload below.'
      );
      stopCamera();
    }
  };

  const handleUploadQrImage = async (file: File | null) => {
    if (!file) return;
    setScanError(null);
    setScanSuccess(null);
    try {
      const decoded = await decodeQrFromImageFile(file);
      setManualPayload(decoded);
      await handleVerifyPayload(decoded);
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Could not decode QR code from image.');
    } finally {
      if (qrFileInputRef.current) qrFileInputRef.current.value = '';
    }
  };

  const handleMarkCollected = async () => {
    if (!verifiedRecord) return;
    setCollecting(true);
    setScanError(null);
    setScanSuccess(null);
    try {
      const res = await verificationApi.collectVerifiedDonation(
        verifiedRecord.listingId,
        verifiedRecord.qrToken
      );
      setVerifiedRecord(res.verification);
      setIssuedCert(res.certificate);
      setJustCollectedId(res.verification.id);
      setScanSuccess(res.message);
      await loadData();
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Could not mark donation as collected.');
    } finally {
      setCollecting(false);
    }
  };

  const handleIssueQrForListing = async (listingId: string) => {
    setIssuingId(listingId);
    setScanError(null);
    try {
      await verificationApi.issueQrPass(listingId);
      await loadData();
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Failed to issue QR pass.');
    } finally {
      setIssuingId(null);
    }
  };

  const handleInvalidateQr = async (ver: DonationVerificationRecord) => {
    try {
      await updateRecord('donation_verifications', ver.id, { verificationStatus: 'INVALIDATED' });
      await loadData();
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Could not invalidate QR pass.');
    }
  };

  const handleDownloadQrPng = async (ver: DonationVerificationRecord) => {
    const dataUrl = qrImages[ver.id] || (await generateQrDataUrl(buildQrPayloadFromVerification(ver), 320));
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `FoodBridge_QR_${ver.donationId}.png`;
    link.click();
  };

  const handleCopyPayload = async (ver: DonationVerificationRecord) => {
    const payload = buildQrPayloadFromVerification(ver);
    await navigator.clipboard?.writeText(payload).catch(() => {});
    setCopiedId(ver.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const verificationByListingId = useMemo(() => {
    const map = new Map<string, DonationVerificationRecord>();
    donorVerifications.forEach((v) => map.set(v.listingId, v));
    return map;
  }, [donorVerifications]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#202A26]">
            QR Donation Verification System
          </h1>
          <p className="text-sm text-[#52605A]">
            Cryptographic QR passes for food donations with camera scanning, status tracking (Pending &rarr; Verified &rarr; Collected), and duplicate prevention.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white border border-[#123D32]/12 rounded-xl shadow-2xs w-fit">
          <button
            type="button"
            onClick={() => {
              stopCamera();
              setTab('donor_qr');
            }}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              tab === 'donor_qr' ? 'bg-[#123D32] text-white' : 'text-[#52605A] hover:text-[#202A26]'
            }`}
          >
            Donor QR Passes ({donorVerifications.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('ngo_scanner')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              tab === 'ngo_scanner' ? 'bg-[#123D32] text-white' : 'text-[#52605A] hover:text-[#202A26]'
            }`}
          >
            NGO QR Scanner
          </button>
        </div>
      </div>

      {scanError && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{scanError}</span>
        </div>
      )}
      {scanSuccess && (
        <div className="p-3.5 rounded-xl bg-[#EAF2EE] border border-[#123D32]/20 text-xs text-[#123D32] flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#16866A]" />
          <span>{scanSuccess}</span>
        </div>
      )}

      {/* DONOR QR PASSES TAB */}
      <AnimatePresence mode="wait">
      {tab === 'donor_qr' && (
        <motion.div
          key="donor-qr-tab"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-6"
        >
          <div className="bg-white border border-[#123D32]/12 rounded-2xl p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#202A26] flex items-center gap-2">
                  <QrCode className="w-5 h-5 text-[#16866A]" />
                  My Donation QR Passes
                </h2>
                <p className="text-xs text-[#52605A]">
                  Each QR code encodes only your unique Donation ID and signed verification token—never personal contact information.
                </p>
              </div>
              <button
                type="button"
                onClick={loadData}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#123D32]/15 rounded-lg hover:bg-[#F7F8F3] text-[#123D32] cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Refresh
              </button>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[1, 2].map((i) => (
                  <div key={i} className="h-40 rounded-xl bg-[#EAF2EE] animate-pulse" />
                ))}
              </div>
            ) : myListings.length === 0 ? (
              <div className="py-10 text-center border border-dashed border-[#123D32]/20 rounded-xl bg-[#F7F8F3]">
                <p className="text-sm font-medium text-[#202A26]">No food donations submitted yet</p>
                <p className="text-xs text-[#52605A] mt-1">
                  Submit a surplus donation in <strong>Donation &amp; Rescue</strong> and its unique Donation ID &amp; QR code will be created automatically.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {myListings.map((listing) => {
                  const ver = verificationByListingId.get(listing.id);
                  const badge = ver ? VERIFICATION_BADGE[ver.verificationStatus] : null;
                  const canIssue = !ver && !['CANCELLED', 'REJECTED', 'EXPIRED'].includes(listing.status);

                  return (
                    <div
                      key={listing.id}
                      className="p-4 rounded-2xl bg-[#F7F8F3] border border-[#123D32]/12 flex flex-col sm:flex-row gap-4 justify-between"
                    >
                      <div className="space-y-2 flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          {ver && (
                            <span className="font-mono text-[11px] font-bold text-[#123D32] bg-[#EAF2EE] px-2 py-0.5 rounded">
                              {ver.donationId}
                            </span>
                          )}
                          {badge && (
                            <span className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${badge.style}`}>
                              {badge.label}
                            </span>
                          )}
                        </div>
                        <p className="font-semibold text-sm text-[#202A26] truncate">
                          {listing.foodName} ({listing.quantity} {listing.unit} &middot; {listing.quantityKg} kg)
                        </p>
                        <p className="text-xs text-[#52605A]">
                          {listing.category} &middot; Deadline: {listing.collectionDeadline.replace('T', ' ')}
                        </p>
                        {ver?.collectedByNgoName && (
                          <p className="text-xs text-[#16866A] font-medium">
                            Collected by: {ver.collectedByNgoName}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {ver ? (
                            <>
                              <button
                                type="button"
                                onClick={() => setPreviewRecord(ver)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-white border border-[#123D32]/20 text-[#202A26] rounded-lg hover:bg-[#EAF2EE] cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5 text-[#16866A]" /> Display QR
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDownloadQrPng(ver)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-[#123D32] text-white rounded-lg hover:bg-[#195042] cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" /> Download QR
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCopyPayload(ver)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-white border border-[#123D32]/20 text-[#202A26] rounded-lg hover:bg-[#EAF2EE] cursor-pointer"
                              >
                                <ClipboardCopy className="w-3.5 h-3.5" />
                                {copiedId === ver.id ? 'Copied!' : 'Copy Payload'}
                              </button>
                              {ver.verificationStatus === 'PENDING' && (
                                <button
                                  type="button"
                                  onClick={() => handleInvalidateQr(ver)}
                                  className="px-2.5 py-1.5 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer"
                                >
                                  Invalidate
                                </button>
                              )}
                              {ver.verificationStatus === 'COLLECTED' && ver.certificateId && onOpenCertificates && (
                                <button
                                  type="button"
                                  onClick={onOpenCertificates}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-[#FBF6EA] text-[#8B6B28] border border-[#D9B66F]/60 rounded-lg hover:bg-[#D9B66F]/25 cursor-pointer"
                                >
                                  <Award className="w-3.5 h-3.5" /> Certificate ({ver.certificateId})
                                </button>
                              )}
                            </>
                          ) : canIssue ? (
                            <button
                              type="button"
                              disabled={issuingId === listing.id}
                              onClick={() => handleIssueQrForListing(listing.id)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#16866A] text-white rounded-lg hover:bg-[#126D56] disabled:opacity-50 cursor-pointer"
                            >
                              <QrCode className="w-3.5 h-3.5" />
                              {issuingId === listing.id ? 'Generating...' : 'Generate Unique QR Pass'}
                            </button>
                          ) : (
                            <span className="text-xs text-[#52605A]">Listing status: {listing.status}</span>
                          )}
                        </div>
                      </div>

                      {ver && qrImages[ver.id] && (
                        <div className="shrink-0 flex flex-col items-center justify-center bg-white p-2 rounded-xl border border-[#123D32]/15 w-28 h-28 self-start shadow-2xs">
                          <img
                            src={qrImages[ver.id]}
                            alt={`QR code for ${ver.donationId}`}
                            className="w-24 h-24 object-contain"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </motion.div>
      )}

      {/* NGO QR SCANNER TAB */}
      {tab === 'ngo_scanner' && (
        <motion.div
          key="ngo-scanner-tab"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-6"
        >
          {!isNgoAuthorized ? (
            <div className="bg-white border border-[#D9B66F]/60 rounded-2xl p-6 space-y-2 text-xs text-[#8B6B28]">
              <p className="font-semibold text-sm flex items-center gap-2 text-[#202A26]">
                <AlertTriangle className="w-4 h-4 text-[#D9B66F]" />
                NGO Authorization Required for Scanning
              </p>
              <p>
                Your account role is currently <strong>{role}</strong>. Only authorized NGO / Food Bank accounts (or Platform Admins) can scan donor QR codes, verify tokens, and confirm collection. Switch to the <strong>Donor QR Passes</strong> tab to generate and download QR passes for your food donations.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Scanner Controls */}
              <div className="lg:col-span-6 bg-white border border-[#123D32]/12 rounded-2xl p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-semibold text-[#202A26] flex items-center gap-2">
                    <Camera className="w-5 h-5 text-[#16866A]" />
                    NGO Camera QR Scanner
                  </h2>
                  {cameraActive ? (
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-red-50 text-red-700 border border-red-200 rounded-lg cursor-pointer"
                    >
                      <CameraOff className="w-3.5 h-3.5" /> Stop Camera
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={startCameraScanner}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#123D32] text-white rounded-lg hover:bg-[#195042] cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" /> Start Camera Scan
                    </button>
                  )}
                </div>

                <div className="relative rounded-xl overflow-hidden bg-[#0B241E] border border-[#123D32]/40 aspect-video flex items-center justify-center">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
                  />
                  <canvas ref={canvasRef} className="hidden" />
                  {!cameraActive && (
                    <div className="text-center p-6 space-y-2">
                      <QrCode className="w-10 h-10 text-[#D9B66F]/80 mx-auto" />
                      <p className="text-xs text-[#EAF2EE]/85">
                        Click <strong>Start Camera Scan</strong> to point your device camera at a donor&apos;s QR code, or upload a QR PNG below.
                      </p>
                    </div>
                  )}
                  {cameraActive && (
                    <div className="pointer-events-none absolute inset-0 m-8 rounded-xl border border-[#D9B66F]/70 shadow-[0_0_24px_rgba(217,182,111,0.22)]">
                      <span className="absolute -top-0.5 -left-0.5 w-4 h-4 border-t-2 border-l-2 border-[#D9B66F] rounded-tl-sm" />
                      <span className="absolute -top-0.5 -right-0.5 w-4 h-4 border-t-2 border-r-2 border-[#D9B66F] rounded-tr-sm" />
                      <span className="absolute -bottom-0.5 -left-0.5 w-4 h-4 border-b-2 border-l-2 border-[#D9B66F] rounded-bl-sm" />
                      <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 border-b-2 border-r-2 border-[#D9B66F] rounded-br-sm" />
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={qrFileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => handleUploadQrImage(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => qrFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#F7F8F3] border border-[#123D32]/20 rounded-lg hover:bg-[#EAF2EE] text-[#123D32] cursor-pointer"
                  >
                    <FileUp className="w-4 h-4 text-[#16866A]" /> Scan QR Image File (PNG/JPG)
                  </button>
                </div>

                <div className="pt-3 border-t border-[#123D32]/10 space-y-2">
                  <label className="block text-xs font-medium text-[#202A26]">
                    Or Paste Scanned QR Payload
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={manualPayload}
                      onChange={(e) => setManualPayload(e.target.value)}
                      placeholder='{"v":1,"type":"FOODBRIDGE_DONATION",...}'
                      className="flex-1 px-3 py-2 text-xs font-mono border border-[#123D32]/15 rounded-lg bg-[#F7F8F3] text-[#202A26]"
                    />
                    <button
                      type="button"
                      disabled={verifying || !manualPayload.trim()}
                      onClick={() => handleVerifyPayload(manualPayload)}
                      className="px-4 py-2 bg-[#16866A] text-white text-xs font-semibold rounded-lg hover:bg-[#126D56] disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      {verifying ? 'Verifying...' : 'Verify Token'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Verification Result & Collection Confirmation */}
              <div className="lg:col-span-6 relative bg-white border border-[#123D32]/12 rounded-2xl p-6 shadow-xs space-y-4 overflow-hidden">
                {justCollectedId && verifiedRecord?.id === justCollectedId && (
                  <ParticleSuccessBurst triggerKey={justCollectedId} />
                )}
                <h2 className="font-display text-lg font-semibold text-[#202A26] flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[#16866A]" />
                  Verification &amp; Collection Confirmation
                </h2>

                {!verifiedRecord ? (
                  <div className="py-12 text-center border border-dashed border-[#123D32]/20 rounded-xl bg-[#F7F8F3] space-y-2">
                    <PackageCheck className="w-8 h-8 text-[#16866A]/45 mx-auto" />
                    <p className="text-sm font-medium text-[#202A26]">Awaiting QR Scan</p>
                    <p className="text-xs text-[#52605A] max-w-sm mx-auto">
                      Scan a donor&apos;s QR pass to validate authenticity, inspect food details, transition status from Pending &rarr; Verified &rarr; Collected, and auto-issue the Donation Certificate.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="p-4 rounded-xl bg-[#F7F8F3] border border-[#123D32]/12 space-y-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono font-bold text-[#123D32]">
                          {verifiedRecord.donationId}
                        </span>
                        <span
                          className={`font-semibold px-2.5 py-0.5 rounded border ${
                            VERIFICATION_BADGE[verifiedRecord.verificationStatus].style
                          }`}
                        >
                          {VERIFICATION_BADGE[verifiedRecord.verificationStatus].label}
                        </span>
                      </div>

                      <QrStageProgress status={verifiedRecord.verificationStatus} />

                      <p className="font-display text-base font-semibold text-[#202A26] pt-1">
                        {verifiedRecord.foodName}
                      </p>
                      <div className="grid grid-cols-2 gap-2 text-[#52605A]">
                        <p>
                          <strong>Donor:</strong> {verifiedRecord.donorName}
                        </p>
                        <p>
                          <strong>Category:</strong> {verifiedRecord.category}
                        </p>
                        <p>
                          <strong>Quantity:</strong> {verifiedRecord.quantity} {verifiedRecord.unit} (
                          {verifiedRecord.quantityKg} kg)
                        </p>
                        <p>
                          <strong>Donation Date:</strong> {verifiedRecord.donationDate}
                        </p>
                      </div>
                      <p className="text-[#52605A]">
                        <strong>Pickup Location:</strong> {verifiedRecord.pickupAddress}
                      </p>
                      <p className="text-[11px] text-[#52605A]">
                        NGO Account Status:{' '}
                        <strong className={ngoVerifiedFlag ? 'text-[#16866A]' : 'text-[#8B6B28]'}>
                          {ngoVerifiedFlag ? 'Verified NGO Partner' : 'Authorized NGO Role (Pending Admin Badge)'}
                        </strong>
                      </p>
                    </div>

                    {verifiedRecord.verificationStatus === 'VERIFIED' && (
                      <button
                        type="button"
                        disabled={collecting}
                        onClick={handleMarkCollected}
                        className="w-full py-3 px-4 bg-[#16866A] text-white text-sm font-semibold rounded-xl hover:bg-[#126D56] disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        {collecting
                          ? 'Confirming Collection & Issuing Certificate...'
                          : 'Confirm Handover & Mark as Collected'}
                      </button>
                    )}

                    {verifiedRecord.verificationStatus === 'COLLECTED' && (
                      <div className="p-4 rounded-xl bg-[#EAF2EE] border border-[#16866A]/30 space-y-2 text-xs text-[#123D32]">
                        <p className="font-semibold flex items-center gap-1.5">
                          <Award className="w-4 h-4 text-[#D9B66F]" />
                          Collection Verified &amp; Certificate Issued!
                        </p>
                        <p>
                          Certificate ID:{' '}
                          <strong className="font-mono">
                            {issuedCert?.certificateId || verifiedRecord.certificateId}
                          </strong>
                        </p>
                        {onOpenCertificates && (
                          <button
                            type="button"
                            onClick={onOpenCertificates}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#123D32] text-white font-semibold rounded-lg hover:bg-[#195042] cursor-pointer"
                          >
                            View &amp; Download Certificate PDF
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {ngoVerifications.length > 0 && (
                  <div className="pt-4 border-t border-[#123D32]/10 space-y-2">
                    <p className="text-xs font-semibold text-[#202A26]">
                      Recent NGO QR Verifications ({ngoVerifications.length})
                    </p>
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {ngoVerifications.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setVerifiedRecord(item)}
                          className="w-full text-left p-2.5 rounded-lg bg-[#F7F8F3] border border-[#123D32]/12 hover:border-[#16866A] flex items-center justify-between text-xs cursor-pointer"
                        >
                          <span className="font-medium text-[#202A26] truncate">
                            {item.donationId} &middot; {item.foodName}
                          </span>
                          <span className="font-mono text-[11px] font-semibold text-[#16866A] shrink-0">
                            {item.verificationStatus}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </motion.div>
      )}
      </AnimatePresence>

      {/* Enlarged QR Pass Modal */}
      <AnimatePresence>
      {previewRecord && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-[#092019]/65 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="bg-white rounded-2xl border-2 border-[#123D32] max-w-sm w-full overflow-hidden shadow-2xl"
          >
            <div className="bg-[#123D32] text-white px-5 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <QrCode className="w-4 h-4 text-[#D9B66F]" />
                <span className="font-mono text-xs font-bold tracking-wider">
                  {previewRecord.donationId}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewRecord(null)}
                className="p-1 text-white/75 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-center">
              <h3 className="font-display text-lg font-semibold text-[#202A26]">
                {previewRecord.foodName}
              </h3>
              {qrImages[previewRecord.id] && (
                <div className="mx-auto w-fit p-3 rounded-2xl bg-[#F7F8F3] border border-[#123D32]/15 shadow-xs">
                  <img
                    src={qrImages[previewRecord.id]}
                    alt={`Donation QR ${previewRecord.donationId}`}
                    className="w-56 h-56 mx-auto rounded-lg bg-white p-2 object-contain"
                  />
                </div>
              )}
              <p className="text-xs text-[#52605A]">
                Present this QR code to the authorized NGO at collection time. Status:{' '}
                <strong className="text-[#123D32]">{previewRecord.verificationStatus}</strong>
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadQrPng(previewRecord)}
                  className="flex-1 py-2.5 bg-[#123D32] text-white text-xs font-semibold rounded-xl hover:bg-[#195042] cursor-pointer"
                >
                  Download PNG
                </button>
                <button
                  type="button"
                  onClick={() => handleCopyPayload(previewRecord)}
                  className="flex-1 py-2.5 bg-[#F7F8F3] border border-[#123D32]/20 text-[#202A26] text-xs font-semibold rounded-xl hover:bg-[#EAF2EE] cursor-pointer"
                >
                  {copiedId === previewRecord.id ? 'Copied!' : 'Copy Payload'}
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
}
