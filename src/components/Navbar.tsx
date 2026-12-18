import type { Language } from '../../shared/hotelCatalog';
import { TRANSLATIONS } from '../i18n/translations';

interface NavbarProps {
  language: Language;
  onBookNow: () => void;
}

export function Navbar({ language, onBookNow }: NavbarProps) {
  const t = TRANSLATIONS[language];

  return (
    <header className="sticky top-0 z-40 bg-[#F8F7F4]/95 backdrop-blur-sm border-b border-[#E5E3DC]">
      <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="#top"
          className="font-editorial text-xl font-bold tracking-tight text-[#17191C] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0F5257]"
        >
          {t.brand}
        </a>

        {/* Zone 2: 4 Single-line Navigation Links */}
        <nav
          aria-label="Primary Navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#5A606A]"
        >
          <a
            href="#rooms"
            className="hover:text-[#17191C] hover:underline underline-offset-8 decoration-[#0F5257] transition-colors whitespace-nowrap shrink-0"
          >
            {t.navRooms}
          </a>
          <a
            href="#concierge"
            className="hover:text-[#17191C] hover:underline underline-offset-8 decoration-[#0F5257] transition-colors whitespace-nowrap shrink-0"
          >
            {t.navAgent}
          </a>
          <a
            href="#reservations"
            className="hover:text-[#17191C] hover:underline underline-offset-8 decoration-[#0F5257] transition-colors whitespace-nowrap shrink-0"
          >
            {t.navBookings}
          </a>
          <a
            href="#policies"
            className="hover:text-[#17191C] hover:underline underline-offset-8 decoration-[#0F5257] transition-colors whitespace-nowrap shrink-0"
          >
            {t.navPolicies}
          </a>
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={onBookNow}
            className="px-5 py-2.5 text-sm font-medium text-white bg-[#0F5257] rounded-lg hover:bg-[#0B3F43] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5257]"
          >
            {t.navCta}
          </button>
        </div>
      </div>
    </header>
  );
}
