import { useState } from 'react';
import { MessageSquare, AlertCircle, Check } from 'lucide-react';
import {
  HOTEL_ROOMS,
  calculatePricing,
  getAvailableUnitsForRoom,
  type AvailabilitySlot,
  type Language,
  type RoomType,
} from '../../shared/hotelCatalog';
import { TRANSLATIONS, formatMoney } from '../i18n/translations';

interface RoomCatalogProps {
  language: Language;
  checkIn: string;
  checkOut: string;
  guests: number;
  currency: 'EGP' | 'USD';
  availabilitySlots: AvailabilitySlot[];
  onSelectRoomToBook: (room: RoomType) => void;
  onAskAgentAboutRoom: (room: RoomType) => void;
}

type CategoryFilter = 'all' | 'room' | 'suite' | 'penthouse';

export function RoomCatalog({
  language,
  checkIn,
  checkOut,
  guests,
  currency,
  availabilitySlots,
  onSelectRoomToBook,
  onAskAgentAboutRoom,
}: RoomCatalogProps) {
  const t = TRANSLATIONS[language];
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const filteredRooms = HOTEL_ROOMS.filter((room) => {
    if (categoryFilter !== 'all' && room.category !== categoryFilter) return false;
    return true;
  });

  const tabs: Array<{ id: CategoryFilter; label: string }> = [
    { id: 'all', label: t.searchFilterAll },
    { id: 'room', label: t.searchFilterRoom },
    { id: 'suite', label: t.searchFilterSuite },
    { id: 'penthouse', label: t.searchFilterPenthouse },
  ];

  return (
    <section id="rooms" className="py-16 lg:py-20 border-b border-[#E5E3DC]">
      <div className="max-w-[1280px] mx-auto px-6 space-y-10">
        {/* Section Header + Interactive Segmented Filter */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <h2 className="font-editorial text-3xl lg:text-4xl font-bold text-[#17191C] text-balance">
              {t.roomsSectionTitle}
            </h2>
            <p className="text-sm lg:text-base text-[#5A606A]">{t.roomsSectionSubtitle}</p>
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-[#F1F0EC] rounded-lg self-start md:self-auto">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategoryFilter(tab.id)}
                className={`px-4 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  categoryFilter === tab.id
                    ? 'bg-white text-[#17191C] shadow-xs'
                    : 'text-[#5A606A] hover:text-[#17191C]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* 3-Column Uniform Room Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
          {filteredRooms.map((room) => {
            const inv = getAvailableUnitsForRoom(room.id, checkIn, checkOut, availabilitySlots);
            const pricing = calculatePricing(room, checkIn, checkOut, currency);
            const nightlyPrice = currency === 'USD' ? room.pricePerNightUSD : room.pricePerNightEGP;
            const fitsGuests = room.maxGuests >= guests;
            const isAvailable = inv.availableUnits > 0;
            const imgFailed = Boolean(failedImages[room.id]);

            return (
              <article
                key={room.id}
                className="group bg-white border border-[#E5E3DC] rounded-xl overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5"
              >
                {/* 4:3 Room Photography */}
                <div className="relative aspect-[4/3] w-full bg-[#ECEAE2] overflow-hidden">
                  {!imgFailed ? (
                    <img
                      src={room.imageUrl}
                      alt={room.name[language]}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedImages((prev) => ({
                          ...prev,
                          [room.id]: true,
                        }))
                      }
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#ECEAE2] to-[#DCD8CE] p-6 text-center">
                      <span className="font-editorial text-lg font-bold text-[#17191C]">
                        {room.name[language]}
                      </span>
                      <span className="text-xs text-[#5A606A] mt-1">{room.view[language]}</span>
                    </div>
                  )}
                </div>

                {/* Card Content — Clean Unboxed Metadata */}
                <div className="p-6 flex-1 flex flex-col justify-between space-y-5">
                  <div className="space-y-3">
                    <div className="flex items-center flex-wrap gap-1.5 text-xs text-[#5A606A]">
                      <span>{room.view[language]}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {room.areaSqm} {t.sqmUnit}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {t.upTo} {room.maxGuests} {t.guestsUnit}
                      </span>
                    </div>

                    <h3 className="font-editorial text-xl font-bold text-[#17191C] leading-snug">
                      {room.name[language]}
                    </h3>

                    <p className="text-sm text-[#5A606A] leading-relaxed">
                      {room.shortDesc[language]}
                    </p>

                    <div className="pt-1 space-y-1.5 border-t border-[#F1F0EC]">
                      {room.amenities[language].slice(0, 3).map((amenity) => (
                        <div
                          key={amenity}
                          className="flex items-center gap-2 text-xs text-[#5A606A]"
                        >
                          <Check className="w-3.5 h-3.5 text-[#0F5257] shrink-0" aria-hidden="true" />
                          <span>{amenity}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Pricing & Availability Footer */}
                  <div className="pt-4 border-t border-[#E5E3DC] space-y-4">
                    <div className="flex items-baseline justify-between gap-3">
                      <div>
                        <span className="text-lg font-semibold font-mono-num text-[#17191C]">
                          {formatMoney(nightlyPrice, currency, language)}
                        </span>
                        <span className="text-xs text-[#5A606A] ms-1">{t.perNight}</span>
                      </div>

                      {pricing && (
                        <div className="text-xs text-[#5A606A] font-mono-num">
                          {language === 'ar' ? 'الإجمالي: ' : 'Total: '}
                          <span className="text-[#17191C] font-medium">
                            {formatMoney(pricing.totalPrice, currency, language)}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Availability Status Line (Text + Icon, Never Color Only) */}
                    <div className="flex items-center justify-between text-xs">
                      {isAvailable ? (
                        <span className="text-[#0F5257] font-medium tabular-nums">
                          {inv.availableUnits}{' '}
                          {inv.availableUnits === 1 ? t.unitLeft : t.unitsLeft}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-[#B91C1C] font-medium">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          {t.soldOut}
                        </span>
                      )}

                      {!fitsGuests && (
                        <span className="text-[#B45309] font-medium">
                          {language === 'ar'
                            ? `السعة القصوى ${room.maxGuests} نزلاء`
                            : `Max ${room.maxGuests} guests`}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        disabled={!isAvailable}
                        onClick={() => onSelectRoomToBook(room)}
                        className="flex-1 px-4 py-2.5 text-sm font-medium text-white bg-[#0F5257] rounded-lg hover:bg-[#0B3F43] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
                      >
                        {t.bookRoomBtn}
                      </button>
                      <button
                        type="button"
                        onClick={() => onAskAgentAboutRoom(room)}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-sm font-medium text-[#17191C] bg-[#F8F7F4] border border-[#E5E3DC] rounded-lg hover:bg-[#F1F0EC] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        title={t.askAgentBtn}
                      >
                        <MessageSquare className="w-4 h-4 text-[#0F5257]" aria-hidden="true" />
                        <span>{t.askAgentBtn}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
