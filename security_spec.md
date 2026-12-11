# Shehri Awaz 2.0 Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. Every `issues/{issueId}` document must have a valid `reporterUid == request.auth.uid` on create and cannot change `reporterUid` or `createdAt` on update.
2. Users in `users/{userId}` can self-register ONLY with `role == 'citizen'`. Role elevation (`officer`, `supervisor`, `admin`) is strictly restricted to `isAdmin()`.
3. `audit_logs/{logId}` are append-only by authenticated users/agents matching `userId == request.auth.uid`; updates and deletes are denied to preserve audit integrity.
4. `pending_approvals/{approvalId}` can only be approved or rejected by `isSupervisorOrAdmin()`, never by the citizen who triggered them.
5. Terminal state locking: once an `issues/{issueId}` reaches `status == 'Resolved'` with `verdict == 'ok'`, citizens/officers cannot mutate it; only `isAdmin()` can override.

## 2. Dirty Dozen Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read or write to `issues`, `users`, `audit_logs`, or `pending_approvals`.
2. Citizen creating `users/{uid}` with `role: 'admin'` (self-assigned privilege escalation).
3. Citizen updating own `users/{uid}` to change `role` from `'citizen'` to `'supervisor'`.
4. Creating an `issues/{issueId}` with `reporterUid` set to another user's UID (identity spoofing).
5. Creating an `issues/{issueId}` with a ghost shadow field `isVerified: true` (rejected by `hasOnly`).
6. Creating an `issues/{invalidId}` with a 200-char or special-character path ID (rejected by `isValidId`).
7. Creating an `issues/{issueId}` with a >1000 char `desc` or >200 char `title` (resource poisoning).
8. Updating `audit_logs/{logId}` or deleting `audit_logs/{logId}` (audit tampering).
9. Citizen approving their own `pending_approvals/{id}` (`status: 'approved'`).
10. Non-owner citizen attempting to read another user's `users/{otherUid}` document (PII blanket leak).
11. Unverified-email admin spoof (`email == 'adnanahmed818@gmail.com'`, `email_verified == false`).
12. Mutating an `issues/{issueId}` after it is locked in terminal `Resolved` state by a non-admin.
