# Client issues 2026-12-14 — Admin / Dispatch Dashboard

Status: analysis only, nothing below is implemented yet (except §0).
Sister files: `../loggistick/CLIENT_ISSUES_2026-12-14.md` (backend, full detail), `../kabirnazari/CLIENT_ISSUES_2026-12-14.md`.
Legend: **CONFIRMED** = code read proves it, **SUSPECTED** = likely, needs a check.

---

## 0. Appointment / pickup time / minimum notice — DONE (uncommitted)

- `BookingForm.tsx`: Pickup Time auto-filled from `POST /booking/suggest-pickup`; dispatcher can change it; "Use suggested" link; hint shows drive + buffer + "Book by".
- Fixed 30-min pickup→appointment rule removed (`utils/helpers.ts`).
- Funding Source Setup: new "Arrival buffer (minutes)" field.

---

## 1. Recent addresses / address history

### Existing
- `CreateRiderModal.tsx:64-117` — home address required, geocoded, saved as `[lng,lat]`.
- `BookingForm.tsx:539-559` — selecting a rider pre-fills Pickup with the home address (only if pickup is empty / was auto-filled).
- Pickup / stop / drop-off use `GoogleAddressInput` (Google Places Autocomplete widget) (`shared/components/ui/GoogleAddressInput.tsx`).

### Bugs / gaps in existing
| # | Status | Problem |
|---|---|---|
| 1.1 | CONFIRMED | Booking payload sends coordinates only, no address text (`BookingForm.tsx` `buildPayload`). |
| 1.2 | CONFIRMED | Only the first stop is sent (`stops.findIndex`). |
| 1.3 | SUSPECTED | Home-address prefill swaps to `[lat,lng]` (`BookingForm.tsx:548-549`); any new source must use the same order or the pin moves. |
| 1.4 | CONFIRMED | No recent-address list; Google widget's own dropdown cannot be extended. |

### New (to build)
- Send address text with the booking.
- Fetch selected rider's recent addresses (new backend endpoint).
- On focus of an empty Pickup / Drop-off field show a dropdown (recent first, home address included); hide it while typing so Google suggestions still work. Needs a custom overlay next to `GoogleAddressInput`.

---

## 2. Trip reason × inside/outside

### Existing
- Live `POST /booking/check-rules` after 500 ms on county / reason / address / stop / seats / date change (`BookingForm.tsx:893-934`).
- Violations listed + toast; Show Price and Submit blocked (`:1014-1061`, `:1238`); every date of multi-date bookings re-checked.
- Funding Source Setup: per-reason Inside / Outside Allowed / Blocked (`fundingSourceSetup/FundingSourceSetupPage.tsx:723-744`); new reason defaults to outside = Blocked (`defaults.ts:5`).

### Bugs in existing
| # | Status | Problem | Effect |
|---|---|---|---|
| 2.1 | CONFIRMED | `mapCountyToDraft.ts:67-68` reads a missing value as allowed (`r.outside !== "blocked"`). | Opening + saving an old funding source keeps "allowed". |
| 2.2 | CONFIRMED (minor) | If check-rules fails, only local checks remain, and they cannot judge inside/outside (`BookingForm.tsx:844`, `:926-928`). | No warning until Show Price returns the server error. |
| 2.3 | CONFIRMED | Inline edits in Bookings list (reason / address) go through PATCH, which has no rule check (backend 2.3). | Policy bypass by editing. |
| 2.4 | — | Message wording differs from the client's text. | — |

### New (to build)
- Show the exact client message as a blocking banner at the reason / address step.
- Fail closed: block Show Price when the server check could not run.
- Verify Chesterfield config in production (Personal / Shopping / Community-Recreation outside = Blocked).

---

## 3. Notifications + driver applications

### Existing
- Socket listens only to `admin:notification` (`useAdminSocket.ts:9,49`).
- Bell unread count fetched on mount only, no live update / polling (`MainLayout.tsx:255-258`).
- Notifications page merges API rows with a browser-only localStorage feed (`NotificationsPage.tsx:51-80`, `useNotifications.ts:17`).
- Driver applications: Approve / Reject buttons and license images exist (`ApplicationDetails.tsx:186-241`, `ApplicationsPage.tsx:60-170`).

### Bugs in existing
| # | Status | Problem | Client symptom |
|---|---|---|---|
| 3.1 | CONFIRMED | API mapping drops `referenceId` / `screen`, sets `action: null` (`NotificationsPage.tsx:22-34`); list items have no `onClick` (`NotificationList.tsx:101-165`). | Clicking does nothing. |
| 3.2 | CONFIRMED | Booking notices are emitted on `get-notification::<id>`, which the dashboard never listens to. | No live notification. |
| 3.3 | CONFIRMED | localStorage feed is per browser, not per user; pushes sent "to dispatchers" are stored in the sender's own feed (`SendPushNotificationModal.tsx:102-112`). | Wrong / other-role messages in the list; "clear" is local only. |
| 3.4 | CONFIRMED | Broadcast "ALL" stores rows for dispatchers (backend 3.6). | Driver / rider messages on dashboard. |
| 3.5 | CONFIRMED | No mark-one-read mutation (`redux/.../notificationsApi.ts:253-312`). | — |
| 3.6 | CONFIRMED | Approve / Reject shown to dispatchers but backend allows SUPER_ADMIN only → 403. `isAdminVerifiedDriver` sent but ignored (`driversApi.ts:371`). | "No approve / reject". |

### New (to build)
- Listen to the new dispatch-room event; live bell counter from the server.
- Remove the localStorage feed (server is the single source).
- Click → open record: booking, cancelled trip, driver application, assigned trip (use `link` / `entityId`). Mark one read on click.
- Driver applications: details + documents, Approve, Reject with reason, Request more info, status badges, permission for dispatchers (backend).
- Notification types for dispatch only: new booking, cancellation, will-call, driver application, driver status, operational alerts.

---

## Implementation status (2026-12-14)

Full handover / progress tracker: `../IMPLEMENTATION_PROGRESS.md`. Nothing is committed yet.

| # | Item | Status |
|---|------|--------|
| 3 | Notifications page: server list only (local copy removed), click opens the record (`link`) and marks it read | Done |
| 3 | `/bookings?bookingId=` opens the trip; `/applications?applicationId=` selects the application | Done |
| 3 | Applications: Reject asks for a reason, new "Request info" with a note, "Info requested" badge | Done |
| 3 | Live socket refreshes the bell, the list and the record's page | Done |
| 3 | Push modal bug: "Dispatchers" went to riders → now dispatchers; "Facility Users" removed (no such role; went to all riders) | Done |
| 1 | "Recent" address chips under Pickup / Dropoff for the chosen passenger; booking sends the address text | Done |

Checks: `tsc` clean, `vite build` OK, typography guard = same 4 pre-existing lines. No test runner in this project (pure helpers were checked with scratch scripts).
