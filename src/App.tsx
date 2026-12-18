/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  HOTEL_ROOMS,
  addDaysIso,
  calculatePricing,
  generateConfirmationCode,
  getRoomById,
  getTodayIso,
  type AgentPendingMutation,
  type AvailabilitySlot,
  type Language,
  type ReservationRecord,
  type ReservationStatus,
  type RoomId,
  type RoomType,
} from '../shared/hotelCatalog';
import { auth, googleProvider } from './firebase/config';
import {
  createCloudReservation,
  ensureUserProfile,
  isVerifiedAdmin,
  loadLocalReservations,
  modifyCloudReservation,
  saveLocalReservations,
  subscribeToCloudAvailability,
  subscribeToCloudReservations,
  updateCloudReservationStatus,
} from './services/reservationService';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { RoomCatalog } from './components/RoomCatalog';
import { AgentConcierge } from './components/AgentConcierge';
import { ReservationsDashboard } from './components/ReservationsDashboard';
import { PoliciesSection } from './components/PoliciesSection';
import { BookingModal } from './components/BookingModal';

function HotelBookingApp() {
  const today = getTodayIso();

  const [language, setLanguage] = useState<Language>('ar');
  const [checkIn, setCheckIn] = useState<string>(() => addDaysIso(today, 2));
  const [checkOut, setCheckOut] = useState<string>(() => addDaysIso(today, 5));
  const [guests, setGuests] = useState<number>(2);
  const [currency, setCurrency] = useState<'EGP' | 'USD'>('EGP');

  // Firebase Auth state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);

  // Cloud + Local reservations & occupancy slots
  const [cloudReservations, setCloudReservations] = useState<ReservationRecord[]>([]);
  const [cloudSlots, setCloudSlots] = useState<AvailabilitySlot[]>([]);
  const [localReservations, setLocalReservations] = useState<ReservationRecord[]>(() =>
    loadLocalReservations()
  );
  const [dataLoading, setDataLoading] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  // Booking Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [selectedRoom, setSelectedRoom] = useState<RoomType>(HOTEL_ROOMS[0]);
  const [editingReservation, setEditingReservation] = useState<ReservationRecord | null>(null);

  // AI Concierge prefill bridge
  const [agentPrefill, setAgentPrefill] = useState('');

  // Keep <html lang dir> synced with language toggle
  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
  }, [language]);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        void ensureUserProfile(nextUser, language).catch((err) => {
          console.error('Profile sync warning:', err);
        });
      }
    });
    return unsub;
  }, [language]);

  // Subscribe to Firestore reservations + PII-free roomAvailability when signed in
  useEffect(() => {
    if (!authReady || !user) {
      setCloudReservations([]);
      setCloudSlots([]);
      setDataLoading(false);
      return;
    }

    setDataLoading(true);
    setSyncError(null);

    const unsubReservations = subscribeToCloudReservations(
      user,
      (list) => {
        setCloudReservations(list);
        setDataLoading(false);
      },
      (err) => {
        setSyncError(err.message);
        setDataLoading(false);
      }
    );

    const unsubSlots = subscribeToCloudAvailability(
      (slots) => {
        setCloudSlots(slots);
      },
      (err) => {
        setSyncError(err.message);
      }
    );

    return () => {
      unsubReservations();
      unsubSlots();
    };
  }, [authReady, user]);

  // Persist local reservations when running in guest/local mode
  useEffect(() => {
    if (!user) {
      saveLocalReservations(localReservations);
    }
  }, [localReservations, user]);

  const activeReservations = user ? cloudReservations : localReservations;

  const activeAvailabilitySlots = useMemo<AvailabilitySlot[]>(() => {
    if (user) return cloudSlots;
    return localReservations
      .filter((r) => r.status === 'confirmed' || r.status === 'checked_in')
      .map((r) => ({
        reservationId: r.id,
        ownerId: r.ownerId,
        roomId: r.roomId,
        checkIn: r.checkIn,
        checkOut: r.checkOut,
        status: r.status,
      }));
  }, [user, cloudSlots, localReservations]);

  // Keep checkOut valid whenever checkIn advances
  function handleCheckInChange(nextIn: string) {
    setCheckIn(nextIn);
    if (nextIn >= checkOut) {
      setCheckOut(addDaysIso(nextIn, 1));
    }
  }

  async function handleSignIn() {
    setAuthLoading(true);
    setSyncError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled';
      if (!msg.includes('popup-closed-by-user')) {
        setSyncError(msg);
      }
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleSignOut() {
    await signOut(auth);
  }

  function openCreateModal(room: RoomType) {
    setSelectedRoom(room);
    setEditingReservation(null);
    setModalMode('create');
    setModalOpen(true);
  }

  function openEditModal(reservation: ReservationRecord) {
    const room = getRoomById(reservation.roomId) || HOTEL_ROOMS[0];
    setSelectedRoom(room);
    setEditingReservation(reservation);
    setModalMode('edit');
    setModalOpen(true);
  }

  function handleAskAgentAboutRoom(room: RoomType) {
    const prompt =
      language === 'ar'
        ? `أريد معرفة تفاصيل وتوافر "${room.name.ar}" من ${checkIn} إلى ${checkOut} لعدد ${guests} نزلاء، مع السعر الإجمالي شامل الضرائب.`
        : `Please check availability and total tax-inclusive price for "${room.name.en}" from ${checkIn} to ${checkOut} for ${guests} guests.`;
    setAgentPrefill(prompt);
    const section = document.getElementById('concierge');
    section?.scrollIntoView({ behavior: 'smooth' });
  }

  const handleCreateReservation = useCallback(
    async (payload: {
      confirmationCode?: string;
      roomId: RoomId;
      checkIn: string;
      checkOut: string;
      guestsCount: number;
      guestName: string;
      guestPhone: string;
      guestEmail: string;
      currency: 'EGP' | 'USD';
      source?: 'web' | 'ai_agent';
      specialRequests: string;
    }): Promise<ReservationRecord> => {
      if (user) {
        return createCloudReservation(
          user,
          {
            ...payload,
            source: payload.source || 'web',
            language,
          },
          activeAvailabilitySlots
        );
      }

      // Local mode creation
      const room = getRoomById(payload.roomId);
      if (!room) throw new Error('Room not found');
      const pricing = calculatePricing(room, payload.checkIn, payload.checkOut, payload.currency);
      if (!pricing) throw new Error('Invalid dates');

      const code = payload.confirmationCode || generateConfirmationCode();
      const nowIso = new Date().toISOString();
      const created: ReservationRecord = {
        id: code,
        confirmationCode: code,
        ownerId: 'guest-local',
        roomId: room.id,
        roomName: room.name[language],
        guestName: payload.guestName,
        guestPhone: payload.guestPhone,
        guestEmail: payload.guestEmail,
        checkIn: payload.checkIn,
        checkOut: payload.checkOut,
        nights: pricing.nights,
        guestsCount: payload.guestsCount,
        nightlyRate: pricing.nightlyRate,
        subtotal: pricing.subtotal,
        taxes: pricing.taxes,
        totalPrice: pricing.totalPrice,
        currency: payload.currency,
        status: 'confirmed',
        source: payload.source || 'web',
        specialRequests: payload.specialRequests,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };
      setLocalReservations((prev) => [created, ...prev]);
      return created;
    },
    [user, language, activeAvailabilitySlots]
  );

  const handleModifyReservation = useCallback(
    async (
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
    ) => {
      if (user) {
        await modifyCloudReservation(existing, updates);
        return;
      }
      setLocalReservations((prev) =>
        prev.map((item) =>
          item.confirmationCode === existing.confirmationCode
            ? { ...item, ...updates, updatedAtIso: new Date().toISOString() }
            : item
        )
      );
    },
    [user]
  );

  const handleCancelReservation = useCallback(
    async (existing: ReservationRecord) => {
      if (user) {
        await updateCloudReservationStatus(existing.confirmationCode, 'cancelled');
        return;
      }
      setLocalReservations((prev) =>
        prev.map((item) =>
          item.confirmationCode === existing.confirmationCode
            ? { ...item, status: 'cancelled', updatedAtIso: new Date().toISOString() }
            : item
        )
      );
    },
    [user]
  );

  const handleAdminStatusChange = useCallback(
    async (existing: ReservationRecord, nextStatus: ReservationStatus) => {
      if (user) {
        await updateCloudReservationStatus(existing.confirmationCode, nextStatus);
        return;
      }
      setLocalReservations((prev) =>
        prev.map((item) =>
          item.confirmationCode === existing.confirmationCode
            ? { ...item, status: nextStatus, updatedAtIso: new Date().toISOString() }
            : item
        )
      );
    },
    [user]
  );

  // Execute mutations returned by the Gemini AI Concierge Agent against Firestore or Local Store
  const handleApplyAgentMutations = useCallback(
    async (mutations: AgentPendingMutation[]) => {
      for (const mut of mutations) {
        if (mut.type === 'create') {
          await handleCreateReservation({
            confirmationCode: mut.reservation.confirmationCode,
            roomId: mut.reservation.roomId,
            checkIn: mut.reservation.checkIn,
            checkOut: mut.reservation.checkOut,
            guestsCount: mut.reservation.guestsCount,
            guestName: mut.reservation.guestName,
            guestPhone: mut.reservation.guestPhone,
            guestEmail: mut.reservation.guestEmail,
            currency: mut.reservation.currency,
            source: 'ai_agent',
            specialRequests: mut.reservation.specialRequests,
          });
        } else if (mut.type === 'modify') {
          const target = activeReservations.find(
            (r) => r.confirmationCode.toUpperCase() === mut.confirmationCode.toUpperCase()
          );
          if (target) {
            await handleModifyReservation(target, mut.updates);
          }
        } else if (mut.type === 'cancel') {
          const target = activeReservations.find(
            (r) => r.confirmationCode.toUpperCase() === mut.confirmationCode.toUpperCase()
          );
          if (target) {
            await handleCancelReservation(target);
          }
        }
      }
    },
    [
      activeReservations,
      handleCreateReservation,
      handleModifyReservation,
      handleCancelReservation,
    ]
  );

  const handleConsumePrefill = useCallback(() => {
    setAgentPrefill('');
  }, []);

  return (
    <div className="min-h-screen bg-[#F8F7F4] text-[#17191C]">
      <Navbar language={language} onBookNow={() => openCreateModal(HOTEL_ROOMS[0])} />

      {syncError && (
        <div className="bg-[#FEF2F2] border-b border-[#FECACA] px-6 py-2.5 text-xs text-[#991B1B] text-center">
          {syncError}
        </div>
      )}

      <main>
        <HeroSection
          language={language}
          onLanguageChange={setLanguage}
          checkIn={checkIn}
          checkOut={checkOut}
          guests={guests}
          currency={currency}
          onCheckInChange={handleCheckInChange}
          onCheckOutChange={setCheckOut}
          onGuestsChange={setGuests}
          onCurrencyChange={setCurrency}
          user={user}
          authLoading={authLoading}
          onSignIn={() => void handleSignIn()}
          onSignOut={() => void handleSignOut()}
        />

        <RoomCatalog
          language={language}
          checkIn={checkIn}
          checkOut={checkOut}
          guests={guests}
          currency={currency}
          availabilitySlots={activeAvailabilitySlots}
          onSelectRoomToBook={openCreateModal}
          onAskAgentAboutRoom={handleAskAgentAboutRoom}
        />

        <AgentConcierge
          language={language}
          userId={user?.uid || 'guest-local'}
          userEmail={user?.email || ''}
          userDisplayName={user?.displayName || ''}
          reservations={activeReservations}
          availabilitySlots={activeAvailabilitySlots}
          prefillPrompt={agentPrefill}
          onConsumePrefill={handleConsumePrefill}
          onApplyAgentMutations={handleApplyAgentMutations}
        />

        <ReservationsDashboard
          language={language}
          currency={currency}
          checkIn={checkIn}
          checkOut={checkOut}
          reservations={activeReservations}
          availabilitySlots={activeAvailabilitySlots}
          loading={dataLoading}
          isAdmin={isVerifiedAdmin(user)}
          onEditReservation={openEditModal}
          onCancelReservation={handleCancelReservation}
          onAdminChangeStatus={handleAdminStatusChange}
          onOpenNewBooking={() => openCreateModal(HOTEL_ROOMS[0])}
        />

        <PoliciesSection language={language} />
      </main>

      <BookingModal
        isOpen={modalOpen}
        mode={modalMode}
        language={language}
        initialRoom={selectedRoom}
        initialCheckIn={checkIn}
        initialCheckOut={checkOut}
        initialGuests={guests}
        currency={currency}
        defaultGuestName={user?.displayName || ''}
        defaultGuestEmail={user?.email || ''}
        editingReservation={editingReservation}
        availabilitySlots={activeAvailabilitySlots}
        onClose={() => setModalOpen(false)}
        onSubmitCreate={handleCreateReservation}
        onSubmitEdit={handleModifyReservation}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <HotelBookingApp />
    </ErrorBoundary>
  );
}
