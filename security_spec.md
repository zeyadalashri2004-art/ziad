# Security Specification — Nile Grand Hotel Booking System

## 1. Data Invariants
1. Every document in `/users/{userId}` belongs strictly to `userId == request.auth.uid`, contains no self-assigned role/admin fields, and is readable only by its owner or a verified admin.
2. Every document in `/reservations/{reservationId}` contains guest PII (`guestName`, `guestPhone`, `guestEmail`) and is readable (`get` and `list`) strictly by `resource.data.ownerId == request.auth.uid` or a verified admin (`request.auth.token.email_verified == true`).
3. Every `/reservations/{reservationId}` create MUST atomically create the corresponding PII-free `/roomAvailability/{reservationId}` occupancy slot via `existsAfter(...)`.
4. Terminal states (`completed`, `cancelled`) on `/reservations/{reservationId}` and `/roomAvailability/{slotId}` are locked against non-admin updates.
5. Immutable fields (`ownerId`, `confirmationCode`, `createdAt`, `source`) can never be altered after creation.
6. All timestamps (`createdAt`, `updatedAt`) MUST equal `request.time`.
7. All document IDs MUST pass `isValidId()` (`^[a-zA-Z0-9_\-]+$`, `<= 128` chars), and every string field has strict `.size()` bounds matching `firebase-blueprint.json`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Identity Spoofing on Reservation Create**: Authenticated user `uid_a` tries to create `/reservations/NG-1001` with `ownerId: "uid_b"`. -> **PERMISSION_DENIED**.
2. **Shadow Field Injection on Reservation Create**: Valid payload plus ghost field `isAdminApproved: true` or `discountOverride: 100`. -> **PERMISSION_DENIED**.
3. **Unverified Email Admin Spoofing**: User with `email: "mohanadelashry44@gmail.com"` and `email_verified: false` attempts to read another user's reservation. -> **PERMISSION_DENIED**.
4. **PII Cross-User Read**: Authenticated user `uid_b` calls `get` or `list` on `/reservations/NG-1001` owned by `uid_a`. -> **PERMISSION_DENIED**.
5. **Orphaned Reservation Without Occupancy Slot**: User creates `/reservations/NG-1002` without atomically creating `/roomAvailability/NG-1002` in the same batch. -> **PERMISSION_DENIED**.
6. **Terminal State Mutation**: Owner attempts to revert a `cancelled` reservation back to `confirmed`. -> **PERMISSION_DENIED**.
7. **Immutable Field Tampering**: Owner attempts to change `createdAt`, `confirmationCode`, or `ownerId` during a reservation update. -> **PERMISSION_DENIED**.
8. **Fake Client Timestamp**: Client submits `createdAt: new Date("2020-01-01")` instead of `serverTimestamp()`. -> **PERMISSION_DENIED**.
9. **ID Poisoning / Denial of Wallet**: Attacker attempts to create `/reservations/<200-char-junk-id!@#>` or injects a 50KB `specialRequests` string. -> **PERMISSION_DENIED**.
10. **Invalid Room Enum / Negative Price Poisoning**: Client submits `roomId: "presidential-hack"` or `totalPrice: -500` or `nights: 0`. -> **PERMISSION_DENIED**.
11. **Value Poisoning on Allowed Update Key**: Owner updates `status` on `/reservations/NG-1001` to `"checked_in"` (only allowed for admin, not standard guest) or sets `specialRequests` to a boolean. -> **PERMISSION_DENIED**.
12. **Self-Assigned Privilege on User Profile**: User attempts to write `/users/{uid}` with extra field `role: "admin"` or write to `/admins/{uid}`. -> **PERMISSION_DENIED**.
