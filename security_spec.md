# Security Specification — Creator of the Youniverse (`creatoroftheyouniverse.itsyouonline.com`)

## 1. Data Invariants

1. **Default-Deny Catch-All**: Every path not explicitly matched is unconditionally denied (`allow read, write: if false;`).
2. **Verified Authentication Gate**: All writes (`create`, `update`, `delete`) across `/youniverses`, `/messages`, `/notifications`, `/presence`, and `/admins` require an authenticated user with `request.auth.token.email_verified == true`.
3. **Path Variable Hardening (`isValidId`)**: All single-document operations (`get`, `create`, `update`, `delete`) validate document IDs against `^[a-zA-Z0-9_\-]+$` with length `1..128`. `list` operations do not invoke `isValidId` on the collection path variable.
4. **Strict Key & Volumetric Validation**: Every entity has a dedicated `isValid[Entity](data)` helper enforcing exact key allowlists (`hasAll` + `hasOnly`), string length bounds (`minLength` / `maxLength`), regex patterns (`handle`, `domain`, `ownerId`), numeric ranges (`lat`, `lng`, counters), and enum values matching `firebase-blueprint.json`.
5. **Identity Integrity & Immutability**:
   - `youniverses`: `incoming().ownerId == request.auth.uid` on create; `ownerId`, `handle`, `domain`, and `createdAt` are immutable on update.
   - `messages`: `incoming().authorId == request.auth.uid` on create; `authorId`, `authorHandle`, and `createdAt` are immutable on update.
   - `notifications`: `incoming().actorId == request.auth.uid` on create; `actorId` and `createdAt` are immutable on update.
   - `presence`: `sessionId == request.auth.uid` and `incoming().ownerId == request.auth.uid`; `ownerId` and `createdAt` are immutable on update.
6. **Temporal Integrity**: All `create` operations enforce `incoming().createdAt == request.time && incoming().updatedAt == request.time`. All `update` operations enforce `incoming().createdAt == existing().createdAt && incoming().updatedAt == request.time`.
7. **Terminal State Locking**: Documents whose `existing().status == 'archived'` cannot be updated by non-admin users.
8. **Secure List Queries (Zero Blanket Reads)**: Every `allow list` rule enforces `resource.data.isPublic == true` or explicit ownership (`resource.data.ownerId == request.auth.uid` / `resource.data.authorId == request.auth.uid`). No PII (`email`, `phone`, `address`) is stored in any collection.

---

## 2. The "Dirty Dozen" Payloads

1. **Shadow Field Injection (`youniverses`)**: Valid `Youniverse` payload plus `"isVerifiedSystem": true` -> Rejected by `data.keys().hasOnly(...)`.
2. **Identity Spoofing on Create (`youniverses`)**: User `uid_attacker` creates a Youniverse with `"ownerId": "uid_victim"` -> Rejected by `data.ownerId == request.auth.uid`.
3. **Unverified Admin Email Spoof (`admins` / `messages`)**: Token has `email == 'itsyouonlinedotcom@gmail.com'` but `email_verified == false` -> Rejected by `isVerified()`.
4. **Immutable Field Mutation (`youniverses`)**: Owner attempts to update `createdAt` or `ownerId` on an existing Youniverse -> Rejected by `incoming().ownerId == existing().ownerId && incoming().createdAt == existing().createdAt`.
5. **Client Timestamp Forgery (`messages`)**: Client supplies a past or future timestamp instead of `request.time` -> Rejected by `incoming().createdAt == request.time`.
6. **Terminal State Bypass (`messages`)**: Author attempts to edit a message where `existing().status == 'archived'` -> Rejected by `existing().status != 'archived'`.
7. **Value Poisoning on Update (`messages`)**: Non-owner attempts to increment `upvotes` while simultaneously injecting a 5,000-character `body` -> Rejected by `isValidMessage(incoming())` and `affectedKeys().hasOnly(['upvotes', 'updatedAt'])`.
8. **ID Poisoning Attack (`youniverses`)**: `create` with a 500-character document ID or special characters (`../admin`) -> Rejected by `isValidId(youniverseId)`.
9. **Blanket List Scraping (`youniverses`)**: Unconstrained `list` query without `where('isPublic', '==', true)` or `where('ownerId', '==', uid)` -> Rejected by `resource.data.isPublic == true || resource.data.ownerId == request.auth.uid`.
10. **Unauthorized Creator Reply (`messages`)**: Regular user attempts to set non-empty `creatorReply` on create or update -> Rejected because `creatorReply == ''` is required for non-admins.
11. **Coordinate Out-of-Bounds (`youniverses`)**: Creating a Youniverse with `lat: 450` or `lng: -999` -> Rejected by `data.lat >= -90 && data.lat <= 90 && data.lng >= -180 && data.lng <= 180`.
12. **Self-Assigned Admin Record (`admins`)**: Non-admin user attempts to write `/admins/{uid}` -> Rejected by `isAdmin()`.
