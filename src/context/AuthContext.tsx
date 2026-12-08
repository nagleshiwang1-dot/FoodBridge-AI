import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { doc, getDoc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { UserProfile, UserRole } from '../types';

interface OnboardingInput {
  displayName: string;
  role: Exclude<UserRole, 'admin'>;
  organizationName?: string;
  phone?: string;
  address?: string;
  city?: string;
  lat?: number;
  lng?: number;
  organizationType?: 'NGO' | 'Food Bank' | 'Community Kitchen';
  dailyCapacityKg?: number;
  acceptedCategories?: string[];
  vehicleType?: string;
  partnerType?: 'Food Processing' | 'Composting' | 'Biogas' | 'Authorized Waste Treatment';
  capacityKgPerDay?: number;
  acceptedWasteTypes?: string[];
}

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  needsOnboarding: boolean;
  emailVerified: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (email: string, password: string, displayName: string) => Promise<void>;
  sendResetEmail: (email: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  refreshUserSession: () => Promise<void>;
  completeOnboarding: (data: OnboardingInput) => Promise<void>;
  updateUserProfile: (updates: Partial<UserProfile>) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const loadUserProfile = useCallback(async (user: User) => {
    const path = `users/${user.uid}`;
    try {
      const snap = await getDoc(doc(db, 'users', user.uid));
      if (snap.exists()) {
        setProfile(snap.data() as UserProfile);
      } else {
        // Check if bootstrapped admin email
        if (user.email === 'alkingsff29@gmail.com' && user.emailVerified) {
          const adminProfile: Omit<UserProfile, 'createdAt' | 'updatedAt'> & {
            createdAt: unknown;
            updatedAt: unknown;
          } = {
            uid: user.uid,
            displayName: (user.displayName || 'Platform Admin').slice(0, 120),
            email: user.email,
            role: 'admin',
            isVerified: true,
            suspended: false,
            city: 'Headquarters',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(doc(db, 'users', user.uid), adminProfile);
          const fresh = await getDoc(doc(db, 'users', user.uid));
          setProfile(fresh.exists() ? (fresh.data() as UserProfile) : null);
        } else {
          setProfile(null);
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, path);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          await loadUserProfile(user);
        } catch (err) {
          console.error('Error loading user profile:', err);
          setProfile(null);
        }
      } else {
        setProfile(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [loadUserProfile]);

  const signInWithGoogle = async () => {
    const provider = new GoogleAuthProvider();
    await signInWithPopup(auth, provider);
  };

  const signInWithEmail = async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  };

  const registerWithEmail = async (email: string, password: string, displayName: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    if (displayName.trim()) {
      await updateProfile(cred.user, { displayName: displayName.trim().slice(0, 120) });
    }
    await sendEmailVerification(cred.user);
  };

  const sendResetEmail = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  const resendVerification = async () => {
    if (auth.currentUser) {
      await sendEmailVerification(auth.currentUser);
    }
  };

  const refreshUserSession = async () => {
    if (auth.currentUser) {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
      setFirebaseUser({ ...auth.currentUser } as User);
      await loadUserProfile(auth.currentUser);
    }
  };

  const completeOnboarding = async (data: OnboardingInput) => {
    const user = auth.currentUser;
    if (!user || !user.email) throw new Error('Must be signed in to complete onboarding.');

    const payload: Record<string, unknown> = {
      uid: user.uid,
      displayName: data.displayName.trim().slice(0, 120),
      email: user.email.slice(0, 200),
      role: data.role,
      isVerified: false,
      suspended: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (data.organizationName?.trim()) payload.organizationName = data.organizationName.trim().slice(0, 160);
    if (data.phone?.trim()) payload.phone = data.phone.trim().slice(0, 40);
    if (data.address?.trim()) payload.address = data.address.trim().slice(0, 280);
    if (data.city?.trim()) payload.city = data.city.trim().slice(0, 100);
    if (typeof data.lat === 'number' && !Number.isNaN(data.lat)) payload.lat = data.lat;
    if (typeof data.lng === 'number' && !Number.isNaN(data.lng)) payload.lng = data.lng;

    try {
      await setDoc(doc(db, 'users', user.uid), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
    }

    // Create corresponding public directory record for NGOs, Volunteers, or Recovery Partners
    if (data.role === 'ngo') {
      const ngoDoc: Record<string, unknown> = {
        ownerId: user.uid,
        organizationName: (data.organizationName || data.displayName).trim().slice(0, 160),
        organizationType: data.organizationType || 'NGO',
        acceptedCategories: (data.acceptedCategories || ['Cooked Meals', 'Fresh Vegetables', 'Fresh Fruits']).slice(0, 12),
        dailyCapacityKg: Number(data.dailyCapacityKg) > 0 ? Number(data.dailyCapacityKg) : 50,
        city: (data.city || 'Unspecified').trim().slice(0, 100),
        address: (data.address || 'Address pending').trim().slice(0, 280),
        verified: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (typeof data.lat === 'number' && !Number.isNaN(data.lat)) ngoDoc.lat = data.lat;
      if (typeof data.lng === 'number' && !Number.isNaN(data.lng)) ngoDoc.lng = data.lng;
      try {
        await setDoc(doc(db, 'ngo_profiles', user.uid), ngoDoc);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `ngo_profiles/${user.uid}`);
      }
    } else if (data.role === 'volunteer') {
      const volDoc: Record<string, unknown> = {
        ownerId: user.uid,
        displayName: data.displayName.trim().slice(0, 120),
        vehicleType: (data.vehicleType || 'Bicycle / Car').trim().slice(0, 60),
        city: (data.city || 'Unspecified').trim().slice(0, 100),
        available: true,
        verified: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (typeof data.lat === 'number' && !Number.isNaN(data.lat)) volDoc.lat = data.lat;
      if (typeof data.lng === 'number' && !Number.isNaN(data.lng)) volDoc.lng = data.lng;
      try {
        await setDoc(doc(db, 'volunteers', user.uid), volDoc);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `volunteers/${user.uid}`);
      }
    } else if (data.role === 'recovery_partner') {
      const recDoc: Record<string, unknown> = {
        ownerId: user.uid,
        organizationName: (data.organizationName || data.displayName).trim().slice(0, 160),
        partnerType: data.partnerType || 'Composting',
        acceptedWasteTypes: (data.acceptedWasteTypes || ['Fruit waste', 'Vegetable waste', 'Food scraps']).slice(0, 12),
        capacityKgPerDay: Number(data.capacityKgPerDay) > 0 ? Number(data.capacityKgPerDay) : 100,
        city: (data.city || 'Unspecified').trim().slice(0, 100),
        address: (data.address || 'Address pending').trim().slice(0, 280),
        verified: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (typeof data.lat === 'number' && !Number.isNaN(data.lat)) recDoc.lat = data.lat;
      if (typeof data.lng === 'number' && !Number.isNaN(data.lng)) recDoc.lng = data.lng;
      try {
        await setDoc(doc(db, 'recovery_partners', user.uid), recDoc);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `recovery_partners/${user.uid}`);
      }
    }

    await loadUserProfile(user);
  };

  const updateUserProfile = async (updates: Partial<UserProfile>) => {
    const user = auth.currentUser;
    if (!user || !profile) return;
    const cleanUpdates: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (typeof updates.displayName === 'string' && updates.displayName.trim()) {
      cleanUpdates.displayName = updates.displayName.trim().slice(0, 120);
    }
    if (typeof updates.organizationName === 'string') {
      cleanUpdates.organizationName = updates.organizationName.trim().slice(0, 160);
    }
    if (typeof updates.phone === 'string') {
      cleanUpdates.phone = updates.phone.trim().slice(0, 40);
    }
    if (typeof updates.address === 'string') {
      cleanUpdates.address = updates.address.trim().slice(0, 280);
    }
    if (typeof updates.city === 'string') {
      cleanUpdates.city = updates.city.trim().slice(0, 100);
    }
    if (typeof updates.lat === 'number' && !Number.isNaN(updates.lat)) {
      cleanUpdates.lat = updates.lat;
    }
    if (typeof updates.lng === 'number' && !Number.isNaN(updates.lng)) {
      cleanUpdates.lng = updates.lng;
    }

    try {
      await updateDoc(doc(db, 'users', user.uid), cleanUpdates);
      await loadUserProfile(user);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  const logout = async () => {
    await signOut(auth);
    setProfile(null);
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        authReady,
        needsOnboarding: Boolean(firebaseUser && firebaseUser.emailVerified && !profile),
        emailVerified: Boolean(firebaseUser?.emailVerified),
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        sendResetEmail,
        resendVerification,
        refreshUserSession,
        completeOnboarding,
        updateUserProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
