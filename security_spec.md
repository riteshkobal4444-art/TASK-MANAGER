# Garad Foundation — Firestore Security Specification

## 1. Data Invariants

1. **No Public Registration**: Only the bootstrapped admins (`riteshkobal4444@gmail.com` and `garadfoundation@gmail.com`, verified email) or users whose verified lowercase email exists in an active `/invites/{inviteId}` document may create a `/users/{uid}` profile.
2. **Role Immutability & Anti-Escalation**: Non-admin users can never create a profile with `role: "admin"` and no user can modify `role`, `uid`, `email`, or `createdAt` after creation.
3. **Volunteer Active Gate**: Every volunteer read/write on `/tasks` and `/tasks/{taskId}/activity` requires `users/{uid}.active == true`. Deactivating a volunteer synchronously revokes access.
4. **Ownership & Field Scoping**: Volunteers can read/list only tasks matching their own verified lowercase email or UID, and can only update `status`, `remarks`, and `updatedAt` (never `title`, `description`, `assignedTo`, `assignedToEmail`, `assignedToName`, `startDate`, `deadline`, or `createdBy`).
5. **Terminal State Locking**: Once a task reaches `status == "Completed"`, volunteers cannot update it further. Admins retain override rights to reopen or correct states.
6. **Immutable Audit History**: Activity entries in `/tasks/{taskId}/activity/{activityId}` cannot be updated or deleted by any client. `userId` must equal `request.auth.uid` and `createdAt` must equal `request.time`.
7. **PII Isolation**: `/users/{uid}` and `/invites/{inviteId}` are readable only by the matching owner or an admin. Blanket authenticated reads/lists are denied.
8. **Strict Key & Size Enforcement**: Every collection uses `isValid[Entity]()` validating exact required/allowed keys, types, enums, regex patterns, and length bounds.

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Target | Attack Vector | Expected Result |
|---|--------|---------------|-----------------|
| 1 | `/users/vol1` (create) | Volunteer attempts self-promotion: `{ role: "admin", ... }` | `PERMISSION_DENIED` |
| 2 | `/users/vol1` (create) | Uninvited verified user tries creating a profile | `PERMISSION_DENIED` |
| 3 | `/users/vol1` (update) | Volunteer tries flipping `active: false` to `true` or `role: "admin"` | `PERMISSION_DENIED` |
| 4 | `/users/otherVol` (get) | Volunteer tries reading another volunteer's email/profile | `PERMISSION_DENIED` |
| 5 | `/invites/inv_test` (create) | Volunteer attempts to invite a new volunteer account | `PERMISSION_DENIED` |
| 6 | `/tasks/t1` (create) | Volunteer attempts to create and assign a task | `PERMISSION_DENIED` |
| 7 | `/tasks/t1` (list) | Volunteer runs unscoped `collection('tasks')` query | `PERMISSION_DENIED` |
| 8 | `/tasks/t1` (update) | Volunteer tries changing `deadline` or `assignedToEmail` | `PERMISSION_DENIED` |
| 9 | `/tasks/t1` (update) | Volunteer tries adding shadow field `{ isApproved: true }` | `PERMISSION_DENIED` |
| 10 | `/tasks/t1` (update) | Volunteer tries editing a task whose `status` is already `"Completed"` | `PERMISSION_DENIED` |
| 11 | `/tasks/t1` (delete) | Volunteer tries deleting a task | `PERMISSION_DENIED` |
| 12 | `/tasks/t1/activity/a1` (create) | Volunteer spoofs `userId: "admin-uid"` or client timestamp on activity log | `PERMISSION_DENIED` |
