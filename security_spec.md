# VD Player Firestore Security Specification

## Data Invariants
1. A `/users/{userId}` document may only be created or updated when `request.auth != null`, `request.auth.uid == userId`, and `request.auth.token.email_verified == true`.
2. Every `/users/{userId}` document must satisfy `uid == request.auth.uid`, `email == request.auth.token.email`, `emailVerified == true`, `name` length 2..80, `plan in ['free', 'pro']`, and server-enforced `createdAt == request.time` / `updatedAt == request.time`.
3. Listing `/users` is unconditionally denied (`allow list: if false;`), and `get` is restricted strictly to `request.auth.uid == userId`.
4. `uid` and `createdAt` are immutable across updates. No arbitrary shadow fields are permitted (`hasOnly`).
5. A `/users/{userId}/devices/{deviceId}` document may only be created/updated by the verified owner (`isVerifiedOwner(userId)`) when the parent `/users/{userId}` document exists, with `uid == request.auth.uid`, `deviceId == deviceId`, immutable `uid`/`deviceId`/`createdAt`, bounded strings/numbers, and server timestamps.
6. A `/users/{userId}/devices/{deviceId}/videos/{videoId}` document may only be created/updated by the verified owner when the parent `/users/{userId}/devices/{deviceId}` document exists, with `uid == request.auth.uid`, `deviceId == deviceId`, `videoId == videoId`, non-negative numbers, valid `sourceType`, no media/thumbnail blobs, and server timestamps.
7. Listing `devices` or `videos` enforces `isVerifiedOwner(userId) && resource.data.uid == request.auth.uid` with zero `get()`/`exists()` calls inside `allow list`.

## Dirty Dozen Attack Payloads (All Must Yield PERMISSION_DENIED)
1. **Unauthenticated read**: `get(/users/uid1)` with `auth == null`.
2. **Cross-user PII read**: `get(/users/uid2)` authenticated as `uid1`.
3. **Collection scraping**: `list(/users)` authenticated as `uid1`.
4. **Unverified email create**: `create(/users/uid1)` with `email_verified == false`.
5. **UID spoofing on create**: `create(/users/uid1)` with `data.uid = "uid2"`.
6. **Email spoofing on create**: `create(/users/uid1)` with `data.email = "other@example.com"`.
7. **Shadow/ghost field injection**: `create(/users/uid1)` adding `isAdmin: true`.
8. **Client-forged timestamp**: `create(/users/uid1)` with `createdAt` != `request.time`.
9. **Immutable uid mutation**: `update(/users/uid1)` changing `uid` or `createdAt`.
10. **Oversized name / DoW poisoning**: `update(/users/uid1)` with 200-char `name`.
11. **Invalid plan enum**: `update(/users/uid1)` with `plan = "enterprise"`.
12. **Unrecognized collection write**: `create(/admins/uid1)` hits global deny catch-all.
13. **Cross-user device list**: `list(/users/uid2/devices)` authenticated as `uid1`.
14. **Orphaned device video create**: `create(/users/uid1/devices/missing/videos/v1)` without parent device doc.
15. **Video thumbnail/shadow payload injection**: `create(/users/uid1/devices/dev1/videos/v1)` including `thumbnailDataUrl`.
