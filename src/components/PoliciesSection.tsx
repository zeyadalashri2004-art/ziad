import { HOTEL_POLICIES, type Language } from '../../shared/hotelCatalog';
import { TRANSLATIONS } from '../i18n/translations';

interface PoliciesSectionProps {
  language: Language;
}

export function PoliciesSection({ language }: PoliciesSectionProps) {
  const t = TRANSLATIONS[language];

  const items = [
    {
      index: '01',
      title: t.policyCheckIn,
      body:
        language === 'ar'
          ? `تسجيل الدخول يبدأ الساعة ${HOTEL_POLICIES.checkInTime} عصراً وتسجيل المغادرة حتى الساعة ${HOTEL_POLICIES.checkOutTime} ظهراً. يتوفر تسجيل دخول مبكر حسب التوافر.`
          : `Check-in begins at ${HOTEL_POLICIES.checkInTime} and check-out is until ${HOTEL_POLICIES.checkOutTime}. Early arrival is accommodated subject to room availability.`,
    },
    {
      index: '02',
      title: t.policyCancellation,
      body: HOTEL_POLICIES.cancellationPolicy[language],
    },
    {
      index: '03',
      title: t.policyBreakfast,
      body: HOTEL_POLICIES.breakfast[language],
    },
    {
      index: '04',
      title: t.policyShuttle,
      body: HOTEL_POLICIES.airportShuttle[language],
    },
    {
      index: '05',
      title: t.policyChildren,
      body: HOTEL_POLICIES.childrenPolicy[language],
    },
    {
      index: '06',
      title: t.policyTaxes,
      body: HOTEL_POLICIES.taxBreakdown[language],
    },
  ];

  return (
    <>
      <section id="policies" className="py-16 lg:py-20 bg-[#F8F7F4]">
        <div className="max-w-[1280px] mx-auto px-6 space-y-10">
          <div className="space-y-2 max-w-2xl">
            <h2 className="font-editorial text-3xl lg:text-4xl font-bold text-[#17191C] text-balance">
              {t.policiesTitle}
            </h2>
            <p className="text-sm lg:text-base text-[#5A606A]">{t.policiesSubtitle}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-10 gap-y-8 border-t border-[#E5E3DC] pt-8">
            {items.map((item) => (
              <div key={item.index} className="space-y-2">
                <h3 className="text-base font-semibold text-[#17191C]">
                  <span className="font-mono-num text-xs text-[#0F5257] me-2">{item.index}.</span>
                  {item.title}
                </h3>
                <p className="text-sm text-[#5A606A] leading-relaxed">{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t border-[#E5E3DC] bg-white">
        <div className="max-w-[1280px] mx-auto px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#5A606A]">
          <p>{t.footerRights}</p>
          <div className="flex flex-wrap items-center gap-4 font-mono-num">
            <span>{HOTEL_POLICIES.phone}</span>
            <span aria-hidden="true">·</span>
            <span>{HOTEL_POLICIES.email}</span>
          </div>
        </div>
      </footer>
    </>
  );
}
