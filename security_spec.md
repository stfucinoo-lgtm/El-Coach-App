# Security Specification — El Coach App Firestore Rules

## 1. Data Invariants
1. No subcollection document under `/clubs/{clubId}/...` can be read or written unless the verified user holds an active membership document at `/clubs/{clubId}/memberships/{request.auth.uid}` (Master Gate).
2. PII (`email`, `uid`) is isolated inside `/clubs/{clubId}/memberships/{memberUid}` and readable only by the owning member (`memberUid == request.auth.uid`) or a verified admin.
3. Non-admin users cannot create a `ClubMembership` with `role: 'admin'`, nor escalate `role` on update.
4. `ownerId`, `authorId`, `createdAt`, and `clubId` are immutable once created, and `authorId`/`uid` must equal `request.auth.uid` on creation.
5. Client timestamps (`createdAt`, `updatedAt`) are never trusted; every write enforces `== request.time`.
6. Terminal state locking: once a `UnResolutionDoc` reaches `status == 'vetoed'`, all subsequent `vote` or `veto` mutations are denied for non-admins.
7. All document IDs (`clubId`, `memberUid`, `seatId`, `districtId`, `markerId`, etc.) must satisfy `^[a-zA-Z0-9_\-]+$` and length `<= 128`.
8. No oversized base64 blobs (> 880KB) or non-image `data:` payloads (e.g. `data:text/html`) may be stored in Firestore image URLs.
9. Voice notes in `/messages` only accept `data:audio/(webm|ogg|mp4|mpeg|wav|aac)` payloads `<= 240KB`, and quick polls only allow 2–4 options with bounded vote arrays (`<= 3` members).
10. WebRTC signaling (`callPeers` / `callSignals`) is restricted exclusively to verified club members (`isClubMember`) with bounded payload size (`<= 16KB`).
11. Web Push metadata (`pushMeta`) denies blanket listing (`allow list: if false`) and restricts `metaId` to `'vapid_v1'` with immutable key material for non-admins; `pushDevices` requires `https://` endpoints and verified club membership (`isClubMember`).
12. Cross-account profile edits are blocked: non-admin club members may update profile details (`name`, `loreTitle`, `deviceLabel`, `bio`, `avatarUrl`), presence/status, and `lastActiveAtMs` online heartbeats only on their own bound `squadSeats/{seatId}` (`isSeatOwner`).
13. Monthly `oudnaVotes/{voteId}` documents enforce deterministic keys (`voteId == monthKey + '_' + voterId`, `monthKey` matching `^[0-9]{4}-[0-9]{2}$`) and restrict creation/update for non-admins to the owning voter seat (`isSeatOwner(clubId, incoming().voterId)`).
14. Seat owners may pin/unpin only their own earned badge flair (`pinnedBadgeId`) via `isSeatOwner`.
15. Archived monthly memories (`savedMemories`), outing split bills (`splitExpenses`), and weekly challenges (`weeklyChallenges`) enforce verified `isClubMember`, bounded arrays, and strict update key whitelists (`settledBy` / `completedBy`).
16. Original-resolution photos are stored out-of-band in immutable `mediaChunks` (`data <= 750KB`, max 32 slices) rather than bloating feed documents, and ephemeral typing/recording presence travels over authenticated WebSockets without Firestore writes.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Read/Write**: `auth = null` attempting `get/write` on `/clubs/el-coach-main/squadSeats/rashid` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: `auth = { uid: 'u2', token: { email_verified: false } }` attempting `create` on `/clubs/el-coach-main/markers/m1` -> `PERMISSION_DENIED`.
3. **Self-Assigned Admin Role Escalation**: Non-admin creating `/clubs/el-coach-main/memberships/u2` with `{ role: 'admin' }` -> `PERMISSION_DENIED`.
4. **Shadow Ghost Field Injection**: Club member creating a marker with extra `{ isSuperVerified: true }` -> `PERMISSION_DENIED`.
5. **Email Spoofing Admin Bypass**: User with `token.email == 'stfucinoo@gmail.com'` and `email_verified: false` attempting admin delete -> `PERMISSION_DENIED`.
6. **PII Blanket Read Leak**: Member `u2` attempting `get` or `list` on `/clubs/el-coach-main/memberships/u3` -> `PERMISSION_DENIED`.
7. **Identity Spoofing on Create**: Member `u2` creating an achievement with `authorId: 'u3'` -> `PERMISSION_DENIED`.
8. **ID Poisoning Attack**: Member creating a marker with `markerId = 'a'.repeat(300)` or `'bad/../../id'` -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: Member creating a transaction with `createdAt: '2020-01-01T00:00:00Z'` instead of server `request.time` -> `PERMISSION_DENIED`.
10. **Terminal State Bypass on UN Resolution**: Member casting a vote on a resolution where `existing.status == 'vetoed'` -> `PERMISSION_DENIED`.
11. **Oversized Blob / Non-Image Data URI Exhaustion**: Member creating a snap with `imageUrl: 'data:text/html,<script>...'` or `> 880KB` raw base64 blob -> `PERMISSION_DENIED`.
12. **Blanket List Query Scraping**: Non-member or unauthenticated user calling `list` on `/clubs/el-coach-main/transactions` -> `PERMISSION_DENIED`.
