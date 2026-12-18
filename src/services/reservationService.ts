import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from '../firebase/config';
import {
  addDaysIso,
  calculatePricing,
  generateConfirmationCode,
  getAvailableUnitsForRoom,
  getRoomById,
  getTodayIso,
  type AvailabilitySlot,
  type Language,
  type ReservationRecord,
  type ReservationStatus,
  type RoomId,
} from '../../shared/hotelCatalog';

const LOCAL_STORAGE_KEY = 'nile_grand_local_reservations_v1';

export function isVerifiedAdmin(user: User | null): boolean {
  return Boolean(user && user.emailVerified && user.email === ADMIN_EMAIL);
}

function timestampToIso(ts: unknown): string {
  if (ts && typeof ts === 'object' && 'toDate' in ts && typeof (ts as Timestamp).toDate === 'function') {
    return (ts as Timestamp).toDate().toISOString();
  }
  if (typeof ts === 'string') return ts;
  return new Date().toISOString();
}

export async function ensureUserProfile(user: User, preferredLanguage: Language): Promise<void> {
  const userPath = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName: (user.displayName || user.email?.split('@')[0] || 'Guest').slice(0, 100),
        email: (user.email || 'guest@nilegrandhotel.com').slice(0, 120),
        phone: (user.phoneNumber || '').slice(0, 32),
        preferredLanguage,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export function subscribeToCloudReservations(
  user: User,
  onData: (reservations: ReservationRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = 'reservations';
  const admin = isVerifiedAdmin(user);
  const q = admin
    ? query(collection(db, path), limit(100))
    : query(collection(db, path), where('ownerId', '==', user.uid), limit(100));

  return onSnapshot(
    q,
    (snapshot) => {
      const list: ReservationRecord[] = snapshot.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            confirmationCode: String(data.confirmationCode || d.id),
            ownerId: String(data.ownerId || ''),
            roomId: data.roomId as RoomId,
            roomName: String(data.roomName || ''),
            guestName: String(data.guestName || ''),
            guestPhone: String(data.guestPhone || ''),
            guestEmail: String(data.guestEmail || ''),
            checkIn: String(data.checkIn || ''),
            checkOut: String(data.checkOut || ''),
            nights: Number(data.nights || 1),
            guestsCount: Number(data.guestsCount || 1),
            nightlyRate: Number(data.nightlyRate || 0),
            subtotal: Number(data.subtotal || 0),
            taxes: Number(data.taxes || 0),
            totalPrice: Number(data.totalPrice || 0),
            currency: (data.currency === 'USD' ? 'USD' : 'EGP') as 'EGP' | 'USD',
            status: (data.status || 'confirmed') as ReservationStatus,
            source: (data.source === 'ai_agent' ? 'ai_agent' : 'web') as 'web' | 'ai_agent',
            specialRequests: String(data.specialRequests || ''),
            createdAtIso: timestampToIso(data.createdAt),
            updatedAtIso: timestampToIso(data.updatedAt),
          };
        })
        .sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''));
      onData(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeToCloudAvailability(
  onData: (slots: AvailabilitySlot[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = 'roomAvailability';
  const q = query(
    collection(db, path),
    where('status', 'in', ['confirmed', 'checked_in']),
    limit(200)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const slots: AvailabilitySlot[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          reservationId: String(data.reservationId || d.id),
          ownerId: String(data.ownerId || ''),
          roomId: data.roomId as RoomId,
          checkIn: String(data.checkIn || ''),
          checkOut: String(data.checkOut || ''),
          status: (data.status || 'confirmed') as ReservationStatus,
        };
      });
      onData(slots);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export interface CreateReservationInput {
  confirmationCode?: string;
  roomId: RoomId;
  checkIn: string;
  checkOut: string;
  guestsCount: number;
  guestName: string;
  guestPhone: string;
  guestEmail: string;
  currency: 'EGP' | 'USD';
  source: 'web' | 'ai_agent';
  specialRequests: string;
  language: Language;
}

export async function createCloudReservation(
  user: User,
  input: CreateReservationInput,
  activeSlots: AvailabilitySlot[]
): Promise<ReservationRecord> {
  const room = getRoomById(input.roomId);
  if (!room) throw new Error('Selected room type does not exist.');

  const pricing = calculatePricing(room, input.checkIn, input.checkOut, input.currency);
  if (!pricing) throw new Error('Invalid check-in or check-out dates.');

  const inv = getAvailableUnitsForRoom(room.id, input.checkIn, input.checkOut, activeSlots);
  if (inv.availableUnits <= 0) {
    throw new Error('This room category is fully booked for the selected dates.');
  }

  const code = input.confirmationCode || generateConfirmationCode();
  const roomName = (input.language === 'ar' ? room.name.ar : room.name.en).slice(0, 120);
  const guestName = input.guestName.trim().slice(0, 100);
  const guestPhone = input.guestPhone.trim().slice(0, 32);
  const guestEmail = (input.guestEmail.trim() || user.email || 'guest@nilegrandhotel.com').slice(0, 120);
  const specialRequests = input.specialRequests.trim().slice(0, 500);

  const batch = writeBatch(db);
  const resRef = doc(db, 'reservations', code);
  const slotRef = doc(db, 'roomAvailability', code);

  const now = serverTimestamp();

  batch.set(resRef, {
    confirmationCode: code,
    ownerId: user.uid,
    roomId: room.id,
    roomName,
    guestName,
    guestPhone,
    guestEmail,
    checkIn: input.checkIn,
    checkOut: input.checkOut,
    nights: pricing.nights,
    guestsCount: Math.max(1, Math.min(room.maxGuests, Math.floor(input.guestsCount))),
    nightlyRate: pricing.nightlyRate,
    subtotal: pricing.subtotal,
    taxes: pricing.taxes,
    totalPrice: pricing.totalPrice,
    currency: input.currency,
    status: 'confirmed',
    source: input.source,
    specialRequests,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(slotRef, {
    reservationId: code,
    ownerId: user.uid,
    roomId: room.id,
    checkIn: input.checkIn,
    checkOut: input.checkOut,
    status: 'confirmed',
    createdAt: now,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reservations/${code}`);
  }

  const nowIso = new Date().toISOString();
  return {
    id: code,
    confirmationCode: code,
    ownerId: user.uid,
    roomId: room.id,
    roomName,
    guestName,
    guestPhone,
    guestEmail,
    checkIn: input.checkIn,
    checkOut: input.checkOut,
    nights: pricing.nights,
    guestsCount: Math.max(1, Math.min(room.maxGuests, Math.floor(input.guestsCount))),
    nightlyRate: pricing.nightlyRate,
    subtotal: pricing.subtotal,
    taxes: pricing.taxes,
    totalPrice: pricing.totalPrice,
    currency: input.currency,
    status: 'confirmed',
    source: input.source,
    specialRequests,
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };
}

export async function modifyCloudReservation(
  existing: ReservationRecord,
  updates: {
    roomId: RoomId;
    roomName: string;
    checkIn: string;
    checkOut: string;
    nights: number;
    guestsCount: number;
    nightlyRate: number;
    subtotal: number;
    taxes: number;
    totalPrice: number;
    specialRequests: string;
  }
): Promise<void> {
  const code = existing.confirmationCode;
  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.update(doc(db, 'reservations', code), {
    roomId: updates.roomId,
    roomName: updates.roomName.slice(0, 120),
    checkIn: updates.checkIn,
    checkOut: updates.checkOut,
    nights: updates.nights,
    guestsCount: updates.guestsCount,
    nightlyRate: updates.nightlyRate,
    subtotal: updates.subtotal,
    taxes: updates.taxes,
    totalPrice: updates.totalPrice,
    specialRequests: updates.specialRequests.slice(0, 500),
    updatedAt: now,
  });

  batch.update(doc(db, 'roomAvailability', code), {
    roomId: updates.roomId,
    checkIn: updates.checkIn,
    checkOut: updates.checkOut,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reservations/${code}`);
  }
}

export async function updateCloudReservationStatus(
  confirmationCode: string,
  newStatus: ReservationStatus
): Promise<void> {
  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.update(doc(db, 'reservations', confirmationCode), {
    status: newStatus,
    updatedAt: now,
  });

  batch.update(doc(db, 'roomAvailability', confirmationCode), {
    status: newStatus,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reservations/${confirmationCode}`);
  }
}

// --- Local Preview Store (for immediate zero-friction use before Google Sign-In) ---
export function loadLocalReservations(): ReservationRecord[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as ReservationRecord[];
    }
  } catch {
    // ignore storage errors
  }

  // Seed 2 realistic initial preview reservations on first visit
  const today = getTodayIso();
  const checkIn1 = addDaysIso(today, 3);
  const checkOut1 = addDaysIso(today, 6);
  const checkIn2 = addDaysIso(today, 10);
  const checkOut2 = addDaysIso(today, 12);

  const seed: ReservationRecord[] = [
    {
      id: 'NG-482190',
      confirmationCode: 'NG-482190',
      ownerId: 'guest-local',
      roomId: 'deluxe-nile',
      roomName: 'غرفة ديلوكس مطلة على النيل',
      guestName: 'كريم المنصوري',
      guestPhone: '+20 100 412 8890',
      guestEmail: 'karim.mansouri@example.com',
      checkIn: checkIn1,
      checkOut: checkOut1,
      nights: 3,
      guestsCount: 2,
      nightlyRate: 7800,
      subtotal: 23400,
      taxes: 6084,
      totalPrice: 29484,
      currency: 'EGP',
      status: 'confirmed',
      source: 'ai_agent',
      specialRequests: 'طابق علوي بإطلالة مباشرة على النيل',
      createdAtIso: new Date().toISOString(),
      updatedAtIso: new Date().toISOString(),
    },
    {
      id: 'NG-731504',
      confirmationCode: 'NG-731504',
      ownerId: 'guest-local',
      roomId: 'executive-suite',
      roomName: 'الجناح التنفيذي بصالون مستقل',
      guestName: 'سلمى الشريف',
      guestPhone: '+20 122 890 3314',
      guestEmail: 'salma.sherif@example.com',
      checkIn: checkIn2,
      checkOut: checkOut2,
      nights: 2,
      guestsCount: 2,
      nightlyRate: 15800,
      subtotal: 31600,
      taxes: 8216,
      totalPrice: 39816,
      currency: 'EGP',
      status: 'confirmed',
      source: 'web',
      specialRequests: 'توصيل من مطار القاهرة الساعة 8 مساءً',
      createdAtIso: new Date().toISOString(),
      updatedAtIso: new Date().toISOString(),
    },
  ];
  saveLocalReservations(seed);
  return seed;
}

export function saveLocalReservations(list: ReservationRecord[]): void {
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore quota errors
  }
}
