import jsQR from 'jsqr';
import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import { auth } from '../firebase';
import { DonationCertificateRecord, DonationVerificationRecord } from '../types';

async function postJson<T>(
  endpoint: string,
  payload: Record<string, unknown>,
  requireAuth = true
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  const user = auth.currentUser;
  if (requireAuth && !user) {
    throw new Error('Please sign in to access this FoodBridge AI feature.');
  }
  if (user) {
    const token = await user.getIdToken();
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err: any = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.payload = data;
    throw err;
  }
  return data as T;
}

export interface NgoFinderAiMatch {
  ngoId: string;
  organizationName: string;
  matchScore: number;
  suitabilityLabel: string;
  reason: string;
  isDemoSample: boolean;
}

export interface NgoFinderAiResult {
  summary: string;
  matches: NgoFinderAiMatch[];
}

export interface QrIssueResponse {
  verification: DonationVerificationRecord;
  qrPayload: string;
  alreadyIssued: boolean;
}

export interface QrVerifyResponse {
  status: 'VERIFIED';
  ngoVerified: boolean;
  message: string;
  verification: DonationVerificationRecord;
}

export interface QrCollectResponse {
  status: 'COLLECTED';
  message: string;
  verification: DonationVerificationRecord;
  certificate: DonationCertificateRecord;
}

export interface CertificateVerifyResponse {
  valid: boolean;
  source?: 'database' | 'cryptographic_signature';
  message?: string;
  error?: string;
  certificate?: DonationCertificateRecord;
}

export const verificationApi = {
  findSuitableNgos: (payload: {
    foodName: string;
    category: string;
    quantityKg: number;
    urgencyHours: number;
    donorLat?: number;
    donorLng?: number;
    donorCity?: string;
    ngos: unknown[];
  }) => postJson<NgoFinderAiResult>('/api/ai/ngo-finder', payload, true),

  issueQrPass: (listingId: string) =>
    postJson<QrIssueResponse>('/api/qr/issue', { listingId }, true),

  verifyQrScan: (rawQrData: string) =>
    postJson<QrVerifyResponse>('/api/qr/verify', { rawQrData }, true),

  collectVerifiedDonation: (listingId: string, token: string) =>
    postJson<QrCollectResponse>('/api/qr/collect', { listingId, token }, true),

  verifyCertificate: (payload: {
    certificateId: string;
    verificationCode?: string;
    donationId?: string;
    listingId?: string;
  }) => postJson<CertificateVerifyResponse>('/api/certificates/verify', payload, false),
};

export function buildQrPayloadFromVerification(v: DonationVerificationRecord): string {
  return JSON.stringify({
    v: 1,
    type: 'FOODBRIDGE_DONATION',
    donationId: v.donationId,
    listingId: v.listingId,
    token: v.qrToken,
    sig: v.qrSignature,
  });
}

export function buildCertificateQrPayload(cert: DonationCertificateRecord): string {
  return JSON.stringify({
    v: 1,
    type: 'FOODBRIDGE_CERTIFICATE',
    certificateId: cert.certificateId,
    donationId: cert.donationId,
    listingId: cert.listingId,
    code: cert.verificationCode,
  });
}

export async function generateQrDataUrl(text: string, width = 240): Promise<string> {
  return QRCode.toDataURL(text, {
    width,
    margin: 2,
    color: {
      dark: '#14532D',
      light: '#FFFFFF',
    },
  });
}

export async function decodeQrFromImageFile(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read uploaded image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Invalid image file selected.'));
    el.src = dataUrl;
  });

  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable for QR decoding.');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const decoded = jsQR(imageData.data, imageData.width, imageData.height);
  if (!decoded || !decoded.data) {
    throw new Error('No readable QR code found in that image.');
  }
  return decoded.data;
}

export async function downloadCertificatePdf(cert: DonationCertificateRecord): Promise<void> {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'pt',
    format: 'a4',
  });

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  // Warm cream background
  doc.setFillColor(252, 251, 248);
  doc.rect(0, 0, pageW, pageH, 'F');

  // Outer forest green border & inner subtle gold accent border
  doc.setDrawColor(20, 83, 45);
  doc.setLineWidth(4);
  doc.rect(24, 24, pageW - 48, pageH - 48);

  doc.setDrawColor(180, 132, 44);
  doc.setLineWidth(1.5);
  doc.rect(34, 34, pageW - 68, pageH - 68);

  // Header brand strip
  doc.setFillColor(20, 83, 45);
  doc.rect(34, 34, pageW - 68, 72, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text(cert.platformName || 'FoodBridge AI', 56, 70);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(214, 244, 210);
  doc.text('WASTE LESS. FEED MORE. TURN WASTE INTO RESOURCES.', 56, 88);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(255, 255, 255);
  doc.text(`CERTIFICATE ID: ${cert.certificateId}`, pageW - 56, 75, { align: 'right' });

  // Main Title
  doc.setTextColor(22, 34, 27);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(28);
  doc.text('CERTIFICATE OF VERIFIED FOOD DONATION', pageW / 2, 152, { align: 'center' });

  doc.setDrawColor(62, 163, 38);
  doc.setLineWidth(2);
  doc.line(pageW / 2 - 140, 166, pageW / 2 + 140, 166);

  // Intro & Donor Name
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  doc.setTextColor(75, 94, 82);
  doc.text('This digital certificate officially recognizes and certifies that', pageW / 2, 198, {
    align: 'center',
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(24);
  doc.setTextColor(20, 83, 45);
  doc.text(cert.donorName, pageW / 2, 232, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  doc.setTextColor(75, 94, 82);
  doc.text(
    'contributed verified surplus edible food, safely inspected and collected via QR handover by',
    pageW / 2,
    260,
    { align: 'center' }
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(22, 34, 27);
  doc.text(cert.ngoName, pageW / 2, 288, { align: 'center' });

  // Structured Donation Summary Box
  const boxX = 64;
  const boxY = 314;
  const boxW = pageW - 270;
  const boxH = 148;
  doc.setFillColor(234, 244, 230);
  doc.setDrawColor(20, 83, 45);
  doc.setLineWidth(0.75);
  doc.roundedRect(boxX, boxY, boxW, boxH, 8, 8, 'FD');

  const rows: [string, string][] = [
    ['Unique Donation ID', cert.donationId],
    ['Donation Item', `${cert.foodName} (${cert.category})`],
    ['Verified Quantity', `${cert.quantity} ${cert.unit} (${cert.quantityKg} kg rescued)`],
    ['Donation Date', cert.donationDate],
    ['Collection Verified', cert.collectedAt ? new Date(cert.collectedAt).toLocaleString() : cert.donationDate],
    ['Verification Status', `VERIFIED & COLLECTED (${cert.status})`],
  ];

  let ry = boxY + 24;
  rows.forEach(([label, val]) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(75, 94, 82);
    doc.text(`${label}:`, boxX + 16, ry);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(22, 34, 27);
    doc.text(String(val).slice(0, 62), boxX + 150, ry);
    ry += 21;
  });

  // Digital Verification QR Code on the right
  const qrDataUrl = await generateQrDataUrl(buildCertificateQrPayload(cert), 220);
  const qrX = pageW - 186;
  const qrY = 314;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(214, 211, 209);
  doc.roundedRect(qrX - 8, qrY - 8, 136, 148, 8, 8, 'FD');
  doc.addImage(qrDataUrl, 'PNG', qrX, qrY, 120, 120);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(20, 83, 45);
  doc.text('SCAN TO VERIFY', qrX + 60, qrY + 132, { align: 'center' });

  // Footer Signatures
  const footY = pageH - 68;
  doc.setDrawColor(180, 180, 175);
  doc.setLineWidth(0.8);
  doc.line(64, footY - 16, 250, footY - 16);
  doc.line(pageW / 2 - 90, footY - 16, pageW / 2 + 90, footY - 16);
  doc.line(pageW - 250, footY - 16, pageW - 64, footY - 16);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(22, 34, 27);
  doc.text(cert.ngoName.slice(0, 32), 157, footY, { align: 'center' });
  doc.text('FoodBridge AI Ledger', pageW / 2, footY, { align: 'center' });
  doc.text(cert.verificationCode.slice(0, 16), pageW - 157, footY, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(75, 94, 82);
  doc.text('Receiving Organization', 157, footY + 12, { align: 'center' });
  doc.text('Authenticated Platform Seal', pageW / 2, footY + 12, { align: 'center' });
  doc.text('Cryptographic Verification Hash', pageW - 157, footY + 12, { align: 'center' });

  doc.save(`FoodBridge_Certificate_${cert.certificateId}.pdf`);
}
