import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Search,
  XCircle,
  Clock,
  LogIn,
} from 'lucide-react';
import {
  HOTEL_ROOMS,
  getAvailableUnitsForRoom,
  type AvailabilitySlot,
  type Language,
  type ReservationRecord,
  type ReservationStatus,
} from '../../shared/hotelCatalog';
import { TRANSLATIONS, formatMoney, getStatusLabel } from '../i18n/translations';

interface ReservationsDashboardProps {
  language: Language;
  currency: 'EGP' | 'USD';
  checkIn: string;
  checkOut: string;
  reservations: ReservationRecord[];
  availabilitySlots: AvailabilitySlot[];
  loading: boolean;
  isAdmin: boolean;
  onEditReservation: (reservation: ReservationRecord) => void;
  onCancelReservation: (reservation: ReservationRecord) => Promise<void>;
  onAdminChangeStatus: (reservation: ReservationRecord, status: ReservationStatus) => Promise<void>;
  onOpenNewBooking: () => void;
}

type StatusFilter = 'all' | ReservationStatus;

export function ReservationsDashboard({
  language,
  currency,
  checkIn,
  checkOut,
  reservations,
  availabilitySlots,
  loading,
  isAdmin,
  onEditReservation,
  onCancelReservation,
  onAdminChangeStatus,
  onOpenNewBooking,
}: ReservationsDashboardProps) {
  const t = TRANSLATIONS[language];
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyCode, setBusyCode] = useState<string | null>(null);

  const stats = useMemo(() => {
    const active = reservations.filter(
      (r) => r.status === 'confirmed' || r.status === 'checked_in'
    );
    const totalNights = active.reduce((sum, r) => sum + r.nights, 0);
    // Normalize revenue display in selected currency (approximate 1 USD = 48 EGP for mixed-currency totals)
    const revenue = active.reduce((sum, r) => {
      if (r.currency === currency) return sum + r.totalPrice;
      return currency === 'USD' ? sum + r.totalPrice / 48 : sum + r.totalPrice * 48;
    }, 0);

    const availableToday = HOTEL_ROOMS.reduce((sum, room) => {
      return sum + getAvailableUnitsForRoom(room.id, checkIn, checkOut, availabilitySlots).availableUnits;
    }, 0);
    const totalInventory = HOTEL_ROOMS.reduce((sum, room) => sum + room.totalUnits, 0);

    return {
      activeCount: active.length,
      totalNights,
      revenue,
      availableToday,
      totalInventory,
    };
  }, [reservations, availabilitySlots, checkIn, checkOut, currency]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reservations.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (q) {
        const hay = `${r.confirmationCode} ${r.guestName} ${r.guestPhone} ${r.roomName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [reservations, statusFilter, searchQuery]);

  const filterTabs: Array<{ id: StatusFilter; label: string }> = [
    { id: 'all', label: t.filterAll },
    { id: 'confirmed', label: t.filterConfirmed },
    { id: 'checked_in', label: t.filterCheckedIn },
    { id: 'completed', label: t.filterCompleted },
    { id: 'cancelled', label: t.filterCancelled },
  ];

  async function handleAction(code: string, fn: () => Promise<void>) {
    setBusyCode(code);
    try {
      await fn();
    } finally {
      setBusyCode(null);
    }
  }

  function renderStatusCell(status: ReservationStatus) {
    const label = getStatusLabel(status, language);
    if (status === 'confirmed') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F5257]">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{label}</span>
        </span>
      );
    }
    if (status === 'checked_in') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D4ED8]">
          <LogIn className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{label}</span>
        </span>
      );
    }
    if (status === 'completed') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5A606A]">
          <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{label}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B91C1C]">
        <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  }

  return (
    <section id="reservations" className="py-16 lg:py-20 border-b border-[#E5E3DC]">
      <div className="max-w-[1280px] mx-auto px-6 space-y-8">
        {/* Heading */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <h2 className="font-editorial text-3xl lg:text-4xl font-bold text-[#17191C] text-balance">
              {t.bookingsSectionTitle}
            </h2>
            <p className="text-sm lg:text-base text-[#5A606A]">{t.bookingsSectionSubtitle}</p>
          </div>
        </div>

        {/* 4-Column Flat KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-[#E5E3DC] rounded-xl divide-y sm:divide-y-0 sm:divide-x rtl:sm:divide-x-reverse divide-[#E5E3DC]">
          <div className="p-5 space-y-1">
            <p className="text-xs text-[#5A606A]">{t.kpiActive}</p>
            <p className="text-2xl font-semibold font-mono-num text-[#17191C]">
              {stats.activeCount}
            </p>
          </div>
          <div className="p-5 space-y-1">
            <p className="text-xs text-[#5A606A]">{t.kpiNights}</p>
            <p className="text-2xl font-semibold font-mono-num text-[#17191C]">
              {stats.totalNights}
            </p>
          </div>
          <div className="p-5 space-y-1">
            <p className="text-xs text-[#5A606A]">{t.kpiRevenue}</p>
            <p className="text-2xl font-semibold font-mono-num text-[#0F5257]">
              {formatMoney(stats.revenue, currency, language)}
            </p>
          </div>
          <div className="p-5 space-y-1">
            <p className="text-xs text-[#5A606A]">{t.kpiInventory}</p>
            <p className="text-2xl font-semibold font-mono-num text-[#17191C]">
              {stats.availableToday} / {stats.totalInventory}
            </p>
          </div>
        </div>

        {/* Filter & Search Toolbar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="inline-flex items-center gap-1 p-1 bg-[#F1F0EC] rounded-lg overflow-x-auto">
            {filterTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  statusFilter === tab.id
                    ? 'bg-white text-[#17191C] shadow-xs'
                    : 'text-[#5A606A] hover:text-[#17191C]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-96">
            <Search
              className="w-4 h-4 text-[#5A606A] absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.searchBookingsPlaceholder}
              className="w-full h-10 ps-10 pe-4 text-sm bg-white border border-[#E5E3DC] rounded-lg text-[#17191C] placeholder:text-[#868B94] focus:outline-none focus:border-[#0F5257]"
            />
          </div>
        </div>

        {/* High-Density Reservations Table */}
        <div className="bg-white border border-[#E5E3DC] rounded-xl overflow-hidden">
          {loading ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3].map((row) => (
                <div key={row} className="h-11 rounded-lg bg-[#F1F0EC] animate-pulse" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-12 text-center space-y-4">
              <div className="space-y-1">
                <h3 className="text-base font-semibold text-[#17191C]">{t.emptyBookingsTitle}</h3>
                <p className="text-sm text-[#5A606A] max-w-md mx-auto">{t.emptyBookingsDesc}</p>
              </div>
              <button
                type="button"
                onClick={onOpenNewBooking}
                className="px-5 py-2.5 text-sm font-medium text-white bg-[#0F5257] rounded-lg hover:bg-[#0B3F43] transition-colors cursor-pointer"
              >
                {t.navCta}
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-[#F8F7F4] border-b border-[#E5E3DC] text-xs font-medium text-[#5A606A]">
                    <th className="py-3.5 px-4 text-start whitespace-nowrap">{t.colCode}</th>
                    <th className="py-3.5 px-4 text-start whitespace-nowrap">{t.colGuest}</th>
                    <th className="py-3.5 px-4 text-start whitespace-nowrap">{t.colRoom}</th>
                    <th className="py-3.5 px-4 text-start whitespace-nowrap">{t.colDates}</th>
                    <th className="py-3.5 px-4 text-start whitespace-nowrap">{t.colTotal}</th>
                    <th className="py-3.5 px-4 text-start whitespace-nowrap">{t.colSource}</th>
                    <th className="py-3.5 px-4 text-start whitespace-nowrap">{t.colStatus}</th>
                    <th className="py-3.5 px-4 text-end whitespace-nowrap">{t.colActions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E3DC]">
                  {filtered.map((res) => {
                    const isBusy = busyCode === res.confirmationCode;
                    const canGuestModify = res.status === 'confirmed';

                    return (
                      <tr
                        key={res.id}
                        className="hover:bg-[#FAF9F7] transition-colors align-middle"
                      >
                        <td className="py-3.5 px-4 font-mono-num font-semibold text-[#17191C] whitespace-nowrap">
                          {res.confirmationCode}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-medium text-[#17191C]">{res.guestName}</div>
                          <div className="text-xs text-[#5A606A] font-mono-num">{res.guestPhone}</div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="text-[#17191C]">{res.roomName}</div>
                          <div className="text-xs text-[#5A606A] tabular-nums">
                            {res.guestsCount}{' '}
                            {res.guestsCount === 1 ? t.guestUnit : t.guestsUnit}
                            {res.specialRequests ? ` · ${res.specialRequests.slice(0, 42)}` : ''}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="font-mono-num text-xs text-[#17191C]">
                            {res.checkIn} → {res.checkOut}
                          </div>
                          <div className="text-xs text-[#5A606A] tabular-nums">
                            {res.nights} {res.nights === 1 ? t.nightUnit : t.nightsUnit}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono-num font-medium text-[#17191C] whitespace-nowrap">
                          {formatMoney(res.totalPrice, res.currency, language)}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#5A606A] whitespace-nowrap">
                          {res.source === 'ai_agent' ? t.sourceAgent : t.sourceWeb}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {renderStatusCell(res.status)}
                        </td>
                        <td className="py-3.5 px-4 text-end whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            {canGuestModify && (
                              <>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => onEditReservation(res)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#17191C] bg-[#F8F7F4] border border-[#E5E3DC] rounded-md hover:bg-[#F1F0EC] transition-colors cursor-pointer disabled:opacity-50"
                                >
                                  <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                                  {t.actionModify}
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void handleAction(res.confirmationCode, () =>
                                      onCancelReservation(res)
                                    )
                                  }
                                  className="px-2.5 py-1.5 text-xs font-medium text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-md hover:bg-[#FEE2E2] transition-colors cursor-pointer disabled:opacity-50"
                                >
                                  {t.actionCancel}
                                </button>
                              </>
                            )}
                            {isAdmin && res.status === 'confirmed' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  void handleAction(res.confirmationCode, () =>
                                    onAdminChangeStatus(res, 'checked_in')
                                  )
                                }
                                className="px-2.5 py-1.5 text-xs font-medium text-[#0F5257] bg-[#0F5257]/10 border border-[#0F5257]/20 rounded-md hover:bg-[#0F5257]/16 transition-colors cursor-pointer disabled:opacity-50"
                              >
                                {t.actionCheckIn}
                              </button>
                            )}
                            {isAdmin && res.status === 'checked_in' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  void handleAction(res.confirmationCode, () =>
                                    onAdminChangeStatus(res, 'completed')
                                  )
                                }
                                className="px-2.5 py-1.5 text-xs font-medium text-[#17191C] bg-[#F1F0EC] border border-[#E5E3DC] rounded-md hover:bg-[#E5E3DC] transition-colors cursor-pointer disabled:opacity-50"
                              >
                                {t.actionComplete}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
