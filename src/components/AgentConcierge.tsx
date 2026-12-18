import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Send,
  Wrench,
  AlertCircle,
} from 'lucide-react';
import type {
  AgentPendingMutation,
  AgentToolTrace,
  AvailabilitySlot,
  Language,
  ReservationRecord,
} from '../../shared/hotelCatalog';
import { TRANSLATIONS, formatMoney } from '../i18n/translations';
import { sendAgentTurn, type AgentChatMessage } from '../services/agentApi';

interface AgentConciergeProps {
  language: Language;
  userId: string;
  userEmail: string;
  userDisplayName: string;
  reservations: ReservationRecord[];
  availabilitySlots: AvailabilitySlot[];
  prefillPrompt: string;
  onConsumePrefill: () => void;
  onApplyAgentMutations: (mutations: AgentPendingMutation[]) => Promise<void>;
}

function createWelcomeMessage(language: Language): AgentChatMessage {
  return {
    id: 'welcome',
    role: 'assistant',
    text: TRANSLATIONS[language].agentWelcome,
    timestamp: new Date().toLocaleTimeString(language === 'ar' ? 'ar-EG' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
    }),
  };
}

const TOOL_LABELS: Record<string, { ar: string; en: string }> = {
  list_rooms: { ar: 'عرض الغرف والأجنحة', en: 'List Rooms' },
  check_room_availability: { ar: 'فحص التوافر والأسعار', en: 'Check Availability & Rates' },
  create_reservation: { ar: 'تأكيد وحفظ حجز جديد', en: 'Create Reservation' },
  lookup_reservations: { ar: 'البحث في الحجوزات', en: 'Lookup Reservations' },
  modify_reservation: { ar: 'تعديل حجز قائم', en: 'Modify Reservation' },
  cancel_reservation: { ar: 'إلغاء حجز', en: 'Cancel Reservation' },
  get_hotel_info: { ar: 'معلومات وسياسات الفندق', en: 'Hotel Policies' },
};

export function AgentConcierge({
  language,
  userId,
  userEmail,
  userDisplayName,
  reservations,
  availabilitySlots,
  prefillPrompt,
  onConsumePrefill,
  onApplyAgentMutations,
}: AgentConciergeProps) {
  const t = TRANSLATIONS[language];
  const [messages, setMessages] = useState<AgentChatMessage[]>(() => [
    createWelcomeMessage(language),
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [expandedTraces, setExpandedTraces] = useState<Record<string, boolean>>({});
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  // Sync welcome message text if user switches language on fresh chat
  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === 'welcome') {
        return [createWelcomeMessage(language)];
      }
      return prev;
    });
  }, [language]);

  // Apply prefilled room inquiry prompt from RoomCatalog
  useEffect(() => {
    if (prefillPrompt) {
      setInput(prefillPrompt);
      onConsumePrefill();
    }
  }, [prefillPrompt, onConsumePrefill]);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, loading]);

  async function submitMessage(textToSend: string) {
    const trimmed = textToSend.trim();
    if (!trimmed || loading) return;

    const nowLabel = new Date().toLocaleTimeString(language === 'ar' ? 'ar-EG' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const userMsg: AgentChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: nowLabel,
    };

    const historyForApi = messages
      .filter((m) => m.id !== 'welcome' && !m.error)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const response = await sendAgentTurn({
        message: trimmed,
        history: historyForApi,
        language,
        userId,
        userEmail,
        userDisplayName,
        reservations,
        availabilitySlots,
      });

      if (response.pendingMutations.length > 0) {
        await onApplyAgentMutations(response.pendingMutations);
      }

      const assistantMsg: AgentChatMessage = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        text: response.reply,
        timestamp: new Date().toLocaleTimeString(language === 'ar' ? 'ar-EG' : 'en-US', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        toolTraces: response.toolTraces,
        mutationsApplied: response.pendingMutations,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : language === 'ar'
            ? 'تعذر الاتصال بالمساعد الذكي حالياً.'
            : 'Unable to reach the AI Concierge right now.';

      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text: msg,
          timestamp: nowLabel,
          error: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    void submitMessage(input);
  }

  function handleResetChat() {
    setMessages([createWelcomeMessage(language)]);
    setExpandedTraces({});
  }

  function toggleTrace(msgId: string) {
    setExpandedTraces((prev) => ({ ...prev, [msgId]: !prev[msgId] }));
  }

  return (
    <section id="concierge" className="py-16 lg:py-20 border-b border-[#E5E3DC] bg-[#F1F0EC]/55">
      <div className="max-w-[1280px] mx-auto px-6 space-y-10">
        <div className="space-y-2 max-w-2xl">
          <h2 className="font-editorial text-3xl lg:text-4xl font-bold text-[#17191C] text-balance">
            {t.agentSectionTitle}
          </h2>
          <p className="text-sm lg:text-base text-[#5A606A]">{t.agentSectionSubtitle}</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left Panel: Agent Capabilities + Quick Prompts */}
          <div className="lg:col-span-4 flex flex-col justify-between gap-6">
            <div className="bg-white border border-[#E5E3DC] rounded-xl p-6 space-y-5">
              <h3 className="text-base font-semibold text-[#17191C]">
                {language === 'ar' ? 'ماذا يمكن للمساعد تنفيذُه فوراً؟' : 'What Layla Can Execute Live'}
              </h3>

              <ol className="space-y-4 text-sm text-[#5A606A]">
                <li className="space-y-1">
                  <div className="font-medium text-[#17191C]">
                    {language === 'ar' ? '01. فحص التوافر وحساب التكلفة' : '01. Live Availability & Pricing'}
                  </div>
                  <p className="text-xs leading-relaxed">
                    {language === 'ar'
                      ? 'يفحص الوحدات المتبقية لتواريخك بدقة ويمنع تضارب الحجوزات مع عرض السعر شاملاً الضريبة.'
                      : 'Checks remaining units per suite across your dates with conflict protection and 26% tax breakdown.'}
                  </p>
                </li>
                <li className="space-y-1">
                  <div className="font-medium text-[#17191C]">
                    {language === 'ar' ? '02. تأكيد الحجز وإصدار الكود' : '02. Instant Confirmed Booking'}
                  </div>
                  <p className="text-xs leading-relaxed">
                    {language === 'ar'
                      ? 'ينشئ الحجز في قاعدة بيانات Firebase فوراً ويصدر كود التأكيد (NG-XXXXXX) ليظهر في سجل حجوزاتك.'
                      : 'Commits bookings directly to Firebase Firestore and issues a live confirmation code (NG-XXXXXX).'}
                  </p>
                </li>
                <li className="space-y-1">
                  <div className="font-medium text-[#17191C]">
                    {language === 'ar' ? '03. التعديل والإلغاء والاستعلام' : '03. Modify, Lookup & Cancel'}
                  </div>
                  <p className="text-xs leading-relaxed">
                    {language === 'ar'
                      ? 'يستعلم عن حجوزاتك الحالية ويعدل تواريخ الإقامة أو نوع الجناح أو يلغي الحجز ويحرر الغرفة.'
                      : 'Retrieves your active bookings, updates stay dates or room tiers, or cancels and releases inventory.'}
                  </p>
                </li>
              </ol>
            </div>

            {/* Quick Starter Prompts */}
            <div className="bg-white border border-[#E5E3DC] rounded-xl p-6 space-y-3">
              <h3 className="text-xs font-semibold text-[#5A606A]">
                {language === 'ar' ? 'أمثلة سريعة للتجربة' : 'Quick Prompts to Try'}
              </h3>
              <div className="space-y-2">
                {t.quickPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={loading}
                    onClick={() => void submitMessage(prompt)}
                    className="w-full text-start px-3.5 py-2.5 text-xs leading-relaxed text-[#17191C] bg-[#F8F7F4] border border-[#E5E3DC] rounded-lg hover:border-[#0F5257] hover:bg-white transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right Panel: Live Chat Window */}
          <div className="lg:col-span-8 bg-white border border-[#E5E3DC] rounded-xl flex flex-col min-h-[540px] max-h-[680px]">
            {/* Chat Header */}
            <div className="px-6 py-4 border-b border-[#E5E3DC] flex items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-[#17191C]">
                  {language === 'ar'
                    ? 'ليلى · مساعدة حجوزات فندق النيل الكبير'
                    : 'Layla · Nile Grand Reservations Concierge'}
                </h3>
                <p className="text-xs text-[#5A606A] mt-0.5">
                  {language === 'ar'
                    ? 'متصلة مباشرة بمخزون الغرف · 7 أدوات حجز فعّالة'
                    : 'Connected to live room inventory · 7 active booking tools'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleResetChat}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#5A606A] bg-[#F8F7F4] border border-[#E5E3DC] rounded-lg hover:text-[#17191C] hover:bg-[#F1F0EC] transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                {t.agentClear}
              </button>
            </div>

            {/* Messages Thread */}
            <div
              ref={scrollContainerRef}
              className="flex-1 overflow-y-auto p-6 space-y-5 bg-[#FAF9F7]"
            >
              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                const hasTraces = Boolean(msg.toolTraces && msg.toolTraces.length > 0);
                const isTraceOpen = Boolean(expandedTraces[msg.id]);

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} space-y-2`}
                  >
                    <div
                      className={`max-w-[88%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                        isUser
                          ? 'bg-[#0F5257] text-white'
                          : msg.error
                            ? 'bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B]'
                            : 'bg-white border border-[#E5E3DC] text-[#17191C]'
                      }`}
                    >
                      {msg.error && (
                        <div className="flex items-center gap-1.5 font-medium mb-1">
                          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>{language === 'ar' ? 'تنبيه' : 'Notice'}</span>
                        </div>
                      )}
                      {msg.text}
                    </div>

                    {/* Inline Booking Receipt Summary if Agent Executed a Mutation */}
                    {msg.mutationsApplied && msg.mutationsApplied.length > 0 && (
                      <div className="max-w-[88%] w-full space-y-2">
                        {msg.mutationsApplied.map((mut, idx) => {
                          if (mut.type === 'create') {
                            return (
                              <div
                                key={`${msg.id}-mut-${idx}`}
                                className="p-3.5 rounded-lg bg-[#0F5257]/8 border border-[#0F5257]/20 text-xs space-y-1"
                              >
                                <div className="flex items-center gap-2 font-semibold text-[#0F5257]">
                                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                                  <span>
                                    {language === 'ar'
                                      ? `تم تسجيل الحجز بنجاح · كود ${mut.reservation.confirmationCode}`
                                      : `Reservation Saved · Code ${mut.reservation.confirmationCode}`}
                                  </span>
                                </div>
                                <div className="text-[#17191C]">
                                  {mut.reservation.roomName} ·{' '}
                                  <span className="font-mono-num">
                                    {mut.reservation.checkIn} → {mut.reservation.checkOut}
                                  </span>{' '}
                                  ·{' '}
                                  <span className="font-mono-num font-semibold">
                                    {formatMoney(
                                      mut.reservation.totalPrice,
                                      mut.reservation.currency,
                                      language
                                    )}
                                  </span>
                                </div>
                              </div>
                            );
                          }
                          if (mut.type === 'modify') {
                            return (
                              <div
                                key={`${msg.id}-mut-${idx}`}
                                className="p-3 rounded-lg bg-[#0F5257]/8 border border-[#0F5257]/20 text-xs text-[#0F5257] font-medium flex items-center gap-2"
                              >
                                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                                <span>
                                  {language === 'ar'
                                    ? `تم تحديث الحجز ${mut.confirmationCode} ومزامنته في سجل الحجوزات.`
                                    : `Reservation ${mut.confirmationCode} updated and synced.`}
                                </span>
                              </div>
                            );
                          }
                          return (
                            <div
                              key={`${msg.id}-mut-${idx}`}
                              className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] font-medium flex items-center gap-2"
                            >
                              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                              <span>
                                {language === 'ar'
                                  ? `تم إلغاء الحجز ${mut.confirmationCode} وإتاحة الغرفة مجدداً.`
                                  : `Reservation ${mut.confirmationCode} cancelled and room released.`}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Collapsible Tool Execution Trace */}
                    {hasTraces && msg.toolTraces && (
                      <div className="max-w-[88%] w-full">
                        <button
                          type="button"
                          onClick={() => toggleTrace(msg.id)}
                          className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#5A606A] hover:text-[#17191C] cursor-pointer"
                        >
                          <Wrench className="w-3 h-3 text-[#0F5257]" aria-hidden="true" />
                          <span>
                            {t.agentToolsUsed} ({msg.toolTraces.length})
                          </span>
                          {isTraceOpen ? (
                            <ChevronUp className="w-3 h-3" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="w-3 h-3" aria-hidden="true" />
                          )}
                        </button>

                        {isTraceOpen && (
                          <div className="mt-2 space-y-2 border border-[#E5E3DC] rounded-lg bg-white p-3 text-xs">
                            {msg.toolTraces.map((trace: AgentToolTrace) => (
                              <div
                                key={trace.id}
                                className="pb-2 last:pb-0 border-b last:border-b-0 border-[#F1F0EC] space-y-1"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-medium text-[#17191C]">
                                    {TOOL_LABELS[trace.name]?.[language] || trace.name}
                                  </span>
                                  <span
                                    className={`font-mono-num text-[11px] ${
                                      trace.ok ? 'text-[#0F5257]' : 'text-[#B91C1C]'
                                    }`}
                                  >
                                    {trace.ok
                                      ? language === 'ar'
                                        ? 'تم التنفيذ'
                                        : 'OK'
                                      : language === 'ar'
                                        ? 'تنبيه'
                                        : 'Blocked'}
                                  </span>
                                </div>
                                <pre
                                  dir="ltr"
                                  className="text-[11px] font-mono-num text-[#5A606A] bg-[#F8F7F4] p-2 rounded overflow-x-auto"
                                >
                                  {JSON.stringify(trace.arguments, null, 0)}
                                </pre>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <span className="text-[11px] text-[#5A606A] font-mono-num px-1">
                      {msg.timestamp}
                    </span>
                  </div>
                );
              })}

              {loading && (
                <div className="flex items-start">
                  <div className="bg-white border border-[#E5E3DC] rounded-xl px-4 py-3 text-xs text-[#5A606A]">
                    {t.agentThinking}
                  </div>
                </div>
              )}
            </div>

            {/* Message Input Bar */}
            <form
              onSubmit={handleFormSubmit}
              className="p-4 border-t border-[#E5E3DC] bg-white flex items-center gap-3 rounded-b-xl"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={loading}
                maxLength={2000}
                placeholder={t.agentInputPlaceholder}
                className="flex-1 h-11 px-4 text-sm bg-[#F8F7F4] border border-[#E5E3DC] rounded-lg text-[#17191C] placeholder:text-[#868B94] focus:outline-none focus:border-[#0F5257] disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="inline-flex items-center gap-2 h-11 px-5 text-sm font-medium text-white bg-[#0F5257] rounded-lg hover:bg-[#0B3F43] transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap shrink-0"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                <span>{t.agentSend}</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
