import React, { useEffect, useState } from 'react';
import { jsPDF } from 'jspdf';
import { where } from 'firebase/firestore';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Download,
  FileUp,
  Search,
  Share2,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { GoldenLightSweep, Tilt3DStage } from './CinematicMotion';
import { useAuth } from '../context/AuthContext';
import { listDocs } from '../lib/firestoreService';
import {
  buildCertificateQrPayload,
  CertificateVerifyResponse,
  decodeQrFromImageFile,
  downloadCertificatePdf,
  generateQrDataUrl,
  verificationApi,
} from '../lib/verificationApi';
import { DonationCertificateRecord } from '../types';

export function CertificatesModule({
  initialVerifyCertId,
}: {
  initialVerifyCertId?: string;
}) {
  const { profile } = useAuth();
  const uid = profile?.uid || '';
  const prefersReduced = useReducedMotion();

  const [certificates, setCertificates] = useState<DonationCertificateRecord[]>([]);
  const [selectedCert, setSelectedCert] = useState<DonationCertificateRecord | null>(null);
  const [certQrMap, setCertQrMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadingDemo, setDownloadingDemo] = useState(false);
  const [shareMsg, setShareMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const demoIssueDate = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  // Verification Portal state
  const [tab, setTab] = useState<'gallery' | 'verify'>(
    initialVerifyCertId ? 'verify' : 'gallery'
  );
  const [verifyInputId, setVerifyInputId] = useState(initialVerifyCertId || '');
  const [verifyCode, setVerifyCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<CertificateVerifyResponse | null>(null);

  const loadCertificates = async () => {
    if (!uid) return;
    setLoading(true);
    try {
      const [asDonor, asNgo] = await Promise.all([
        listDocs<DonationCertificateRecord>('donation_certificates', [where('donorId', '==', uid)]),
        listDocs<DonationCertificateRecord>('donation_certificates', [where('ngoId', '==', uid)]),
      ]);
      const map = new Map<string, DonationCertificateRecord>();
      [...asDonor, ...asNgo].forEach((c) => map.set(c.id, c));
      const list = Array.from(map.values()).sort((a, b) =>
        String(b.collectedAt || '').localeCompare(String(a.collectedAt || ''))
      );
      setCertificates(list);
      if (list.length > 0 && !selectedCert) {
        setSelectedCert(list[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load donation certificates.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCertificates();
  }, [uid]);

  useEffect(() => {
    certificates.forEach((c) => {
      if (!certQrMap[c.certificateId]) {
        generateQrDataUrl(buildCertificateQrPayload(c), 180)
          .then((url) => setCertQrMap((prev) => ({ ...prev, [c.certificateId]: url })))
          .catch(() => {});
      }
    });
  }, [certificates]);

  useEffect(() => {
    if (initialVerifyCertId) {
      setTab('verify');
      setVerifyInputId(initialVerifyCertId);
      void handleVerifyCert(initialVerifyCertId);
    }
  }, [initialVerifyCertId]);

  const handleDownloadPdf = async (cert: DonationCertificateRecord) => {
    setDownloadingId(cert.certificateId);
    setError(null);
    try {
      await downloadCertificatePdf(cert);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF download failed.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDownloadDemoPdf = () => {
    setDownloadingDemo(true);
    setError(null);
    try {
      const doc = new jsPDF({
        orientation: 'landscape',
        unit: 'pt',
        format: 'a4',
      });

      const pageW = doc.internal.pageSize.getWidth();
      const pageH = doc.internal.pageSize.getHeight();

      // Warm ivory certificate paper background
      doc.setFillColor(252, 251, 246);
      doc.rect(0, 0, pageW, pageH, 'F');

      // Subtle diagonal SAMPLE watermark behind foreground text
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(96);
      doc.setTextColor(232, 236, 230);
      doc.text('SAMPLE', pageW / 2 - 40, pageH / 2 + 55, { align: 'center', angle: 24 });

      // Classic NGO-style double green and gold borders
      doc.setDrawColor(20, 83, 45);
      doc.setLineWidth(5);
      doc.rect(22, 22, pageW - 44, pageH - 44);

      doc.setDrawColor(184, 134, 11);
      doc.setLineWidth(1.8);
      doc.rect(32, 32, pageW - 64, pageH - 64);

      doc.setDrawColor(212, 175, 55);
      doc.setLineWidth(0.75);
      doc.rect(38, 38, pageW - 76, pageH - 76);

      // Top DEMO warning strip
      doc.setFillColor(254, 243, 199);
      doc.setDrawColor(217, 119, 6);
      doc.setLineWidth(0.75);
      doc.rect(38, 38, pageW - 76, 26, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(146, 64, 14);
      doc.text(
        'DEMO / SAMPLE / NOT VALID FOR OFFICIAL USE  •  PRESENTATION PREVIEW ONLY',
        pageW / 2,
        54,
        { align: 'center' }
      );

      // Organization header & subtitle
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(20, 83, 45);
      doc.text('SMART FOOD DONATION PLATFORM', pageW / 2, 92, { align: 'center' });

      doc.setFont('times', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(168, 121, 24);
      doc.text('CERTIFICATE OF APPRECIATION', pageW / 2, 118, { align: 'center' });

      // Main Certificate Title
      doc.setFont('times', 'bold');
      doc.setFontSize(32);
      doc.setTextColor(20, 83, 45);
      doc.text('Certificate of Food Donation', pageW / 2, 156, { align: 'center' });

      // Gold decorative rule
      doc.setDrawColor(184, 134, 11);
      doc.setLineWidth(1.5);
      doc.line(pageW / 2 - 150, 170, pageW / 2 + 150, 170);

      // Intro & Recipient Name
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(11);
      doc.setTextColor(75, 94, 82);
      doc.text('THIS CERTIFICATE IS PROUDLY AWARDED TO', pageW / 2, 200, { align: 'center' });

      doc.setFont('times', 'bolditalic');
      doc.setFontSize(30);
      doc.setTextColor(22, 34, 27);
      doc.text('Shiwang Nagle', pageW / 2, 236, { align: 'center' });

      doc.setDrawColor(212, 175, 55);
      doc.setLineWidth(1);
      doc.line(pageW / 2 - 125, 246, pageW / 2 + 125, 246);

      // Description
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(12);
      doc.setTextColor(55, 65, 81);
      const descLines = doc.splitTextToSize(
        'Presented to Shiwang Nagle for contributing towards food waste reduction and supporting people in need.',
        560
      );
      doc.text(descLines, pageW / 2, 276, { align: 'center', lineHeightFactor: 1.4 });

      // Metadata Box
      const boxX = 88;
      const boxY = 328;
      const boxW = pageW - 176;
      const boxH = 86;
      doc.setFillColor(246, 249, 244);
      doc.setDrawColor(20, 83, 45);
      doc.setLineWidth(0.8);
      doc.roundedRect(boxX, boxY, boxW, boxH, 6, 6, 'FD');

      const col1X = boxX + 26;
      const col2X = boxX + boxW / 2 + 16;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(107, 114, 128);
      doc.text('DONATION ID', col1X, boxY + 24);
      doc.text('ISSUED BY', col2X, boxY + 24);
      doc.text('ISSUE DATE', col1X, boxY + 56);
      doc.text('STATUS', col2X, boxY + 56);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(22, 34, 27);
      doc.text('DEMO-001', col1X, boxY + 40);
      doc.text('Smart Food Donation Platform', col2X, boxY + 40);
      doc.text(demoIssueDate, col1X, boxY + 72);

      doc.setTextColor(146, 64, 14);
      doc.text('DEMO / SAMPLE / NOT VALID FOR OFFICIAL USE', col2X, boxY + 72);

      // Footer Seal & Signature
      const footY = pageH - 78;

      // Left block: Issue Date
      doc.setDrawColor(156, 163, 175);
      doc.setLineWidth(0.8);
      doc.line(88, footY - 14, 268, footY - 14);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(22, 34, 27);
      doc.text(demoIssueDate, 178, footY - 22, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(75, 94, 82);
      doc.text('Issue Date', 178, footY, { align: 'center' });

      // Center Gold Emblem Seal
      doc.setFillColor(254, 243, 199);
      doc.setDrawColor(184, 134, 11);
      doc.setLineWidth(1.5);
      doc.circle(pageW / 2, footY - 18, 28, 'FD');
      doc.setDrawColor(20, 83, 45);
      doc.setLineWidth(0.75);
      doc.circle(pageW / 2, footY - 18, 23, 'S');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(146, 64, 14);
      doc.text('SAMPLE', pageW / 2, footY - 15, { align: 'center' });

      // Right block: Signature
      doc.setDrawColor(156, 163, 175);
      doc.setLineWidth(0.8);
      doc.line(pageW - 288, footY - 14, pageW - 88, footY - 14);
      doc.setFont('times', 'italic');
      doc.setFontSize(12);
      doc.setTextColor(20, 83, 45);
      doc.text('Authorized Platform Representative', pageW - 188, footY - 22, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(75, 94, 82);
      doc.text('Signature: Authorized Platform Representative', pageW - 188, footY, {
        align: 'center',
      });

      doc.save('Demo_Certificate_Shiwang_Nagle_DEMO-001.pdf');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo PDF download failed.');
    } finally {
      setDownloadingDemo(false);
    }
  };

  const handleShareCertificate = async (cert: DonationCertificateRecord) => {
    const shareUrl = `${window.location.origin}/?verifyCert=${encodeURIComponent(
      cert.certificateId
    )}&donationId=${encodeURIComponent(cert.donationId)}&listingId=${encodeURIComponent(
      cert.listingId
    )}&code=${encodeURIComponent(cert.verificationCode)}`;

    const shareText = `FoodBridge AI Verified Donation Certificate (${cert.certificateId}): ${cert.donorName} donated ${cert.quantity} ${cert.unit} (${cert.quantityKg} kg) of ${cert.foodName} collected by ${cert.ngoName}.`;

    try {
      if (navigator.share) {
        await navigator.share({
          title: `FoodBridge AI Certificate ${cert.certificateId}`,
          text: shareText,
          url: shareUrl,
        });
        setShareMsg('Certificate share sheet opened.');
        return;
      }
    } catch {
      // Fall back to clipboard copy
    }

    await navigator.clipboard?.writeText(`${shareText}\nVerify: ${shareUrl}`).catch(() => {});
    setShareMsg('Shareable certificate verification link copied to clipboard!');
    setTimeout(() => setShareMsg(null), 3500);
  };

  const handleVerifyCert = async (certIdArg?: string, codeArg?: string, donationIdArg?: string, listingIdArg?: string) => {
    const targetId = (certIdArg ?? verifyInputId).trim();
    if (!targetId) return;
    setVerifying(true);
    setVerifyResult(null);
    try {
      const res = await verificationApi.verifyCertificate({
        certificateId: targetId,
        verificationCode: (codeArg ?? verifyCode).trim() || undefined,
        donationId: donationIdArg,
        listingId: listingIdArg,
      });
      setVerifyResult(res);
    } catch (err: any) {
      setVerifyResult({
        valid: false,
        error: err instanceof Error ? err.message : 'Certificate verification failed.',
      });
    } finally {
      setVerifying(false);
    }
  };

  const handleVerifyFromQrImage = async (file: File | null) => {
    if (!file) return;
    try {
      const decoded = await decodeQrFromImageFile(file);
      const parsed = JSON.parse(decoded);
      if (parsed?.type !== 'FOODBRIDGE_CERTIFICATE' || !parsed.certificateId) {
        setVerifyResult({ valid: false, error: 'That QR code is not a FoodBridge AI Certificate QR.' });
        return;
      }
      setVerifyInputId(parsed.certificateId);
      setVerifyCode(parsed.code || '');
      await handleVerifyCert(parsed.certificateId, parsed.code, parsed.donationId, parsed.listingId);
    } catch (err) {
      setVerifyResult({
        valid: false,
        error: err instanceof Error ? err.message : 'Could not read certificate QR image.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#202A26]">
            Digital Donation Certificates
          </h1>
          <p className="text-sm text-[#52605A]">
            Official certificates issued automatically only after verified QR collection—download as PDF, share, or verify authenticity.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white border border-[#123D32]/15 rounded-xl shadow-2xs w-fit">
          <button
            type="button"
            onClick={() => setTab('gallery')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              tab === 'gallery' ? 'bg-[#123D32] text-white' : 'text-[#52605A] hover:text-[#202A26]'
            }`}
          >
            My Certificates ({certificates.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('verify')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              tab === 'verify' ? 'bg-[#123D32] text-white' : 'text-[#52605A] hover:text-[#202A26]'
            }`}
          >
            Verify Certificate
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">{error}</div>
      )}
      {shareMsg && (
        <div className="p-3.5 rounded-xl bg-[#EAF2EE] border border-[#123D32]/20 text-xs text-[#123D32]">
          {shareMsg}
        </div>
      )}

      {/* MY CERTIFICATES GALLERY & PREVIEW */}
      <AnimatePresence mode="wait">
      {tab === 'gallery' && (
        <motion.div
          key="gallery-tab"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-6"
        >
          <div className="p-4 rounded-xl bg-[#F7F8F3] border border-[#123D32]/15 text-xs text-[#52605A] flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#123D32] shrink-0" />
            <span>
              <strong>Strict Verification Policy:</strong> Certificates are generated automatically only after an authorized NGO scans the donation QR code and confirms collection (Status: <strong>Collected</strong>). Pending, rejected, or unverified donations cannot generate certificates.
            </span>
          </div>

          {loading ? (
            <div className="h-64 rounded-2xl bg-stone-100 animate-pulse" />
          ) : certificates.length === 0 ? (
            <div className="bg-white border border-dashed border-stone-300 rounded-2xl p-12 text-center space-y-2">
              <Award className="w-10 h-10 text-stone-300 mx-auto" />
              <p className="text-sm font-semibold text-[#202A26]">No donation certificates issued yet</p>
              <p className="text-xs text-[#52605A] max-w-md mx-auto">
                Once your surplus food donation is scanned and marked as <strong>Collected</strong> by an authorized NGO in QR Verification, your official PDF certificate will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Saved Certificates List */}
              <div className="lg:col-span-4 space-y-3">
                {certificates.map((c) => {
                  const active = selectedCert?.certificateId === c.certificateId;
                  return (
                    <button
                      key={c.certificateId}
                      type="button"
                      onClick={() => setSelectedCert(c)}
                      className={`w-full text-left p-4 rounded-2xl border transition-all space-y-1.5 cursor-pointer ${
                        active
                          ? 'bg-[#EAF2EE] border-[#123D32] shadow-xs'
                          : 'bg-white border-[#123D32]/15 hover:border-[#123D32]/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-bold text-[#123D32]">
                          {c.certificateId}
                        </span>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-white text-[#123D32] border border-emerald-200">
                          {c.status}
                        </span>
                      </div>
                      <p className="font-semibold text-sm text-[#202A26]">{c.foodName}</p>
                      <p className="text-xs text-[#52605A]">
                        {c.donorName} &rarr; {c.ngoName}
                      </p>
                      <p className="text-[11px] text-[#52605A] tabular-nums">
                        {c.quantityKg} kg &middot; {c.donationDate}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Official Certificate Preview Card */}
              {selectedCert && (
                <div className="lg:col-span-8 space-y-4 perspective-1200">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={selectedCert.certificateId}
                      initial={{ opacity: 0, y: 18, rotateX: 8, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, rotateX: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -12, scale: 0.98 }}
                      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                      className="preserve-3d"
                    >
                      <Tilt3DStage maxTilt={4.5} glareOpacity={0.14}>
                        <div className="relative bg-[#FCFBF8] border-4 border-[#123D32] rounded-2xl p-2 shadow-xl overflow-hidden">
                          <GoldenLightSweep sweepKey={`cert-${selectedCert.certificateId}`} />
                          <div className="relative border-2 border-amber-600/60 rounded-xl overflow-hidden">
                            {/* Header Banner */}
                            <div className="bg-[#123D32] text-white px-6 py-4 flex flex-wrap items-center justify-between gap-3">
                              <div>
                                <p className="font-display text-lg font-bold tracking-tight">
                                  {selectedCert.platformName || 'FoodBridge AI'}
                                </p>
                                <p className="text-[10px] tracking-widest uppercase text-emerald-200">
                                  Official Surplus Rescue Verification Ledger
                                </p>
                              </div>
                              <div className="text-right">
                                <p className="text-[10px] uppercase tracking-wider text-emerald-200">
                                  Certificate ID
                                </p>
                                <p className="font-mono text-xs font-bold">{selectedCert.certificateId}</p>
                              </div>
                            </div>

                      {/* Body */}
                      <div className="p-6 sm:p-8 space-y-6 text-center bg-[radial-gradient(circle_at_top,rgba(234,244,230,0.45),transparent_70%)]">
                        <div className="space-y-1">
                          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-amber-800">
                            Certificate of Verified Food Donation
                          </p>
                          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#123D32]">
                            {selectedCert.donorName}
                          </h2>
                          <p className="text-xs sm:text-sm text-[#52605A] max-w-lg mx-auto">
                            has contributed verified surplus edible food, inspected and collected via authenticated QR handover by{' '}
                            <strong className="text-[#202A26]">{selectedCert.ngoName}</strong>.
                          </p>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center text-left">
                          <div className="md:col-span-8 bg-[#EAF2EE]/75 border border-[#123D32]/15 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                            <div>
                              <p className="text-[11px] text-[#52605A]">Unique Donation ID</p>
                              <p className="font-mono font-bold text-[#123D32]">
                                {selectedCert.donationId}
                              </p>
                            </div>
                            <div>
                              <p className="text-[11px] text-[#52605A]">Donation Date</p>
                              <p className="font-semibold text-[#202A26]">{selectedCert.donationDate}</p>
                            </div>
                            <div>
                              <p className="text-[11px] text-[#52605A]">Donation Details</p>
                              <p className="font-semibold text-[#202A26]">
                                {selectedCert.foodName} ({selectedCert.category})
                              </p>
                            </div>
                            <div>
                              <p className="text-[11px] text-[#52605A]">Verified Quantity</p>
                              <p className="font-semibold text-[#202A26] tabular-nums">
                                {selectedCert.quantity} {selectedCert.unit} ({selectedCert.quantityKg} kg)
                              </p>
                            </div>
                            <div>
                              <p className="text-[11px] text-[#52605A]">Receiving NGO</p>
                              <p className="font-semibold text-[#202A26]">{selectedCert.ngoName}</p>
                            </div>
                            <div>
                              <p className="text-[11px] text-[#52605A]">Collected Timestamp</p>
                              <p className="font-semibold text-[#202A26]">
                                {new Date(selectedCert.collectedAt).toLocaleString()}
                              </p>
                            </div>
                          </div>

                          <div className="md:col-span-4 flex flex-col items-center justify-center bg-white border border-[#123D32]/15 rounded-xl p-3">
                            {certQrMap[selectedCert.certificateId] ? (
                              <img
                                src={certQrMap[selectedCert.certificateId]}
                                alt={`Verification QR for ${selectedCert.certificateId}`}
                                className="w-28 h-28 object-contain"
                              />
                            ) : (
                              <div className="w-28 h-28 bg-stone-100 animate-pulse rounded" />
                            )}
                            <p className="text-[10px] font-bold tracking-wider text-[#123D32] mt-1">
                              SCAN TO VERIFY
                            </p>
                          </div>
                        </div>

                        <div className="pt-4 border-t border-[#123D32]/15 flex flex-wrap items-center justify-between gap-4 text-[11px] text-[#52605A]">
                          <span>Platform: <strong>{selectedCert.platformName}</strong></span>
                          <span className="font-mono">Code: {selectedCert.verificationCode.slice(0, 16)}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                      </Tilt3DStage>
                    </motion.div>
                  </AnimatePresence>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={downloadingId === selectedCert.certificateId}
                      onClick={() => handleDownloadPdf(selectedCert)}
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#123D32] text-white text-xs font-semibold rounded-xl hover:bg-[#195042] disabled:opacity-50 cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      {downloadingId === selectedCert.certificateId
                        ? 'Generating PDF...'
                        : 'Download Certificate as PDF'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleShareCertificate(selectedCert)}
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-white border border-stone-300 text-[#202A26] text-xs font-semibold rounded-xl hover:bg-[#F7F8F3] cursor-pointer"
                    >
                      <Share2 className="w-4 h-4 text-[#123D32]" />
                      Share Certificate
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SEPARATE DEMO / SAMPLE CERTIFICATE FOR PRESENTATION */}
          <div className="pt-4 border-t border-[#123D32]/15 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="font-display text-lg font-semibold text-[#202A26]">
                  Sample Certificate (Demo Preview)
                </h2>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                  <AlertTriangle className="w-3 h-3" />
                  DEMO / SAMPLE / NOT VALID FOR OFFICIAL USE
                </span>
              </div>
              <p className="text-xs text-[#52605A]">
                Separate presentation sample — does not represent a verified database donation.
              </p>
            </div>

            <div className="max-w-4xl space-y-4 perspective-1200">
              {/* NGO-Style Certificate Card */}
              <motion.div
                initial={{ opacity: 0, y: 24, rotateX: 7, scale: 0.97 }}
                whileInView={{ opacity: 1, y: 0, rotateX: 0, scale: 1 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                className="preserve-3d"
              >
                <Tilt3DStage maxTilt={4.5} glareOpacity={0.14}>
                  <div className="relative bg-[#FCFBF6] border-[3px] border-[#123D32] rounded-2xl p-2 shadow-xl overflow-hidden">
                    <GoldenLightSweep sweepKey="demo-cert-shiwang" />
                    {/* Inner Gold Accent Frame */}
                    <div className="relative border-2 border-[#D9B66F]/70 rounded-xl overflow-hidden">
                      <div className="border border-[#D9B66F]/35 m-1 rounded-lg overflow-hidden relative">
                    {/* Diagonal SAMPLE Watermark */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none select-none absolute inset-0 flex items-center justify-center overflow-hidden z-10"
                    >
                      <span className="-rotate-24 text-6xl sm:text-8xl font-extrabold tracking-[0.3em] text-[#123D32]/[0.06] uppercase">
                        SAMPLE
                      </span>
                    </div>

                    {/* Top Demo Notice Banner */}
                    <div className="bg-amber-50 border-b border-amber-200 px-5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold tracking-wider text-amber-900 uppercase">
                      <span>DEMO / SAMPLE / NOT VALID FOR OFFICIAL USE</span>
                      <span className="font-mono">ID: DEMO-001</span>
                    </div>

                    {/* Certificate Header Strip */}
                    <div className="bg-gradient-to-r from-[#123D32] via-[#16866A] to-[#123D32] text-white px-6 py-4 flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#D9B66F]">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-[#D9B66F]/20 border border-[#E5C158] flex items-center justify-center shrink-0">
                          <Award className="w-5 h-5 text-[#F6DF8D]" />
                        </div>
                        <div>
                          <p className="font-display text-base sm:text-lg font-bold tracking-tight">
                            Smart Food Donation Platform
                          </p>
                          <p className="text-[10px] tracking-[0.18em] uppercase text-amber-200/90">
                            Food Rescue &amp; Community Impact Recognition
                          </p>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded bg-white/10 border border-amber-300/40 text-[10px] font-semibold tracking-wider uppercase text-amber-100">
                        Sample Preview
                      </span>
                    </div>

                    {/* Main Certificate Content */}
                    <div className="relative z-0 px-6 py-8 sm:px-10 sm:py-10 text-center space-y-6 bg-[radial-gradient(circle_at_top,rgba(229,193,88,0.12),transparent_65%)]">
                      <div className="space-y-2">
                        <p className="text-xs font-semibold uppercase tracking-[0.26em] text-[#9A6B16]">
                          Certificate of Appreciation
                        </p>
                        <h3 className="font-display text-2xl sm:text-4xl font-bold text-[#123D32] tracking-tight">
                          Certificate of Food Donation
                        </h3>
                        <div className="w-40 h-0.5 bg-gradient-to-r from-transparent via-[#D9B66F] to-transparent mx-auto mt-2" />
                      </div>

                      <div className="space-y-2.5">
                        <p className="text-[11px] uppercase tracking-[0.2em] text-[#52605A] font-medium">
                          This Certificate is Proudly Presented To
                        </p>
                        <p className="font-display text-3xl sm:text-4xl font-bold italic text-[#202A26] tracking-tight">
                          Shiwang Nagle
                        </p>
                        <div className="w-52 h-px bg-[#D9B66F]/60 mx-auto" />
                        <p className="text-sm text-[#374151] max-w-xl mx-auto leading-relaxed pt-1">
                          Presented to Shiwang Nagle for contributing towards food waste reduction and supporting people in need.
                        </p>
                      </div>

                      {/* Structured Certificate Details */}
                      <div className="bg-[#EAF2EE] border border-[#123D32]/20 rounded-xl p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-left text-xs">
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#52605A]">
                            Donation ID
                          </p>
                          <p className="font-mono font-bold text-[#123D32] mt-0.5">DEMO-001</p>
                        </div>
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#52605A]">
                            Issued By
                          </p>
                          <p className="font-semibold text-[#202A26] mt-0.5">
                            Smart Food Donation Platform
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#52605A]">
                            Issue Date
                          </p>
                          <p className="font-semibold text-[#202A26] mt-0.5">{demoIssueDate}</p>
                        </div>
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#52605A]">
                            Certificate Notice
                          </p>
                          <p className="font-bold text-amber-800 mt-0.5">
                            DEMO / SAMPLE
                          </p>
                        </div>
                      </div>

                      {/* Signature & Official-Style NGO Seal Footer */}
                      <div className="pt-4 border-t border-[#D9B66F]/30 grid grid-cols-1 sm:grid-cols-3 gap-6 items-end text-xs">
                        <div className="text-center space-y-1">
                          <p className="font-semibold text-[#202A26] pb-1 border-b border-stone-300">
                            {demoIssueDate}
                          </p>
                          <p className="text-[11px] text-[#52605A]">Issue Date</p>
                        </div>

                        <div className="flex flex-col items-center justify-center">
                          <div className="relative w-16 h-16 flex items-center justify-center">
                            <motion.div
                              aria-hidden="true"
                              animate={prefersReduced ? undefined : { rotate: 360 }}
                              transition={{ duration: 24, repeat: Infinity, ease: 'linear' }}
                              className="absolute -inset-1 rounded-full border border-dashed border-[#D9B66F]/60"
                            />
                            <div className="w-16 h-16 rounded-full bg-amber-50 border-2 border-[#D9B66F] flex flex-col items-center justify-center shadow-2xs relative z-10">
                              <Award className="w-5 h-5 text-[#9A6B16]" />
                              <span className="text-[8px] font-extrabold tracking-widest text-amber-900 uppercase">
                                SAMPLE
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="text-center space-y-1">
                          <p className="font-display italic font-semibold text-sm text-[#123D32] pb-1 border-b border-stone-300">
                            Authorized Platform Representative
                          </p>
                          <p className="text-[11px] text-[#52605A]">
                            Signature: Authorized Platform Representative
                          </p>
                        </div>
                      </div>

                      <p className="text-[10px] font-bold tracking-wider uppercase text-amber-800 bg-amber-50/90 border border-amber-200 rounded-lg py-1.5 px-3 inline-block">
                        DEMO / SAMPLE / NOT VALID FOR OFFICIAL USE
                      </p>
                    </div>
                  </div>
                </div>
              </div>
                </Tilt3DStage>
              </motion.div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={downloadingDemo}
                  onClick={handleDownloadDemoPdf}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#123D32] text-white text-xs font-semibold rounded-xl hover:bg-[#195042] disabled:opacity-50 cursor-pointer shadow-xs"
                >
                  <Download className="w-4 h-4" />
                  {downloadingDemo ? 'Generating Demo PDF...' : 'Download PDF'}
                </button>
                <span className="text-[11px] text-[#52605A]">
                  Downloads sample PDF (<code>Demo_Certificate_Shiwang_Nagle_DEMO-001.pdf</code>) marked DEMO / SAMPLE.
                </span>
              </div>
            </div>
          </div>
        </motion.div>
      )}

      {/* VERIFY CERTIFICATE PORTAL */}
      {tab === 'verify' && (
        <motion.div
          key="verify-tab"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          className="bg-white border border-[#123D32]/12 rounded-2xl p-6 shadow-xs space-y-5 max-w-3xl"
        >
          <div>
            <h2 className="font-display text-lg font-semibold text-[#202A26] flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#123D32]" />
              Certificate Authenticity Verification
            </h2>
            <p className="text-xs text-[#52605A]">
              Verify a Certificate ID or upload the certificate&apos;s verification QR image to confirm it was issued for a real collected donation.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <input
              type="text"
              value={verifyInputId}
              onChange={(e) => setVerifyInputId(e.target.value)}
              placeholder="Enter Certificate ID (e.g. FB-CERT-20261206-A1B2C3)"
              className="sm:col-span-6 px-3.5 py-2.5 text-xs font-mono border border-stone-300 rounded-xl"
            />
            <input
              type="text"
              value={verifyCode}
              onChange={(e) => setVerifyCode(e.target.value)}
              placeholder="Optional verification code"
              className="sm:col-span-3 px-3.5 py-2.5 text-xs font-mono border border-stone-300 rounded-xl"
            />
            <button
              type="button"
              disabled={verifying || !verifyInputId.trim()}
              onClick={() => handleVerifyCert()}
              className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[#123D32] text-white text-xs font-semibold rounded-xl hover:bg-[#195042] disabled:opacity-50 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              {verifying ? 'Checking...' : 'Verify Now'}
            </button>
          </div>

          <div>
            <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-[#F7F8F3] border border-stone-300 rounded-xl hover:bg-[#EAF2EE] text-[#123D32] cursor-pointer">
              <FileUp className="w-4 h-4" />
              Verify by Uploading Certificate QR Image
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => handleVerifyFromQrImage(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>
          </div>

          <AnimatePresence mode="wait">
          {verifyResult && (
            <motion.div
              key={`${verifyResult.valid}-${verifyResult.certificate?.certificateId || verifyResult.error || 'res'}`}
              initial={{ opacity: 0, y: 10, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              className={`p-4 rounded-xl border text-xs space-y-2 ${
                verifyResult.valid
                  ? 'bg-emerald-50 border-emerald-200 text-[#123D32]'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              <p className="font-semibold flex items-center gap-2 text-sm">
                {verifyResult.valid ? (
                  <motion.span
                    initial={{ scale: 0.5, rotate: -20 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ type: 'spring', stiffness: 320, damping: 18 }}
                    className="inline-flex"
                  >
                    <CheckCircle2 className="w-4 h-4 text-[#123D32]" />
                  </motion.span>
                ) : (
                  <ShieldAlert className="w-4 h-4 text-red-700" />
                )}
                {verifyResult.valid
                  ? verifyResult.message || 'Certificate Verified Authentic'
                  : verifyResult.error || 'Certificate Invalid'}
              </p>
              {verifyResult.certificate && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-emerald-200/70">
                  <p><strong>Certificate ID:</strong> {verifyResult.certificate.certificateId}</p>
                  <p><strong>Donation ID:</strong> {verifyResult.certificate.donationId}</p>
                  <p><strong>Donor:</strong> {verifyResult.certificate.donorName}</p>
                  <p><strong>NGO:</strong> {verifyResult.certificate.ngoName}</p>
                  <p>
                    <strong>Food Rescued:</strong> {verifyResult.certificate.foodName} (
                    {verifyResult.certificate.quantityKg} kg)
                  </p>
                  <p><strong>Date:</strong> {verifyResult.certificate.donationDate}</p>
                </div>
              )}
            </motion.div>
          )}
          </AnimatePresence>
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
}
