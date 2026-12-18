import type {
  AgentPendingMutation,
  AgentToolTrace,
  AvailabilitySlot,
  Language,
  ReservationRecord,
} from '../../shared/hotelCatalog';

export interface AgentChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  toolTraces?: AgentToolTrace[];
  mutationsApplied?: AgentPendingMutation[];
  error?: boolean;
}

export interface AgentTurnPayload {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  language: Language;
  userId: string;
  userEmail: string;
  userDisplayName: string;
  reservations: ReservationRecord[];
  availabilitySlots: AvailabilitySlot[];
}

export interface AgentTurnResult {
  reply: string;
  toolTraces: AgentToolTrace[];
  pendingMutations: AgentPendingMutation[];
  modelUsed: string;
}

export async function sendAgentTurn(payload: AgentTurnPayload): Promise<AgentTurnResult> {
  const response = await fetch('/api/agent/turn', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.error || `Request failed with status ${response.status}`);
  }
  return data as AgentTurnResult;
}
