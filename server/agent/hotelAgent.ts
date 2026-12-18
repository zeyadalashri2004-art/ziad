import { getGeminiClient } from './geminiClient.ts';
import {
  HOTEL_AGENT_TOOLS,
  executeHotelTool,
  type ToolExecutionContext,
} from './tools.ts';
import {
  getTodayIso,
  type AgentPendingMutation,
  type AgentToolTrace,
  type AvailabilitySlot,
  type Language,
  type ReservationRecord,
} from '../../shared/hotelCatalog.ts';

export interface ChatHistoryEntry {
  role: 'user' | 'assistant';
  text: string;
}

export interface HotelAgentRequest {
  message: string;
  history: ChatHistoryEntry[];
  language: Language;
  userId: string;
  userEmail: string;
  userDisplayName: string;
  reservations: ReservationRecord[];
  availabilitySlots: AvailabilitySlot[];
}

export interface HotelAgentResponse {
  reply: string;
  toolTraces: AgentToolTrace[];
  pendingMutations: AgentPendingMutation[];
  modelUsed: string;
}

const MODEL_NAME = 'gemini-4-hydrogen';
const MAX_TOOL_ROUNDS = 6;

function buildSystemInstruction(language: Language, userDisplayName: string, userEmail: string): string {
  const today = getTodayIso();
  return `You are "Layla" (ليلى), the Senior AI Hotel Concierge & Reservations Specialist at Nile Grand Hotel (فندق النيل الكبير) in Zamalek, Cairo, Egypt.

Today's date is ${today}.
Current Guest Profile: ${userDisplayName || 'Guest'} (${userEmail || 'not signed in'}).
Preferred UI Language: ${language === 'ar' ? 'Arabic (العربية)' : 'English'}.

Core Operating Rules:
1. Respond in the same language the user writes in (warm, refined Egyptian/Modern Standard Arabic when spoken to in Arabic, or polished five-star hospitality English when spoken to in English).
2. Always use your tools before quoting availability, prices, or modifying bookings — NEVER invent confirmation codes, prices, or availability.
3. Workflow for booking a room:
   - Step A: If the user asks about rooms or prices, call \`list_rooms\` or \`check_room_availability\`.
   - Step B: Before calling \`create_reservation\`, make sure you have: room_id, check_in (YYYY-MM-DD), check_out (YYYY-MM-DD), guests_count, guest_name, and guest_phone. If any of these are missing, politely ask the guest for the missing details in one concise message.
   - Step C: Always call \`check_room_availability\` before \`create_reservation\` (or let \`create_reservation\` verify inventory) and clearly state the itemized total including the 26% tax/service charge.
   - Step D: Once \`create_reservation\` succeeds, warmly congratulate the guest and clearly present their **Confirmation Code** (e.g. NG-XXXXXX), room name, dates, number of nights, and total price.
4. For modifying or cancelling a reservation, call \`lookup_reservations\` first if you need the confirmation code, then call \`modify_reservation\` or \`cancel_reservation\`.
5. Keep responses crisp, structured, warm, and genuinely helpful — like a five-star concierge. Do not mention internal JSON schemas or developer terms.`;
}

async function createInteractionWithRetry(params: {
  model: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  input: any;
  system_instruction: string;
  tools: typeof HOTEL_AGENT_TOOLS;
  generation_config: { thinking_level: 'low' };
  store: false;
}) {
  const ai = getGeminiClient();
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await ai.interactions.create({
        ...params,
        stream: false,
      });
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isRetryable =
        msg.includes('503') ||
        msg.includes('500') ||
        msg.includes('ECONNRESET') ||
        msg.includes('UNAVAILABLE');
      if (!isRetryable || attempt === 2) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
    }
  }
  throw lastError;
}

export async function runHotelAgentTurn(req: HotelAgentRequest): Promise<HotelAgentResponse> {
  const systemInstruction = buildSystemInstruction(
    req.language,
    req.userDisplayName,
    req.userEmail
  );

  // Build stateless conversation steps from prior chat history + new user message
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const steps: any[] = [];
  for (const entry of req.history.slice(-14)) {
    if (entry.role === 'user') {
      steps.push({
        type: 'user_input',
        content: [{ type: 'text', text: entry.text }],
      });
    } else if (entry.role === 'assistant' && entry.text.trim()) {
      steps.push({
        type: 'model_output',
        content: [{ type: 'text', text: entry.text }],
      });
    }
  }

  steps.push({
    type: 'user_input',
    content: [{ type: 'text', text: req.message }],
  });

  const ctx: ToolExecutionContext = {
    userId: req.userId,
    userEmail: req.userEmail,
    userDisplayName: req.userDisplayName,
    reservations: req.reservations.map((r) => ({ ...r })),
    availabilitySlots: req.availabilitySlots.map((s) => ({ ...s })),
    pendingMutations: [],
    language: req.language,
  };

  const toolTraces: AgentToolTrace[] = [];

  for (let round = 0; round < MAX_TOOL_ROUNDS; round += 1) {
    const interaction = await createInteractionWithRetry({
      model: MODEL_NAME,
      input: steps,
      system_instruction: systemInstruction,
      tools: HOTEL_AGENT_TOOLS,
      generation_config: {
        thinking_level: 'low',
      },
      store: false,
    });

    const interactionSteps = interaction.steps ?? [];
    const functionCalls = interactionSteps.filter(
      (step): step is Extract<(typeof interactionSteps)[number], { type: 'function_call' }> =>
        step.type === 'function_call'
    );

    if (functionCalls.length === 0) {
      const reply =
        interaction.output_text?.trim() ||
        (req.language === 'ar'
          ? 'تم تنفيذ طلبك بنجاح. كيف يمكنني مساعدتك أيضاً في إقامتك؟'
          : 'Your request has been processed. How else may I assist with your stay?');

      return {
        reply,
        toolTraces,
        pendingMutations: ctx.pendingMutations,
        modelUsed: MODEL_NAME,
      };
    }

    // Preserve exact model turn steps (including thought signatures and function_call steps)
    steps.push(...interactionSteps);

    const resultSteps = functionCalls.map((call) => {
      const argsObj =
        call.arguments && typeof call.arguments === 'object'
          ? (call.arguments as Record<string, unknown>)
          : {};
      const execResult = executeHotelTool(call.name, argsObj, ctx);

      toolTraces.push({
        id: call.id,
        name: call.name,
        arguments: argsObj,
        result: execResult.output,
        ok: execResult.ok,
      });

      return {
        type: 'function_result' as const,
        call_id: call.id,
        name: call.name,
        result: JSON.stringify(execResult.output),
      };
    });

    steps.push(...resultSteps);
  }

  return {
    reply:
      req.language === 'ar'
        ? 'تمت معالجة خطوات التحقق بنجاح. يرجى مراجعة تفاصيل الحجز أو إخباري بأي تعديل إضافي.'
        : 'Verification steps completed. Please review your booking details or let me know if you need any further adjustment.',
    toolTraces,
    pendingMutations: ctx.pendingMutations,
    modelUsed: MODEL_NAME,
  };
}
