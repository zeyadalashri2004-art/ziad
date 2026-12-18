import { useState } from 'react';
import type { User } from 'firebase/auth';
import { Calendar, Globe, LogIn, LogOut, ShieldCheck, Users } from 'lucide-react';
import {
  HERO_IMAGE_URL,
  calculateNights,
  getTodayIso,
  type Language,
} from '../../shared/hotelCatalog';
import { TRANSLATIONS } from '../i18n/translations';
import { isVerifiedAdmin } from '../services/reservationService';

interface HeroSectionProps {
  language: Language;
  onLanguageChange: (lang: Language) => void;
  checkIn: string;
  checkOut: string;
  guests: number;
  currency: 'EGP' | 'USD';
  onCheckInChange: (val: string) => void;
  onCheckOutChange: (val: string) => void;
  onGuestsChange: (val: number) => void;
  onCurrencyChange: (val: 'EGP' | 'USD') => void;
  user: User | null;
  authLoading: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

export function HeroSection({
  language,
  onLanguageChange,
  checkIn,
  checkOut,
  guests,
  currency,
  onCheckInChange,
  onCheckOutChange,
  onGuestsChange,
  onCurrencyChange,
  user,
  authLoading,
  onSignIn,
  onSignOut,
}: HeroSectionProps) {
  const t = TRANSLATIONS[language];
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const today = getTodayIso();
  const nights = calculateNights(checkIn, checkOut);
  const isAdmin = isVerifiedAdmin(user);

  return (
    <section id="top" className="border-b border-[#E5E3DC] bg-[#F8F7F4]">
      <div className="max-w-[1280px] mx-auto px-6 py-10 lg:py-14 space-y-8">
        {/* Editorial 2-Column Split Hero */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-between py-2 space-y-6">
            <div className="space-y-5">
              <p className="text-xs font-medium text-[#5A606A] tracking-wide">
                {t.heroKicker}
              </p>
              <h1 className="font-editorial text-[clamp(2.1rem,3.6vw,3.35rem)] leading-[1.18] font-bold text-[#17191C] text-balance">
                {t.heroTitle}
              </h1>
              <p className="text-base leading-relaxed text-[#5A606A] max-w-[54ch]">
                {t.heroSubtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <a
                href="#rooms"
                className="px-6 py-3 text-sm font-medium text-white bg-[#0F5257] rounded-lg hover:bg-[#0B3F43] transition-colors whitespace-nowrap shrink-0"
              >
                {t.heroPrimaryBtn}
              </a>
              <a
                href="#concierge"
                className="px-6 py-3 text-sm font-medium text-[#17191C] bg-white border border-[#E5E3DC] rounded-lg hover:bg-[#F1F0EC] transition-colors whitespace-nowrap shrink-0"
              >
                {t.heroSecondaryBtn}
              </a>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="relative w-full aspect-[16/10] lg:aspect-auto lg:h-full min-h-[320px] rounded-xl overflow-hidden border border-[#E5E3DC] bg-[#E8E5DD]">
              {!heroImgFailed ? (
                <img
                  src={HERO_IMAGE_URL}
                  alt={t.brand}
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#EAE6DC] to-[#D9D4C8] text-[#17191C] p-8 text-center">
                  <span className="font-editorial text-2xl font-bold">{t.brand}</span>
                  <span className="text-sm text-[#5A606A] mt-2">{t.heroKicker}</span>
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/70 via-black/25 to-transparent pointer-events-none" />
              <div className="absolute inset-x-6 bottom-5 flex flex-wrap items-center justify-between gap-4 text-white text-xs">
                <span>
                  {language === 'ar'
                    ? '15 وحدة وجناحاً فاخراً · تسجيل دخول 15:00 · إلغاء مجاني قبل 48 ساعة'
                    : '15 Luxury Units & Suites · Check-in 15:00 · Free 48h Cancellation'}
                </span>
                <span className="font-mono-num">
                  {language === 'ar' ? 'تقييم النزلاء 4.9 / 5' : 'Guest Rating 4.9 / 5'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Full-Width Availability Search & Cloud Account Bar */}
        <div className="bg-white border border-[#E5E3DC] rounded-xl p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4 items-end">
            <label className="lg:col-span-3 block space-y-1.5">
              <span className="flex items-center gap-1.5 text-xs font-medium text-[#5A606A]">
                <Calendar className="w-3.5 h-3.5 text-[#0F5257]" aria-hidden="true" />
                {t.searchCheckIn}
              </span>
              <input
                type="date"
                min={today}
                value={checkIn}
                onChange={(e) => onCheckInChange(e.target.value)}
                className="w-full h-11 px-3.5 text-sm font-mono-num bg-[#F8F7F4] border border-[#E5E3DC] rounded-lg text-[#17191C] focus:outline-none focus:border-[#0F5257]"
              />
            </label>

            <label className="lg:col-span-3 block space-y-1.5">
              <span className="flex items-center gap-1.5 text-xs font-medium text-[#5A606A]">
                <Calendar className="w-3.5 h-3.5 text-[#0F5257]" aria-hidden="true" />
                {t.searchCheckOut}
              </span>
              <input
                type="date"
                min={checkIn || today}
                value={checkOut}
                onChange={(e) => onCheckOutChange(e.target.value)}
                className="w-full h-11 px-3.5 text-sm font-mono-num bg-[#F8F7F4] border border-[#E5E3DC] rounded-lg text-[#17191C] focus:outline-none focus:border-[#0F5257]"
              />
            </label>

            <label className="lg:col-span-2 block space-y-1.5">
              <span className="flex items-center gap-1.5 text-xs font-medium text-[#5A606A]">
                <Users className="w-3.5 h-3.5 text-[#0F5257]" aria-hidden="true" />
                {t.searchGuests}
              </span>
              <select
                value={guests}
                onChange={(e) => onGuestsChange(Number(e.target.value))}
                className="w-full h-11 px-3.5 text-sm bg-[#F8F7F4] border border-[#E5E3DC] rounded-lg text-[#17191C] focus:outline-none focus:border-[#0F5257]"
              >
                {[1, 2, 3, 4].map((num) => (
                  <option key={num} value={num}>
                    {num} {num === 1 ? t.guestUnit : t.guestsUnit}
                  </option>
                ))}
              </select>
            </label>

            <div className="lg:col-span-2 space-y-1.5">
              <span className="block text-xs font-medium text-[#5A606A]">{t.searchCurrency}</span>
              <div className="flex items-center h-11 p-1 bg-[#F1F0EC] rounded-lg">
                <button
                  type="button"
                  onClick={() => onCurrencyChange('EGP')}
                  className={`flex-1 h-full text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    currency === 'EGP'
                      ? 'bg-white text-[#17191C] shadow-xs'
                      : 'text-[#5A606A] hover:text-[#17191C]'
                  }`}
                >
                  EGP
                </button>
                <button
                  type="button"
                  onClick={() => onCurrencyChange('USD')}
                  className={`flex-1 h-full text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    currency === 'USD'
                      ? 'bg-white text-[#17191C] shadow-xs'
                      : 'text-[#5A606A] hover:text-[#17191C]'
                  }`}
                >
                  USD
                </button>
              </div>
            </div>

            <div className="lg:col-span-2 space-y-1.5">
              <span className="flex items-center gap-1.5 text-xs font-medium text-[#5A606A]">
                <Globe className="w-3.5 h-3.5 text-[#0F5257]" aria-hidden="true" />
                {language === 'ar' ? 'اللغة' : 'Language'}
              </span>
              <div className="flex items-center h-11 p-1 bg-[#F1F0EC] rounded-lg">
                <button
                  type="button"
                  onClick={() => onLanguageChange('ar')}
                  className={`flex-1 h-full text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    language === 'ar'
                      ? 'bg-white text-[#17191C] shadow-xs'
                      : 'text-[#5A606A] hover:text-[#17191C]'
                  }`}
                >
                  العربية
                </button>
                <button
                  type="button"
                  onClick={() => onLanguageChange('en')}
                  className={`flex-1 h-full text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    language === 'en'
                      ? 'bg-white text-[#17191C] shadow-xs'
                      : 'text-[#5A606A] hover:text-[#17191C]'
                  }`}
                >
                  EN
                </button>
              </div>
            </div>
          </div>

          {/* Hairline Divider + Live Stay Summary & Firebase Auth Controls */}
          <div className="pt-4 border-t border-[#E5E3DC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-[#5A606A] flex flex-wrap items-center gap-2">
              <span className="font-mono-num font-medium text-[#17191C]">
                {nights > 0
                  ? `${nights} ${nights === 1 ? t.nightUnit : t.nightsUnit}`
                  : language === 'ar'
                    ? 'اختر تواريخ صحيحة'
                    : 'Select valid dates'}
              </span>
              <span aria-hidden="true">·</span>
              {user ? (
                <span className="flex items-center gap-1.5 text-[#0F5257] font-medium">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{user.displayName || user.email}</span>
                  <span aria-hidden="true">·</span>
                  <span>{isAdmin ? t.authAdminTag : t.authCloudActive}</span>
                </span>
              ) : (
                <span>{t.authLocalNotice}</span>
              )}
            </div>

            <div className="shrink-0">
              {user ? (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#5A606A] bg-[#F8F7F4] border border-[#E5E3DC] rounded-lg hover:text-[#17191C] hover:bg-[#F1F0EC] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  {t.authSignOutBtn}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={authLoading}
                  onClick={onSignIn}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#0F5257] bg-[#0F5257]/8 border border-[#0F5257]/20 rounded-lg hover:bg-[#0F5257]/14 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                  {t.authSignInBtn}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
