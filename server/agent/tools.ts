import {
  HOTEL_POLICIES,
  HOTEL_ROOMS,
  calculateNights,
  calculatePricing,
  generateConfirmationCode,
  getAvailableUnitsForRoom,
  getRoomById,
  getTodayIso,
  isValidIsoDate,
  type AgentPendingMutation,
  type AvailabilitySlot,
  type ReservationRecord,
  type RoomId,
} from '../../shared/hotelCatalog.ts';

export const HOTEL_AGENT_TOOLS = [
  {
    type: 'function' as const,
    name: 'list_rooms',
    description:
      'List all available hotel room types and suites at Nile Grand Hotel, optionally filtered by category, guest capacity, or maximum nightly budget in EGP.',
    parameters: {
      type: 'object',
      properties: {
        category: {
          type: 'string',
          description: 'Optional room category filter: room, suite, or penthouse.',
        },
        guests: {
          type: 'integer',
          description: 'Minimum guest capacity required (1 to 4).',
        },
        max_price_egp: {
          type: 'number',
          description: 'Optional maximum nightly rate in EGP.',
        },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'check_room_availability',
    description:
      'Check live room availability for specific check-in and check-out dates, detect booking conflicts across hotel inventory, and calculate exact nightly rate, taxes (26%), and total cost.',
    parameters: {
      type: 'object',
      properties: {
        check_in: {
          type: 'string',
          description: 'Check-in date in YYYY-MM-DD format.',
        },
        check_out: {
          type: 'string',
          description: 'Check-out date in YYYY-MM-DD format (must be after check_in).',
        },
        room_id: {
          type: 'string',
          description:
            'Optional specific room ID (deluxe-nile, junior-spa, family-garden, executive-suite, royal-penthouse). Omit to check all rooms.',
        },
        guests: {
          type: 'integer',
          description: 'Number of guests (default 2).',
        },
        currency: {
          type: 'string',
          description: 'Preferred display currency: EGP or USD (default EGP).',
        },
      },
      required: ['check_in', 'check_out'],
    },
  },
  {
    type: 'function' as const,
    name: 'create_reservation',
    description:
      'Create and confirm a new hotel reservation after verifying room availability and collecting guest name, phone number, email, room_id, check_in, check_out, and guest count.',
    parameters: {
      type: 'object',
      properties: {
        room_id: {
          type: 'string',
          description:
            'Room ID to reserve: deluxe-nile, junior-spa, family-garden, executive-suite, or royal-penthouse.',
        },
        check_in: {
          type: 'string',
          description: 'Check-in date in YYYY-MM-DD format.',
        },
        check_out: {
          type: 'string',
          description: 'Check-out date in YYYY-MM-DD format.',
        },
        guests_count: {
          type: 'integer',
          description: 'Number of guests staying in the room.',
        },
        guest_name: {
          type: 'string',
          description: 'Full name of the primary guest.',
        },
        guest_phone: {
          type: 'string',
          description: 'Contact phone number of the guest.',
        },
        guest_email: {
          type: 'string',
          description: 'Contact email address of the guest.',
        },
        currency: {
          type: 'string',
          description: 'Booking currency: EGP or USD (default EGP).',
        },
        special_requests: {
          type: 'string',
          description: 'Optional special requests (e.g. high floor, airport pickup, crib, late arrival).',
        },
      },
      required: ['room_id', 'check_in', 'check_out', 'guests_count', 'guest_name', 'guest_phone'],
    },
  },
  {
    type: 'function' as const,
    name: 'lookup_reservations',
    description:
      'Look up existing reservations for the current user by confirmation code (e.g. NG-XXXXXX), guest name, or phone number, or list all their bookings when query is omitted.',
    parameters: {
      type: 'object',
      properties: {
        confirmation_code: {
          type: 'string',
          description: 'Optional booking confirmation code such as NG-847291.',
        },
        query: {
          type: 'string',
          description: 'Optional guest name or phone snippet to search bookings.',
        },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'modify_reservation',
    description:
      'Modify dates, room type, guest count, or special requests for an existing confirmed reservation, re-checking inventory availability and recalculating total cost.',
    parameters: {
      type: 'object',
      properties: {
        confirmation_code: {
          type: 'string',
          description: 'Confirmation code of the reservation to modify (e.g. NG-XXXXXX).',
        },
        new_room_id: {
          type: 'string',
          description: 'Optional new room ID if changing room type.',
        },
        new_check_in: {
          type: 'string',
          description: 'Optional new check-in date in YYYY-MM-DD format.',
        },
        new_check_out: {
          type: 'string',
          description: 'Optional new check-out date in YYYY-MM-DD format.',
        },
        new_guests_count: {
          type: 'integer',
          description: 'Optional updated number of guests.',
        },
        special_requests: {
          type: 'string',
          description: 'Optional updated special requests.',
        },
      },
      required: ['confirmation_code'],
    },
  },
  {
    type: 'function' as const,
    name: 'cancel_reservation',
    description: 'Cancel an existing confirmed hotel reservation by its confirmation code and release the room unit.',
    parameters: {
      type: 'object',
      properties: {
        confirmation_code: {
          type: 'string',
          description: 'Confirmation code of the reservation to cancel (e.g. NG-XXXXXX).',
        },
      },
      required: ['confirmation_code'],
    },
  },
  {
    type: 'function' as const,
    name: 'get_hotel_info',
    description:
      'Get official Nile Grand Hotel policies including check-in/check-out times, cancellation policy, taxes, breakfast hours, airport limousine shuttle, children policy, and contact details.',
    parameters: {
      type: 'object',
      properties: {
        topic: {
          type: 'string',
          description: 'Optional topic: all, checkin, cancellation, breakfast, shuttle, taxes, kids, pets.',
        },
      },
    },
  },
];

export interface ToolExecutionContext {
  userId: string;
  userEmail: string;
  userDisplayName: string;
  reservations: ReservationRecord[];
  availabilitySlots: AvailabilitySlot[];
  pendingMutations: AgentPendingMutation[];
  language: 'ar' | 'en';
}

function asString(val: unknown): string {
  return typeof val === 'string' ? val.trim() : '';
}

function asNumber(val: unknown): number | undefined {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '' && !Number.isNaN(Number(val))) {
    return Number(val);
  }
  return undefined;
}

export function executeHotelTool(
  toolName: string,
  rawArgs: Record<string, unknown>,
  ctx: ToolExecutionContext
): { ok: boolean; output: Record<string, unknown> } {
  const today = getTodayIso();

  switch (toolName) {
    case 'list_rooms': {
      const category = asString(rawArgs.category).toLowerCase();
      const guests = asNumber(rawArgs.guests);
      const maxPriceEgp = asNumber(rawArgs.max_price_egp);

      const matched = HOTEL_ROOMS.filter((room) => {
        if (category && room.category !== category) return false;
        if (guests && room.maxGuests < guests) return false;
        if (maxPriceEgp && room.pricePerNightEGP > maxPriceEgp) return false;
        return true;
      }).map((room) => ({
        room_id: room.id,
        name_ar: room.name.ar,
        name_en: room.name.en,
        category: room.category,
        max_guests: room.maxGuests,
        area_sqm: room.areaSqm,
        view_ar: room.view.ar,
        view_en: room.view.en,
        bed_ar: room.bedType.ar,
        price_per_night_egp: room.pricePerNightEGP,
        price_per_night_usd: room.pricePerNightUSD,
        total_units: room.totalUnits,
        amenities_ar: room.amenities.ar,
      }));

      return {
        ok: true,
        output: {
          count: matched.length,
          rooms: matched,
        },
      };
    }

    case 'check_room_availability': {
      const checkIn = asString(rawArgs.check_in);
      const checkOut = asString(rawArgs.check_out);
      const roomIdFilter = asString(rawArgs.room_id);
      const guests = Math.max(1, Math.floor(asNumber(rawArgs.guests) ?? 2));
      const currency = asString(rawArgs.currency).toUpperCase() === 'USD' ? 'USD' : 'EGP';

      if (!isValidIsoDate(checkIn) || !isValidIsoDate(checkOut)) {
        return {
          ok: false,
          output: {
            error: 'Invalid date format. Please use YYYY-MM-DD.',
          },
        };
      }
      if (checkIn < today) {
        return {
          ok: false,
          output: {
            error: `Check-in date (${checkIn}) cannot be in the past. Today is ${today}.`,
          },
        };
      }
      const nights = calculateNights(checkIn, checkOut);
      if (nights <= 0 || nights > 60) {
        return {
          ok: false,
          output: {
            error: 'Check-out date must be after check-in date (between 1 and 60 nights).',
          },
        };
      }

      const candidateRooms = roomIdFilter
        ? HOTEL_ROOMS.filter((r) => r.id === roomIdFilter)
        : HOTEL_ROOMS.filter((r) => r.maxGuests >= guests);

      if (candidateRooms.length === 0) {
        return {
          ok: false,
          output: {
            error: roomIdFilter
              ? `Room ID "${roomIdFilter}" was not found.`
              : `No single room accommodates ${guests} guests. Maximum single-suite capacity is 4 guests.`,
          },
        };
      }

      const results = candidateRooms.map((room) => {
        const inv = getAvailableUnitsForRoom(room.id, checkIn, checkOut, ctx.availabilitySlots);
        const pricing = calculatePricing(room, checkIn, checkOut, currency);
        return {
          room_id: room.id,
          name_ar: room.name.ar,
          name_en: room.name.en,
          max_guests: room.maxGuests,
          available: inv.availableUnits > 0,
          available_units: inv.availableUnits,
          total_units: inv.totalUnits,
          nights,
          nightly_rate: pricing?.nightlyRate ?? 0,
          subtotal: pricing?.subtotal ?? 0,
          taxes_26_percent: pricing?.taxes ?? 0,
          total_price: pricing?.totalPrice ?? 0,
          currency,
        };
      });

      return {
        ok: true,
        output: {
          check_in: checkIn,
          check_out: checkOut,
          nights,
          guests,
          currency,
          availability: results,
        },
      };
    }

    case 'create_reservation': {
      const roomId = asString(rawArgs.room_id) as RoomId;
      const checkIn = asString(rawArgs.check_in);
      const checkOut = asString(rawArgs.check_out);
      const guestsCount = Math.floor(asNumber(rawArgs.guests_count) ?? 2);
      const guestName = asString(rawArgs.guest_name) || ctx.userDisplayName;
      const guestPhone = asString(rawArgs.guest_phone);
      const guestEmail = asString(rawArgs.guest_email) || ctx.userEmail || 'guest@nilegrandhotel.com';
      const currency = asString(rawArgs.currency).toUpperCase() === 'USD' ? 'USD' : 'EGP';
      const specialRequests = asString(rawArgs.special_requests).slice(0, 500);

      const room = getRoomById(roomId);
      if (!room) {
        return {
          ok: false,
          output: { error: `Unknown room_id "${roomId}". Call list_rooms first.` },
        };
      }
      if (!isValidIsoDate(checkIn) || !isValidIsoDate(checkOut)) {
        return { ok: false, output: { error: 'Dates must be valid YYYY-MM-DD strings.' } };
      }
      if (checkIn < today) {
        return { ok: false, output: { error: `Check-in date ${checkIn} cannot be before today (${today}).` } };
      }
      if (guestsCount < 1 || guestsCount > room.maxGuests) {
        return {
          ok: false,
          output: {
            error: `${room.name.en} supports up to ${room.maxGuests} guests (requested ${guestsCount}).`,
          },
        };
      }
      if (guestName.length < 2) {
        return { ok: false, output: { error: 'Please ask the guest for their full name before confirming.' } };
      }
      if (guestPhone.length < 6) {
        return { ok: false, output: { error: 'Please ask the guest for a valid phone number before confirming.' } };
      }

      const pricing = calculatePricing(room, checkIn, checkOut, currency);
      if (!pricing) {
        return { ok: false, output: { error: 'Invalid stay duration. Must be between 1 and 60 nights.' } };
      }

      const inv = getAvailableUnitsForRoom(room.id, checkIn, checkOut, ctx.availabilitySlots);
      if (inv.availableUnits <= 0) {
        return {
          ok: false,
          output: {
            error: `All ${room.totalUnits} units of ${room.name.en} are fully booked between ${checkIn} and ${checkOut}. Please suggest another suite or alternative dates.`,
          },
        };
      }

      const confirmationCode = generateConfirmationCode();
      const nowIso = new Date().toISOString();
      const reservation: ReservationRecord = {
        id: confirmationCode,
        confirmationCode,
        ownerId: ctx.userId || 'guest-local',
        roomId: room.id,
        roomName: ctx.language === 'ar' ? room.name.ar : room.name.en,
        guestName: guestName.slice(0, 100),
        guestPhone: guestPhone.slice(0, 32),
        guestEmail: guestEmail.slice(0, 120),
        checkIn,
        checkOut,
        nights: pricing.nights,
        guestsCount,
        nightlyRate: pricing.nightlyRate,
        subtotal: pricing.subtotal,
        taxes: pricing.taxes,
        totalPrice: pricing.totalPrice,
        currency,
        status: 'confirmed',
        source: 'ai_agent',
        specialRequests,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };

      // Update working in-turn context so subsequent tool calls in the same turn see this booking
      ctx.reservations.unshift(reservation);
      ctx.availabilitySlots.push({
        reservationId: confirmationCode,
        ownerId: reservation.ownerId,
        roomId: room.id,
        checkIn,
        checkOut,
        status: 'confirmed',
      });
      ctx.pendingMutations.push({
        type: 'create',
        reservation,
      });

      return {
        ok: true,
        output: {
          status: 'confirmed',
          confirmation_code: confirmationCode,
          room_name_ar: room.name.ar,
          room_name_en: room.name.en,
          guest_name: reservation.guestName,
          guest_phone: reservation.guestPhone,
          check_in: checkIn,
          check_out: checkOut,
          nights: pricing.nights,
          guests_count: guestsCount,
          nightly_rate: pricing.nightlyRate,
          subtotal: pricing.subtotal,
          taxes: pricing.taxes,
          total_price: pricing.totalPrice,
          currency,
        },
      };
    }

    case 'lookup_reservations': {
      const code = asString(rawArgs.confirmation_code).toUpperCase();
      const q = asString(rawArgs.query).toLowerCase();

      const matches = ctx.reservations.filter((res) => {
        if (code && res.confirmationCode.toUpperCase() !== code) return false;
        if (q) {
          const hay = `${res.confirmationCode} ${res.guestName} ${res.guestPhone} ${res.roomName}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      return {
        ok: true,
        output: {
          count: matches.length,
          reservations: matches.map((r) => ({
            confirmation_code: r.confirmationCode,
            room_id: r.roomId,
            room_name: r.roomName,
            guest_name: r.guestName,
            guest_phone: r.guestPhone,
            check_in: r.checkIn,
            check_out: r.checkOut,
            nights: r.nights,
            guests_count: r.guestsCount,
            total_price: r.totalPrice,
            currency: r.currency,
            status: r.status,
            special_requests: r.specialRequests,
          })),
        },
      };
    }

    case 'modify_reservation': {
      const code = asString(rawArgs.confirmation_code).toUpperCase();
      const existing = ctx.reservations.find(
        (r) => r.confirmationCode.toUpperCase() === code
      );
      if (!existing) {
        return {
          ok: false,
          output: { error: `Reservation "${code}" was not found in your bookings.` },
        };
      }
      if (existing.status !== 'confirmed') {
        return {
          ok: false,
          output: {
            error: `Reservation "${code}" has status "${existing.status}" and can no longer be modified.`,
          },
        };
      }

      const nextRoomId = (asString(rawArgs.new_room_id) || existing.roomId) as RoomId;
      const nextCheckIn = asString(rawArgs.new_check_in) || existing.checkIn;
      const nextCheckOut = asString(rawArgs.new_check_out) || existing.checkOut;
      const nextGuests = Math.floor(asNumber(rawArgs.new_guests_count) ?? existing.guestsCount);
      const nextRequests =
        typeof rawArgs.special_requests === 'string'
          ? rawArgs.special_requests.trim().slice(0, 500)
          : existing.specialRequests;

      const room = getRoomById(nextRoomId);
      if (!room) {
        return { ok: false, output: { error: `Invalid new_room_id "${nextRoomId}".` } };
      }
      if (!isValidIsoDate(nextCheckIn) || !isValidIsoDate(nextCheckOut)) {
        return { ok: false, output: { error: 'Dates must be in YYYY-MM-DD format.' } };
      }
      if (nextCheckIn < today) {
        return { ok: false, output: { error: `New check-in date (${nextCheckIn}) cannot be before today (${today}).` } };
      }
      if (nextGuests < 1 || nextGuests > room.maxGuests) {
        return {
          ok: false,
          output: { error: `${room.name.en} supports at most ${room.maxGuests} guests.` },
        };
      }

      const pricing = calculatePricing(room, nextCheckIn, nextCheckOut, existing.currency);
      if (!pricing) {
        return { ok: false, output: { error: 'Check-out must be after check-in (1 to 60 nights).' } };
      }

      const inv = getAvailableUnitsForRoom(
        room.id,
        nextCheckIn,
        nextCheckOut,
        ctx.availabilitySlots,
        existing.id
      );
      if (inv.availableUnits <= 0) {
        return {
          ok: false,
          output: {
            error: `${room.name.en} is fully booked for ${nextCheckIn} to ${nextCheckOut}.`,
          },
        };
      }

      const updates = {
        roomId: room.id,
        roomName: ctx.language === 'ar' ? room.name.ar : room.name.en,
        checkIn: nextCheckIn,
        checkOut: nextCheckOut,
        nights: pricing.nights,
        guestsCount: nextGuests,
        nightlyRate: pricing.nightlyRate,
        subtotal: pricing.subtotal,
        taxes: pricing.taxes,
        totalPrice: pricing.totalPrice,
        specialRequests: nextRequests,
      };

      Object.assign(existing, updates, { updatedAtIso: new Date().toISOString() });
      const slot = ctx.availabilitySlots.find((s) => s.reservationId === existing.id);
      if (slot) {
        slot.roomId = updates.roomId;
        slot.checkIn = updates.checkIn;
        slot.checkOut = updates.checkOut;
      }

      ctx.pendingMutations.push({
        type: 'modify',
        confirmationCode: existing.confirmationCode,
        updates,
      });

      return {
        ok: true,
        output: {
          status: 'modified',
          confirmation_code: existing.confirmationCode,
          ...updates,
          currency: existing.currency,
        },
      };
    }

    case 'cancel_reservation': {
      const code = asString(rawArgs.confirmation_code).toUpperCase();
      const existing = ctx.reservations.find(
        (r) => r.confirmationCode.toUpperCase() === code
      );
      if (!existing) {
        return {
          ok: false,
          output: { error: `Reservation "${code}" was not found.` },
        };
      }
      if (existing.status === 'cancelled') {
        return {
          ok: false,
          output: { error: `Reservation "${code}" is already cancelled.` },
        };
      }
      if (existing.status !== 'confirmed') {
        return {
          ok: false,
          output: {
            error: `Reservation "${code}" has status "${existing.status}" and cannot be cancelled online.`,
          },
        };
      }

      existing.status = 'cancelled';
      existing.updatedAtIso = new Date().toISOString();
      const slot = ctx.availabilitySlots.find((s) => s.reservationId === existing.id);
      if (slot) {
        slot.status = 'cancelled';
      }

      ctx.pendingMutations.push({
        type: 'cancel',
        confirmationCode: existing.confirmationCode,
      });

      return {
        ok: true,
        output: {
          status: 'cancelled',
          confirmation_code: existing.confirmationCode,
          room_name: existing.roomName,
          message: 'Reservation cancelled and room inventory released.',
        },
      };
    }

    case 'get_hotel_info': {
      return {
        ok: true,
        output: {
          hotel_name_ar: HOTEL_POLICIES.hotelName.ar,
          hotel_name_en: HOTEL_POLICIES.hotelName.en,
          location_ar: HOTEL_POLICIES.location.ar,
          location_en: HOTEL_POLICIES.location.en,
          phone: HOTEL_POLICIES.phone,
          email: HOTEL_POLICIES.email,
          check_in_time: HOTEL_POLICIES.checkInTime,
          check_out_time: HOTEL_POLICIES.checkOutTime,
          taxes: HOTEL_POLICIES.taxBreakdown,
          cancellation: HOTEL_POLICIES.cancellationPolicy,
          breakfast: HOTEL_POLICIES.breakfast,
          airport_shuttle: HOTEL_POLICIES.airportShuttle,
          children: HOTEL_POLICIES.childrenPolicy,
          pets: HOTEL_POLICIES.petsPolicy,
        },
      };
    }

    default:
      return {
        ok: false,
        output: { error: `Unknown tool: ${toolName}` },
      };
  }
}
