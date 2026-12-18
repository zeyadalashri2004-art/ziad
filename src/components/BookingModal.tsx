import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import {
  HOTEL_ROOMS,
  calculatePricing,
  getAvailableUnitsForRoom,
  getRoomById,
  getTodayIso,
  type AvailabilitySlot,
  type Language,
  type ReservationRecord,
  type RoomId,
  type RoomType,
} from '../../shared/hotelCatalog';
import { TRANSLATIONS, formatMoney } from '../i18n/translations';

interface BookingModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  language: Language;
  initialRoom: RoomType;
  initialCheckIn: string;
  initialCheckOut: string;
  initialGuests: number;
  currency: 'EGP' | 'USD';
  defaultGuestName: string;
  defaultGuestEmail: string;
  editingReservation: ReservationRecord | null;
  availabilitySlots: AvailabilitySlot[];
  onClose: () => void;
  onSubmitCreate: (payload: {
    roomId: RoomId;
    checkIn: string;
    checkOut: string;
    guestsCount: number;
    guestName: string;
    guestPhone: string;
    guestEmail: string;
    currency: 'EGP' | 'USD';
    specialRequests: string;
  }) => Promise<ReservationRecord>;
  onSubmitEdit: (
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
  ) => Promise<void>;
}

export function BookingModal({
  isOpen,
  mode,
  language,
  initialRoom,
  initialCheckIn,
  initialCheckOut,
  initialGuests,
  currency,
  defaultGuestName,
  defaultGuestEmail,
  editingReservation,
  availabilitySlots,
  onClose,
  onSubmitCreate,
  onSubmitEdit,
}: BookingModalProps) {
  const t = TRANSLATIONS[language];
  const today = getTodayIso();

  const [roomId, setRoomId] = useState<RoomId>(initialRoom.id);
  const [checkIn, setCheckIn] = useState(initialCheckIn);
  const [checkOut, setCheckOut] = useState(initialCheckOut);
  const [guestsCount, setGuestsCount] = useState(initialGuests);
  const [guestName, setGuestName] = useState(defaultGuestName);
  const [guestPhone, setGuestPhone] = useState('');
  const [guestEmail, setGuestEmail] = useState(defaultGuestEmail);
  const [specialRequests, setSpecialRequests] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmedReceipt, setConfirmedReceipt] = useState<ReservationRecord | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    setConfirmedReceipt(null);
    if (mode === 'edit' && editingReservation) {
      setRoomId(editingReservation.roomId);
      setCheckIn(editingReservation.checkIn);
      setCheckOut(editingReservation.checkOut);
      setGuestsCount(editingReservation.guestsCount);
      setGuestName(editingReservation.guestName);
      setGuestPhone(editingReservation.guestPhone);
      setGuestEmail(editingReservation.guestEmail);
      setSpecialRequests(editingReservation.specialRequests);
    } else {
      setRoomId(initialRoom.id);
      setCheckIn(initialCheckIn);
      setCheckOut(initialCheckOut);
      setGuestsCount(Math.min(initialGuests, initialRoom.maxGuests));
      setGuestName(defaultGuestName);
      setGuestPhone('');
      setGuestEmail(defaultGuestEmail);
      setSpecialRequests('');
    }
  }, [
    isOpen,
    mode,
    editingReservation,
    initialRoom,
    initialCheckIn,
    initialCheckOut,
    initialGuests,
    defaultGuestName,
    defaultGuestEmail,
  ]);

  if (!isOpen) return null;

  const selectedRoom = getRoomById(roomId) || HOTEL_ROOMS[0];
  const activeCurrency = mode === 'edit' && editingReservation ? editingReservation.currency : currency;
  const pricing = calculatePricing(selectedRoom, checkIn, checkOut, activeCurrency);
  const inv = getAvailableUnitsForRoom(
    selectedRoom.id,
    checkIn,
    checkOut,
    availabilitySlots,
    mode === 'edit' ? editingReservation?.id : undefined
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg('');

    if (!pricing) {
      setErrorMsg(
        language === 'ar'
          ? 'يرجى التأكد أن تاريخ المغادرة بعد تاريخ الوصول (بحد أقصى 60 ليلة).'
          : 'Check-out date must be after check-in date (max 60 nights).'
      );
      return;
    }
    if (checkIn < today) {
      setErrorMsg(
        language === 'ar'
          ? 'لا يمكن اختيار تاريخ وصول في الماضي.'
          : 'Check-in date cannot be in the past.'
      );
      return;
    }
    if (inv.availableUnits <= 0) {
      setErrorMsg(
        language === 'ar'
          ? 'هذه الغرفة محجوزة بالكامل في التواريخ المختارة. يرجى اختيار غرفة أو تواريخ أخرى.'
          : 'This room category is sold out for the selected dates. Please choose another suite or dates.'
      );
      return;
    }
    if (mode === 'create' && (guestName.trim().length < 2 || guestPhone.trim().length < 6)) {
      setErrorMsg(
        language === 'ar'
          ? 'يرجى إدخال اسم النزيل الكامل ورقم هاتف صحيح.'
          : 'Please enter the guest full name and a valid phone number.'
      );
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'create') {
        const created = await onSubmitCreate({
          roomId: selectedRoom.id,
          checkIn,
          checkOut,
          guestsCount: Math.min(guestsCount, selectedRoom.maxGuests),
          guestName: guestName.trim(),
          guestPhone: guestPhone.trim(),
          guestEmail: guestEmail.trim() || 'guest@nilegrandhotel.com',
          currency: activeCurrency,
          specialRequests: specialRequests.trim(),
        });
        setConfirmedReceipt(created);
      } else if (editingReservation) {
        await onSubmitEdit(editingReservation, {
          roomId: selectedRoom.id,
          roomName: selectedRoom.name[language],
          checkIn,
          checkOut,
          nights: pricing.nights,
          guestsCount: Math.min(guestsCount, selectedRoom.maxGuests),
          nightlyRate: pricing.nightlyRate,
          subtotal: pricing.subtotal,
          taxes: pricing.taxes,
          totalPrice: pricing.totalPrice,
          specialRequests: specialRequests.trim(),
        });
        onClose();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save reservation.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white border border-[#E5E3DC] rounded-xl w-full max-w-2xl overflow-hidden my-8">
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#E5E3DC] flex items-center justify-between gap-4">
          <h3 className="font-editorial text-2xl font-bold text-[#17191C]">
            {confirmedReceipt
              ? t.receiptTitle
              : mode === 'edit'
                ? t.modalTitleEdit
                : t.modalTitleNew}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#5A606A] hover:bg-[#F1F0EC] hover:text-[#17191C] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Receipt State */}
        {confirmedReceipt ? (
          <div className="p-6 space-y-6">
            <div className="flex items-start gap-3 p-4 rounded-lg bg-[#0F5257]/8 border border-[#0F5257]/20">
              <CheckCircle2 className="w-5 h-5 text-[#0F5257] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[#17191C]">
                  {t.receiptCodeLabel}:{' '}
                  <span className="font-mono-num text-[#0F5257]">
                    {confirmedReceipt.confirmationCode}
                  </span>
                </p>
                <p className="text-xs text-[#5A606A]">
                  {confirmedReceipt.roomName} · {confirmedReceipt.checkIn} →{' '}
                  {confirmedReceipt.checkOut} ({confirmedReceipt.nights}{' '}
                  {confirmedReceipt.nights === 1 ? t.nightUnit : t.nightsUnit})
                </p>
              </div>
            </div>

            <div className="divide-y divide-[#E5E3DC] border border-[#E5E3DC] rounded-lg text-sm">
              <div className="px-4 py-3 flex justify-between">
                <span className="text-[#5A606A]">{t.colGuest}</span>
                <span className="font-medium text-[#17191C]">
                  {confirmedReceipt.guestName} · {confirmedReceipt.guestPhone}
                </span>
              </div>
              <div className="px-4 py-3 flex justify-between">
                <span className="text-[#5A606A]">{t.summarySubtotal}</span>
                <span className="font-mono-num text-[#17191C]">
                  {formatMoney(confirmedReceipt.subtotal, confirmedReceipt.currency, language)}
                </span>
              </div>
              <div className="px-4 py-3 flex justify-between">
                <span className="text-[#5A606A]">{t.summaryTaxes}</span>
                <span className="font-mono-num text-[#17191C]">
                  {formatMoney(confirmedReceipt.taxes, confirmedReceipt.currency, language)}
                </span>
              </div>
              <div className="px-4 py-3 flex justify-between bg-[#F8F7F4] font-semibold">
                <span className="text-[#17191C]">{t.summaryTotal}</span>
                <span className="font-mono-num text-[#0F5257]">
                  {formatMoney(confirmedReceipt.totalPrice, confirmedReceipt.currency, language)}
                </span>
              </div>
            </div>

            <div className="flex justify-end">
              <a
                href="#reservations"
                onClick={onClose}
                className="px-5 py-2.5 text-sm font-medium text-white bg-[#0F5257] rounded-lg hover:bg-[#0B3F43] transition-colors"
              >
                {t.receiptClose}
              </a>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-5">
            {errorMsg && (
              <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Room Selection + Guests */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="sm:col-span-2 block space-y-1.5">
                <span className="text-xs font-medium text-[#5A606A]">{t.colRoom}</span>
                <select
                  value={roomId}
                  onChange={(e) => {
                    const nextId = e.target.value as RoomId;
                    setRoomId(nextId);
                    const nextRoom = getRoomById(nextId);
                    if (nextRoom && guestsCount > nextRoom.maxGuests) {
                      setGuestsCount(nextRoom.maxGuests);
                    }
                  }}
                  className="w-full h-11 px-3.5 text-sm bg-[#F8F7F4] border border-[#E5E3DC] rounded-lg text-[#17191C] focus:outline-none focus:border-[#0F5257]"
                >
                  {HOTEL_ROOMS.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name[language]} ({formatMoney(
                        activeCurrency === 'USD' ? r.pricePerNightUSD : r.pricePerNightEGP,
                        activeCurrency,
                        language
                      )})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#5A606A]">{t.searchGuests}</span>
                <select
                  value={guestsCount}
                  onChange={(e) => setGuestsCount(Number(e.target.value))}
                  className="w-full h-11 px-3.5 text-sm bg-[#F8F7F4] border border-[#E5E3DC] rounded-lg text-[#17191C] focus:outline-none focus:border-[#0F5257]"
                >
                  {Array.from({ length: selectedRoom.maxGuests }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? t.guestUnit : t.guestsUnit}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Stay Dates */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#5A606A]">{t.searchCheckIn}</span>
                <input
                  type="date"
                  min={today}
                  required
                  value={checkIn}
                  onChange={(e) => setCheckIn(e.target.value)}
                  className="w-full h-11 px-3.5 text-sm font-mono-num bg-[#F8F7F4] border border-[#E5E3DC] rounded-lg text-[#17191C] focus:outline-none focus:border-[#0F5257]"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#5A606A]">{t.searchCheckOut}</span>
                <input
                  type="date"
                  min={checkIn || today}
                  required
                  value={checkOut}
                  onChange={(e) => setCheckOut(e.target.value)}
                  className="w-full h-11 px-3.5 text-sm font-mono-num bg-[#F8F7F4] border border-[#E5E3DC] rounded-lg text-[#17191C] focus:outline-none focus:border-[#0F5257]"
                />
              </label>
            </div>

            {/* Guest Information (Editable on Create, Read-Only summary on Edit) */}
            {mode === 'create' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[#5A606A]">{t.fieldGuestName}</span>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder={language === 'ar' ? 'أحمد محمود' : 'Ahmed Mahmoud'}
                    className="w-full h-11 px-3.5 text-sm bg-[#F8F7F4] border border-[#E5E3DC] rounded-lg text-[#17191C] focus:outline-none focus:border-[#0F5257]"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[#5A606A]">{t.fieldGuestPhone}</span>
                  <input
                    type="tel"
                    required
                    minLength={6}
                    maxLength={32}
                    value={guestPhone}
                    onChange={(e) => setGuestPhone(e.target.value)}
                    placeholder="+20 100 000 0000"
                    className="w-full h-11 px-3.5 text-sm font-mono-num bg-[#F8F7F4] border border-[#E5E3DC] rounded-lg text-[#17191C] focus:outline-none focus:border-[#0F5257]"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[#5A606A]">{t.fieldGuestEmail}</span>
                  <input
                    type="email"
                    required
                    maxLength={120}
                    value={guestEmail}
                    onChange={(e) => setGuestEmail(e.target.value)}
                    placeholder="guest@example.com"
                    className="w-full h-11 px-3.5 text-sm bg-[#F8F7F4] border border-[#E5E3DC] rounded-lg text-[#17191C] focus:outline-none focus:border-[#0F5257]"
                  />
                </label>
              </div>
            )}

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#5A606A]">{t.fieldSpecialRequests}</span>
              <textarea
                rows={2}
                maxLength={500}
                value={specialRequests}
                onChange={(e) => setSpecialRequests(e.target.value)}
                placeholder={t.fieldSpecialPlaceholder}
                className="w-full p-3 text-sm bg-[#F8F7F4] border border-[#E5E3DC] rounded-lg text-[#17191C] focus:outline-none focus:border-[#0F5257]"
              />
            </label>

            {/* Live Pricing Breakdown */}
            <div className="bg-[#F8F7F4] border border-[#E5E3DC] rounded-lg p-4 space-y-2 text-sm">
              <div className="flex items-center justify-between text-xs text-[#5A606A]">
                <span>
                  {inv.availableUnits > 0
                    ? `${inv.availableUnits} ${inv.availableUnits === 1 ? t.unitLeft : t.unitsLeft}`
                    : t.soldOut}
                </span>
                {pricing && (
                  <span className="font-mono-num">
                    {pricing.nights} {pricing.nights === 1 ? t.nightUnit : t.nightsUnit} ×{' '}
                    {formatMoney(pricing.nightlyRate, activeCurrency, language)}
                  </span>
                )}
              </div>

              {pricing && (
                <>
                  <div className="flex justify-between pt-2 border-t border-[#E5E3DC]">
                    <span className="text-[#5A606A]">{t.summarySubtotal}</span>
                    <span className="font-mono-num text-[#17191C]">
                      {formatMoney(pricing.subtotal, activeCurrency, language)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#5A606A]">{t.summaryTaxes}</span>
                    <span className="font-mono-num text-[#17191C]">
                      {formatMoney(pricing.taxes, activeCurrency, language)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-[#E5E3DC] font-semibold text-base">
                    <span className="text-[#17191C]">{t.summaryTotal}</span>
                    <span className="font-mono-num text-[#0F5257]">
                      {formatMoney(pricing.totalPrice, activeCurrency, language)}
                    </span>
                  </div>
                </>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 text-sm font-medium text-[#5A606A] bg-white border border-[#E5E3DC] rounded-lg hover:bg-[#F1F0EC] transition-colors cursor-pointer"
              >
                {t.cancelBtn}
              </button>
              <button
                type="submit"
                disabled={submitting || !pricing || inv.availableUnits <= 0}
                className="px-5 py-2.5 text-sm font-medium text-white bg-[#0F5257] rounded-lg hover:bg-[#0B3F43] transition-colors cursor-pointer disabled:opacity-50"
              >
                {submitting
                  ? language === 'ar'
                    ? 'جاري الحفظ...'
                    : 'Saving...'
                  : mode === 'edit'
                    ? t.saveChangesBtn
                    : t.confirmBookingBtn}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
