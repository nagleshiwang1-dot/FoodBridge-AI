import {
  collection,
  doc,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  query,
  where,
  limit,
  serverTimestamp,
  QueryConstraint,
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage, handleFirestoreError, OperationType } from '../firebase';

export async function listDocs<T>(
  collectionName: string,
  constraints: QueryConstraint[]
): Promise<(T & { id: string })[]> {
  try {
    const q = query(collection(db, collectionName), ...constraints, limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as T) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, collectionName);
  }
}

export async function createRecord(
  collectionName: string,
  data: Record<string, unknown>,
  includeUpdatedAt = true
): Promise<string> {
  try {
    const payload: Record<string, unknown> = {
      ...data,
      createdAt: serverTimestamp(),
    };
    if (includeUpdatedAt) {
      payload.updatedAt = serverTimestamp();
    }
    const refDoc = await addDoc(collection(db, collectionName), payload);
    return refDoc.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, collectionName);
  }
}

export async function setRecord(
  collectionName: string,
  docId: string,
  data: Record<string, unknown>,
  includeCreatedAt = true
): Promise<void> {
  try {
    const payload: Record<string, unknown> = {
      ...data,
      updatedAt: serverTimestamp(),
    };
    if (includeCreatedAt) {
      payload.createdAt = serverTimestamp();
    }
    await setDoc(doc(db, collectionName, docId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${collectionName}/${docId}`);
  }
}

export async function updateRecord(
  collectionName: string,
  docId: string,
  updates: Record<string, unknown>,
  includeUpdatedAt = true
): Promise<void> {
  try {
    const payload: Record<string, unknown> = { ...updates };
    if (includeUpdatedAt) {
      payload.updatedAt = serverTimestamp();
    }
    await updateDoc(doc(db, collectionName, docId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${collectionName}/${docId}`);
  }
}

export async function deleteRecord(collectionName: string, docId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, collectionName, docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${collectionName}/${docId}`);
  }
}

export async function sendNotification(
  recipientId: string,
  title: string,
  message: string,
  category: 'DONATION' | 'DELIVERY' | 'EXPIRY' | 'WASTE_RECOVERY' | 'VERIFICATION' | 'SAFETY_WARNING'
): Promise<void> {
  try {
    await addDoc(collection(db, 'notifications'), {
      recipientId,
      title: title.slice(0, 140),
      message: message.slice(0, 400),
      category,
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    // Log silently if notification fails so primary workflow isn't blocked, or surface cleanly
    console.warn('Notification dispatch failed:', err);
  }
}

export async function uploadFoodImage(uid: string, file: File): Promise<string> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 60);
  const storageRef = ref(storage, `food-images/${uid}/${Date.now()}_${safeName}`);
  await uploadBytes(storageRef, file);
  return getDownloadURL(storageRef);
}

export function buildOwnerQuery(ownerField: string, uid: string) {
  return [where(ownerField, '==', uid)];
}
