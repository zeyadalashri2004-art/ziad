import { Router, type Request, type Response } from 'express';
import {
  HOTEL_POLICIES,
  HOTEL_ROOMS,
  calculatePricing,
  getAvailableUnitsForRoom,
  isValidIsoDate,
  type AvailabilitySlot,
  type Language,
  type ReservationRecord,
} from '../../shared/hotelCatalog.ts';
import { runHotelAgentTurn, type ChatHistoryEntry } from '../agent/hotelAgent.ts';

export const apiRouter = Router();

apiRouter.get('/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    service: 'nile-grand-hotel-api',
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
  });
});

apiRouter.get('/rooms', (_req: Request, res: Response) => {
  res.json({ rooms: HOTEL_ROOMS });
});

apiRouter.get('/policies', (_req: Request, res: Response) => {
  res.json({ policies: HOTEL_POLICIES });
});

apiRouter.post('/rooms/availability', (req: Request, res: Response) => {
  const { checkIn, checkOut, guests = 2, currency = 'EGP', availabilitySlots = [] } = req.body ?? {};

  if (typeof checkIn !== 'string' || typeof checkOut !== 'string' || !isValidIsoDate(checkIn) || !isValidIsoDate(checkOut)) {
    res.status(400).json({ error: 'Valid checkIn and checkOut dates (YYYY-MM-DD) are required.' });
    return;
  }

  const safeSlots: AvailabilitySlot[] = Array.isArray(availabilitySlots) ? availabilitySlots : [];
  const curr = currency === 'USD' ? 'USD' : 'EGP';
  const guestsNum = Math.max(1, Math.min(8, Number(guests) || 2));

  const rooms = HOTEL_ROOMS.map((room) => {
    const inv = getAvailableUnitsForRoom(room.id, checkIn, checkOut, safeSlots);
    const pricing = calculatePricing(room, checkIn, checkOut, curr);
    return {
      roomId: room.id,
      fitsGuests: room.maxGuests >= guestsNum,
      availableUnits: inv.availableUnits,
      totalUnits: inv.totalUnits,
      pricing,
    };
  });

  res.json({ checkIn, checkOut, guests: guestsNum, currency: curr, rooms });
});

apiRouter.post('/agent/turn', async (req: Request, res: Response) => {
  try {
    const body = req.body ?? {};
    const message = typeof body.message === 'string' ? body.message.trim() : '';

    if (!message || message.length > 2000) {
      res.status(400).json({ error: 'Message is required and must be under 2000 characters.' });
      return;
    }

    const history: ChatHistoryEntry[] = Array.isArray(body.history)
      ? body.history
          .filter(
            (item: unknown): item is ChatHistoryEntry =>
              typeof item === 'object' &&
              item !== null &&
              ((item as ChatHistoryEntry).role === 'user' || (item as ChatHistoryEntry).role === 'assistant') &&
              typeof (item as ChatHistoryEntry).text === 'string'
          )
          .slice(-14)
      : [];

    const language: Language = body.language === 'en' ? 'en' : 'ar';
    const userId = typeof body.userId === 'string' ? body.userId : 'guest-local';
    const userEmail = typeof body.userEmail === 'string' ? body.userEmail : '';
    const userDisplayName = typeof body.userDisplayName === 'string' ? body.userDisplayName : '';
    const reservations: ReservationRecord[] = Array.isArray(body.reservations) ? body.reservations : [];
    const availabilitySlots: AvailabilitySlot[] = Array.isArray(body.availabilitySlots)
      ? body.availabilitySlots
      : [];

    const result = await runHotelAgentTurn({
      message,
      history,
      language,
      userId,
      userEmail,
      userDisplayName,
      reservations,
      availabilitySlots,
    });

    res.json(result);
  } catch (err) {
    console.error('Hotel Agent API Error:', err);
    const rawMsg = err instanceof Error ? err.message : 'Unexpected agent error';
    const status =
      rawMsg.includes('API_KEY_INVALID') || rawMsg.includes('PERMISSION_DENIED')
        ? 403
        : rawMsg.includes('RESOURCE_EXHAUSTED')
          ? 429
          : 500;

    res.status(status).json({
      error: rawMsg,
    });
  }
});
