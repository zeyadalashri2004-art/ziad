/**
 * Security TDD Verification Suite for Nile Grand Hotel Firestore Rules
 * Maps directly to the 12 adversarial payloads in security_spec.md.
 */

export interface AdversarialTestCase {
  id: number;
  name: string;
  collection: string;
  operation: 'create' | 'update' | 'get' | 'list';
  actor: { uid: string; email: string; email_verified: boolean };
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
  enforcedByRule: string;
}

export const DIRTY_DOZEN_TESTS: AdversarialTestCase[] = [
  {
    id: 1,
    name: 'Identity Spoofing on Reservation Create',
    collection: '/reservations/NG-1001',
    operation: 'create',
    actor: { uid: 'uid_a', email: 'guestA@example.com', email_verified: true },
    payload: { ownerId: 'uid_b', confirmationCode: 'NG-1001', status: 'confirmed' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'incoming().ownerId == request.auth.uid',
  },
  {
    id: 2,
    name: 'Shadow Field Injection on Reservation Create',
    collection: '/reservations/NG-1002',
    operation: 'create',
    actor: { uid: 'uid_a', email: 'guestA@example.com', email_verified: true },
    payload: { ownerId: 'uid_a', isAdminApproved: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'data.keys().hasOnly([...]) inside isValidReservation',
  },
  {
    id: 3,
    name: 'Unverified Email Admin Spoofing',
    collection: '/reservations/NG-1001',
    operation: 'get',
    actor: { uid: 'uid_spoof', email: 'mohanadelashry44@gmail.com', email_verified: false },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isVerifiedUser() requires request.auth.token.email_verified == true',
  },
  {
    id: 4,
    name: 'PII Cross-User Read',
    collection: '/reservations/NG-1001',
    operation: 'get',
    actor: { uid: 'uid_b', email: 'guestB@example.com', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'existing().ownerId == request.auth.uid || isAdmin()',
  },
  {
    id: 5,
    name: 'Orphaned Reservation Without Atomic Availability Slot',
    collection: '/reservations/NG-1003',
    operation: 'create',
    actor: { uid: 'uid_a', email: 'guestA@example.com', email_verified: true },
    payload: { ownerId: 'uid_a', confirmationCode: 'NG-1003', status: 'confirmed' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'existsAfter(/databases/$(database)/documents/roomAvailability/$(reservationId))',
  },
  {
    id: 6,
    name: 'Terminal State Mutation (Re-opening Cancelled Booking)',
    collection: '/reservations/NG-1001',
    operation: 'update',
    actor: { uid: 'uid_a', email: 'guestA@example.com', email_verified: true },
    payload: { status: 'confirmed' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'existing().status == "confirmed" gate on non-admin updates',
  },
  {
    id: 7,
    name: 'Immutable Field Tampering (confirmationCode / createdAt)',
    collection: '/reservations/NG-1001',
    operation: 'update',
    actor: { uid: 'uid_a', email: 'guestA@example.com', email_verified: true },
    payload: { confirmationCode: 'NG-HACK' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'incoming().confirmationCode == existing().confirmationCode',
  },
  {
    id: 8,
    name: 'Fake Client Timestamp',
    collection: '/reservations/NG-1004',
    operation: 'create',
    actor: { uid: 'uid_a', email: 'guestA@example.com', email_verified: true },
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'incoming().createdAt == request.time',
  },
  {
    id: 9,
    name: 'ID Poisoning / Oversized Request Payload',
    collection: '/reservations/invalid!@#id',
    operation: 'create',
    actor: { uid: 'uid_a', email: 'guestA@example.com', email_verified: true },
    payload: { specialRequests: 'x'.repeat(2000) },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidId(reservationId) && data.specialRequests.size() <= 500',
  },
  {
    id: 10,
    name: 'Invalid Room Enum / Negative Price Poisoning',
    collection: '/reservations/NG-1005',
    operation: 'create',
    actor: { uid: 'uid_a', email: 'guestA@example.com', email_verified: true },
    payload: { roomId: 'unlisted-room', totalPrice: -500, nights: 0 },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidRoomId(data.roomId) && data.totalPrice >= 50 && data.nights >= 1',
  },
  {
    id: 11,
    name: 'Unauthorized Status Escalation (Guest Setting checked_in)',
    collection: '/reservations/NG-1001',
    operation: 'update',
    actor: { uid: 'uid_a', email: 'guestA@example.com', email_verified: true },
    payload: { status: 'checked_in' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'Non-admin Action B only allows incoming().status == "cancelled"',
  },
  {
    id: 12,
    name: 'Self-Assigned Privilege on User Profile',
    collection: '/users/uid_a',
    operation: 'create',
    actor: { uid: 'uid_a', email: 'guestA@example.com', email_verified: true },
    payload: { uid: 'uid_a', role: 'admin', isAdmin: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'data.keys().hasOnly([...]) inside isValidUserProfile',
  },
];
