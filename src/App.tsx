/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { Award, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingPage } from './components/LandingPage';
import { AuthView } from './components/AuthView';
import { WorkspaceShell } from './components/WorkspaceShell';
import { CertificateVerifyResponse, verificationApi } from './lib/verificationApi';

function PublicCertificateCheckModal({
  certificateId,
  onClose,
}: {
  certificateId: string;
  onClose: () => void;
}) {
  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState<CertificateVerifyResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params =
      typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    verificationApi
      .verifyCertificate({
        certificateId,
        verificationCode: params?.get('code') || undefined,
        donationId: params?.get('donationId') || undefined,
        listingId: params?.get('listingId') || undefined,
      })
      .then((res) => {
        if (active) setResult(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Verification failed.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [certificateId]);

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-[#202A26]/10 max-w-lg w-full p-6 space-y-4 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-[#123D32]" />
            <div>
              <h2 className="font-display text-lg font-bold text-[#202A26]">
                FoodBridge AI Certificate Check
              </h2>
              <p className="text-xs text-[#52605A] font-mono">{certificateId}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-100 cursor-pointer"
            aria-label="Close verification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {loading ? (
          <p className="text-sm text-[#52605A]">Checking certificate authenticity...</p>
        ) : error ? (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : result?.valid ? (
          <div className="p-4 rounded-xl bg-[#EAF2EE] border border-[#16866A]/25 space-y-2 text-xs text-[#202A26]">
            <div className="flex items-center gap-2 text-[#123D32] font-semibold">
              <ShieldCheck className="w-4 h-4 text-[#16866A]" />
              <span>Authentic Digital Donation Certificate</span>
            </div>
            {result.message && <p className="text-[#123D32]">{result.message}</p>}
            {result.certificate && (
              <>
                <p><strong>Certificate ID:</strong> {result.certificate.certificateId}</p>
                <p><strong>Donation ID:</strong> {result.certificate.donationId}</p>
                <p><strong>Donor:</strong> {result.certificate.donorName}</p>
                <p><strong>Recipient NGO:</strong> {result.certificate.ngoName}</p>
                <p>
                  <strong>Donation Details:</strong> {result.certificate.foodName} ({result.certificate.quantity} {result.certificate.unit}, {result.certificate.quantityKg} kg)
                </p>
                <p><strong>Donation Date:</strong> {result.certificate.donationDate}</p>
              </>
            )}
          </div>
        ) : (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{result?.error || result?.message || 'Certificate record could not be verified.'}</span>
          </div>
        )}
      </div>
    </div>
  );
}

function AppRouter() {
  const { firebaseUser, profile, authReady, needsOnboarding, emailVerified } = useAuth();
  const [showAuth, setShowAuth] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [publicVerifyCertId, setPublicVerifyCertId] = useState<string | null>(() =>
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('verifyCert')
      : null
  );

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F7F8F3] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-9 h-9 rounded-full border-2 border-[#123D32]/20 border-t-[#16866A] animate-spin" />
          <p className="text-sm font-medium text-[#52605A]">Loading FoodBridge AI...</p>
        </div>
      </div>
    );
  }

  // Authenticated, verified, and onboarded -> protected workspace
  if (firebaseUser && emailVerified && !needsOnboarding && profile) {
    if (profile.suspended) {
      return (
        <div className="min-h-screen bg-[#F7F8F3] flex items-center justify-center p-6">
          <div className="max-w-md bg-white border border-[#202A26]/10 rounded-xl p-8 space-y-3 text-center">
            <h2 className="font-display text-xl font-semibold text-[#202A26]">Account Suspended</h2>
            <p className="text-sm text-[#52605A]">
              Your account access has been paused by a platform administrator. Please contact support.
            </p>
          </div>
        </div>
      );
    }
    return <WorkspaceShell />;
  }

  // Signed in but needs email verification or role onboarding
  if (firebaseUser || showAuth) {
    return (
      <>
        <AuthView
          initialMode={authMode}
          onBackToLanding={() => setShowAuth(false)}
        />
        {publicVerifyCertId && (
          <PublicCertificateCheckModal
            certificateId={publicVerifyCertId}
            onClose={() => setPublicVerifyCertId(null)}
          />
        )}
      </>
    );
  }

  return (
    <>
      <LandingPage
        onGetStarted={(mode = 'login') => {
          setAuthMode(mode);
          setShowAuth(true);
        }}
      />
      {publicVerifyCertId && (
        <PublicCertificateCheckModal
          certificateId={publicVerifyCertId}
          onClose={() => setPublicVerifyCertId(null)}
        />
      )}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppRouter />
      </AuthProvider>
    </ErrorBoundary>
  );
}
