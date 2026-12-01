# Engineering Decision Log

This is a running log of the non-obvious engineering calls made on this project — not just *what* was built, but *why*, what else was considered, and what tradeoffs were accepted along the way. Inline code comments explain a specific function's local reasoning; this file is the bigger picture, meant to be readable end-to-end without the code open.

It exists for two reasons: to keep a real record while the project is being actively developed with AI-assisted pairing, and to serve as a reference for explaining the project's design decisions to a technical audience (interviews, a portfolio walkthrough, a talk). Entries are in chronological order. Each one follows roughly the same shape: **Context** (what problem existed), **Decision** (what was actually done), **Why**, **Alternatives considered**, and **Consequences / left open** (the honest tradeoffs and what's deliberately deferred).

**Provenance.** The project is built by an AI assistant (Claude Code) directed by the author, so each entry from 2026-11-23 on carries one line saying who made the call:

`**Provenance:** proposed by <author | Claude Code | unknown> · evidence <live test, fixture test, source link, or "none"> · approved by <author | not asked | unknown>`

"Not asked" means the assistant made the choice without surfacing it, which is itself worth recording (see the plain-JavaScript Function entry). Entries written before 2026-11-23 were backfilled with a default (proposed by Claude Code, approved by the author) that was not confirmed entry by entry; where the author actually proposed or decided something, correct the line.

---

## Pain points this project targets, and where each stands

Source: customer feedback and supervisor knowledge reported to the author (not first-hand use of the customer app), plus first-hand use of a production seller app (personal experience only, no third-party recordings). Originally listed in `docs/VIDEO_SCRIPT.md` section 2.

| # | Pain point | Status | Where covered |
|---|---|---|---|
| 1 | The live customer app has two buttons, "I'm on my way" (told to tap at 5 minutes out) and "I have arrived". Five minutes is a poor signal: Target is across a 5-lane street from Whole Foods, pickup time there is unknowable, and live traffic makes any fixed number inaccurate. Consumer GPS is also off by 30-100+ ft | Proximity check-in built and emulator-verified (distance-based), real-phone test pending. ETA-based gather alert built and verified end to end on emulators and the live Function (2026-11-22): server decision, shopper list and toast, parking-spot buttons, manual "on my way" fallback. Real-phone drive test replaced by a verbal walkthrough in the script (2026-11-24); background location is out of scope | "Proximity check-in and the staff lot map"; "Gather alert by ETA" |
| 2 | ~~Parking spot is free text, ambiguous when other stores' pickup lots are nearby~~ | Dropped (2026-11-21): not a real problem. The premise of a shared lot was wrong; Albertsons, Target and Whole Foods each have their own lot at separate shopping centers, with a highway between them | n/a |
| 3 | Several ready orders mean separate handoffs instead of one trip | Parity, not a showcase gap (reclassified 2026-11-30): the live app already combines a customer's ready orders into one pickup, so this only trails production, not the problem. Not built; needs a data-model change (see the multi-order consolidation item in the ready-for-pickup entry) | Script section 2 only |
| 4 | Nothing tells anyone when priorities change (rush order, redirected shopper) | Solved | "Rush notifications and order swapping: before and after" |
| 5 | Duplicate and mistimed notifications in the live seller app (first-hand, three cases): (a) with no assigned order, a new-assignment modal and a toast both appear; accepting through either works, but a second toast and sound then fire saying there is an order to accept, after it was already accepted; (b) mid-order, a customer-arrived modal (OK only, cannot be skipped) starts the drop-off steps; (c) during those staging or pickup-scan steps, another unskippable "order ready to pickup" modal appears, and OK sends the shopper to the home screen, so they must navigate back to the order they were scanning | Mockup, from reading the code (not run): the assignment modal is edge-triggered and there is no push channel, so (a) and (c) as described should not occur; the two gaps found, a missing seen-ID check in the arrival handler and accepting an arrival navigating away from the current screen, were fixed and emulator-verified (2026-11-24). Fix pattern: one notification per event (modal and toast share an ID, dedup on it); cancel pending reminders when the event is handled; notifications must not move the user or discard in-progress work (queue a banner instead of an unskippable modal that navigates away); stable IDs for dedup | Script section 14 talking point |
| 6 | A pickup customer cannot change how they receive the order once it is placed: a customer who came in for in-store pickup and shopped while items were gathered later needed to rest in their car, and the shopper had to find them there. Related: the lot can be full while the customer waits in it for a spot | Partly built (2026-11-22): the arrival card now offers spots 1 to 5 as buttons plus "No spot available", which tells the shopper the customer is waiting in the lot (carried in `notes`, no schema change). NOT built: a switch between "I'm in store" and "bring it to my car at spot N". It is a mode change on a live order the shopper must see, so it likely needs a new order or arrival field (a schema change), handling of a switch mid-gather and after check-in, and a decision on how it interacts with proximity check-in and the manual buttons. Come back to it in the next planning pass | This table only |
| 7 | A customer is not told when an item is out of stock or substituted unless they open the order | Partly built: shown on the order detail screen only; no global alert, no action on out-of-stock, no timeout if the customer never answers a substitution (the shopper is blocked). Options: in-app banner (no backend), push, timeout/fallback. Awaiting the author's choice | This table only |
| 8 | Unpicked orders are never cancelled at end of day | Not built, by decision: the store cancels unpicked orders at 9 pm CST, but the free tier has no cron and an external pinger was rejected. Documented as production design | "End-of-day cancel sweep" |

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## Auto-assignment via sort order, not a routing algorithm

**Context:** Shoppers need orders assigned to them somehow. A real fulfillment platform (Whole Foods/Amazon-style) runs this through a dedicated routing/dispatch system — proximity, shopper load, order age, all weighed together, often as its own service.

**Decision:** Orders are assigned by a simple deterministic rule: when a shopper flips their status to Available, the app queries all `pending` unassigned orders sorted by `scheduledReadyTime` ascending, and hands them the single most time-urgent one (`getNextOrderForAssignment` in `orderService.ts`). No weighting, no scoring, no server-side function.

**Why:** This is a solo portfolio project, not a production dispatch system — the goal was to demonstrate a coherent, correct assignment *mechanism* (query, sort, assign, persist) rather than reimplement a logistics-routing algorithm that would take the scope far beyond what a mobile app + BaaS backend needs to prove. Sorting by `scheduledReadyTime` also happens to be the one signal that matters most for a grocery pickup app specifically: whichever order is due soonest should go out the door first.

**Alternatives considered:** A serverless Appwrite Function that runs assignment logic server-side (more realistic architecture, matches the README's stated "Functions (Node.js serverless)" tech goal) was considered but deferred — the client-side version proves the same data flow with far less infrastructure to stand up first.

**Consequences / left open:** This is explicitly flagged in the README as a simplification ("a simple client-side flag today, not yet a ranking/routing algorithm or serverless function"). It also means assignment only happens at the moment a shopper *becomes* available — an order placed while a shopper is already active and idle-available doesn't get pushed to anyone until the next status change or manual pull. That gap is directly what motivated the rush-order interrupt discussion below.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## Appwrite schema drift, and how it was diagnosed

**Context:** The Appwrite Cloud collections were hand-created through the console early on, and drifted from what the app code actually read/wrote — `shopperId` vs. the real attribute `shopperID`, `lastActiveTimestamp` vs. `lastActiveTimeStamp`, missing `Create`/`Delete` permissions. Shopper registration was failing, and the client SDK's own error messages were actively misleading: a failed *rollback* delete (masked by a missing `Delete` permission) surfaced as "not authorized," hiding the real attribute-casing bug underneath it.

**Decision:** Rather than iterate error-by-error through the Appwrite console, a server-side API key (scoped to Databases read/write, Auth users read/write) was added to `.env` for local debugging, used to pull each collection's *actual* attribute list via the REST API (`GET /v1/databases/{db}/collections/{id}`) and diff it directly against every `createDocument`/`updateDocument`/`Query.equal` call in the code.

**Why:** Debugging a schema mismatch by reading error messages one at a time is slow and, in this case, actively misleading (the rollback masking bug). Diffing the ground-truth schema against every call site in one pass found all four drift points (casing on two attributes, two permission gaps) in a single debugging session instead of four separate ones.

**Alternatives considered:** Fixing the *schema* to match the code (renaming the Appwrite attributes) was the other direction this could have gone. The code was changed instead, since the console-configured schema was the "source of truth" already in use and changing it risked breaking anything else already pointed at it.

**Consequences / left open:** This also caught a real, independent bug in passing: `getShopperStatus()` querying a nonexistent field (`shopperId`) silently returned zero results instead of throwing — meaning it would have quietly broken availability toggling and order auto-assignment for every registered shopper without ever raising an error. Silent empty-result failures like this are worth specifically watching for in Appwrite (or any query-based) code, since they don't announce themselves. **The debug API key is dev-only** — it's deliberately never shipped in the client app; the client SDK's inability to do things like delete Auth accounts is an intentional Appwrite platform boundary, not a workaround target.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## Pickup time slots scoped to pickup only, not delivery

**Context:** Checkout hardcoded every order's `scheduledReadyTime` to "30 minutes from now," with no way for a customer to actually choose a pickup time.

**Decision:** Added a time-slot picker (`TimeSlotSelector.tsx`), but scoped its rendering and validation strictly to `fulfillmentType === 'pickup'`. Delivery orders were deliberately left on the old hardcoded default.

**Why:** The actual ask was about picking up an order — there was no delivery-dispatch UX requirement in scope, and guessing at one (a delivery window picker, driver ETA logic, etc.) would have been solving a problem nobody raised. Scoping tightly to the real request kept the change small and correct instead of speculatively building out an adjacent feature.

**Alternatives considered:** A single generic "scheduled time" picker for both fulfillment types was considered and rejected for the same reason — it would've had to either fake delivery-window semantics or leave half its options meaningless for a delivery order.

**Consequences / left open:** Delivery orders still have no real scheduling story. That's a known, intentional gap, not an oversight.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## Rush orders: hourly slots + reusing an existing field over adding a new one

**Context:** Following on from the time-slot feature above: normal pickup slots were on a 30-minute grid, and there was no way to get an order ready faster than the next slot. The ask was for pickup slots to land on the hour, plus a "Rush Order" option that bypasses slot selection entirely and targets 30 minutes out instead.

**Decision:** Changed the normal slot interval from 30 to 60 minutes, added a `RushOrderToggle` component and `getRushReadyTime()` helper, and — instead of adding a new schema attribute to flag a rush order — reused the `priority` field that already existed on the Order schema (visible in the README's Orders Collection table) but was never actually set by any code path. `priority: 1` now means "rush," `0` means normal.

**Why:** Adding a new boolean attribute (e.g. `isRush`) would have meant another Appwrite console change plus another field to keep the type, the write path, and any future read paths in sync — for information that `priority` already existed to carry and wasn't carrying. Since order assignment already sorts by `scheduledReadyTime` ascending, a rush order's soonest-in-the-queue ready time means it naturally sorts to the front of assignment with zero changes to the assignment logic itself — the existing mechanism from the decision above "just worked" for a new case it wasn't originally written for.

**Alternatives considered:** A new `isRush` boolean field, and a special-cased branch in the assignment query to prioritize rush orders explicitly, were both considered and rejected as unnecessary — see Why.

**Consequences / left open:** `priority` is now implicitly a two-state (0/1) rush flag rather than a general-purpose priority scale, which is a semantic narrowing worth knowing about if a future feature wants "priority" to mean something more granular. Verified end-to-end in the Android emulator, including confirming the placed order's Appwrite document had `priority: 1` and a `scheduledReadyTime` exactly 30 minutes after `orderDate`.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## Releasing a shopper's order when they go unavailable

**Context:** A shopper toggling their status to Unavailable while actively working an order left that order permanently stuck `assigned` to them — it never returned to the pending queue, so it would just sit there indefinitely, invisible to every other shopper.

**Decision:** `updateShopperAvailability` now branches on becoming-available vs. becoming-unavailable. Going unavailable while holding an order calls a new `unassignOrder()` (resets `shopperID` to empty, `status` back to `pending`, `autoAssigned` to `false`) and then `reassignIfMostUrgent()` immediately checks whether that now-freed order is the single most urgent thing in the queue — if so, it's hitched straight to the next idle shopper instead of waiting for someone to notice it later.

**Why:** An order silently going stale because its shopper stepped away is a worse failure mode than briefly having no shopper on it — it should always be recoverable by falling back into the same pool every other pending order lives in.

**Alternatives considered:** Leaving the order `assigned` but flagging the shopper as unavailable (so a manager/dashboard could manually reassign) was considered and rejected — there's no manager-facing reassignment UI in this app, so that would have created an order with no path back to being worked at all.

**Consequences / left open:** `reassignIfMostUrgent` only ever acts on an order that has *already* been released back to `pending` — it does not, and was never designed to, take an order away from a *different* shopper who's actively working it. That distinction is the crux of the rush-order interrupt gap discussed below.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## Pull-based data, not realtime — a scope boundary, not an oversight

**Context:** The README's original tech goals list Appwrite Realtime (WebSocket subscriptions) as a planned technical highlight. As built so far, nothing in the app subscribes to anything — `ShopperDashboardScreen` refetches its status/task data on `useFocusEffect` (i.e., whenever the screen regains focus), and that's the only refresh mechanism anywhere.

**Decision (so far, implicit through omission):** Ship the pull-based version first — fetch-on-focus, fetch-on-manual-refresh — and treat realtime subscriptions as a distinct follow-up phase rather than a blocking requirement for every other feature.

**Why:** Pull-on-focus is enough to prove every other piece of the data flow (auth, CRUD against Appwrite, order lifecycle, assignment) end-to-end without also standing up and debugging a WebSocket subscription layer at the same time. It's a smaller, independently-verifiable slice.

**Alternatives considered:** None seriously — this was more a sequencing choice than a considered tradeoff at the time each feature was built. It's called out explicitly here because it stopped being a free simplification the moment a *live* interrupt notification was requested (see next section): a shopper mid-shop won't see anything change on their screen until they navigate away and back, no matter what the backend does, until realtime is actually wired in.

**Consequences / left open:** This is the single biggest piece of infrastructure the app is currently missing relative to its own stated goals. Concretely blocks: live order-status updates for customers, and any kind of push notification to a shopper (new assignment, interruption, etc.) without them manually refreshing.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## Rush-order shopper interrupt: identified as a gap (built below)

**Context:** Testing the rush-order feature live (two Android emulators running a customer and a shopper session side by side) surfaced that placing a rush order while a shopper is already mid-shop on a different order does *nothing visible* — no notification, no reassignment, nothing. Real gig-fulfillment apps (Whole Foods/Amazon Flex-style) both notify a shopper immediately when a new order is assigned (with accept/decline), and can interrupt an in-progress order for something more urgent.

**Findings from auditing the existing code:** Two things suggested this was *intended* to exist eventually but never got built: the Appwrite `orders` collection already has `interruptedAt`/`interruptReason` attributes defined (visible in the README's schema table), but they're `null` on every order and referenced by zero lines of app code — a schema anticipated ahead of the feature that implements it. Separately, the reassignment logic added for the "shopper goes unavailable" fix above only ever operates on an order already back in the `pending` queue — by design, it never reaches into a *different* shopper's active order.

**Decision:** Not yet built. Documented as two separable features instead of one: (1) an accept/decline confirmation modal shown when a shopper goes Available and an order auto-assigns (self-contained, no new infrastructure — the order is already returned synchronously today, it's just never surfaced to the user), and (2) true mid-shop interruption for rush orders, which needs interrupt-decision logic (who gets interrupted and when), the realtime layer from the section above (otherwise "interrupted" just means "silently different next time you refresh"), and the actual notification UI (`react-native-paper`'s `Dialog`/`Portal`, already an unused dependency, is the natural building block over reaching for a new library).

**Why documented before implemented:** Given how much this touches — schema, backend assignment logic, a whole missing realtime layer, and new UI — going in with an explicit plan matters more here than for most of the smaller fixes above, hence stopping to write this down and get alignment before writing any code.

**Consequences / left open:** This is the current known frontier of the project. Whichever of the two sub-features gets built first should get its own entry here once it exists.

**Update:** Both sub-features were built next - see "Accept/decline on new assignment" and "Rush-order interrupt: decision logic, polling, and notification UI" below.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## Dual-emulator setup for live cross-role testing

**Context:** Verifying "does a shopper see X happen when a customer does Y" requires watching both roles' screens change in real time, which a single emulator (and a single logged-in session) can't do.

**Decision:** Run two independent Android emulator instances side by side — a second AVD (`Shopper_Phone`) cloned from the primary one's config, given its own fresh userdata so it can hold a separate logged-in session, sharing the same Metro bundler and the same real Appwrite backend as the primary emulator.

**Why:** This is the only way to actually *observe* a cross-role live-update bug or gap (like the rush-order interrupt gap above) rather than infer it from reading code — the blank-screen-until-refresh behavior on the shopper side was directly visible this way, side by side with the customer's action that should have (eventually) caused it.

**Alternatives considered:** A single emulator with logout/login switching between customer and shopper accounts was the fallback, but it can't show simultaneity — by the time you'd switched accounts to check the shopper's screen, you'd have lost the ability to tell whether an update was "live" versus "just refreshed."

**Consequences / left open:** Two emulator instances is noticeably heavier on the dev machine (RAM/CPU) than one — fine on the current 12-core/30GB machine, but worth knowing as a cost if this pattern gets reused for a machine with less headroom. That cost was hit in practice: running both emulators on a 14-core/15GB machine crashed it, so the dual-emulator setup is reserved for the 12-core/30GB PC. On lower-RAM machines, use a single emulator, or pair one emulator with a physical device over `adb` for the second role.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## Accept/decline on new assignment

**Context:** When a shopper toggled to Available and an order auto-assigned, it happened silently - the dashboard's current task just changed underneath them with no confirmation step, unlike the accept/decline pattern real gig-fulfillment apps use.

**Decision:** Added `NewAssignmentModal`, shown right after `updateShopperAvailability` returns a newly auto-assigned order (in `ShopperDashboardScreen.handleStatusChange`) instead of immediately setting it as the current task. Accept promotes it to the current task as before. Decline calls `updateShopperAvailability(shopperId, false)` a second time - no new backend logic needed, since by that point the shopper's status doc already has `currentOrderId` set, so the existing "going unavailable while working an order" branch (built for the earlier unassign fix) releases it back to `pending` and offers it to the next idle shopper, exactly as if the shopper had gone unavailable mid-task on their own.

**Why reuse `updateShopperAvailability` for decline instead of a dedicated decline function?** The state after auto-assign-then-decline is identical to the state after go-available-then-go-unavailable-mid-task - same order, same shopper, same "release it" outcome. Writing a second code path for the same state transition would just be two ways to do one thing.

**Alternatives considered:** A `react-native-paper` `Dialog`/`Portal` was considered for the modal itself, since the library's already a dependency, but set aside in favor of the same bare `Modal` + `Pressable`-backdrop pattern already proven in this codebase (`ShopperStatusDropdown`) - untested library components didn't need to be introduced for something the existing pattern already handles well. One correction carried over from that component: its inner content wasn't actually wrapped in its own `Pressable` to stop touch propagation, despite a comment claiming it was - fixed properly in the new component.

**Consequences / left open:** None significant - this is fully self-contained, no schema or realtime changes, verified end-to-end in the emulator (toggle Available, modal appears with correct order #/time; Decline confirmed via Appwrite REST to release the order back to `pending`; Accept confirmed to populate the current task).

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## Rush-order interrupt: decision logic, polling, and notification UI

**Context:** Continuing directly from the gap identified above - build the actual interrupt behavior: when a rush order is placed and every shopper is already busy, take the least-urgent in-progress order from whoever has it and hand them the rush order instead, then tell them live.

**Decision, in three parts:**

1. **Schema/types:** Added `interruptedAt`/`interruptReason` to the `Order` TypeScript type (the Appwrite attributes already existed, unused) and a new `interruptOrder()` in `orderService.ts` - same shape as the existing `unassignOrder()`, plus the two new fields. Kept as a separate function rather than an optional flag on `unassignOrder`, since the two model different things: a shopper voluntarily stepping away vs. an order being taken from them.

2. **Decision logic:** New `handleRushOrderPlacement()` in `shopperStatusService.ts`, triggered from `CheckoutScreen` right after order creation, scoped to `priority === 1` only (normal orders keep their existing assign-on-availability-toggle behavior unchanged - broadening that further wasn't asked for). Tries an idle shopper first (reusing `getNextAvailableShopper`, no interruption needed); if everyone's busy, a new `getInterruptCandidateShopper()` finds whoever's current order has the furthest-out `scheduledReadyTime` - the same signal the rest of the assignment logic already sorts by, reused here rather than inventing a second heuristic (e.g. shopping progress) for a first version.

3. **Live notification:** New `ShopperAssignmentContext`, polling `getShopperStatus` every 8 seconds while a shopper is anywhere in the shopper navigation stack (mounted once in `AppNavigator.tsx`, wrapping the whole `ShopperStack.Navigator`, not per-screen). True Appwrite Realtime was investigated and set aside for now - this SDK version's React Native behavior here is unverified territory (undocumented database-scoped channel format, an unguarded `window.localStorage` access in the Realtime service's connection handler that likely isn't a global in this RN runtime). Polling reuses an already-proven fetch with zero new unknowns, at the cost of latency instead of instant push.

**A real bug caught during live verification:** the first version's interrupt reason was a dynamic string (`Interrupted for rush order ${orderId}`), which failed at write time - `interruptReason` is capped at 40 characters on the Appwrite schema, and the dynamic string was well over that. Caught immediately via a live end-to-end test (an `AppwriteException` in `adb logcat`, not a silent failure) and fixed to a short fixed string. Worth calling out because it's exactly the kind of thing that only surfaces by actually running the flow against the real schema, not from reading the code or type-checking alone - `interruptReason: string` in TypeScript says nothing about a server-side length cap.

**Verified end-to-end (2026-08-17):** two busy shoppers set up across the dual-emulator setup, a rush order placed while both were mid-order; the interrupt logic correctly picked the shopper with the furthest-out `scheduledReadyTime`, released their order (confirmed via Appwrite REST: `status: pending`, `interruptedAt`/`interruptReason` set), assigned the rush order to them instead, and the polling-driven `OrderInterruptedModal` appeared on their device within the poll window with the correct order details.

**Consequences / left open:** If the shopper is actively viewing `TaskDetailScreen` for the exact order that gets interrupted, that screen doesn't auto-refresh or auto-navigate away (a pre-existing limitation of that screen - it fetches once on mount - not something this feature introduces). Realtime remains a documented future upgrade over polling, should the up-to-8-second latency ever matter more than the integration risk did at the time this was built.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## Phase 4 core loop: claim → shop → complete

**Context:** A Phase 4 shopper-features spec, originally written in a browser session before this project moved to Claude Code CLI, was pasted in for a gap audit. Auditing found 4.1 (dashboard) done, 4.2 (order acceptance) partially done (auto-assignment accept/decline existed; manually claiming an order from the available-tasks list did not), 4.3 (shopping workflow) and 4.5 (completion) entirely unbuilt (`updatePickedItems()` existed with zero callers), 4.4 (arrivals) done on the customer side only, and 4.6 (emergency stop) already functionally covered by the existing "toggle Unavailable while working an order" release-and-reassign behavior (see above). The spec's suggested architecture (a `/hooks` directory, Appwrite Realtime subscriptions) was explicitly not followed - it conflicts with the "Pull-based data, not realtime" decision above.

**Decision:** Built the core loop only - claim an order, work a checklist (found/out-of-stock/substitute with customer approval), complete it - scoped down from the full spec by explicit user choice. Shopper-side arrivals and a dedicated in-shopping-screen emergency-stop action were deferred to a later pass.

**Schema:** Added one new optional `Order` attribute, `itemIssues` (string, 1000 chars, default `""`), via the Appwrite REST API using the debug `APPWRITE_API_KEY` already in `.env` (previously used read-only for schema inspection, per the "Appwrite schema drift" entry above - this is its first write use, with explicit user go-ahead beforehand). Encodes out-of-stock markers and substitution proposals/approval state per item, compact-string style like the existing `items`/`pickedItems` fields: `productId:oos` or `productId:sub:subProductId:pending|approved|rejected`. Parse/format helpers live in the new `src/utils/orderItems.ts`.

**Why one field instead of a new collection?** The existing `OrderMessages` collection (`messageID, orderID, senderID, receiverID, messageContent, sentDateTime, isRead`) was inspected live and found to be a generic chat shape with no status/approval fields - encoding structured substitution state into it would have meant JSON-stuffing `messageContent`, which isn't simpler than one purpose-built compact-string field following the pattern already established by `items`/`pickedItems`.

**Substitution approval, without realtime:** The shopper's `ShoppingScreen` polls the order every 8 seconds (same interval as `ShopperAssignmentContext`) only while a proposed substitution is `pending`. The customer's `OrderDetailScreen` polls the same way, but scoped to `order.status === 'shopping'` (the only window a new proposal could appear in), reusing its existing `loadOrder()`. Both are local `useEffect`/`setInterval` polls, not a new global context - each only matters while its own screen is open.

**Reuse over duplication:** `updateShopperAvailability`'s "becoming available with no order → auto-assign the next pending order" logic was extracted into a shared `autoAssignNextOrderTo()` in `shopperStatusService.ts`, since `OrderCompletionScreen` needed the identical sequence after freeing a shopper. `assignOrderToShopper()` in `orderService.ts` gained a third `autoAssigned` parameter (default `true`, preserving every existing caller) so the new manual-claim path from `TaskDetailScreen` could pass `false` without a separate function.

**Verified end-to-end (2026-08-18, dual-emulator):** start shopping → propose a substitute → customer approves via the 8s poll → shopper's screen picks up the approval via its own 8s poll → mark ready for pickup → shopper freed and the next pending order auto-assigned, confirmed live on the dashboard. Also verified the claim-gating fix below by attempting to open a second pending order while already mid-task and confirming no claim action was offered.

**Three real, pre-existing bugs surfaced by running the actual flow (not caught by `tsc`/`eslint`, exactly the kind DECISIONS.md keeps flagging as only found live):**

1. **`Query.search('name', ...)` had no fulltext index.** `productService.searchProducts()` - used by the customer home screen's search bar since Phase 3, and now by the new `SubstitutionPickerModal` - was calling `Query.search` against a `Products` collection with zero indexes defined. Every search silently failed with `AppwriteException: Searching by attribute "name" requires a fulltext index`, console-logged but never surfaced to a human before now. Fixed by adding a `fulltext` index on `Products.name` via the API key. This means customer product search was very likely broken in production since Phase 3 shipped, unrelated to Phase 4's changes - just never previously exercised by someone watching the console.

2. **`ready_for_pickup` was never added to the `Order.status` enum on Appwrite**, even though the TypeScript `OrderStatus` type and the customer-facing UI (`OrderTimeline`, `OrderStatusBadge`) have included it since Phase 3's pickup/arrival work. No order could ever actually reach that status - `completeOrder()` failed with `Invalid document structure` on first live attempt. Fixed by widening the enum's `elements` to include it (kept `default: 'pending'`, `required: false` unchanged). Confirmed live afterward.

3. **Claiming an order didn't check whether the shopper already had one in flight.** `TaskDetailScreen`'s claim action offered "Claim & Start Shopping" on any pending order regardless of the shopper's own `ShopperStatus.currentOrderId` - claiming a second order while mid-task on a first would silently orphan the first (its `shopperID` stays set, but nothing points `ShopperStatus.currentOrderId` at it any more, so it's unreachable by the release-back-to-queue path). Same failure mode the "releasing a shopper's order when they go unavailable" fix (above) exists to prevent, just reachable through a different door. Fixed by fetching the shopper's own status on `TaskDetailScreen` mount and gating the `claim` branch on `!shopperActiveOrderId`, mirroring the exact guard `updateShopperAvailability` already uses (`isAvailable && !previousOrderId`). Verified live: with a task already assigned, opening a different pending order's detail screen now shows no claim action.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## Manual order swap + non-blocking "more urgent order" toast

**Context:** The claim-gating fix above solved the orphaning bug but created a new gap: a shopper mid-task on a low-urgency order had no way to switch onto a newly-arrived, more time-sensitive order without first abandoning their current one via the status dropdown (losing the direct navigation flow) - and had no way to even find out such an order existed short of manually re-checking Available Tasks. Concrete scenario given: shopper starts a 2pm-due order at 9am; an 11am-due order arrives while they're mid-shop; nothing on screen reflects that.

**Decision, in two parts:**

1. **Manual swap.** `TaskDetailScreen`'s claim-gate now offers a third action, `swap`, when viewing a different pending order while already mid-task: confirms via `Alert.alert` (showing the current order's short id and due time), then `swapCurrentOrder()` (new, `shopperStatusService.ts`) claims the new order *before* releasing the old one (so a failed claim leaves the shopper with their original order intact, not stranded with neither), then releases the old order via the existing `unassignOrder`, then calls the newly-exported `reassignIfMostUrgent` (previously private, used only by the go-unavailable path) so the released order gets an immediate hand-off to another idle shopper if it's now the single most urgent thing pending - same behavior as every other release path in this app, reused rather than reinvented.

2. **Non-blocking urgent-order toast.** Extended `ShopperAssignmentContext`'s existing 8s poll (see "Rush-order interrupt" above) to also compare the pending queue's single most urgent order (`getNextOrderForAssignment`, already sorted ascending by `scheduledReadyTime`) against the shopper's own current order's due time, only while `assigned`/`shopping`. If the queue has something more urgent, a `Snackbar` (`UrgentOrderToast`, new) shows a dismissable, auto-expiring notice - deliberately not `OrderInterruptedModal`'s blocking treatment, since nothing happened to *this* shopper's order, they just might not know something more urgent is sitting unclaimed. A `lastNotifiedUrgentOrderIdRef` prevents re-notifying for the same still-unclaimed candidate on every subsequent tick, reset whenever the shopper's own current order changes.

**Two more bugs found live while testing this (neither introduced by this feature, both reproduced by it):**

- **Order short-id display was inconsistent.** `ShopperDashboardScreen`'s `generateShortOrderId` and `OrderInterruptedModal` both truncated by the *first* 8 characters (`substring(0, 8)`), while every other screen (`TaskDetailScreen`, the customer `OrderDetailScreen`) truncates by the *last* 8 (`slice(-8)`). The same order showed two different "short ids" depending which screen you were on - caught directly when the swap confirmation dialog's order id didn't match what the dashboard had just shown for the same order. Fixed both to `slice(-8)` to match the majority convention.
- **`interruptedAt` was never cleared on reassignment, causing a false "Order Reassigned" modal.** An order genuinely interrupted for a rush order in an earlier session kept that `interruptedAt` timestamp forever. When it later got auto-assigned, then released again for an unrelated reason (this session's swap), `ShopperAssignmentContext`'s polling only checks "is `interruptedAt` set", not "was this order *just* interrupted in this transition" - so it fired the interrupt modal off stale history. Fixed at the root: `assignOrderToShopper()` (`orderService.ts`) now clears `interruptedAt`/`interruptReason` on every fresh assignment, regardless of which of its several callers (auto-assignment, manual claim, swap) does the assigning - the moment an order is freshly assigned is the one point where any prior interrupt is unambiguously resolved.

**Verified end-to-end (2026-08-18, dual-emulator):** swap confirmed via the app (correct confirmation dialog, correct navigation into the new order) and independently via direct Appwrite REST reads (released order back to `pending`/unassigned, new order `shopping` with the right `shopperID`, `ShopperStatus.currentOrderId` updated). Toast confirmed visually rendering with the correct message and a working Dismiss action.

**Consequences / left open:** During rapid dev-loop testing (repeated `am force-stop` + relaunch cycles within seconds of each other, not a realistic usage pattern), the toast's first firing after a fresh app launch showed inconsistent timing - sometimes on the first eligible poll tick, sometimes not for several minutes, despite the underlying comparison logic (traced with temporary debug logging) evaluating correctly and identically every time it ran. Root cause not conclusively identified; suspected Metro/Hermes bundle-cache interaction with unusually frequent cold-start cycles rather than an app logic bug, since a real shopper session mounts this provider once and polls continuously rather than restarting every few seconds. Worth a closer look if it's ever observed to be slow on a real device across a normal session.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## Back button restored on Shopping/OrderCompletion; current-task tap skips TaskDetail

**Context:** `Shopping` and `OrderCompletion` were built with `headerBackVisible: false`, reasoned at the time as preventing a shopper from accidentally abandoning mid-shop progress via the header - "go Unavailable" via the status dropdown was meant to be the only intentional exit. In practice this left the shopper with no way off either screen at all except finishing the checklist (`Shopping`) or completing the order (`OrderCompletion`) - the status dropdown lives on the Home screen, which was exactly the screen this made unreachable.

**Decision:** Removed the `headerBackVisible: false` override from both screens in `AppNavigator.tsx`, restoring React Navigation's default back button everywhere in the shopper stack except `ShopperHome` itself (which has its own custom header by design). Separately, `ShopperDashboardScreen`'s current-task card now navigates straight into `Shopping` instead of routing through `TaskDetailScreen` first - that intermediate stop only ever offered a single "Continue Shopping"/"Start Shopping" button for an order the shopper already owned, so it was pure friction. An order still in `assigned` status gets `startShopping()` called first (the same transition `TaskDetail`'s "Start Shopping" action used to perform) before navigating in, so the order's status field stays accurate.

**Why the original safety concern didn't hold up:** Checked `ShoppingScreen`'s actual persistence path before making this change - `persistPicked`/`persistIssues` write to the `Order` document (`updatePickedItems`/`updateItemIssues`) on every Found/quantity/substitute action, optimistically updating local state and reverting only on a failed Appwrite write. Progress is durable per-action, not batched at a final submit step. With that confirmed, blocking all navigation was paying a real cost (a shopper stuck on the screen with no way to check anything else, or to back out of an accidental tap) to guard against a data-loss scenario that doesn't exist - the order document already reflects whatever was true at the moment of navigating away, exactly as if the shopper had returned to Home and reopened the same task later.

**Alternatives considered:** A confirmation dialog on back-press (keeping some friction, in the spirit of the original reasoning) was considered and rejected - once the premise (unsaved progress at risk) was verified false, a warning about a risk that can't occur would just be friction with no corresponding protection.

**Consequences / left open:** None significant - back navigation mid-shop is exactly as safe as the existing Home → reopen-task path already was. `AvailableTasks`, `DropOffs`, `CustomerCheckIns`, `TaskDetail`, and `ShopperSettings` were unaffected - they already had default back buttons and were never part of the original restriction.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## Urgent-order toast fired for orders already in the queue, not just new arrivals

**Context:** The "Manual order swap + non-blocking toast" entry above documented `lastNotifiedUrgentOrderIdRef` resetting to `null` whenever the shopper's `currentOrderId` changed (swap, claim, auto-assign) as the mechanism for a "fresh comparison baseline" on the new task. Live use surfaced the actual effect of that reset: swapping into an order that itself wasn't the single most urgent thing pending - i.e., other orders already sitting in the queue, visible before the swap, were more time-sensitive than the one just chosen - caused the toast to fire on the very next poll (within 8 seconds), even though nothing new had arrived. The `null` reset meant the first post-change comparison had no baseline to compare against, so it treated the pre-existing queue state as a brand-new discovery.

**Decision:** Replaced the `null` reset with a second ref, `lastUrgentCheckOrderIdRef`, tracking which of the shopper's own orders the notification baseline was last established for. Whenever `currentOrderId` changes, the first urgent-check poll against the new order silently records whatever's currently most-urgent-pending as the baseline (no toast) instead of comparing it as new. Only a candidate appearing on a *later* poll - genuinely arriving after that baseline was set - fires the toast.

**Why:** The toast exists to tell a shopper about an order that showed up after they committed to their current task, not to relitigate queue state they either already had visible (browsing Available Tasks immediately before a manual swap) or had no opportunity to see yet (a first-ever claim). Firing on pre-existing orders produced exactly the failure mode this kind of notification is supposed to prevent: noise indistinguishable from a genuine "something changed" signal, undermining the reason the toast was built in the first place.

**Alternatives considered:** None seriously weighed - once the reset-to-`null` was identified as the root cause, baselining per-order was the direct fix; no other approach was considered.

**Consequences / left open:** The 8-second poll latency and dev-loop cold-start timing flakiness noted in the swap/toast entry above are unchanged by this fix - it only corrects *which* candidates count as "new," not the underlying polling mechanism.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## Customer ready-for-pickup notification: identified as a gap (scoped below)

**Context:** Completing an order as a shopper (`OrderCompletionScreen`, sets `status: 'ready_for_pickup'`) produces no visible signal anywhere on the customer side. Auditing confirmed why: `OrderDetailScreen`'s only poll is gated `if (order?.status !== 'shopping') return` - it was scoped tight to the one window a substitution proposal could appear in (see "Phase 4 core loop" above), so it stops the instant the order leaves `'shopping'`, before `ready_for_pickup` is ever reached. Neither `OrderDetailScreen` nor `OrdersScreen` uses `useFocusEffect` or any other refresh trigger - both load once on mount. There is no push notification library anywhere in the project (`expo-notifications`, `@react-native-firebase`, `notifee`, etc. - none present), and unlike the shopper side, `MainStack` (the customer navigator) has no context/provider wrapping it the way `ShopperAssignmentProvider` wraps `ShopperStack` - so there's also no mechanism today that could notify a customer regardless of which screen they're on.

**Findings from auditing the existing code:** `getOrdersByCustomerId()` (`orderService.ts`) fetches up to 50 orders for a customer, newest first, with no status filter - a poll would need to filter client-side or the function would need a new param. `UrgentOrderToast` (the shopper-side equivalent) isn't reusable as-is - its message and props are hardcoded to the "new order arrived" wording - a near-duplicate customer-side component would be needed. Separately, digging into `ArrivalNotificationCard`/`arrivalService.ts` for this audit surfaced a second, unrelated gap the user identified from direct experience with production curbside-pickup apps (Amazon/Whole Foods-style): `CustomerArrival` (the "I've Arrived" record) is entirely per-order - `orderID`-scoped in both the schema (`types/index.ts`) and every `arrivalService` function (`getActiveArrivalForOrder(orderID)`, `getArrivalsForOrder(orderID)`, `recordArrival({ orderID, customerID, ... })`). There is no concept anywhere in this app of "this customer's ready orders" as a group. Production apps in this space combine a customer's multiple ready orders into a single pickup handoff; this app currently has zero data model or UI support for that - every order is an independent pickup event.

**Decision:** Not yet built. Documented as three separable pieces, only the first of which was originally scoped:

1. **Ready-for-pickup notification (original ask).** New `CustomerOrderContext` (`src/context/`), mirroring `ShopperAssignmentContext`'s proven pattern almost exactly: same 8s poll interval, mounted wrapping `MainStack.Navigator` in `AppNavigator.tsx` (currently unwrapped), polling `getOrdersByCustomerId` (extended with an optional `statuses` filter to avoid re-fetching terminal orders every tick). Tracks a ref snapshot of `{orderId: status}` from the previous poll (generalizing `ShopperAssignmentContext`'s single-order ref into a map, since a customer isn't limited to one order in flight); a transition into `ready_for_pickup` fires a new `OrderReadyToast` component (near-duplicate of `UrgentOrderToast`, same `Snackbar` pattern). First poll after mount only establishes the baseline silently - same tradeoff already accepted on the shopper side (see "Rush-order interrupt" above): a customer reopening the app to an order that's been ready for a while won't get a stale "just now" toast. Also needs `OrderDetailScreen`'s poll condition widened so a customer already looking at that exact order's screen catches the transition live instead of staying frozen on `'shopping'`.

2. **Multi-order consolidation into a single pickup.** Flagged by the user as a real shortcoming they've personally hit in production pickup apps: when a customer has more than one order ready, the real system combines them into one pickup instead of treating each as independent. This app has no infrastructure for that today (see findings above - `CustomerArrival` is strictly per-order). Building it for real needs a way to group a customer's ready orders (query by `customerID` + `status: ready_for_pickup`), an "I've Arrived" flow that represents the whole group rather than one order, and a staff/shopper-facing view of everything bundled into one arrival - there's no dedicated staff role in this app currently, so that last piece needs its own design pass. Materially bigger than #1 and #3 - noted as a known gap, not scoped for implementation yet.

3. **Warn before "I'm on the way" if other orders aren't finished.** A concrete, reported failure mode independent of #2: a customer with multiple orders placed (in different time slots or not) taps "I've Arrived" while a later order is still `pending`/`assigned`/`shopping`, and ends up picking up an incomplete set. Unlike #2, this doesn't require solving consolidation - it's a pre-flight check in front of the *existing* per-order arrival flow. Before `ArrivalNotificationCard.handleArrived()` fires, check the customer's other orders (via the same `getOrdersByCustomerId` call #1 already needs) for anything still non-terminal, and if found, surface a confirmation ("You still have another order being shopped - notify staff now anyway?") instead of silently proceeding.

**Why documented before implemented:** Same reasoning as the original rush-order interrupt gap entry above - this touches multiple screens and services, and #2 vs. #3 represent genuinely different scopes of effort (a real data-model feature vs. a guard clause) that deserve an explicit decision on which to build now, rather than being bundled silently into "add a notification."

**Consequences / left open:** #3 is a real mitigation for the reported failure mode but not a full fix - a customer can still dismiss the warning and pick up a partial order on purpose (rush, mistake, whatever), and the store still has no single combined pickup to hand over even when the customer does wait. #2 is the actual production-matching behavior but is a separate, larger initiative (data model + at least two roles' UI) and stays out of scope until explicitly picked up. Like everything else in this app's notification story, #1 remains foreground-only - no OS-level push exists or is scoped here.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## Proximity-based arrival notification: two options weighed, neither built yet

**Context:** Real-world observation of a competitor's pickup app (customer-facing ETA jumping between 2-3 minutes and back, with the customer sometimes still half a mile out) raised the question of whether this app's "I've arrived" flow (`CustomerArrival`/`arrivalService.ts`/`ArrivalNotificationCard`) should auto-detect proximity instead of relying purely on a manual button tap, and whether a free-text `parkingSpot` field is precise enough. (Correction, 2026-11-21: that second concern assumed other chains' pickup lots shared this store's lot. They don't: Albertsons, Target and Whole Foods each have their own lot at a separate shopping center, with a highway between them.)

**Two options considered, not mutually exclusive but very different in cost:**

1. **Structured parking-spot selection.** Replace the existing free-text `parkingSpot` string (`src/types/index.ts:202,220`, entered manually in `ArrivalNotificationCard.tsx`) with a tap-to-select spot from a small fixed set (numbered/lettered stalls), stored as an enum or small lookup table. Builds directly on the existing manual "I've Arrived" flow - no new permissions, no location code, no background processing, no app-store review exposure. (Motivation withdrawn 2026-11-21: with no shared lot there is no spot ambiguity to fix, so this is polish at most, and it is no longer planned.)

2. **Geofenced auto-notify under ~0.1 mi.** Would require live customer GPS, which this app has none of today - no `expo-location`/`react-native-geolocation-service` dependency, no lat/lng fields on any collection, and the Info.plist `NSLocationWhenInUseUsageDescription` entry is unused RN template boilerplate. Full scope: a geolocation library; foreground *and* background location permissions (background triggers separate App Store / Play Store review scrutiny); native OS geofencing (`CLCircularRegion` / Android `GeofencingClient`) rather than raw polling, for battery reasons; a custom polygon geofence matching the actual lot boundary rather than a simple radius, since a circle risks bleeding into the three nearby competing pickup lots; debounce/hysteresis on boundary crossing to avoid flapping; and explicit customer consent UX. Flagged risk: consumer GPS accuracy in a multi-building retail lot is commonly 30-100+ ft, which is a meaningful fraction of a 528 ft (0.1 mi) threshold - the same accuracy problem is the likely cause of the jumpy ETA behavior that prompted this discussion in the first place.

**Decision (as made at the time; both later outcomes noted):** Neither built. Option 1 was later dropped, since its shared-lot premise was wrong. Option 2 was later pursued as the proximity check-in entry below. As originally written: if pursued, option 1 first (small, reuses existing infrastructure) with option 2 treated as a separate, larger initiative gated on whether the manual flow proves insufficient in practice - and prototyped against real GPS accuracy in the actual lot before committing to a 0.1 mi threshold specifically.

**Consequences / left open:** This app has no background-process or realtime-push infrastructure at all yet (see "Pull-based data, not realtime" above), which option 2 would also need to build on top of, independent of the location work itself.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## Phase 4 finished: Drop Offs, Customer Check-ins, Shopper Settings

**Context:** The last unchecked line in Phase 4 - three shopper screens (`DropOffsScreen`, `CustomerCheckInsScreen`, `ShopperSettingsScreen`) existed only as placeholders, already wired into `ShopperStack` with working nav shortcuts and count badges on the dashboard, but rendering static filler.

**Decision, in four parts:**

1. **Customer Check-ins is store-wide, not scoped to the shopper's own orders.** `CustomerArrival` has no shopper field at all, and `arrivalService.ts`'s own docstring already described the intended flow as generic "STAFF" - any on-duty shopper sees every waiting customer, matching how a real curbside desk works. New `getActiveArrivals()`/`getActiveArrivalsCount()` in `arrivalService.ts`.

2. **Drop Offs needed a real intermediate order status.** Delivery orders previously jumped straight from `shopping` to `completed` (`OrderCompletionScreen`'s own header comment: "no separate DeliveryConfirmation screen") - there was no "out for delivery, not yet dropped off" state for a Drop Offs screen to list. Added `out_for_delivery` to the `Order.status` enum (same live Appwrite REST widen as the earlier `ready_for_pickup` addition), `OrderCompletionScreen` now lands delivery orders there instead of `completed`, and `DropOffsScreen` gives the shopper a real "Mark Delivered" action (`getOutForDeliveryOrdersByShopperId`/`getOutForDeliveryCount`, new in `orderService.ts`) that finally reaches `completed`. `OrderStatusBadge` and `OrderTimeline` (customer-facing) updated for the new status - `OrderTimeline`'s status sequence is now branched by fulfillment type instead of one fixed 5-step array, incidentally fixing a pre-existing inconsistency where a delivery order's timeline always showed an unreachable "Ready for Pickup" step.

3. **Customer Check-ins closes a real, pre-existing gap: nothing ever completed a pickup order.** Auditing turned up that no code anywhere transitioned a pickup order from `ready_for_pickup` to `completed`, despite `arrivalService.ts`'s docstring describing that as step 9 of the flow. `completeOrder()` already accepted `'completed'` as a value - it just needed a caller. Customer Check-ins' "Hand Off Order" action is that caller: it marks the arrival `completed` (`updateArrivalStatus`) and the order `completed` (`completeOrder`) together.

4. **A real, severe pre-existing bug found and fixed while testing this live: `CustomerArrivals` schema drift blocked the entire arrival flow.** The live collection's actual fields (`arrivedAt`, `notifiedShopperAt`, both required datetimes; `parkingSpot`, a required integer ranged 1-5) didn't match what `arrivalService.ts`/`types/index.ts` had assumed (`arrivalTime`; `parkingSpot` as an optional free-text string) - the customer-side "I've Arrived" button failed outright (`AppwriteException: Invalid document structure`) until this was fixed. Same resolution direction as the original "Appwrite schema drift" entry above: the code was changed to match the live schema, not the other way around. `vehicleDescription`/`notes` (already in the TS type, never on the live schema) were added as new optional string attributes via the API key rather than dropped, since the UI already collected them. `parkingSpot`'s 1-5 range was only discovered by an actual failed write (`"Value must be a valid range between 1 and 5"`) - `recordArrival()` now best-effort-extracts a digit from the free-text input and clamps it into range (defaulting to 1), while preserving the original free text verbatim in `notes` so nothing the customer typed is lost. `CustomerCheckInsScreen` displays `notes`, not the now-synthetic `parkingSpot` number, for that reason.

**Why the parking-spot UI wasn't redesigned to match the 1-5 range properly:** That's exactly the "structured parking-spot selection" option already discussed and deliberately left unbuilt in the "Proximity-based arrival notification" entry above (a tap-to-select numbered stall, replacing the free-text field). Doing that now would mean making that call unprompted as a side effect of a schema-compatibility fix, not as its own considered decision - the clamp is the smallest change that makes the existing field honest against the real schema without redesigning it.

**Verified end-to-end (2026-08-31, dual-emulator):** placed a delivery and a pickup order live; claimed and shopped both; delivery order confirmed reaching `out_for_delivery` then `completed` via Drop Offs' "Mark Delivered" (both status transitions confirmed via direct Appwrite REST reads); pickup order's customer "I've Arrived" (initially failing with the schema-drift error above, confirmed fixed) surfaced correctly in Customer Check-ins with the right wait-time badge, and "Hand Off Order" confirmed completing both the arrival and the order via REST. Shopper Settings' dark/light/system toggle confirmed re-theming the whole app instantly and surviving a full app restart (`ThemeContext`'s existing persistence, simply never surfaced in any settings UI before now).

**Consequences / left open:** The parking-spot field is still free text on a schema that only meaningfully supports 5 fixed stalls - functionally fine (nothing breaks, nothing is lost), but the structured-picker redesign this points at is no longer planned (dropped 2026-11-21: there is no shared lot, so no spot ambiguity). Shopper Settings intentionally excludes notification preferences (no push infrastructure exists anywhere in this app) and an availability schedule (a distinct, larger scheduling feature) - both were on the original placeholder's planned-features comment but neither has real infrastructure to back it yet.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## Rush badge visibility, and proactive assignment for every order

**Context:** Two follow-on gaps surfaced after rush orders and their interrupt logic went live. First, a rush order carried no visible signal anywhere in the shopper UI - `priority: 1` existed on the document, `handleRushOrderPlacement` acted on it, but nothing on `CurrentTaskCard`, `AvailableTasksScreen`, or `TaskDetailScreen` ever displayed it, so a shopper had no way to *see* that an order was rush short of noticing it got assigned unusually fast. Second, and more structural: normal (non-rush) orders were still only ever assigned to a shopper when *that shopper* toggled Available - `handleRushOrderPlacement` proactively pushed a rush order to an idle shopper the moment it was placed, but a normal order placed while a shopper was already sitting idle-Available just sat in the pending queue, invisible, until someone's availability happened to change again (the exact gap named in "Auto-assignment via sort order" at the top of this log).

**Decision, in two parts:**

1. **Rush badge UI.** Added a shared "Rush" badge (warning-colored, `run-fast` icon) to `CurrentTaskCard`, `AvailableTasksScreen`'s task rows, and `TaskDetailScreen`, all driven by the same `order.priority === 1` check already used everywhere else. `TaskCardData` gained an `isRush: boolean` field so `ShopperDashboardScreen`'s mapping only has to compute it once. Accessibility labels on `AvailableTasksScreen` append ", rush order" when applicable, since the badge itself is icon+color only.

2. **Proactive assignment for all orders.** `handleRushOrderPlacement`'s idle-handoff step (try `getNextAvailableShopper`, assign, update `ShopperStatus.currentOrderId`) was extracted into a new shared `tryAssignToIdleShopper()` in `shopperStatusService.ts`. A new `handleNewOrderPlacement()` calls it for every order regardless of `priority`, and `CheckoutScreen` now calls one or the other after every successful order creation (previously the idle-handoff/interrupt call was gated to `priority === 1` only). Deliberately asymmetric: rush orders still fall through to `getInterruptCandidateShopper()` when nobody's idle (bumping a busy shopper); normal orders only take the idle handoff and otherwise fall back to sitting in the pending queue exactly as before - interrupting a busy shopper for a non-urgent order was never part of the ask.

**Why this needed a new notification path, not just reusing the existing one:** `ShopperDashboardScreen` already showed `NewAssignmentModal` synchronously when toggling to Available caused an auto-assignment - that path only fires from inside `handleStatusChange`, so it can't catch an order landing on a shopper who is already idle-Available and sitting on some other screen (a rush push, or now, any normal order under this change). `ShopperAssignmentContext`'s existing 8s poll (built for the rush-interrupt and urgent-order-toast features) was extended to also watch for `previousOrderId` being empty and `currentOrderId` newly set, and show the same `NewAssignmentModal` globally when that happens. A new `acknowledgeOwnAssignment(orderId)` lets the dashboard's own instant path mark that transition as "already handled" so the poll doesn't pop a duplicate ~8s later for the same order; a new `assignmentResolvedSignal` counter lets the dashboard refetch its status/current-task display when the *context's* modal (not its own) is accepted or declined while the shopper never navigated away (no focus event to trigger the usual `useFocusEffect` refresh).

**Why extend the existing poll instead of a dedicated one:** Same reasoning already established for the urgent-order toast - one provider, already polling this shopper's status every 8 seconds for a different reason, gains one more comparison on data it's already fetching, rather than a second independent poll loop running in parallel against the same endpoint.

**Consequences / left open:** This closes the "orders don't get pushed to an idle shopper unless they just changed status" gap from the original auto-assignment decision, but only for the idle-handoff case - if literally every shopper is busy when a normal order is placed, it still just sits pending with no interrupt fallback, unchanged from before. The up-to-8-second poll latency for the async notification path (vs. instant for the toggle-triggered one) is the same tradeoff already accepted for rush interrupts and the urgent-order toast. Not yet reflected in the README roadmap's Phase 5 framing ("auto-assignment serverless function" is still listed as the only planned change there) - worth a pass to reconcile since the client-side mechanism just grew materially without a backend function.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## Realtime migration: the 8s-polling era ends, verified empirically

**Context:** "Pull-based data, not realtime" (above) deferred Appwrite Realtime as a distinct follow-up phase; two later entries ("Rush-order interrupt..." and "Rush badge visibility...") investigated it again and set it aside a second time, citing "unverified territory" - specifically an unguarded `window.setInterval` call in the installed SDK's Realtime heartbeat, and an assumed-undocumented channel-string format. Carrying the same caveat forward a third time without ever actually testing it would have made "unverified" a permanent excuse rather than a real blocker, so this pass ran the empirical spike instead of reasoning about it in the abstract.

**Spike (Phase 0), and its actual result:** A throwaway `__DEV__`-gated subscribe-and-log was mounted once in `App.tsx` for 60+ seconds across both emulators in the dual-emulator setup, spanning several heartbeat cycles (the SDK's heartbeat fires every 20s) and a background/foreground cycle. Findings:
- `window` and `window.setInterval` both exist and work correctly in this RN version - the heartbeat never threw, no reconnect-loop symptom appeared. The feared crash never materialized.
- `window.localStorage` genuinely doesn't exist in this RN runtime, exactly as suspected - but the one code path that touches it (`handleResponseConnected`'s cookie-fallback session lookup) is wrapped in a try/catch that only logs and continues. This surfaces as a **known, harmless, dev-only console warning** ("Failed to parse cookie fallback: TypeError...") visible as a LogBox toast on every fresh Realtime connection in `__DEV__` builds - cosmetic noise, not a functional bug, and irrelevant to production builds where LogBox doesn't render. Left as-is rather than papering over it with a suppression, since suppressing by message-substring risks hiding a real future error that happens to match.
- The channel format `databases.{databaseId}.collections.{collectionId}.documents` (the "legacy" naming this project's `.env` collection IDs already use) works exactly as expected against this Appwrite Cloud project - confirmed receiving `create`/`update`/`delete` events within 1-4 seconds, repeatably, across a cold app launch, a background/foreground cycle, and cross-device (one emulator's write, the other's subscription). The event's own channel-list additionally showed this project's Appwrite Cloud instance now dual-emits under both the legacy `databases.../collections.../documents` naming and a newer `tablesdb.../tables.../rows` naming for the same event - useful to know if a future SDK upgrade ever deprecates the legacy form, but not something this migration needed to react to today.

**Decision:** Replaced 8s `setInterval` polling with Appwrite Realtime subscriptions across all 8 call sites that had one (`ShopperAssignmentContext`, `CustomerOrderContext`, `ShoppingScreen`, `OrderDetailScreen` were true polls; `AvailableTasksScreen`, `DropOffsScreen`, `CustomerCheckInsScreen`, `ShopperDashboardScreen` were fetch-on-focus-only and gained an *additional* focus-scoped live subscription on top, not a poll-to-push swap). New `src/services/realtimeService.ts` centralizes this: one module-level `Realtime` instance (the SDK multiplexes every subscription over one shared WebSocket internally, so per-screen subscribe/unsubscribe is exactly as cheap as the `clearInterval` calls it replaces), three collection-scoped exports (`subscribeToOrders`, `subscribeToShopperStatus`, `subscribeToCustomerArrivals` - mirroring the existing service-per-collection convention rather than one generic `subscribe(collectionId)`), `isCreateEvent`/`isUpdateEvent`/`isDeleteEvent` helpers, `onRealtimeReconnect` (fires on initial connect and every reconnect), and `onAppForeground` (an `AppState` backstop for backgrounding).

**Two architectural facts that shaped every call site, worth knowing before extending this further:**
1. **No server-side query filtering.** A collection-channel subscription delivers every document's events project-wide - there's no way to subscribe to "just this customer's orders" at the channel level. Every callback filters on `event.payload` fields itself (`customerID`, `shopperID`, `$id`, `status`) before acting, the same way the old polling callers already filtered/diffed a fetched list - this just moved *where* the filtering happens, not whether it happens.
2. **No event replay on reconnect.** If the socket drops and reconnects (network blip, backgrounding), any events that occurred while disconnected are gone - there's no backfill. This is why `onRealtimeReconnect`/`onAppForeground` exist: the two always-mounted-once global contexts (`ShopperAssignmentContext`, `CustomerOrderContext`) register a reconcile-fetch (their same baseline-establishing fetch used on mount) to run again after any reconnect, closing the gap. Screen-local subscriptions (`ShoppingScreen`, `OrderDetailScreen`, the four Phase-5 screens) deliberately do **not** register for this - they mount fresh on every visit already, and `onOpen` has no matching unregister method in this SDK version, so a screen that mounts/unmounts repeatedly would leak callbacks if it registered. Their own mount-time fetch already covers their reconcile need for that visit.

**No fixed-interval fallback poll anywhere.** Every migrated call site relies on reconcile-on-reconnect/foreground (the two contexts) or its own mount-time fetch (everything else), not a "just in case" timed poll layered on top of the subscription. Given Realtime's no-replay guarantee, a poll fallback would only mask a genuinely broken subscription rather than degrade gracefully - better to let a real connectivity problem be visible (stale data until reconnect) than silently paper over it with 8s-late data that looks live but isn't.

**Verified end-to-end (2026-09-06, dual-emulator, real Appwrite Cloud writes throughout - no mocking):** ready-for-pickup toast firing within ~1-2s of a shopper-side write; all three `ShopperAssignmentContext` signals (idle-shopper new-assignment modal, rush interrupt modal, urgent-order toast) firing live off direct database writes with no shopper-side navigation; the full substitution round trip (shopper proposes -> customer's `OrderDetailScreen` shows it live -> customer taps Approve -> shopper's `ShoppingScreen`, sitting idle on the same screen the whole time, updates to "Substitute approved" with zero polling and zero navigation on either device); a new pending order appearing live in `AvailableTasksScreen` with the screen already open. One test-methodology trap worth flagging for future live-testing sessions: after a subscription's gating condition becomes false (e.g., `ShoppingScreen`'s `hasPending` flipping false once a substitution resolves), the subscription tears itself down by design - a subsequent external write made without the screen re-arming (a fresh mount/reload) will silently not be observed, which looks identical to a broken subscription unless you know to check whether the gate re-opened first.

**Consequences / left open:** The empirical result supersedes the "unverified territory" language in the two prior decision entries - Realtime is no longer a deferred/investigated-and-set-aside item, it's implemented and load-bearing for every real-time feature in the app. The README's Phase 5 roadmap line ("Appwrite Realtime subscriptions (currently 8s polling instead)") is now stale and should be updated in a follow-up pass - deliberately not done as part of this change, since it wasn't asked for here.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## CustomerArrivals status enum drift - the same class of bug, found by re-auditing schema against live truth

**Context:** Picking this project back up for an interview/portfolio pass, the plan was to resolve the long-flagged `CustomerArrivals` structural schema mismatch (`arrivalTime` vs `arrivedAt`, `parkingSpot` string vs integer, missing `notifiedShopperAt`/`vehicleDescription`/`notes`) - the same gap named in "Appwrite schema drift" above. Re-auditing the live code first (rather than trusting an old note about what was still broken) found that mismatch had, in fact, already been fixed and shipped in commit `02046b7` ("Complete Phase 4 shopper fulfillment: Drop Offs, Check-ins, Settings") and was already documented under that Phase 4 entry above - stale notes had just outlived the fix. Re-verifying the *current* live schema directly via the REST endpoint (`GET /v1/databases/{db}/collections/{customerArrivalsCollectionId}`, same technique as the original schema-drift diagnosis) rather than trusting either the old notes or the already-fixed code turned up a second, smaller, genuinely still-live mismatch: the live `status` attribute's enum is `waiting / notified / in_progress / completed`, but `ArrivalStatus` in `types/index.ts` was typed as `'waiting' | 'acknowledged' | 'completed'` - `'acknowledged'` has never existed on the schema at all.

**Why this one never surfaced as a runtime bug (unlike the earlier casing/type mismatches, which broke on first live write):** No code path ever actually *called* `updateArrivalStatus()` with `'acknowledged'` - the only two live call sites use `'waiting'` (`ArrivalNotificationCard`, on arrival) and `'completed'` (`CustomerCheckInsScreen`'s hand-off action), both valid live values. The type was simply wider than what any caller used, so TypeScript never caught it and no write ever attempted it. A type this loose is still a real defect, though: it would have compiled and shipped a call like `updateArrivalStatus(id, 'acknowledged')` for a future staff-acknowledgment feature, which would then fail at runtime with an Appwrite enum-validation error - the exact same failure mode as the original schema-drift bug, just not yet triggered. Worth naming as a pattern: a type that's *wider* than the real schema is a latent version of the same bug as a type that's *wrong* - it just waits for a caller instead of failing immediately.

**Decision:** Narrowed `ArrivalStatus` to the live schema's actual four values (`'waiting' | 'notified' | 'in_progress' | 'completed'`) rather than to just the two currently-used values - the schema already has `notified`/`in_progress` provisioned (present since before this project touched the collection), and typing them in now costs nothing while leaving the door open for a future staff-acknowledgment step to use them without another schema-vs-code diff. Updated `arrivalService.ts`'s `updateArrivalStatus()` signature and docstring to match (previously hardcoded its own separate `'waiting' | 'acknowledged' | 'completed'` union rather than importing `ArrivalStatus`, which is how the two could silently disagree with each other as well as with the schema). Also corrected two stale doc spots found in the same pass: the README's `CustomerArrivals` schema table still showed the pre-fix shape (`orderId`/`customerId` casing, string `parkingSpot`, missing fields) even though the code had moved on, and a "Pickup Notifications" feature bullet still read "end-to-end flow still in progress" despite Customer Check-ins' hand-off action (documented above) having closed that loop weeks earlier.

**Alternatives considered:** Narrowing the type to just `'waiting' | 'completed'` (the two values actually used) was considered and rejected - it would have been the tightest possible fix, but would silently drop `notified`/`in_progress` from the type system entirely, meaning a future feature using them would need to *widen* the type again rather than just start calling `updateArrivalStatus()`. Matching the live schema's full enum now is free and avoids repeating this same diagnosis a third time later.

**Consequences / left open:** `notified` and `in_progress` are now valid in the type but still have zero writers - there's no staff-acknowledgment UI, so those two states are reachable in the schema and the type but not in practice yet. That's an intentional, named gap (not a bug) - the same "flagged, not built" treatment as the other deferred arrival-flow items above (structured parking-spot selection, multi-order pickup consolidation, pre-flight warning on incomplete order sets). Building the actual acknowledgment step is a real Phase 6 candidate if a future session wants it, but wasn't in scope for this pass.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## Clearing ESLint's 6 real errors (leaving the 14 style warnings alone)

**Context:** A full-project health check (`npx tsc --noEmit`, `npx eslint .`, `npx jest`) run as a follow-up to the arrivals work above turned up 6 ESLint *errors* (as opposed to warnings) across 5 files, all pre-existing and unrelated to the arrivals change: unused imports/types/variables in `ArrivalNotificationCard.tsx`, `OrderTimeline.tsx`, `ThemeContext.tsx`, and `ShopperSettingsScreen.tsx`, plus one real `react-hooks/exhaustive-deps` violation in `ShopperDashboardScreen.tsx`.

**Decision:** Fixed all 6. Four were dead code with no behavioral weight - an unused `View` import, an unused `TimelineStep` interface, an unused `darkTheme` import, and `ShopperSettingsScreen`'s unused `navigation` prop (the component takes no navigation actions, so the whole destructure was dropped rather than prefixed `_navigation` to silence the rule). The fifth, `ShopperDashboardScreen`'s missing-dependency warning, needed an actual fix rather than a deletion: `fetchDashboardData` (a `useCallback`) calls `fetchCurrentTask`, but `fetchCurrentTask` was a plain `const` function redefined fresh every render - ESLint correctly flagged that `fetchDashboardData`'s memoization couldn't be trusted, since its "frozen" closure silently captured a new `fetchCurrentTask` reference each render regardless of the dependency array. Fixed by wrapping `fetchCurrentTask` in its own `useCallback` (deps: `[userProfile]`, the only external value it reads) and adding it to `fetchDashboardData`'s dependency array - which also required moving `fetchCurrentTask`'s definition earlier in the file, since a dependency array referencing a `const` declared later in the same function scope would throw a temporal-dead-zone error at render time, not just a lint warning. Also removed one entirely unused piece of state found in the same file, `initialLoadComplete` - it was set on every fetch but never read anywhere, dead instrumentation that had outlived whatever it was originally built to gate.

**Why not just add `eslint-disable` comments instead?** Every one of these was either genuinely dead code (safe to delete, so deleting is strictly better than suppressing) or a real bug the rule was correctly catching (the stale-closure risk in `fetchDashboardData`) - suppressing that one would have hidden a real correctness gap rather than fixed it, for the sake of a quieter lint run.

**Consequences / left open:** The 14 remaining ESLint findings are all **warnings**, not errors, and were deliberately left alone - they're either `react-native/no-inline-styles` (a style preference, not a bug: several screens use one-off inline styles for a single override rather than a full `StyleSheet.create` entry) or `react/no-unstable-nested-components` in `AppNavigator.tsx` (component definitions created inside another component's render - a real perf/identity concern in principle, but the two flagged spots are simple header-button renderers that would need a small refactor to hoist out, not a one-line fix). `npx tsc --noEmit` and `npx eslint .` both now exit clean of errors; `npx jest` still fails for the unrelated reason documented in the next entry.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## What Jest is, why it matters, and why this project's one test currently fails (a from-zero primer)

**Context:** This project has never had a working automated test suite - the single test file, `__tests__/App.test.tsx`, is the default React Native CLI template test, untouched since the very first commit, and it currently fails to even *run* (not "fails an assertion" - the test process itself crashes before reaching any assertion). Since this project is explicitly being documented for a portfolio/interview audience, and testing is a topic that's reasonable to be asked about directly even though this codebase doesn't demonstrate it well yet, this entry is written differently from the others above: as a plain-language primer for someone who has never used Jest, or any automated testing tool, in any language - not just a changelog of a decision.

**What "testing" means here, concretely:** Every verification described elsewhere in this log up to now - "verified live in the dual-emulator setup," "confirmed via direct Appwrite REST query," "placed a rush order, confirmed `priority: 1`" - was a *human* driving the app by hand and checking the result with their own eyes. That's real testing, and it's exactly how this project has caught most of its bugs (the schema-drift entries above are a direct product of that manual process). Automated testing is the same idea - "does the code actually do what I expect?" - but the checking is written as code itself, so a machine can run it in milliseconds instead of a person spending minutes rebooting an emulator and tapping through a flow.

**What Jest specifically is:** Jest is a *test runner* - a program that finds files matching a pattern (here, anything under `__tests__/` or named `*.test.ts(x)`), executes the code inside them, and reports pass/fail. It's the de facto standard for JavaScript/TypeScript projects, and ships pre-configured with the React Native CLI template this project started from (see `jest.config.js`, `package.json`'s `"test": "jest"` script) - it didn't need to be added, it's just never been *used*. Inside a test file, Jest provides two building blocks: `test('description', () => { ... })` (or the identical alias `it(...)`) declares one check, and `expect(actualValue).toBe(expectedValue)` (or `.toEqual()`, `.toThrow()`, and dozens of other matchers) is the actual assertion - the line that fails loudly if the code didn't do what was expected.

**Why bother, when manual testing already works?** A few concrete reasons, specific to a project like this one:
1. **Speed and repetition.** The dual-emulator verification sessions documented throughout this log take real setup time (booting two AVDs, signing into test accounts, timing a live interaction across two devices) - each one is valuable but expensive to repeat. A test that pins down, say, `getRushReadyTime()`'s 30-minute math or `recordArrival()`'s parking-spot clamping (both pure, self-contained logic already in this codebase) runs in milliseconds and can be re-run on every single code change, forever, for free.
2. **Regression safety.** `docs/DECISIONS.md` already documents several bugs that were *reintroductions* or near-misses caught only by manual re-testing (e.g. the urgent-order toast firing for orders already in the queue). A test suite's real value isn't catching the bug the first time - it's making sure a fix, once made, can never silently break again without a red test flagging it immediately, instead of waiting for the next manual pass to notice.
3. **It catches a different class of bug than TypeScript does.** `tsc --noEmit` (used throughout this project) verifies *shapes* - that a function's inputs and outputs match their declared types. It says nothing about whether the *logic* is right - `getRushReadyTime()` could return a time 30 hours in the future instead of 30 minutes and TypeScript would never notice, because the return type is just `string` either way. Only a test (or a human) that checks the actual *value* catches that.
4. **Tests double as living documentation.** A test named `'clamps parkingSpot above 5 down to 5'` states an intended behavior in a way a future reader (including a future session of this same AI-assisted workflow) can trust is still true, because it's re-verified every run - unlike a code comment, which can silently go stale.

**Why `App.test.tsx` fails today, as a concrete worked example:** Running `npx jest` throws `[@RNC/AsyncStorage]: NativeModule: AsyncStorage is null` before any test logic even executes. The test renders the real `<App />` component tree, which (via `ThemeContext.tsx`) imports `@react-native-async-storage/async-storage` - a *native* module, meaning its real implementation is Java/Kotlin and Swift/Objective-C code that only exists once compiled into an actual Android or iOS app. Jest runs in plain Node.js, with no emulator or native runtime underneath it, so the real `AsyncStorage` module has nothing to load - it's `null`, and the import throws the moment `App.tsx` requires it. This is an extremely common first-timer trap, not a bug specific to this codebase: any RN project that touches a native module in code a test imports needs that module *mocked* (a fake, JS-only stand-in that behaves like the real thing well enough for the test's purposes) before the test can run at all. React Native's Jest preset (already configured here) mocks most core native modules automatically, but third-party ones like AsyncStorage need one line of explicit setup (a `jest.config.js` `setupFiles` entry pointing at the mock AsyncStorage ships with itself) that this project's `jest.config.js` never added.

**Consequences / left open:** No tests were added or fixed as part of this entry - this was a documentation pass, not an implementation one, per what was asked. If a future session wants this project's testing story to actually demonstrate something (worth having before an interview, if testing comes up as a topic), the natural entry points, roughly in order of effort: (1) wire up the AsyncStorage mock so the existing boilerplate test at least runs, (2) write a handful of pure-logic unit tests against functions that need no mocking at all - `getAvailableTimeSlots()`/`getRushReadyTime()` in `orderService.ts` and the `parkingSpot` clamping logic in `arrivalService.ts`'s `recordArrival()` are both good first candidates, being deterministic and already isolated from Appwrite, and (3), further out, component tests for something like `RushOrderToggle` or `TimeSlotSelector` using React Native Testing Library (not yet installed) to verify rendering/interaction without a full emulator. None of this is started - named here as a clearly-scoped Phase 6 candidate, same treatment as the other deferred items in this log.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## Auto-assignment as a serverless function: what it is, what's here today, and what actually needs to change (a primer)

**Context:** The very first entry in this log ("Auto-assignment via sort order, not a routing algorithm") flagged that "a serverless Appwrite Function that runs assignment logic server-side... was considered but deferred," and the README's Phase 6 roadmap still lists it as open work. Picking it up now, written the same way the Jest primer above was: as a plain-language explanation for someone who hasn't worked with this concept before, not just a changelog line - because the honest answer to "what changes" requires first being precise about what "client-side" concretely means in this codebase today, and that it's not a stylistic simplification but a real gap.

**What "client-side" concretely means here today:** every piece of the assignment "brain" - the code that decides which order goes to which shopper - lives in `src/services/shopperStatusService.ts` (plus two query functions in `orderService.ts`) and runs on whichever device happens to trigger it. There is no third machine involved anywhere in this flow:
- `getNextOrderForAssignment()` (`orderService.ts`) and `getNextAvailableShopper()` are the two queries everything else is built from - "what's the single most time-urgent unassigned order" and "who's the longest-idle available shopper."
- `handleNewOrderPlacement`/`handleRushOrderPlacement` run on the **customer's own phone** - fired as a fire-and-forget call right after `CheckoutScreen` creates a new order. The customer's device queries for an idle shopper (or, for a rush order, an interruptible busy one) and writes the assignment directly.
- `updateShopperAvailability`, `autoAssignNextOrderTo`, `reassignIfMostUrgent`, `swapCurrentOrder`, and `getInterruptCandidateShopper` all run on the **shopper's own phone** - triggered by toggling availability, completing an order, or swapping tasks.
- "Client-side" doesn't mean "the logic is simple" - it means literally: the deciding code executes inside the React Native app process on a customer's or a shopper's own device, writing to the `Orders`/`ShopperStatus` collections using that person's own login session, with no separate authority checking the result.

**What a serverless function (an Appwrite Function) actually is:** a small piece of backend code - most commonly Node.js here, since `node-appwrite` is already a dependency - that gets uploaded once, and Appwrite's own infrastructure runs it for you on demand, not on any user's device. "Serverless" doesn't mean there's no server; it means nobody on this project has to provision or babysit one - Appwrite spins up a short-lived container to execute the function each time it's triggered, then tears it down. Two ways to trigger one:
- **Event-triggered:** the function subscribes to something happening in the database (e.g. "a document was created in the `orders` collection") and Appwrite invokes it automatically - no client is involved in the trigger at all.
- **HTTP-triggered:** a client calls it directly (the SDK's `functions.createExecution(...)`, similar to a normal network request), and the function runs and can hand back a result.

The property that actually matters for this project: a Function can run under its **own** elevated credentials (an API key, the same mechanism already used for this project's admin/debug scripts), separate from and stronger than whatever the calling user's own session is allowed to do. That's the one thing today's design has no equivalent of anywhere.

**Why this is a real problem, not just "less realistic" - two concrete issues, found in this codebase, not hypothetical:**

1. **The permission model has no gate on the writes that matter.** Every collection involved here is set to `Any: Create/Read/Update` (see the README's collection tables) - there is no narrower rule anywhere saying "only a shopper can write their own `ShopperStatus.isAvailable`" or "only the system gets to write `ShopperStatus.currentOrderId`/`Order.shopperID`." Concretely: the code that decides "this customer's order → shopper X" runs *inside the customer's own app*, using the customer's own session, and that session has exactly as much write authority over a total stranger's `ShopperStatus` document as the shopper themself does. Appwrite has no way to distinguish "the app's real assignment logic wrote this" from "a client crafted this exact same request by hand" - both walk through the identical open door, because there is only one door.
2. **Read-then-write assignment has no atomicity, so two devices can race.** Every assignment path here is two separate round trips - query for a candidate, then a separate `updateDocument` call to claim it - not one atomic "claim only if still free" operation. Two concrete races this allows, neither of which the code checks for: (a) two orders placed in quick succession can both read the *same* idle shopper as their top candidate before either write lands, then both assign that shopper - the second `updateDocument` silently overwrites `currentOrderId`, so the shopper ends up on the newer order while the first order still shows a real `shopperID`/`autoAssigned: true` even though nobody is actually coming for it; (b) the mirror case - two shoppers going Available in the same short window can both read the same single pending order as "next" and both attempt to claim it, and whichever write lands second silently overwrites `Order.shopperID`, leaving the first shopper's `ShopperStatus.currentOrderId` pointing at an order that's already moved on to someone else. Neither race has been *observed* yet - the dual-emulator sessions have never happened to land inside the timing window - but that's exactly what makes it a real, waiting bug rather than a false alarm: it gets more likely, not less, the day this app has genuinely concurrent shoppers instead of one person driving both test devices by hand.

**What moving this into an Appwrite Function is intended to change:** the decision logic (`getNextOrderForAssignment`, `getNextAvailableShopper`, `getInterruptCandidateShopper`, and the assignment writes currently spread across `assignOrderToShopper`/`unassignOrder`/`interruptOrder` in both service files) relocates into one Function, running under its own API key rather than any caller's session. `Orders`/`ShopperStatus` permissions then get tightened so a normal client session can no longer directly write the fields that decide assignment (`shopperID`, `currentOrderId`, `autoAssigned`) - only the Function's key can. The client still creates orders and still flips its own `isAvailable`; it stops being the thing that decides *who gets what*. This closes both problems above together: one server-side execution per trigger removes the "two clients race to claim the same thing" class of bug (there's still concurrency to reason about if Appwrite ever ran two executions of the same trigger simultaneously, but that's one place to get right instead of ten call sites spread across two files), and the tightened permissions mean a client can no longer forge an assignment at all - only the Function's own key is allowed to write those fields.

**Open design question, deliberately not decided here - event-triggered vs. HTTP-triggered:** this is a real fork, not a detail, and changes what implementation actually looks like:
- *Event-triggered* (the function subscribes to `orders.*.create` and `shopperStatus.*.update`) removes the client from the trigger entirely - `CheckoutScreen` would just create the order and stop calling `handleNewOrderPlacement`/`handleRushOrderPlacement` itself; `updateShopperAvailability` would shrink to just writing `isAvailable`. Closer to how a real production system would do this, and it's one more place client code stops deciding backend state - but it means two separate event subscriptions/code paths to configure and reason about, and less direct control over exactly when assignment runs relative to the rest of checkout.
- *HTTP-triggered* (the client calls `functions.createExecution(...)` at the exact spots that currently do direct `databases.*` calls) keeps today's call sites structurally the same, just swapping what's inside them - easier to stand up and debug one step at a time - at the cost of the client still being the thing that decides *when* assignment happens, even after it stops deciding *how*.

**Consequences / left open:**
- Checked directly against this project's live Appwrite Cloud instance: the existing dev API key (the same one used for admin/debug scripts, see "Appwrite schema drift" above) does **not** currently have Functions scope - a direct REST call against `/functions` returned `401 missing scopes (["functions.read"])`. Standing up a Function will need that key's scopes widened in the Appwrite console, or the Appwrite CLI installed and logged in interactively - both require the project owner's own Appwrite account access and can't be done unattended from here.
- No Appwrite CLI is installed in this environment, and there's no `appwrite.json` or `functions/` directory in the repo yet - both need to be created as part of implementation, not present today.
- Tightening `Orders`/`ShopperStatus` permissions has to be audited against every *other* legitimate client write to those collections first (a shopper's own `isAvailable` toggle, `pickedItems` updates mid-shop, etc.) - narrowing too broadly would break real features that have nothing to do with assignment. Not done as part of this entry; it's the first real step before any permission change ships, not something to do casually alongside the Function itself.
- Nothing is implemented yet. This entry documents the plan and the concrete problems motivating it, the same way the rush-order interrupt feature and the Realtime migration were both written up before/alongside implementation rather than only after the fact.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## Auto-assignment Function: built, deployed, and verified live (event-triggered, chosen over HTTP-triggered)

**Context:** Direct follow-up to the primer above. Event-triggered was chosen over HTTP-triggered - it removes the client from the trigger entirely, which was the more compelling property of the two once weighed against the extra setup cost. This entry covers what got built (`functions/auto-assignment/`), the two real bugs hit standing it up, and what's been verified live against the actual Appwrite Cloud project versus what's still just reasoned-through.

**What got built:** one Appwrite Function (`functions/auto-assignment/src/main.js`, Node.js), registered for three events - `orders` create, `orders` update, `shopperStatus` update - covering every entry point the client-side version had. Each handler is named to match its client-side predecessor one-for-one (`handleNewOrderPlacement`, `handleOrderReleased`, `handleShopperBecameAvailable`, `handleShopperWentUnavailable`) and reuses the same queries and field writes documented in the primer above, just relocated. No Appwrite CLI was used to deploy it - `functions/auto-assignment/scripts/deploy.js` does the same job (package the code, create/update the Function resource, upload and activate a deployment) directly through the already-installed `node-appwrite` server SDK, since the CLI isn't installed here and its login flow needs an interactive browser session this environment can't do unattended.

**Two real bugs found standing this up, neither guessable in advance - both fixed, both worth naming for next time:**
1. **The dynamic per-execution API key needs its own explicit scopes, and `databases.read`/`databases.write` aren't the ones that gate document access.** The first live test (flipping a test shopper to Available) executed successfully but failed inside with `missing scopes (["documents.read"])`, even though the function was created with `scopes: ['databases.read', 'databases.write']`. Appwrite generates a fresh, function-scoped API key for every execution (injected via the `x-appwrite-key` request header - see the code's own comment on why this is used instead of a static key baked into an env var), and that key's actual permissions are exactly the `scopes` array passed to `functions.create`/`.update` - `databases.read`/`.write` govern database/collection-level operations, not the documents inside them. Fixed by adding `documents.read`/`documents.write` to the scopes list.
2. **The event actually delivered to a Function at runtime doesn't match the naming used to register it.** `scripts/deploy.js` registers events using the legacy `databases.{db}.collections.{id}.documents.*.{action}` form (matching every other collection ID reference already in this project's `.env`), but the `x-appwrite-event` header the function receives at runtime uses the newer `tablesdb.{db}.tables.{id}.rows.*.{action}` form for the identical event - confirmed by the first test's log line reading `Ignoring event outside scope: tablesdb...` even though the shopper-status update it was reacting to was real. This is the exact same dual-naming fact the Realtime migration entry already flagged for Realtime *channels* - turns out it applies to Function *event headers* too, and registration-time naming and delivery-time naming don't have to agree. Fixed by matching on the bare collection ID as a substring (`event.includes(ORDERS_COLLECTION_ID)`) instead of a specific path shape - robust to either naming scheme, since collection IDs like `orders`/`shopperstatus` are distinctive enough not to collide with anything else in the string.

**Verified live against the real Appwrite Cloud project (2026-09-12, direct REST calls driving state changes, function execution logs read back to confirm behavior - no emulator needed for this part, since nothing client-side changed yet):**
- **Shopper becomes available, order gets auto-assigned:** flipping a test `ShopperStatus` document's `isAvailable` to `true` (with `currentOrderId` empty) produced a `shopperStatus` update event; the function picked the single most urgent pending order and assigned it - confirmed via the order's `status`/`shopperID` flipping and the function's own log line (`"Shopper ...: auto-assigned order ..."`).
- **Shopper goes unavailable while holding an order, it's released and re-checked:** flipping the same shopper back to `isAvailable: false` released their order (`shopperID: ''`, `status: 'pending'`) and cleared `ShopperStatus.currentOrderId` - both writes the function's own responsibility now, not the client's. The resulting `orders` update event correctly triggered `handleOrderReleased`, which checked whether the released order was still the single most urgent pending one and whether an idle shopper existed - at that moment neither did (the only shopper had just gone unavailable), and it correctly logged "left queued" rather than force-assigning anything.
- **New order placed while a shopper is idle, assigned immediately via the *create* event specifically:** cleared the queue, confirmed the test shopper was genuinely idle (`isAvailable: true`, `currentOrderId: ''`), then created a brand-new order directly via REST (no shopper-status change involved at all) - it was assigned within seconds, with the function's log line explicitly attributing it to the create-triggered handler, confirming this is a distinct, independently-working entry point from the shopper-status path above, not just the same one re-observed.
- **No infinite loop, across a chain of state transitions.** The full sequence above (available → assigned → unavailable → released-and-requeued → available again → re-assigned) ran to completion across several real writes with each chain terminating in one or two follow-on events, exactly as each handler's "what stops this from re-firing itself" docstring predicted - not just asserted, actually watched happen via the execution log's timestamps.

**Not yet independently verified live, reasoned-through instead:** the rush-order interrupt fallback (`getInterruptCandidateShopper`, used inside `handleNewOrderPlacement` when a rush order arrives with no idle shopper available) and `handleOrderReleased`'s *positive* path (a released order successfully hopping straight to a different idle shopper, rather than the "no idle shopper" negative path that's what actually got exercised above). Both compose the same primitives already proven correct live (`getNextAvailableShopper`, `assign`, `release`) rather than introducing new ones, so confidence is reasonably high, but "reasoned to be correct because it shares tested plumbing" and "actually watched happen" are different claims, and only the honest one is made here.

**Consequences / left open:**
- The client-side code this Function is meant to replace (`handleNewOrderPlacement`/`handleRushOrderPlacement`/`reassignIfMostUrgent`/`autoAssignNextOrderTo`/`tryAssignToIdleShopper`/`getNextAvailableShopper`/`getInterruptCandidateShopper` in `shopperStatusService.ts`, plus the calls into them from `CheckoutScreen.tsx` and `OrderCompletionScreen.tsx`) is **still live and unchanged** - right now both the old client-side logic and the new server-side Function are running side by side, each capable of independently racing to assign the same order. This is fine for the verification above (which drove state changes directly via REST, bypassing the app entirely) but is not a state to leave the app itself running in - removing the now-redundant client-side logic is the next required step, not an optional cleanup.
- The permission-tightening half of the original plan turned out to have a real wrinkle worth resolving before touching it: Appwrite's permission model is collection/document-level, not field-level, so "only the Function may write `shopperID`, but a shopper may still write their own `isAvailable`/`pickedItems`" can't be expressed as a single permission rule the way the primer above implied - it would need either leaving collection permissions as they are (closes the concurrency problem via the Function, but leaves the "no gate on the write" problem exactly as open as before), or routing every write to those fields through Function executions instead of direct client writes, including the manual-claim/swap flow (`swapCurrentOrder`, `TaskDetailScreen`) which the auto-assignment work above deliberately left alone as a distinct, human-decided action rather than "assignment." Neither option was chosen yet - flagged here rather than decided unilaterally, since it changes how much of the app this migration actually touches.
- Test data consequence, noted for transparency: verifying this live meant mutating real documents in the shared Appwrite Cloud project's `orders`/`shopperstatus` collections (a handful of already-stale test orders from a prior session were cancelled to get a clean queue for the create-path test, and one fresh test order was created and left in its assigned state) - all pre-existing test fixtures, not anything representing real customer data.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## Client-side assignment logic removed - the Function is now the only path, scoped to auto-assignment only

**Context:** Direct follow-up to the two entries above. With the Function live-verified, the old client-side logic it replaces was still running unchanged, racing the Function on every assignment - the decision this entry covers is what got removed, and how far the accompanying permission lockdown actually went, given the field-level limitation the primer already named.

**Decision on permission scope:** scoped to auto-assignment only, not the larger write-path lockdown. Genuinely preventing a client from ever writing `shopperID`/`currentOrderId` directly would require revoking Update permission from `Orders`/`ShopperStatus` entirely (Appwrite has no field-level permissions - see the primer above) and rebuilding *every* legitimate direct write those collections currently get (`pickedItems`/`itemIssues` during shopping, `isAvailable` toggling, `clearCurrentOrder`, substitution proposal/approval, status transitions through the whole delivery/pickup lifecycle, the manual-claim/swap flow) as Function-mediated writes instead - a multi-session project of its own, not something to fold into this pass. `Orders`/`ShopperStatus` permissions are unchanged; the "no gate on the write" problem the primer named is still open, by choice, not by oversight.

**What actually got removed from the client, now that the Function is the sole path:**
- `shopperStatusService.ts`: deleted `getNextAvailableShopper`, `getInterruptCandidateShopper`, `reassignIfMostUrgent`, `autoAssignNextOrderTo`, `tryAssignToIdleShopper`, `handleNewOrderPlacement`, `handleRushOrderPlacement` outright - every one of these now has a server-side equivalent in `functions/auto-assignment/src/main.js`. `updateShopperAvailability` was cut down to just the `isAvailable` write itself (previously ~80 lines implementing both the "becoming available" and "becoming unavailable mid-order" branches inline). `assignOrderToShopper`, `clearCurrentOrder`, and `swapCurrentOrder` (manual claim/swap - a human decision, deliberately out of scope, see the permission-scope decision above) are unchanged.
- `CheckoutScreen.tsx`: the fire-and-forget `handleRushOrderPlacement`/`handleNewOrderPlacement` calls after `createOrder()` are gone - the order's own `create` event is the trigger now, nothing needs to be called.
- `OrderCompletionScreen.tsx`: the explicit `autoAssignNextOrderTo()` call (and the synchronous "Nice work! A new order has been assigned" alert built on its result) after `clearCurrentOrder()` is gone, for the same reason described next.

**The one real behavioral consequence, caught by TypeScript before it shipped, not by inspection:** `updateShopperAvailability` used to return the freshly auto-assigned order synchronously (`result.assignedOrder`), and `ShopperDashboardScreen.handleStatusChange` used that to show its own instant `NewAssignmentModal` the moment a shopper toggled Available. Once assignment moved server-side and asynchronous, there's no synchronous result left to return - removing the field from the return type (rather than leaving it always-`null`, which would have quietly broken the feature while looking unchanged) turned every read of `result.assignedOrder` into a compiler error, `npx tsc --noEmit` catching every affected call site by construction instead of by memory or grep. The fix wasn't a workaround: `ShopperAssignmentContext` already had a general realtime-driven "new assignment" detector (`checkNewAssignment`, watching for the shopper's own `currentOrderId` going from empty to set) built for the *other* case this problem already had - an order landing on an idle shopper with no toggle involved. That detector needs no changes to also cover the toggle case; the two paths and their `acknowledgeOwnAssignment` coordination handshake (needed only to stop them double-firing for the same assignment) collapse into the one that already existed. Same fix pattern applied to `OrderCompletionScreen`: its own "new order assigned" alert (also built on a synchronous result that no longer exists) was removed outright rather than reworked, since `ShopperAssignmentContext`'s modal already covers it.

**Verified live in the running app (dual-emulator, 2026-09-12), not just REST this time:** rebuilt and relaunched on both AVDs, signed in as the shopper test account. Toggling Unavailable while holding order `#9397E054` correctly released it (dashboard flipped to "No tasks assigned," the available-tasks count went 0→1) - confirmed live over the dashboard's existing realtime subscription, no manual refresh. Toggling back to Available reassigned the same order and popped `NewAssignmentModal` reading "New Order Assigned - #9397E054" - fired entirely by `ShopperAssignmentContext`'s realtime subscription, with no client-side assignment code anywhere in the call path. `npx tsc --noEmit` and `npx eslint .` both clean after the refactor (same 14 pre-existing style warnings as before, 0 errors).

**Consequences / left open:** The permission-tightening gap named in the primer is unchanged and still open - flagged, not fixed, by explicit choice. The larger write-path lockdown (routing every Orders/ShopperStatus write through Functions) remains a clearly-scoped, separate future project if full lockdown is ever wanted, not something this pass started. `functions/auto-assignment/scripts/deploy.js` is the reproducible path to redeploy the Function after any future change to `src/main.js` - no Appwrite CLI needed, same dev API key already in `.env` (now with the widened Functions/Documents scopes this work required).

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## Cookie-fallback `getItem` error: the real fix, superseding "left as-is"

**Context:** The Realtime migration entry above documented the `window.localStorage`-doesn't-exist-in-RN console warning as "known, harmless... left as-is rather than papering over it with a suppression." That was the right call at the time given the options actually considered (all of them - a message-substring suppression, a `window.localStorage` polyfill - genuinely were bandaids, either hiding future unrelated errors or feeding the SDK a decoy it couldn't tell apart from the real thing). This entry replaces that decision once a *third* option was identified: fixing the actual gap in the SDK's own code, not the symptom of it.

**The actual defect, precisely:** `node_modules/appwrite`'s installed SDK (21.5.0) touches `window.localStorage` in four places. One (`prepareRequest`, cookie-fallback header on outgoing requests) and one (`Realtime.handleResponseConnected`'s cookie write-back) are already guarded with `typeof window !== 'undefined' && window.localStorage` - proof the SDK's own authors know this check is necessary in some environments. Two read sites - `Client`'s own internal `onMessage` handler for the `'connected'` event, and `Realtime.handleResponseConnected`'s session lookup (the one actually firing in this app, confirmed by the exact console.error text matching) - were missing that same guard entirely. In RN, `window` exists but `window.localStorage` doesn't, so both throw `TypeError: Cannot read property 'getItem' of undefined` on every fresh Realtime connection. Both throws happen to be caught somewhere upstream (one by `handleResponseConnected`'s own try/catch, one by a broader catch around the whole `onMessage` handler) - which is *why* this was only ever cosmetic, not a functional bug - but the gap was real either way, just accidentally non-fatal.

**Decision:** Patched the SDK directly with `patch-package`, adding the exact same guard the SDK already uses elsewhere to the two missing sites, across all three shipped builds (`dist/{esm,cjs,iife}/sdk.js` - RN/Metro resolves `dist/cjs/sdk.js` via `package.json`'s `"main"` field, since there's no `"react-native"` field and no `"module"`-first resolution here, but all three were patched for correctness regardless of which one actually loads). `patch-package` added as a dev dependency, `patches/appwrite+21.5.0.patch` committed, and `"postinstall": "patch-package"` added to `package.json` so the fix reapplies automatically after every `npm install` - verified by deleting `node_modules/appwrite` entirely, reinstalling vanilla, and confirming `patch-package` reapplied both guards correctly with no manual step.

**Why this isn't the same class of fix as the suppression/polyfill options rejected earlier:** those options left the underlying gap in place and either hid its symptom or fed the SDK fake data to stop it from noticing. This patch makes the vulnerable line never execute in an environment without `localStorage` - the exact same outcome the SDK's own author already chose for the other two touchpoints, just extended to the two they missed. Nothing is hidden; if a genuinely different error ever occurs in this exact spot, it will still surface normally, because the guard only skips the `localStorage` read itself, not the surrounding error handling.

**Verified live (2026-09-12, dual-emulator):** rebuilt with the patched SDK, relaunched the app, and drove the *exact* originally-reported scenario - Settings → Logout → confirm - end to end. `adb logcat` showed **zero** occurrences of "cookie fallback" (or `localStorage`, or any `LogBox` mention) across the whole flow, compared to it appearing on every single fresh Realtime connection before the patch (confirmed moments earlier via the same relaunch-and-check method, still throwing pre-patch). `npx tsc --noEmit` and `npx eslint .` both clean afterward (same 0 errors as before this change).

**Consequences / left open:** This is a local patch to a third-party dependency, not an upstream fix - it needs to be regenerated (`npx patch-package appwrite`) if the `appwrite` version is ever bumped, since the exact line numbers/text it targets could shift. Filing the equivalent fix upstream against the Appwrite JS SDK's own repo (`npx patch-package appwrite --create-issue` scaffolds exactly this) would let a future SDK release make the local patch unnecessary entirely - not done as part of this pass, since it wasn't asked for, but a natural next step if this project's maintainer wants to close the loop with upstream.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## Customer arrivals: a live badge and a non-blocking toast, closing a real gap in the Dashboard's realtime wiring

**Context:** Asked directly why a customer marking themselves arrived doesn't pop up a notification for the shopper "such as when an order is assigned." Investigating turned up two separate facts worth separating: one was a deliberate design choice from when Customer Check-ins was originally built (Phase 4), the other was a real, unintentional gap nobody had named until now.

**The deliberate part - why arrivals were never going to get a modal like `NewAssignmentModal`:** this app already runs two different notification patterns side by side. `NewAssignmentModal`/`OrderInterruptedModal` are for something addressed to *one specific shopper* who needs to accept/decline - a blocking popup makes sense because exactly one person needs to act. `AvailableTasksScreen`/`DropOffsScreen`/`CustomerCheckInsScreen` are a shared-queue pattern instead - a count badge plus a live list, because the underlying thing (an arrival, same as an unclaimed order) isn't addressed to anyone in particular; any on-duty shopper can act on it, matching `arrivalService.ts`'s own docstring describing the flow as generic "STAFF." A modal firing identically on every one of several active shoppers' screens for the same single arrival would be the wrong notification shape entirely, not a lesser version of the right one.

**The real gap - the Dashboard's badge itself wasn't actually live.** Checked the code directly rather than assuming: `ShopperDashboardScreen`'s `useFocusEffect` already had realtime subscriptions for `shopperStatus` and `orders` (from the earlier Realtime migration), but never one for `subscribeToCustomerArrivals` - so the "Customer Check-ins" count only ever refreshed on focus (navigating away and back). A shopper sitting on the Dashboard when a customer arrived got no signal at all, live or otherwise - not even a badge tick - which is inconsistent with how live the rest of the app already feels, and not something anyone had chosen on purpose; it just wasn't wired up when that screen was built.

**Decision:** Two additions, matching the shared-queue pattern rather than replacing it with a modal:
1. **Live badge:** added `subscribeToCustomerArrivals` to `ShopperDashboardScreen`'s existing focus-scoped subscription set, refreshing the count on every arrival create/update/delete. Deliberately *not* filtered to this shopper (unlike the `shopperStatus`/`orders` subscriptions there) - Customer Check-ins is store-wide, so every arrival matters to the count regardless of who's active.
2. **Non-blocking toast:** new `NewArrivalToast` (`src/components/shopper/NewArrivalToast.tsx`), a `Snackbar` mirroring `UrgentOrderToast`'s existing non-blocking treatment, wired into `ShopperAssignmentContext` (already the one place that watches live, app-wide, regardless of which shopper screen is open) via a new `subscribeToCustomerArrivals` handler filtered to *create* events with `status: 'waiting'` only - not the update `CustomerCheckInsScreen`'s own "Hand Off Order" action makes, since this toast means "someone just arrived," not "an arrival's status changed." Includes a "View" action (mirroring the customer-side `OrderReadyToastProps`) that navigates straight to Customer Check-ins via `useNavigation()`, newly added to this context (confirmed safe: `ShopperAssignmentProvider` is mounted inside `AppNavigator`'s `NavigationContainer`, same as the customer-side context already doing this).

**Verified live (2026-09-12, dual-emulator + direct REST writes to simulate the customer's tap, same technique as the auto-assignment work above):** with the shopper sitting on the Dashboard the whole time, no navigation - a fresh `CustomerArrival` document appearing via REST ticked the badge live (1→2→3 across three test arrivals) and popped `NewArrivalToast` reading "Rush Tester has arrived for pickup - #77247401." each time. Tapping "View" navigated correctly to Customer Check-ins, showing the live list with the right vehicle/parking-note details already present. Deleting the test arrivals afterward ticked the badge back down live, confirming the subscription isn't create-only. `npx tsc --noEmit` and `npx eslint .` both clean (0 errors, same 15 pre-existing warnings).

**Consequences / left open:** The toast fires identically for every on-duty shopper, same as the badge already did and same as `UrgentOrderToast` already does for urgent orders - not scoped to "whoever's most free," since this app has no per-shopper targeting concept for store-wide queue items and building one wasn't asked for here. If multiple shoppers are active, everyone sees the same toast for the same arrival - consistent with the existing shared-queue pattern, not a new inconsistency introduced by this change.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## Arrival hand-off corrected: a targeted modal with a timeout and reassignment, superseding the store-wide toast

**Context:** Direct correction to the entry immediately above. The store-wide toast was built on a misunderstanding of the intended design - the actual model (matching a real curbside-pickup app the user has used) is closer to order assignment than to a shared queue: an arrival is addressed to *one specific shopper* (whoever shopped the order - `Order.shopperID` is already exactly that, no new targeting concept needed), shown as a blocking modal requiring an explicit accept/decline, and if that shopper doesn't respond within a timeout, they're marked unavailable and the hand-off reassigns to the next available shopper. The live badge from the entry above is unaffected and stays - only the *notification* mechanism (toast → targeted modal) was wrong.

**Why a timeout mechanism needs a scheduled Function, not a client-side timer:** the timeout has to fire even if the addressed shopper's app is backgrounded or closed - a `setTimeout` in the React tree can't do that. `functions/auto-assignment` (already event-triggered for order/shopper-status assignment - see the two entries above) gained a fourth trigger: a `* * * * *` cron schedule (every minute - the finest granularity standard cron supports), running `handleScheduledSweep()`. The actual timeout is 60 seconds (user's choice, weighing "customer shouldn't wait long" against "a shopper mid-task needs a moment to check their phone"), so in the worst case a stale arrival is caught 60-119 seconds after crossing the timeout, not at exactly 60s - a real, named limitation of cron's 1-minute floor, not an implementation shortfall.

**Decision, in three parts:**
1. **Targeting:** `ArrivalNotificationModal` (replaces `NewArrivalToast`, deleted) is shown only to the shopper `ShopperAssignmentContext`'s `handleArrivalEvent` finds via `Order.shopperID` matching this session's own `shopperId` - checked on every `CustomerArrivals` create *or update* event (not create-only; a reassignment landing on a new shopper is an update to the same document, and needs to reach them the same way a fresh arrival does). Accept ("Hand Off Order") stamps the arrival `in_progress` and navigates to Customer Check-ins to complete the physical hand-off later; decline ("Unavailable", same label and same-shaped action as `NewAssignmentModal`'s decline) calls a new `releaseArrivalHandoff()` (orderService.ts) that clears just `Order.shopperID`, deliberately not going through `updateShopperAvailability()` - see below.
2. **Reassignment:** a new `reassignStuckArrival()` helper in the Function (shared by all three trigger origins - decline, timeout, and retry-on-later-sweep) finds the order's still-`waiting` arrival and hands it to the next idle shopper via the same `getNextAvailableShopper()` already used for order assignment, transferring `Order.shopperID` to them (the user's explicit choice - the new shopper becomes the order's shopper of record, matching how every other reassignment in this app already works).
3. **Timeout → unavailable:** `handleScheduledSweep()` finds arrivals stuck `waiting` past 60s and marks that shopper `isAvailable: false` - the resulting `shopperStatus` event reaches `handleShopperWentUnavailable` (already existing), which now also checks the shopper's `ready_for_pickup` orders for stuck arrivals to reassign, independent of whether they were also mid-shopping something else.

**Three real bugs found live-testing this, not while writing it - each fixed, not worked around:**
1. **`handleShopperWentUnavailable`'s release step had no status guard.** It unconditionally forced any `currentOrderId` order back to `status: 'pending'` - fine when that field genuinely points at a shopping-stage order, but `currentOrderId` is normally cleared the moment an order reaches `ready_for_pickup` (`OrderCompletionScreen`'s `clearCurrentOrder()`) in a *separate*, non-atomic write from `completeOrder()` itself. A crash between those two calls - or, as actually happened here, a test script forcing an order to `ready_for_pickup` via direct REST without also clearing `currentOrderId` - leaves it stale, and the old code would have silently corrupted an already-completed order back into looking like a fresh unclaimed one the moment that shopper went unavailable. Fixed by fetching the order first and only releasing if its status is still `'assigned'` or `'shopping'`; otherwise the stale pointer is cleared and the order is left untouched. Caught only because a live test happened to combine "shopper timed out" with "their `currentOrderId` was stale" - not something reading the code in isolation would have surfaced.
2. **Decline had no exclusion, so it could hand the arrival straight back to the same shopper who just declined it.** Declining deliberately doesn't mark the shopper unavailable (see below) - they can easily still be idle immediately after, which is exactly what `getNextAvailableShopper()` looks for, with no memory of who just said no. Confirmed live: rigged two shoppers' `lastActiveTimeStamp` so the decliner would be picked *first* without a fix, then verified the reassignment correctly skipped them once the fix was in. Fixed with a new `declinedByShopperID` field on `CustomerArrival` (a genuine live-schema addition, not a repurposed existing field - `interruptedAt`/`interruptReason` were considered and rejected for this, since stamping a shopperID into a field named and previously used for a human-readable interrupt reason would have been confusing for an unrelated purpose), written by a new `recordArrivalDecline()` before `releaseArrivalHandoff()` runs, read by `reassignStuckArrival()` as an exclusion, and reset to `null` once someone new is holding the arrival (deliberately remembers only the single most recent decliner, not a full history - a named scope limit, not an oversight).
3. **A stale `pendingArrival` referencing an already-deleted arrival threw a raw `AppwriteException` on accept/decline.** Surfaced by this session's own rapid REST-driven test scripts (delete-then-recreate within seconds - not a sequence a real customer produces), but a stale modal outliving its underlying document is still a real reachable state. Fixed by treating a "could not be found" failure on either action as a silent no-op (clear the modal) rather than surfacing the raw error - any other failure (network, permissions) still alerts normally.

**Verified - a mix of live UI and direct function-execution-log inspection, since RN's New Architecture routes `console.*` to React Native DevTools, not `adb logcat`, in this project's setup (worth knowing for next time - lost time this session before realizing it):**
- **Targeted modal, create path:** confirmed twice via screenshot, `ArrivalNotificationModal` showing the correct order/customer for a freshly-created arrival, on the addressed shopper's device only.
- **Live badge:** unaffected by this change, still ticking live (already verified in the entry above).
- **Decline → release without status corruption → reassignment:** confirmed via the UI (tapped "Unavailable", watched `Order.shopperID` clear via REST) and via the rigged-exclusion test described in bug #2 above.
- **Timeout → unavailable → cascade retry across multiple shoppers:** confirmed entirely via function execution logs across several real minutes of wall-clock time (not simulated) - shopper A timed out and was marked unavailable, the immediate reassignment attempt found no one free and logged "left stuck," the next two scheduled sweeps retried and still found no one, and once shopper A themselves became available again the very next sweep successfully reassigned the arrival to them - the full retry-until-someone's-free loop the design calls for, caught happening organically while this session was mid-debugging something unrelated, not engineered as a test.
- `npx tsc --noEmit` and `npx eslint .` both clean (0 errors, same 15 pre-existing warnings) after every change in this entry.

**Consequences / left open:**
- A shopper holding more than one `ready_for_pickup` order that both get arrivals close together will only ever see a modal for whichever arrived most recently - `pendingArrival` isn't a queue. Matches how `NewAssignmentModal`'s `pendingAssignment` already behaves for the same reason; not a new inconsistency.
- This session's own REST-driven test methodology (directly POSTing an order already in `ready_for_pickup` status, bypassing the real checkout→shopping→completion lifecycle) tripped the Function's *own* `orders` create-event handler (`handleNewOrderPlacement`, which assumes any newly created order is `pending`+unassigned - true for every order the real app ever creates, never true for a test script inserting one directly at `ready_for_pickup`). No idle shopper happened to exist at the moment this test order was created, so it was a near-miss rather than an observed corruption - but it means future live testing of arrival hand-off should `PATCH` an existing, normally-created order into `ready_for_pickup` rather than `POST` a new one directly in that status, to avoid re-tripping this same test-only edge.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## Permission tightening: the full lockdown plan for Orders/ShopperStatus/CustomerArrivals (planned, not yet implemented)

**Context:** The "Decision on permission scope" entry above deliberately left this open, naming it "a multi-session project of its own." Picking it up now as a planning pass - the actual permission change and every write-path migration it requires are sized correctly before any of it ships, rather than discovering the scope mid-implementation. User explicitly chose the full lockdown (not the smaller "just close the remaining client-side races" alternative that was also on the table), and chose to fold `CustomerArrivals` into it alongside `Orders`/`ShopperStatus` - it wasn't named in the original primer, but has the identical structural problem (`declinedByShopperID` and the accept/complete status stamp are exactly the kind of "should only a validated actor write this" fields the rest of this effort is about).

**Correction to how the original primer framed the fix:** it's not "grant the Function permission to write these fields." Appwrite's Role-based collection permissions only gate session-based/client-SDK requests; a Server SDK request authenticated with an API key (exactly how the Function writes, via its own dynamically-generated per-execution key - see the auto-assignment primer's scopes discussion) bypasses collection-level Role permissions entirely and is governed only by that key's own `scopes`. The Function needs no Role grant on these collections at all - it already writes today with `update("any")` in place, and will keep writing identically once that's removed. The entire change is subtractive: remove client Update, change nothing about how the Function itself authenticates.

**Live-verified current state (read-only checks, 2026-09-13; a `TablesDB.updateTable` no-op write-back against `Orders` also confirmed the dev key's newly-granted `tables.write` scope actually works before any real change was made):**
```
Orders:            ["create(\"any\")","read(\"any\")","update(\"any\")"]
ShopperStatus:      ["create(\"any\")","read(\"any\")","update(\"any\")"]
CustomerArrivals:   ["create(\"any\")","read(\"any\")","update(\"any\")"]
```
All three identical, `rowSecurity: false` on all three (no per-document override anywhere to complicate this).

**Target state, all three collections:**
```
["create(\"any\")","read(\"any\")"]
```
`create` and `read` are unchanged - this work is exclusively about who can *mutate* existing documents, not who can create or see them. `update` is removed entirely, for every client role, on all three collections. There is no narrower Role-based `update` grant to add in its place (no field-level permissions, and the Function doesn't need a Role grant per the correction above) - once `update` is gone, every remaining legitimate write has to go through a Function execution instead of a direct SDK call.

**Full write-path inventory - every direct client `updateDocument` call against these three collections today, and what has to replace each one before its collection's `update` permission can be removed:**

*Orders* (`src/services/orderService.ts` unless noted):
| Current function | Caller(s) | Field(s) written | Planned replacement action |
|---|---|---|---|
| `assignOrderToShopper` | `TaskDetailScreen` (manual claim) | `shopperID`, `autoAssigned`, `status` | `claimOrder` (paired with ShopperStatus write below, one Function action) |
| `unassignOrder` | `shopperStatusService.swapCurrentOrder` (manual swap, releasing the previous order) | `shopperID`, `status`, `autoAssigned` | folded into `swapOrder` |
| `releaseArrivalHandoff` | `ShopperAssignmentContext` (decline arrival hand-off) | `shopperID` | `declineArrivalHandoff` (paired with the CustomerArrivals write below) |
| `cancelOrder` | `OrderDetailScreen` (customer cancel) | `status` | `cancelOrder` action |
| `respondToSubstitution` | `OrderDetailScreen` (customer approve/reject) | `itemIssues` (read-modify-write) | `respondToSubstitution` action |
| `updatePickedItems` | `ShoppingScreen` | `pickedItems` | `updatePickedItems` action |
| `updateItemIssues` | `ShoppingScreen` | `itemIssues` | `updateItemIssues` action |
| `startShopping` | `ShopperDashboardScreen`, `TaskDetailScreen` | `status` | `startShopping` action |
| `completeOrder` | `DropOffsScreen`, `OrderCompletionScreen`, `CustomerCheckInsScreen` | `status` (to `ready_for_pickup`/`out_for_delivery`/`completed`) | `completeOrder` action |

*ShopperStatus* (`src/services/shopperStatusService.ts`):
| Current function | Caller(s) | Field(s) written | Planned replacement action |
|---|---|---|---|
| `updateShopperAvailability` | `ShopperDashboardScreen` (toggle), `ShopperAssignmentContext` (decline-assignment path) | `isAvailable` | `toggleAvailability` action |
| `assignOrderToShopper` | `TaskDetailScreen` (manual claim) | `currentOrderId` | folded into `claimOrder` |
| `clearCurrentOrder` | `OrderCompletionScreen` (after `completeOrder`) | `currentOrderId` (cleared) | `releaseAfterCompletion` action |
| `swapCurrentOrder` | `TaskDetailScreen` (manual swap) | `currentOrderId` | `swapOrder` action (also releases the previous order via the Orders-side write above) |

*CustomerArrivals* (`src/services/arrivalService.ts` - `recordArrival` is a `create`, unaffected by this change and excluded here):
| Current function | Caller(s) | Field(s) written | Planned replacement action |
|---|---|---|---|
| `updateArrivalStatus` | `ShopperAssignmentContext` (accept → `in_progress`) | `status` | `acceptArrivalHandoff` action - authorized only for the shopper `Order.shopperID` currently names |
| `updateArrivalStatus` | `CustomerCheckInsScreen` (complete hand-off) | `status` | `completeArrivalHandoff` action - authorized for **any on-duty shopper**, deliberately looser than accept (see README: "Any on-duty shopper can also complete a hand-off directly from Customer Check-ins regardless of who's currently targeted") |
| `recordArrivalDecline` | `ShopperAssignmentContext` (decline) | `declinedByShopperID` | folded into `declineArrivalHandoff` |

**Why `updateArrivalStatus` becomes two different actions, not one:** it's the same function today, but accept and complete-hand-off have genuinely different authorization rules (accept: only the targeted shopper; complete: any on-duty shopper), and a single generic `updateArrivalStatus` action would have to reimplement that branch inside the Function anyway. Naming them as two actions up front keeps each one's authorization check simple and auditable instead of one action with an internal "which caller am I" branch.

**Planned Function actions, final list (13, after grouping the paired Orders+ShopperStatus writes into single atomic actions):** `claimOrder`, `swapOrder`, `declineArrivalHandoff`, `acceptArrivalHandoff`, `completeArrivalHandoff`, `releaseAfterCompletion`, `completeOrder`, `cancelOrder`, `respondToSubstitution`, `updatePickedItems`, `updateItemIssues`, `startShopping`, `toggleAvailability`. Each becomes an HTTP-triggered execution on the existing `functions/auto-assignment` Function (still one Function, same reasoning as the original "why one function" note at the top of `main.js` - shared helpers, shared deploy/scope, no per-trigger billing benefit to splitting), dispatched by an `action` field in the execution's request body rather than by URL path. `claimOrder` and `swapOrder` get the same "still actually available" guard `reassignStuckArrival()` already uses, since a manual claim is exactly the kind of read-then-write action that's been racy this whole time - moving it server-side finally closes that race too, not just the forgery gap.

**Caller-identity spike: confirmed (2026-09-13), in two parts.**

*Part 1 - what Appwrite hands the Function about the caller, and what it doesn't:* a throwaway diagnostic branch (`payload.action === '__whoami_spike'`, deleted after) echoed back `req.headers` from a real execution. Two things settled, neither guessed at:
- `functions.update`'s `execute` permission **cannot be scoped to `Role.users()` on this Appwrite plan** - a live attempt returned `Missing "execute" permission for role "users". Only ["any","guests"] scopes are allowed`. There is no platform-level way to say "only logged-in users can invoke this Function" here; it's `any` (open to literally anyone) or effectively closed. `deploy.js` now explicitly sets `execute: []` (closed) with a comment recording why, rather than leaving it unset and ambiguous.
- With execute opened to `any` for the test, **no caller identity is forwarded automatically** - the request headers contain only the Function's own ephemeral per-execution key and infrastructure metadata (country/IP/trigger), nothing naming who called it. The one header that looked promising (`authorization: Basic ...`) decoded to `opr:<token>` - Appwrite's internal runtime-executor auth, unrelated to the calling user.

*Part 2 - proving the standard fix actually works, from the real app, not a script:* the documented Appwrite pattern is client-side `account.createJWT()`, the JWT passed in the execution body, verified inside the Function via a fresh `Client().setJWT(jwt)` + `Account.get()`. A script-based attempt to simulate this hit a real wall worth recording on its own: Appwrite never returns a usable session secret in a login response's JSON body (confirmed via raw REST) - only via an httpOnly cookie, or for cookie-less clients like this RN app, the `x-fallback-cookies` response header (the exact mechanism the "Cookie-fallback getItem" patch entry above exists for). Replaying that secret from a standalone script still resolved as `guests`, not the real user - sessions minted this way aren't genuinely usable outside a real client context, at least not without extracting and replaying a live user's cookie by hand, which is exactly the kind of thing to *not* casually script.

So the actual test ran from the real app instead: a temporary long-press handler on `ShopperDashboardScreen`'s greeting (removed after), using the app's own already-authenticated session, called `account.createJWT()` and invoked the Function directly. Live result, exact match for the signed-in test shopper:
```json
{"ok":true,"resolvedUser":{"id":"6a8324f40015b73e4ee8","email":"shopper.tester@example.com","name":"Shopper Tester"},"jwtError":null}
```
**Confirmed: client-side JWT + server-side `Account.get()` verification is the correct, working mechanism** for every one of the 13 planned actions' authorization checks. Since execute can't be scoped to users-only (part 1), the real design is: `execute: [Role.any()]` permanently once this work actually ships, with every action responsible for its own JWT verification inside - not a workaround, this is Appwrite's own intended pattern for exactly this situation.

**Still to account for, now that the mechanism itself is proven:**
- Client-side latency change: a direct `updateDocument` call becomes a Function execution round-trip (cold-start-prone) - worth setting expectations for anything currently tap-and-go, like manual claim.
- Every action needs its own authorization logic beyond "is the JWT valid" - e.g. `acceptArrivalHandoff` additionally has to check the resolved user's ID against `Order.shopperID`, `completeArrivalHandoff` against "is this shopper on duty" - the JWT proves *who*, not *are they allowed to do this specific thing*.

**Rollout order (this sequencing is the part that keeps the app from breaking mid-migration):**
1. Build and deploy each Function action, one at a time, verified against the live backend directly (REST/SDK, same technique used throughout this project) before any client code changes.
2. Cut each client call site over to call its action instead of writing directly - **while `update` permission is still `"any"`** on all three collections, so a bug in a newly-built action degrades to "feature doesn't work," not "feature is unreachable," and is trivially reversible by reverting the one client call site.
3. Live-verify every cut-over call site in the dual-emulator setup, the same way every prior phase of this app has been verified.
4. Only once all 13 actions are built, deployed, cut over, and live-verified - remove `update` from `Orders`, `ShopperStatus`, and `CustomerArrivals` in that order, as the last step, not the first.

**Consequences / left open (of the plan itself, before any of it is built):** This is sized as several sessions' worth of work, consistent with how it was originally flagged - 13 new Function actions and 6+ screens/contexts to cut over. The caller-identity mechanics are no longer an open unknown (see above) - the next real step is writing the first action (`claimOrder` is the natural start, since it's also the one path that's been racy this whole time, not just forgeable) with its JWT check and permanently opening `execute: [Role.any()]` as part of that first deploy, not before. Nothing beyond the spike has been implemented yet; this entry exists so the next session (or the next hour of this one) has an exact, already-reasoned-through target instead of re-deriving the write inventory or the permission mechanics from scratch.
- The `declinedByShopperID` live-schema addition was made directly via the project's dev API key (same technique as every other live schema change in this log), not through any migration tooling - there is none in this project.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## claimOrder: the first Permission-tightening action, built, shipped, and a real bug found live

**Context:** First implementation pass on the plan two entries above. `execute: [Role.any()]` is now permanently live on `functions/auto-assignment` (not a spike anymore - `deploy.js` sets it deliberately, with every action responsible for its own JWT-based authorization via `resolveCaller()`), and `claimOrder` replaces `TaskDetailScreen`'s manual-claim branch, which used to make three separate, unguarded client writes (`assignOrderToShopper` on Orders, `assignOrderToShopper` on ShopperStatus, `startShopping`) with no check that the order was still actually unclaimed by the time each landed.

**Decision:** `handleClaimOrder` in `main.js` re-fetches the order and the caller's `ShopperStatus` fresh, inside the one execution, and rejects (409) if the order is no longer `pending`+unassigned or the shopper already has a `currentOrderId` - closing the same read-then-write race the original auto-assignment primer described for the automatic path, now for manual claim too. On success it reuses the existing `assign()` helper (`autoAssigned: false`) plus one more write to `status: 'shopping'`, matching the client's old two-step result in one server-side execution instead of three unguarded client round trips. Client side, `src/services/functionActionService.ts` is new - a generic `callFunctionAction()` (mint a JWT, invoke the execution, unwrap the JSON result) that every future action will reuse, plus a thin `claimOrder()` wrapper. `TaskDetailScreen`'s `'claim'` branch now calls that instead of the three old writes; `assignOrderToShopper`/`assignOrderInShopperStatus` imports there are gone.

**A real, pre-existing bug found only by live-testing this, not writing it:** first live attempt succeeded inside the Function (confirmed via its own execution log: `claimOrder: <id> claimed by <shopperID>`) but the order was back to `pending`/unassigned moments later. Execution logs showed why: `assign()`'s `ShopperStatus` write (`currentOrderId: orderId`) fires the same `shopperStatus` update event the entrypoint already listens to, and its dispatch condition (`payload.isAvailable === false`) matches on **any** update where `isAvailable` happens to be false - not specifically a transition into it, which isn't distinguishable from a single event payload snapshot at all. That re-triggered `handleShopperWentUnavailable`, which saw a `currentOrderId` pointing at a freshly `assigned` order and - correctly, by its own logic - released it right back to pending.

This was never a bug `claimOrder` introduced - the *old* three-write client sequence had the exact same exposure, just never live-tested in the one state that actually triggers it. And that state turns out to be the realistic one: the Function auto-grabs any pending order the instant a shopper goes idle+available (sub-second, confirmed by execution timestamps ~300-800ms apart), which means there's essentially no UI-reachable window where "available, idle, pending order exists" survives long enough for a human to tap Claim first - manual claim is, in practice, almost always exercised while the shopper is marked Unavailable. So `handleClaimOrder` deliberately does **not** guard on `isAvailable` (that would make the feature's one realistic path always fail); instead `assign()` now also sets `isAvailable: true` on its `ShopperStatus` write - a no-op for every automatic-assignment caller (they already required `isAvailable === true` to be found as a candidate in the first place) and the actual fix for manual claim, both resolving the spurious re-trigger and restoring the correct invariant (a shopper actively holding an order should read as available/on-duty, same as every other assignment path already guarantees).

**Verified live (2026-09-13, dual-emulator + direct REST/execution-log inspection):**
- Placed a real order via checkout while the test shopper was Unavailable (so it stayed `pending`+unassigned - confirmed via REST before proceeding).
- First attempt: claim succeeded per the Function's own log, then was silently reverted by the bug above - caught immediately, not assumed away.
- After the `assign()` fix and redeploy: retried the identical steps (fresh app restart, Pick Tasks → order → "Claim & Start Shopping"). Confirmed via REST immediately after: `Order.status: "shopping"`, `shopperID` set to the shopper, `autoAssigned: false`; `ShopperStatus.isAvailable: true`, `currentOrderId` set - and confirmed *stable* this time (the one resulting `shopperStatus` event execution logged nothing, correctly inert). App itself landed cleanly on the Shopping screen's item checklist, matching the button's "Claim & Start Shopping" label end to end, not just the backend data.
- `npx tsc --noEmit` and `npx eslint .` both clean (0 errors, same 15 pre-existing warnings) after every change in this entry.

**Consequences / left open:** `claimOrder` is the first of 13 planned actions - `swapOrder` is the natural next one (shares `assign()`/`release()`, and the same `isAvailable` fix applies there too, unverified until built). The `assign()` fix is a shared helper change, so every future action that reuses it inherits the fix automatically - worth remembering *why* it's there (the WHY-comment on `assign()` itself) rather than treating it as an unexplained extra field if this code is touched again later.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## What Appwrite's Role.any() actually means (a primer)

**Context:** Asked directly whether `Role.any()` - now permanently set on the auto-assignment Function's `execute` permission - is the same kind of thing as "giving a customer or shopper account permissions" in this app's own sense. It isn't, and the difference is worth writing down precisely, the same way the Jest and auto-assignment primers above exist for concepts worth being able to explain from scratch.

**What Appwrite's permission system actually understands:** a small, fixed vocabulary of *roles*, each produced by a static helper on the `Role` class as a plain string Appwrite checks a request against:
- `Role.any()` → `"any"` - literally anyone, including a request with no login at all (a guest).
- `Role.guests()` → `"guests"` - specifically unauthenticated requests.
- `Role.users()` → `"users"` - any authenticated user, regardless of which one. Confirmed live, earlier in this same entry's spike, that this specific role is rejected for this Function's `execute` permission on this Appwrite plan - only `any`/`guests` are allowed here.
- `Role.user(id)` → `"user:<id>"` - one specific Appwrite Auth user.
- `Role.team(id)` / `Role.label(name)` - membership in an Appwrite Team or a label tag, if the project has set those up (this project never has).

That's the entire vocabulary. Nothing else exists for Appwrite to check a caller against.

**Why "customer" and "shopper" aren't anywhere in that list:** those are this app's *own* concept, not Appwrite's - a `role` field on a document in the `Users` collection, set once at signup (`AuthContext.tsx`, `role: 'shopper' ? ...`). Appwrite's permission engine has no visibility into that field at all when evaluating a permission check - to Appwrite, a shopper and a customer are both just `Role.user(<their own Auth ID>)`, indistinguishable at the permission layer, unless a project separately sets up Teams/Labels and tags every account accordingly (not done here, and not something this work needed).

**What this means concretely for `execute: [Role.any()]` on `functions/auto-assignment`:** Appwrite itself imposes zero restriction on who can even attempt to invoke the Function - a shopper, a customer, or a request with no login at all can all reach it. That's exactly why `resolveCaller()`'s JWT verification *inside* the Function's own code is doing the real authorization work, not Appwrite's permission system - and it's also why any future action that needs to tell "a shopper did this" from "a customer did this" has to check the resolved caller's own `Users` document `role` field itself, in code, the same way any other app-level authorization decision gets made here. Appwrite's `Role.*` primitives could never express that distinction directly, with or without this Function.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## swapOrder: the second Permission-tightening action, built and verified clean (no new bugs this time)

**Context:** Second implementation pass on the plan two entries above, following directly from `claimOrder`. Replaces `TaskDetailScreen`'s `'swap'` branch (`swapCurrentOrder` in `shopperStatusService.ts`), which released a shopper's current order and claimed a new one via four sequential, unguarded client writes.

**Decision:** `handleSwapOrder` in `main.js` takes only the new order's ID from the client - unlike the old `swapCurrentOrder`, which took `previousOrderId` as a caller-supplied parameter and trusted it outright. The Function instead derives which order to release from the caller's own `ShopperStatus.currentOrderId`, read fresh server-side - a real correctness improvement, not just a port: a forged `previousOrderId` under the old design could have released an order that was never actually the caller's to release, since nothing checked it matched their real current order. Rejects (409) if the shopper has no active order to swap from, if `newOrderId` equals their current one, or if the target order is no longer `pending`+unassigned - same shape of guard as `claimOrder`. On success: `assign()` the new order first (claims it, starts it via a follow-up `status: 'shopping'` write, and - inheriting `claimOrder`'s fix - sets `isAvailable: true`), *then* `release()` the previous one, in that order deliberately, so a failure partway through never leaves the shopper holding neither order, and so the previous order's release-triggered `handleOrderReleased` search for an idle shopper can't hand it right back to the same shopper who just swapped off it (their `ShopperStatus.currentOrderId` is already pointing at the new order by then). Client side: `swapOrder(newOrderId)` added to `functionActionService.ts`, `TaskDetailScreen`'s `'swap'` branch now calls it - `shopperActiveOrderId` stays client-side only to gate the button's visibility, no longer trusted for the actual release.

**Verified live (2026-09-13/14, dual-emulator + REST + execution logs) - clean on the first real attempt, no bug this time:** with the test shopper already holding order `#B28C25C2` (from the `claimOrder` entry above) and every other test shopper busy, placed a second real order (`#D47E9F1F`, Romaine Lettuce) via checkout - confirmed `pending`/unassigned via REST before proceeding, same discipline as before. Navigated to Available Tasks, opened it, confirmed the UI correctly offered "Swap for This Order" (not "Claim") since the shopper had an active order, confirmed through the swap confirmation dialog. Result, confirmed via REST immediately after: old order back to `pending`/`shopperID: ""`/`autoAssigned: false`; new order `status: "shopping"`, `shopperID` set to the shopper, `autoAssigned: false`; `ShopperStatus.currentOrderId` pointing at the new order, `isAvailable: true` - stable, no reversion. Execution logs confirmed the full picture: the `http` execution logged the swap itself, one resulting `event` execution correctly logged "most urgent pending, but no idle shopper - left queued" for the released order (every other shopper was genuinely busy), and the rest were inert - no spurious release, no self-reassignment loop. App itself landed cleanly on the Shopping screen for the new order. `npx tsc --noEmit` and `npx eslint .` both clean (0 errors, same 15 pre-existing warnings).

**Consequences / left open:** 2 of 13 actions done. `declineArrivalHandoff`/`acceptArrivalHandoff`/`completeArrivalHandoff` (the `CustomerArrivals` trio) are next in the inventory - none of them reuse `assign()`/`release()` directly, so they're the first real test of whether `resolveCaller()`'s pattern generalizes cleanly to a collection this work hasn't touched yet.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## The CustomerArrivals trio: actions 3-5, the pattern generalizes cleanly, and one real correctness improvement found along the way

**Context:** Third implementation pass on the plan above - `acceptArrivalHandoff`, `declineArrivalHandoff`, `completeArrivalHandoff`, replacing `ShopperAssignmentContext`'s `acceptArrival`/`declineArrival` and `CustomerCheckInsScreen`'s "Hand Off Order" writes. Unlike `claimOrder`/`swapOrder`, none of these reuse `assign()`/`release()` - the first real test of whether `resolveCaller()`'s JWT pattern generalizes past the two actions it was built alongside.

**Decision:** Three actions, each authorizing differently on purpose, matching what the client code already implied but never actually enforced:
- **`acceptArrivalHandoff`** and **`declineArrivalHandoff`** both re-derive who an arrival is addressed to the same way `ShopperAssignmentContext`'s own `handleArrivalEvent` already does - not a field on the arrival itself, but `Order.shopperID` (fetched via a new shared `getArrivalAndOrder()` helper) - and reject (403) if the caller isn't that shopper. The old client code never checked this at all; only the modal's own local filtering (itself built from the same `Order.shopperID` match) kept it true in practice.
- **`declineArrivalHandoff`** writes `declinedByShopperID` and clears `Order.shopperID` together inside one execution, preserving the exact ordering the original bug fix (two entries above) depends on - the exclusion has to be visible before the resulting reassignment search runs. Deliberately does **not** reuse the shared `release()` helper, which also forces `status: 'pending'` - wrong here, since a `ready_for_pickup` order stays exactly that, only who's holding the hand-off changes. Matches `releaseArrivalHandoff()`'s narrower shape, not `unassignOrder()`'s.
- **`completeArrivalHandoff`** is deliberately looser - no targeting check at all, only "is this caller genuinely a shopper" (a `ShopperStatus` lookup). Matches the README's documented design exactly: "Any on-duty shopper can also complete a hand-off directly from Customer Check-ins regardless of who's currently targeted." Writes both `CustomerArrivals.status` and `Order.status` together, replacing `CustomerCheckInsScreen`'s two separate, unguarded calls.

**A real correctness improvement, not just a port:** the old client-side accept/decline never actually verified server-side that the calling shopper was the addressed one - it worked in practice only because the UI that could trigger it was itself already filtered to matching orders. Once this is a genuine authorization boundary, that gap closes for real, the same class of improvement `swapOrder`'s `previousOrderId` derivation made two entries above.

**Verified live (2026-09-13/14, dual-emulator + REST + execution logs), full round trip through both the accept/complete path and the decline path, using two separate order cycles:**
- **Accept → complete:** took a real order through shopping → `ready_for_pickup` → customer "I've Arrived" → `ArrivalNotificationModal` appeared correctly on the shopper's device → "Hand Off Order" (accept). Confirmed via execution log (`acceptArrivalHandoff: <id> accepted by <shopperID>`) and REST (`CustomerArrivals.status: "in_progress"`). Navigated to Customer Check-ins, tapped "Hand Off Order" there too (complete) - confirmed via execution log and REST: `Order.status: "completed"`, `CustomerArrivals.status: "completed"`, UI list correctly emptied.
- **Decline, including the exclusion it depends on:** a second order cycle, declined via the modal's "Unavailable". Confirmed via REST: `Order.status` stayed `"ready_for_pickup"` (not reverted to `pending"` - the narrower-write distinction above, working as intended), `shopperID` cleared, `CustomerArrivals.declinedByShopperID` correctly stamped to the declining shopper. Execution log showed the full chain working end to end: `declineArrivalHandoff: <id> declined by <shopperID>`, immediately followed by the resulting reassignment attempt correctly finding no one else available and logging "no available shopper to reassign to - left stuck" - the exact exclusion behavior the original bug fix two entries above exists to guarantee, now confirmed working through the new server-side path too.
- One unrelated stray "New Order Assigned" modal appeared mid-testing - traced via execution timestamps to the pre-existing `handleShopperBecameAvailable` path (triggered by `clearCurrentOrder()` when an unrelated order reached `ready_for_pickup`, a minute before the arrival action ran), not a bug in this entry's work - confirmed by checking *when* the underlying execution actually ran, not assumed away.
- `npx tsc --noEmit` and `npx eslint .` both clean (0 errors, same 15 pre-existing warnings).

**Consequences / left open:** 5 of 13 actions done - the pattern (`resolveCaller()` + per-action authorization + a shared lookup helper where it fits) generalized cleanly to a collection with no shared write helpers at all, no new mechanics needed. Remaining: `releaseAfterCompletion`, `completeOrder`, `cancelOrder`, `respondToSubstitution`, `updatePickedItems`, `updateItemIssues`, `startShopping`, `toggleAvailability` - all Orders/ShopperStatus fields, none touching CustomerArrivals again.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## completeOrder and releaseAfterCompletion: actions 6-7, and two dead client functions removed outright

**Context:** Fourth implementation pass. Replaces `orderService.ts`'s `completeOrder` (called from `OrderCompletionScreen`'s "Mark Ready for Pickup"/"Mark Out for Delivery" and `DropOffsScreen`'s "Mark Delivered") and `shopperStatusService.ts`'s `clearCurrentOrder` (called only from `OrderCompletionScreen`, right after `completeOrder` succeeds).

**Decision:** Two actions, kept separate rather than merged into one, because their client callers actually need them separately - `OrderCompletionScreen` calls both in sequence, `DropOffsScreen` calls only `completeOrder` (its shopper's `currentOrderId` was already cleared earlier, when the order first reached `out_for_delivery`):
- **`completeOrder`** validates `nextStatus` against a fixed list (`ready_for_pickup`/`out_for_delivery`/`completed` - baseline input validation, not a new business-logic transition-state-machine the old code never had either) and verifies `order.shopperID === caller.$id` before writing - the old client version wrote directly with no check the order actually belonged to the calling shopper at all, trusting only its own locally-fetched list to have been accurate.
- **`releaseAfterCompletion`** takes no parameters - it always clears the *caller's own* `ShopperStatus.currentOrderId`, derived from their resolved identity, never a shopper ID passed in. Nothing to authorize beyond "is this caller a shopper at all," and nothing to forge.

**Two client functions removed outright, not left dangling:** once both call sites were migrated, `orderService.ts`'s `completeOrder` and `shopperStatusService.ts`'s `clearCurrentOrder` had zero remaining callers - deleted entirely, matching this project's established precedent (the original auto-assignment migration did the same with `getNextAvailableShopper`/`autoAssignNextOrderTo`/etc.) rather than leaving superseded code as an unused, confusing second implementation.

**Verified live (2026-09-13/14, dual-emulator + REST + execution logs):** placed a pickup order, claimed and shopped it, tapped "Mark Ready for Pickup." Execution log confirmed both actions ran in the right order: `completeOrder: <id> -> ready_for_pickup by <shopperID>`, immediately followed by `releaseAfterCompletion: <shopperID> freed`. Confirmed via REST: `Order.status: "ready_for_pickup"` with `shopperID` still correctly retained (not cleared - only `completeArrivalHandoff`/`declineArrivalHandoff` clear it, not this), `ShopperStatus.currentOrderId: ""`, `isAvailable: true`. The resulting `shopperStatus` update event correctly re-ran `handleShopperBecameAvailable` and logged "no pending orders" (none existed to auto-grab) - the same intentional cascade this write has always triggered, unaffected by the migration. `npx tsc --noEmit` and `npx eslint .` both clean (0 errors, same 15 pre-existing warnings).

**Consequences / left open:** `DropOffsScreen`'s `completeOrder`-alone call site (`nextStatus: 'completed'`) was wired identically but not separately live-verified this pass - the delivery-checkout address form proved too fiddly to drive reliably via ADB text input in the time available, and the server-side logic being exercised is the exact same `handleCompleteOrder` function already proven correct for the `ready_for_pickup` transition, just a different valid status string from the same fixed list. Worth a real live pass if this path is touched again, rather than treated as equivalently proven. 7 of 13 actions done - remaining: `cancelOrder`, `respondToSubstitution`, `updatePickedItems`, `updateItemIssues`, `startShopping`, `toggleAvailability`.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## startShopping and toggleAvailability: actions 8-9, plus two leftover dead functions from the claimOrder/swapOrder migration finally removed

**Context:** Fifth implementation pass. Replaces `orderService.ts`'s `startShopping` (`TaskDetailScreen`'s 'start' action for an already-assigned order, `ShopperDashboardScreen`'s current-task tap) and `shopperStatusService.ts`'s `updateShopperAvailability` (`ShopperDashboardScreen`'s status dropdown, `ShopperAssignmentContext`'s decline-a-fresh-assignment path). Same shape as every prior action - re-verify ownership/identity server-side, write what the client used to write directly.

**Decision:**
- **`startShopping`** validates `order.shopperID === caller.$id` before writing `status: 'shopping'` - the old client version wrote unconditionally, trusting only that the UI wouldn't offer the button otherwise. Deliberately does *not* also validate `order.status === 'assigned'` first - unlike `completeOrder`'s fixed-list validation, there's only one possible target status here, and writing `'shopping'` over an order already `'shopping'` is an inert no-op, not a corruption risk the way an unchecked ownership write would be.
- **`toggleAvailability`** takes just `{ isAvailable: boolean }`, no `shopperId` - same "nothing to authorize beyond is-this-caller-a-shopper" shape as `releaseAfterCompletion`, always targeting the caller's own `ShopperStatus`. Client side: `startShopping(orderId)` and `toggleAvailability(isAvailable)` added to `functionActionService.ts`; `TaskDetailScreen`'s 'start' branch and `ShopperDashboardScreen`'s `handleTaskPress`/`handleStatusChange` now call these instead of the direct client writes; `ShopperAssignmentContext`'s `declinePendingAssignment` now calls `toggleAvailability(false)` instead of `updateShopperAvailability(shopperId, false)`.

**A real cleanup gap found while touching this file, not introduced by this pass:** `shopperStatusService.ts` still had `assignOrderToShopper` and `swapCurrentOrder` defined with **zero remaining callers** - both were superseded when `claimOrder`/`swapOrder` shipped (two entries above) but never actually deleted, unlike every other superseded function in this migration (`completeOrder`, `clearCurrentOrder`, the original auto-assignment client logic). Confirmed via a repo-wide grep before removing - genuinely dead, not a miss on this pass's part. Deleted both, along with the now-unused `assignOrderInOrderService`/`unassignOrderInOrderService`/`startShoppingInOrderService` imports and the `UpdateShopperStatusData`/`ShopperStatusResponse`-only-via-those-functions type usage that went with them. `shopperStatusService.ts` is now just `getShopperStatus` - a plain read - plus a file header explaining where everything else went, matching the end state the file header already described but the file itself hadn't caught up to.

**Verified live (2026-09-18, single emulator + REST + execution logs):**
- **`toggleAvailability`:** toggled the test shopper Available → Unavailable → Available via the dashboard's status dropdown. Both writes confirmed via REST (`isAvailable` flipped, `lastActiveTimeStamp` freshly stamped each time) and via execution log (`toggleAvailability: <id> -> isAvailable: false` / `true`), with the `true` transition correctly cascading into `handleShopperBecameAvailable` ("no pending orders" - none existed at that moment).
- **`startShopping`:** created a test order directly via REST in `pending` status (mirroring a real checkout write) - the Function's own create-event handler auto-assigned it to the now-idle test shopper within seconds (`status: 'assigned'`), confirmed via REST before proceeding. `NewAssignmentModal` appeared live on the dashboard (the pre-existing realtime pipeline, unaffected by this pass); accepted it, then tapped the resulting Current Task card. App navigated straight to the Shopping screen's item checklist. Confirmed via REST (`Order.status: "shopping"`, `shopperID` unchanged) and execution log (`startShopping: <id> started by <shopperID>`, with the resulting `orders` update event correctly logging nothing - inert, as expected). Test order deleted and the shopper's `ShopperStatus.currentOrderId` cleared afterward, since deleting the order directly (rather than completing it through the real lifecycle) left it dangling.
- `npx tsc --noEmit` and `npx eslint .` both clean (0 errors, same 15 pre-existing warnings).

**A real, unrelated schema/doc drift noticed along the way, not fixed here:** constructing the test order's REST payload required checking the Orders collection's actual live attribute list, which turned out to have no `fulfillmentType` attribute at all - the README's Orders Collection schema table (and has never had one, per the live schema read) still lists it as a real Enum column. The app has never actually stored fulfillment type as its own field; pickup vs. delivery is encoded entirely as a `"PICKUP: "` prefix on `deliveryAddress` (see `formatDeliveryAddress`/`CheckoutScreen`), and `FulfillmentType`/`Order.fulfillmentType` don't exist anywhere in `src/types/index.ts` either - only `CreateOrderData`-adjacent UI state uses the type name, never the document itself. Purely a stale README row, not a code bug - flagged here rather than fixed, since it's orthogonal to this migration and the README already has enough drift-history entries in this log that it deserves its own pass rather than a drive-by edit.

**Consequences / left open:** 9 of 13 actions done - remaining: `cancelOrder`, `respondToSubstitution`, `updatePickedItems`, `updateItemIssues`, all four on `OrderDetailScreen`/`ShoppingScreen`, none reusing `assign()`/`release()`/`getShopperStatusDoc()` the way the shopper-side actions have. `cancelOrder` is also notable as the first action whose caller is a **customer**, not a shopper - every authorization check up to now has assumed `getShopperStatusDoc(caller.$id)` resolves; `cancelOrder`/`respondToSubstitution` need to check `order.customerID === caller.$id` instead, a pattern not yet exercised anywhere in this Function.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## cancelOrder and respondToSubstitution: actions 10-11, the first customer-authorized actions in this Function

**Context:** Sixth implementation pass. Replaces `orderService.ts`'s `cancelOrder` (`OrderDetailScreen`'s "Cancel Order") and `respondToSubstitution` (`OrderDetailScreen`'s `SubstitutionApprovalCard`) - the first two actions authorized against a **customer** caller rather than a shopper, exactly the gap flagged at the end of the previous entry.

**Decision:**
- **`cancelOrder`** checks `order.customerID === caller.$id` (the same `caller.$id` either role's account uses - see the `Role.any()` primer above for why Appwrite itself can't distinguish the two at the permission layer) instead of a `ShopperStatus` lookup. Also validates `order.status` is `'pending'` or `'assigned'` before writing `status: 'cancelled'` - a real gate the old client version never enforced, only `OrderDetailScreen`'s own `canCancelOrder()` UI check did. Unlike `completeOrder`'s and `startShopping`'s deliberate choice *not* to add new state validation beyond what the old client already had, this one closes a genuine gap: a forged call against a `'shopping'`/`'ready_for_pickup'` order would cancel an order already being actively fulfilled.
- **`respondToSubstitution`** reimplements `src/utils/orderItems.ts`'s `parseItemIssues`/`formatItemIssues` directly in `main.js` as plain-JS functions - not an import, since this Function has no build step sharing code with the TypeScript client (every query/write helper in this file already mirrors its client-side counterpart the same way, per the file's own header comment on `getNextAvailableShopper` etc.). Same customer-ownership check as `cancelOrder`, same read-modify-write shape the old client used. Deliberately does *not* add a check that a matching pending `'sub'` issue actually exists for the given `productId` - the old client's own map-and-flip logic already treated a non-matching `productId` as a silent no-op, and adding a stricter check here would be new behavior, not just closing an authorization hole.
- Client side: `cancelOrder(orderId)` and `respondToSubstitution(orderId, productId, approve)` added to `functionActionService.ts`. `OrderDetailScreen.tsx` cut over to both; since neither action returns the updated order document (unlike the old `orderService.ts` functions, which returned `OrderResponse` with `data`), both call sites now call the screen's own `loadOrder()` after a successful action instead of `setOrder(result.data)` - the same source of truth the screen's existing realtime subscription already re-fetches from on any update event for this order, just not waiting on that round trip for an action the screen itself just triggered.

**Verified live (2026-09-18, single customer-side emulator + REST + execution logs):**
- **`cancelOrder`:** found a real pre-existing order already in `'assigned'` status in the test customer's own order history (no synthetic order needed), tapped "Cancel Order" → confirmed the native Alert → status badge and timeline flipped to "Cancelled" live in the UI. Confirmed via REST (`status: "cancelled"`) and execution log (`cancelOrder: <id> cancelled by <customerID>`, matching the signed-in test customer's own Auth ID).
- **`respondToSubstitution`:** REST-simulated a shopper's pending substitution proposal (`itemIssues: "<productId>:sub:<subProductId>:pending"`) onto a real order already owned by the test customer - same "REST-simulate the other role's action, drive the actual UI for the action under test" technique used throughout this migration (e.g. the arrival-notification and rush-order-interrupt work). Opened the order, `SubstitutionApprovalCard` rendered correctly from the simulated `itemIssues`, tapped "Reject" - the card disappeared from the UI (confirming the `loadOrder()` re-fetch), and REST confirmed `itemIssues: "...rejected"`. Execution log: `respondToSubstitution: <id> product <productId> rejected by <customerID>`. Only the reject branch was driven through the UI this pass; the approve branch shares the identical code path (same handler, same map-and-flip logic, `approve` is just a boolean flowing into the same ternary) and wasn't separately exercised - reasoned to be correct by construction rather than independently observed, the same honesty distinction this log has drawn before (see the auto-assignment primer's "not yet independently verified" note).
- `npx tsc --noEmit` and `npx eslint .` both clean (0 errors, same 15 pre-existing warnings).

**Consequences / left open:** 11 of 13 actions done - remaining: `updatePickedItems`, `updateItemIssues`, both on `ShoppingScreen`, both shopper-authorized (back to the `order.shopperID === caller.$id` pattern already proven several times over). Once those two ship, every direct client write to `Orders`/`ShopperStatus`/`CustomerArrivals` will have a server-side replacement, and the actual permission-removal step (the last item in the original rollout plan) becomes live-reachable for the first time.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## updatePickedItems and updateItemIssues: actions 12-13, the last two - every planned write-path action is now built

**Context:** Seventh and final implementation pass on the write-path inventory. Replaces `orderService.ts`'s `updatePickedItems` and `updateItemIssues` (`ShoppingScreen`'s `persistPicked`/`persistIssues`, the two functions behind every Found/quantity/Out-of-Stock/Substitute interaction on the shopping checklist - the highest-frequency writes in the whole app). Both shopper-authorized, the same `order.shopperID === caller.$id` check `completeOrder`/`startShopping` already established.

**Decision:** Both actions are close to the simplest possible shape in this Function - fetch the order, check ownership, write the one field, no other validation. Deliberately **no** validation of the string contents themselves (that each `productId` in `pickedItems` is actually on the order, that quantities don't exceed what was ordered, that `itemIssues` entries reference real product ids) - the old client wrote whatever `formatPickedItemsString`/`formatItemIssues` produced with no server-side check either, and this migration's consistent rule (see `completeOrder`'s and `startShopping`'s own WHY-comments) is to close the *authorization* gap - only the assigned shopper can touch this order's progress at all - without inventing new business-logic validation nobody asked for. Client side: `updatePickedItems(orderId, pickedItems)` and `updateItemIssues(orderId, itemIssues)` added to `functionActionService.ts`, `ShoppingScreen.tsx` cut over to both - a pure import swap, since `persistPicked`/`persistIssues` already only touch `result.success`/`result.error` (the optimistic-update-with-revert pattern never needed the returned document), which is exactly `FunctionActionResponse`'s shape with no further changes required.

**Verified live (2026-09-18, single shopper-side emulator + REST + execution logs), a full real shopping-to-completion run:** REST-created a fresh `pending` order (mirroring real checkout), auto-assigned to the idle test shopper by the existing Function path, confirmed via `NewAssignmentModal` appearing live on the dashboard (the pre-existing realtime pipeline, unaffected by this pass) - accepted it, tapped the current-task card (`startShopping`, already verified two passes ago) into the real `ShoppingScreen` checklist. Marked "Organic Apples" **Found** (qty 2) - confirmed via REST (`pickedItems: "...:2"`) and execution log (`updatePickedItems: <id> updated by <shopperID>`). Marked "Romaine Lettuce" **Out of Stock** - confirmed via REST (`itemIssues: "...:oos"`) and execution log (`updateItemIssues: <id> updated by <shopperID>`); the UI correctly showed both items resolved and enabled "Continue to Completion" with no error alert on either write (the screen's own revert-on-failure path staying silent is itself the evidence nothing failed). Continued through to `OrderCompletionScreen` and tapped "Mark Ready for Pickup" - `completeOrder`/`releaseAfterCompletion` (already verified two passes ago) fired correctly again, confirmed via REST (`Order.status: "ready_for_pickup"`, `ShopperStatus.isAvailable: true`, `currentOrderId: ""`) and execution logs. `npx tsc --noEmit` and `npx eslint .` both clean (0 errors, same 15 pre-existing warnings) throughout.

**One cosmetic-only oddity noted, not chased down:** immediately after completing the order and landing back on the Dashboard, the status pill briefly rendered "Unavailable" even though the underlying `ShopperStatus` document was already confirmed `isAvailable: true` via REST at that exact moment - a stale local render, not a real state bug (a fresh app relaunch immediately showed "Available" correctly, matching the server). Pre-existing behavior in `ShopperDashboardScreen`'s post-completion re-render path, untouched by this pass's two actions - worth a closer look if it's ever seen blocking a real interaction rather than just a flicker on the way back to Home.

**Consequences / left open:** All 13 of 13 planned Function actions are now built, deployed, and live-verified. Every direct client `updateDocument` call the original write-path inventory identified against `Orders`/`ShopperStatus`/`CustomerArrivals` has a server-side, JWT-authenticated replacement. What's left is exactly the final rollout step the original plan named and deferred until this point: removing `update` from the `Role.any()` grant on all three collections, now that nothing in the app still depends on writing to them directly. Not done as part of this pass - it's a one-way, live-breaking-if-anything-was-missed change to the production Appwrite project, deliberately saved for its own dedicated pass with a full call-site re-audit first, not bundled into "and also flip the permission switch" at the end of the twelfth/thirteenth action.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## Dead-code cleanup: the write-path re-audit before flipping permissions, and six functions it caught

**Context:** First step of the deferred "flip the permission switch" pass named above. Before touching live Appwrite permissions, re-audited every remaining direct `databases.updateDocument()` call against `Orders`/`ShopperStatus`/`CustomerArrivals` in the client (`grep`-based, not just re-reading the write-path inventory table from memory) to confirm nothing still depends on one.

**What the audit found:** six functions with **zero real callers**, left over from two earlier migrations that moved their callers server-side but never deleted the superseded code itself - the exact class of miss this project's own established practice (see the `claimOrder`/`swapOrder` entries' "two dead client functions removed outright" precedent) exists to catch:
- `orderService.ts`: `assignOrderToShopper`, `unassignOrder`, `releaseArrivalHandoff`, `interruptOrder` - all four superseded when the Function's own internal `assign()`/`release()` helpers took over auto-assignment, and again when `claimOrder`/`swapOrder`/`declineArrivalHandoff` took over the remaining manual/hand-off paths.
- `arrivalService.ts`: `updateArrivalStatus`, `recordArrivalDecline` - superseded by `acceptArrivalHandoff`/`completeArrivalHandoff`/`declineArrivalHandoff`.

**Why this matters for the permission-removal step specifically, beyond ordinary hygiene:** these six were harmless as long as `update("any")` stayed granted - dead code doesn't execute. But leaving them in place while lowering this exact permission would have created a trap: any of the six would keep compiling and type-checking cleanly, and would keep looking like a legitimate way to write these collections to a future reader (or a future session) - only actually failing with a 403 the moment someone re-wired one into a real call site, at a point in time disconnected from when the permission was actually removed. Deleting them now, before the permission change, means anything left standing in these two files after this commit is either a genuine read or something that's supposed to keep working unchanged.

**Decision:** Deleted all six outright, plus the now-unused `ArrivalStatus` type import in `arrivalService.ts` (only consumer was `updateArrivalStatus`'s parameter). Also corrected one now-stale doc comment: `Order.interruptedAt`'s field comment in `types/index.ts` said `interruptOrder()` (see `orderService.ts`)" stamps this field - factually wrong now that the field is stamped by the Function's `release()` helper instead, not present-tense-inaccurate historical framing like the "replaces X" comments left alone elsewhere (those describe what a *client-side* function used to do, correctly past-tense; this one was making a present-tense claim about a function that no longer exists).

**Also confirmed while auditing, not just assumed:** every other touchpoint against these three collections' config IDs (`grep`'d across `src/`, not just the `updateDocument` call sites) is either a `listDocuments`/`getDocument` read, a `createDocument` (unaffected either way - `create` stays granted in the target state), or a realtime channel subscription (also unaffected - Realtime isn't gated by these same collection permissions). `AuthContext.tsx`'s shopper-signup flow creates a `ShopperStatus` document and, on failure, deletes the `Users` profile document it just created (a different collection, not in scope) - no hidden `update` dependency there either.

**Verified:** `npx tsc --noEmit` and `npx eslint .` both clean (0 errors, same 15 pre-existing warnings) after the removal - confirms nothing in the app actually referenced any of the six beyond the stale comments now fixed.

**Consequences / left open:** This is purely a local, reversible code change - no live Appwrite state touched. The actual permission flip (the next step) is unblocked by this audit's result (nothing live depends on a direct client write to these three collections) but still not done - see the rollout sequencing (one collection at a time, live-verify after each, rollback via the same REST call) discussed when this step was first scoped out.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## Permission tightening complete: client `update` removed from all three collections, one at a time

**Context:** The final rollout step the lockdown plan named and every entry since has deferred: with all 13 actions live and the dead-code re-audit (above) confirming no client code still writes these collections directly, actually remove `update("any")` from `CustomerArrivals`, `Orders`, and `ShopperStatus`. This is the only step in the whole effort that touches live production state in a way that can break the running app, which is why it got its own pass rather than being tacked onto the end of actions 12-13.

**Decision:** All three tables changed from `["create(\"any\")","read(\"any\")","update(\"any\")"]` to `["create(\"any\")","read(\"any\")"]` on 2026-09-25, `rowSecurity: false` unchanged. Done via REST, `PUT /tablesdb/{databaseId}/tables/{tableId}` with body `{name, permissions, rowSecurity: false, enabled: true}`, using the dev key's `tables.write` scope (granted and verified during the planning pass). Nothing about the Function changed - as the plan predicted, its API-key writes bypass Role-based table permissions entirely, so the change was purely subtractive.

**Order, and why:** one table at a time, least-to-most central, each fully verified before starting the next:
1. **`CustomerArrivals`** first - smallest surface (three actions), and the Function subscribes to no `CustomerArrivals` events, so a mistake there couldn't cascade into assignment behavior.
2. **`Orders`** second - the most write paths (nine of the thirteen actions touch it).
3. **`ShopperStatus`** last - a pre-flip `grep` confirmed the client only ever *creates* it (shopper signup in `AuthContext.tsx`) and reads it; everything else is Function-side.

Rollback for each was the same `PUT` with `update(\"any\")` added back - never needed.

**Verified (2026-09-25), two layers per table:**
- **Server-side enforcement:** a guest `PATCH` that actually changes a field returns 401 `user_unauthorized` and leaves the row unchanged; guest reads still succeed. Fields used: an old completed arrival's `notes` (`CustomerArrivals`), `deliveryNotes` (`Orders`), `location` (`ShopperStatus`).
- **In-app, dual emulator, no JS errors in any run:**
  - *CustomerArrivals:* customer check-in (a create, still allowed) → targeted modal → accept (`waiting` → `in_progress`) → complete (arrival and order both `completed`); and decline (`declinedByShopperID` stamped, arrival stays `waiting` in the shared queue).
  - *Orders:* the full lifecycle - checkout → Function auto-assign → `startShopping` → Substitute (`updateItemIssues`) → customer Approve (`respondToSubstitution`, which also covers the approve branch left unexercised in the actions 10-11 pass) → Mark Ready (`completeOrder` + `releaseAfterCompletion`) → check-in → accept → complete. A second order placed while the shopper was busy stayed `pending` and was cancelled by the customer (`cancelOrder`); a third went through Found (`updatePickedItems`) to a full hand-off.
  - *ShopperStatus:* `toggleAvailability` in both directions, Function assignment (`currentOrderId` set, realtime `NewAssignmentModal` shown), `releaseAfterCompletion` (`currentOrderId` cleared, shopper stays Available), and a full hand-off.

**One testing gotcha worth recording:** a guest `PATCH` whose body matches the row's current values returns **200 and the row**, not 401 - Appwrite short-circuits a no-op update before the permission check. An enforcement test has to change a value, or it gives a false "still writable" (or, read the other way, false-confidence) result.

**Why this matters beyond the checklist:** before this step, every one of the 13 actions' authorization checks (`order.shopperID === caller.$id`, the customer-ownership checks, the targeted-shopper check on arrival accept) was advisory - any client could skip the Function and write the table directly. Now Appwrite itself rejects that, so the Function's checks are the actual boundary rather than a convention the app happens to follow.

**Consequences / left open:**
- The permission-tightening effort is complete. The one remaining client `updateDocument` (`AuthContext.tsx`, profile edits) targets `Users`, deliberately out of scope.
- Not re-run under the lock: `claimOrder`, `swapOrder`, and the `Orders` write inside `declineArrivalHandoff` (decline was verified after the `CustomerArrivals` flip but before the `Orders` one). All three use the same Function-key write path proven by the other actions, so they're expected to work, but that's reasoned, not observed.
- Still never separately exercised in-app: `DropOffsScreen`'s `completeOrder('completed')` call site (carried over from the actions 6-7 entry).
- The cosmetic "Unavailable" pill flicker after completion (actions 12-13 entry) is unchanged - unrelated to permissions.
- Leftover test data: several stale `ready_for_pickup` orders from September remain in the live database.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## Post-lock verification pass: the four untested paths, one real bug, two hardening fixes

**Context:** The permission-tightening entry above left four paths not yet exercised against the locked tables: `claimOrder`, `swapOrder`, the `Orders` write inside `declineArrivalHandoff`, and `DropOffsScreen`'s `completeOrder('completed')` (never separately exercised at all). They all use the same Function-key write path as everything else that was verified, so they were expected to work - this pass was about observing it rather than reasoning it.

**Verified (2026-09-26, dual emulator + REST + execution logs):** all four pass under the lock.
- **`claimOrder`:** shopper set Unavailable first (so the Function couldn't auto-grab the order - see the `claimOrder` entry's testing note), pending pickup order claimed from Pick Tasks → order `shopping` with the tester's `shopperID`, `ShopperStatus.currentOrderId` set, `isAvailable` flipped back to `true`.
- **`swapOrder`:** second pending order created while the shopper was busy, swapped onto from Task Details → new order `shopping`, previous order back to `pending` with an empty `shopperID`, `currentOrderId` repointed.
- **`declineArrivalHandoff`:** swapped order shopped to Ready (`updatePickedItems`, `completeOrder`, `releaseAfterCompletion` all re-exercised along the way), customer check-in, "Unavailable" on the targeted modal → arrival stamped `declinedByShopperID` and stays `waiting`, order's `shopperID` cleared with status still `ready_for_pickup`, then reassignment logged "no available shopper - left stuck" as designed. Finished via Customer Check-ins' Hand Off (`completeArrivalHandoff`) → arrival and order both `completed`.
- **DropOffs "Mark Delivered":** order `completed`, list emptied live.

**Finding 1 - real bug, fixed: the arrival modal re-opened after a successful decline.** Server state was correct, but "Customer Has Arrived" stayed on screen. Cause was a race inside one decline: the Function stamps `declinedByShopperID` *before* clearing `Order.shopperID` (deliberately - see the CustomerArrivals trio entry), so the realtime event for that first write reaches `handleArrivalEvent`, which re-fetches the order to check ownership. When that fetch lands before the second write, the order still reads as this shopper's, and the handler's `setPendingArrival` resolves *after* `declineArrival` has already cleared it - re-opening the modal. **Fix:** `handleArrivalEvent` ignores arrivals whose `declinedByShopperID` is this shopper. The realtime payload already says who declined, so there's no need to race the second write to find out. The reassignment path is unaffected: reassignment already excludes the decliner server-side, and a later decline by someone else overwrites the field. Re-verified live by resetting the same order and arrival over REST and declining again - modal stayed closed at 3, 6 and 12 seconds.

**Finding 2 - hardening, fixed: the Function assigned any newly created order, whatever its state.** Surfaced by test setup: a REST-created `out_for_delivery` order (standing in for the delivery checkout form, which is unreliable to drive over ADB) was immediately assigned to the idle shopper as their current order. The `orders` create branch called `handleNewOrderPlacement` unconditionally. Real checkout always creates `pending` + `shopperID: ''`, so this wasn't reachable in normal use - but `Orders` deliberately keeps `create("any")`, so any client could create an order in any state and have the Function act on it. **Fix:** the create branch only places orders that are `pending` with no `shopperID`; anything else is logged and skipped. Redeployed via `scripts/deploy.js`; re-verified with the same `out_for_delivery` create (skipped, shopper stayed idle) and a normal pending create (still auto-assigned).

**Finding 3 - UX, fixed: a manual claim triggered the accept/decline prompt meant for auto-assignments.** `checkNewAssignment` fires on any idle → has-order transition, so after a manual claim `NewAssignmentModal` appeared over the Shopping screen - offering "Unavailable", a one-tap way to undo the claim the shopper had just confirmed. (Swap never triggered it, since the shopper wasn't idle beforehand.) Just suppressing it was considered and rejected: the user wanted the shopper to still get an explicit confirmation that the new order is in place and, on a swap, that the old one was released. **Decision:**
- `checkNewAssignment` skips orders with `autoAssigned: false`, which the Function writes only for manual claim/swap (`assign(..., false)`). Every system-driven assignment still gets `NewAssignmentModal`, re-verified live.
- New `OrderClaimedModal`, shown by `TaskDetailScreen` after a successful claim or swap: "Order Claimed" (or "Order Swapped", also naming the order that went back to the queue and noting its progress is kept), with a single "Start Shopping" button that navigates on. It's an acknowledgement rather than a decision, so there's deliberately no decline path. It lives in `TaskDetailScreen` rather than the context because that screen already knows exactly what happened, including which order was released, instead of reconstructing it from realtime diffs.

**Also observed, not chased:** the "Unavailable" status-pill flicker from the actions 12-13 entry didn't reproduce this pass. A request made while both emulators were CPU-starved left a stale dev-mode "WebSocket error" LogBox toast (the known reconnect artifact) - dismissed, no functional effect.

**Consequences / left open:** Every write path is now verified under the lock, including the DropOffs call site carried as open since the actions 6-7 entry. Stale `ready_for_pickup` test orders from September are still in the live database. Testing note for next time: to put an order in a non-pending state for a test, create it `pending` and PATCH it afterwards - creating it directly in that state is now (correctly) ignored by the Function, but any shopper who is idle and Available at that moment will get the pending order first, so set them Unavailable before creating it.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## Proximity check-in and the staff lot map: plan (not yet built)

**Status (2026-09-26): postponed, by choice.** Planned in full but deliberately set aside - the background-location work alone (native service, permission flow, token refresh, real-device testing) makes this a much larger undertaking than anything else left in Phase 6, and UI/UX improvements come first. Everything below is kept as-is so it can be picked up without re-deriving it; the first steps when resuming are under "When resuming: what needs to happen first" below.

**Context:** Picks up option 2 from "Proximity-based arrival notification: two options weighed, neither built yet" above, reframed by a concrete requirement from the user: this store sits near several other stores that also run online-order pickup, and **shoppers should not be notified that a customer is coming until the customer is within a set distance of this store's pickup area.** A customer driving past, or into, a neighbouring store's pickup lot must not trigger anything. This also replaces the roadmap's vaguer "live order tracking (a map/ETA view)" item with a specific map: staff seeing customers who have actually arrived in the lot. Much of what that earlier entry said was missing now exists: Realtime (the Realtime migration entry), a server-side Function with a cron schedule, and JWT-verified per-action authorization (the Permission tightening entries).

**Choices made up front (user, 2026-09-26):**
- **Map audience:** shoppers see customers *in the lot*. Nobody on the store side sees a customer who is merely on the way - that's the requirement itself, not just a UI choice.
- **Background tracking from the start:** location has to keep flowing with the phone in a pocket or dash mount and another app (navigation, music) in front. Foreground-only would have demoed the server logic but wasn't the real use case.
- **Auto check-in** on entering the zone: no "I've arrived" tap. The manual button stays as the fallback.
- **MapLibre**, not Google Maps: no API key or billing account to keep out of a public portfolio repo.
- **Threshold: 100m.** The user measured the real store the demo is based on against its neighbours: the nearest competing pickup store is **356m** away. Shoppers are notified only once the customer is within 100m.

### Decision: the phone is a sensor, the server decides arrival

While a trip is active, the customer's device reports location to a new Function action. The Function holds the store's pickup-zone definition, decides when the customer has arrived, and creates the `CustomerArrival` itself - after which the **existing** targeted hand-off (modal, 60s timeout, reassignment, Customer Check-ins queue) runs completely unchanged.

**Why server-side rather than on-device OS geofencing:**
1. **The threshold belongs to the store, not the app build.** The zone and buffer distance live in the database - tunable per store without shipping an app update, and one source of truth instead of one per installed copy.
2. **It continues the permission-tightening story.** Customers can't write `CustomerArrivals` status at all anymore; a client that could just declare "I'm here" would be a step back. With the server deciding, the client can only submit location readings, and the arrival is something the server concludes.
3. **Google Play policy points the same way.** Transistorsoft's `react-native-background-geolocation` changelog (v5.3.0) notes Google Play's August 2026 policy removes geofencing as an approved use-case for a `location`-type foreground service. User-initiated location sharing and trip/ride tracking remain approved uses on Play's own foreground-service policy page. A customer tapping "On my way" and sharing location for the length of a trip, with an ongoing notification, is squarely the approved kind. OS geofencing would have to run without a foreground service under tighter background limits.

**Honest limit, worth saying out loud in a presentation:** server-side doesn't make the *location* trustworthy - a mocked GPS can still claim to be in the lot. It's the same trust level as today's manual button (the customer could always tap "I've Arrived" from home). What it adds is that the rules for *acting* on a location are server-side and consistent. Cheap plausibility checks are in scope (below); defeating deliberate spoofing is not.

### Update 2026-10-13: foreground-only first, server side drafted (branch `feature/proximity-foreground`)

**Decision:** build the foreground-only version first - same server-decides design, but the phone reports location only while the app is open, so there's no Android foreground service, no `ACCESS_BACKGROUND_LOCATION` flow, no Transistorsoft licence and no 15-minute JWT-vs-drive problem. The honest limit: a locked phone or another app in front stops readings, so it demonstrates the design rather than working in daily use. The location source is injected (`LocationSource` in `tripReporter.ts`) so a background service can replace it later without touching the rest.

**Drafted and unit-tested (no Appwrite needed):** `functions/auto-assignment/src/zone.js` (polygon + buffer, accuracy/speed/mock/plausibility gates, hysteresis), `trips.js` (`startTrip` / `reportLocation` / `endTrip`, hand-off-completion and cron-sweep cleanup, wired into `main.js`), client wrappers in `functionActionService.ts`, and `tripReporter.ts`. Tests: `zone.test.js` (fixture trips on a stand-in geography), `trips.test.js` (against an in-memory fake of the Appwrite client), `tripReporter.test.ts`.

**Found while writing the tests - the plan's red-light claim doesn't hold:** a car *stopped* at a light inside the buffer has speed ~0, which passes the speed gate (it only rejects *fast* readings), so it arrives after two readings. The speed gate does stop a drive-past at road speed. Mitigations are geometric - a tighter buffer, or a polygon drawn tight to the lot - and there's a test showing a 20m buffer fixes the same trip. Worth stating plainly in a presentation. A dwell-time rule wouldn't help (a light and a parking space both last a minute or more).

**Not done, needs the live project:** the `PickupZones` and `CustomerTrips` tables (fields trips.js expects: orderID, customerID, status, insideCount, startedAt, arrivedAt, lat, lng, accuracy, reportedAt, distanceMeters; rowSecurity on; no client create/update), env vars `APPWRITE_PICKUP_ZONES_COLLECTION_ID` / `APPWRITE_CUSTOMER_TRIPS_COLLECTION_ID` in `.env` (deploy.js picks them up), the `shoppers` Team (`setup-shoppers-team.js`, not confirmed run), Function deploy, and REST-simulated live verification. Also not done: a location library choice, the "On my way" screen, the staff map, `TripReadingsLog`.

### Update 2026-10-20: live setup done and verified end to end

**Done since the list above:** `PickupZones` (one row, the real 4-point lot polygon) and `CustomerTrips` (rowSecurity on, no table permissions) created, env vars set, `shoppers` Team created with all 4 shoppers, Function redeployed.

**Verified live** with `functions/auto-assignment/scripts/verify-proximity.js` (runs as `rush.tester` via session -> JWT -> Function, against a real `ready_for_pickup` order; deletes the trip and the arrival it creates). Readings due north of the zone, 100 m buffer:

| Reading | Decision |
|---|---|
| 400 / 250 / 150 m | `outside` |
| 90 m (fast, driving past) | `ignored-speed` |
| 60 m | `inside` (count 1) |
| 40 m | `arrived` -> one `CustomerArrival` (waiting, "Auto check-in") |

A shopper could not read the trip before arrival (`hidden`) and could after (`READABLE`), so the owner-only-then-`team:shoppers` rowSecurity works as designed. The 90 m row is the competitor-lot demo in miniature: inside the buffer but moving at road speed, so no notification.

**Bug found by the live run:** the stored `polygon` was invalid JSON. A line-wrapped paste had put newlines inside the numbers and split one coordinate (`...615` / `8`), so `JSON.parse` in `trips.js` would have thrown on every `reportLocation`. The unit tests never saw it because they use fixture polygons. Fixed in place by stripping whitespace; no coordinates changed. Lesson: the polygon is a free-text column with no schema check, so anything that writes it should parse it first (a future zone-editing script should `JSON.parse` before saving).

**Also hit:** the Appwrite project had auto-paused for inactivity (403 `project_paused`) until restored in the console - worth knowing before any demo.

**Still not done:** location library choice, the "On my way" screen, the staff map, `TripReadingsLog`.

### Update 2026-10-20 (later): client built, emulator route verified, real-phone checklist for the foreground-only version

**Built:** `@react-native-community/geolocation` (foreground `watchPosition`, only `ACCESS_FINE_LOCATION`), `geolocationSource.ts` (the injected `LocationSource`), and `OnMyWayCard.tsx` above the existing "I've Arrived" card on ready pickup orders. On auto check-in the arrival card remounts and shows "Staff Has Been Notified". Leaving the screen ends the trip.

**Emulator run (layer 2):** `adb emu geo fix` readings, 16 s apart (the reporter's 15 s throttle), due north of the zone. Run 1 had no velocity (the app reports speed 0, so the 90 m reading counted as inside) and arrived on the second inside reading (54 m, accuracy 5 m). Run 2 set velocity - `adb emu geo fix <lng> <lat> <alt> <sats> <knots>`, e.g. `... 0 8 25` (25 knots ~ 12.9 m/s, above the ~8 m/s gate): fast leg 400/150/80/55/30 m at 25 kn left the trip `active` with `insideCount` 0 even though 80/55/30 m are inside the 100 m buffer, then a slow leg 40 m and 35 m at 0 kn counted inside once and arrived on the second (`insideCount` 2) and created one "Auto check-in" arrival; the app showed "Staff Has Been Notified". **So the drive-past-without-triggering behaviour is now demonstrated in the app, not only in `verify-proximity.js`.** Not yet watched: the shopper emulator receiving the hand-off modal from an auto check-in. Test trip and arrival rows were deleted after each run (the hand-off cron would otherwise reassign/time out the arrival). Test order used: an old `ready_for_pickup` pickup order for `rush.tester` (`AF9CACD8`; many such old test orders exist, and the My Orders list is long - scroll to find one).

**Real-phone field test (foreground-only): checklist.** Layers 3-4 above assumed background tracking; this is the version that applies now. Everything is done with the screen on and the app in front - a locked screen or another app stops readings by design, so the pocket/screen-off and navigation-in-front runs are expected to FAIL and should be recorded as the known limit, not as bugs.

*Before leaving the house*
1. Release build on the phone (`npx react-native run-android --mode release`) - a debug build can't reach Metro away from the laptop. The phone needs mobile data for Appwrite.
2. Appwrite project is not paused (console); if idle for days it auto-pauses (403 `project_paused`).
3. A test order for the test customer in `ready_for_pickup`, pickup type. Shopper emulator (or the Appwrite console) available to see the hand-off.
4. Phone: location on, app permission "While using the app" + Precise, Developer options "Stay awake" while charging for walk-throughs near a charger; otherwise just keep the screen on. Battery saver off.
5. Real zone row is the production polygon. For a trial near home, edit the `pickupzones` row's `polygon` (a JSON `[lng,lat]` ring - run it through `JSON.parse` before saving, a wrapped paste has already corrupted it once) and **write the original polygon down first so it can be restored**. Restore it afterwards and re-run `verify-proximity.js`.

*Runs (note the time of each so the Function's execution log can be matched to it)*
| Run | Expected |
|---|---|
| Approach and park inside the polygon | arrives; card flips to "Staff Has Been Notified" |
| Drive past on the road at normal speed, no stop | no arrival |
| Stop at the nearest light inside the buffer | KNOWN: may arrive (speed ~0 passes the gate); record the distance |
| Pull into each competitor lot (356 m is the nearest measured) | no arrival |
| Walk up to the zone slowly from 200 m | arrives at roughly 100 m |
| Tap "Stop sharing" mid-approach | no arrival; trip ends |
| Lock the screen for a minute mid-approach, then unlock | readings pause, then resume; record whether it still arrives |

*Record per run:* did it arrive, approximate trigger distance, time from crossing 100 m to the shopper's modal, accuracy values seen (the arrival row/trip row only keeps the last reading), phone model and Android version, battery % before/after.

*After:* delete the test trip and arrival rows (the hand-off cron will otherwise reassign/time out the arrival), restore the real polygon, note results below.

**Gaps this checklist works around:** there is no `TripReadingsLog` (so per-reading decisions and accuracy/speed can't be reviewed after a drive - only the last reading survives on the trip row, and the Function execution logs are the fallback) and no test-mode switch for mocked locations on a real phone. Building `TripReadingsLog` is the thing that would make runs 2-4 reviewable without a second person watching.

### The pickup zone: why not a simple radius

The earlier entry's warning still stands: consumer GPS in a retail lot is commonly off by 30-100+ ft, and a plain circle around the store risks covering a competitor's lot next door. So:
- **Zone = a polygon around this store's actual pickup area**, plus a **store-configurable buffer distance** (meters). Notify when the customer is inside the polygon or within the buffer of its edge. The buffer is exactly the dial between "shopper gets a useful heads-up" and "false triggers from the neighbouring lots" - the tradeoff the user described, made explicit and adjustable.
- **Accuracy gate:** readings whose reported horizontal accuracy is worse than a threshold are recorded but can't trigger arrival.
- **Hysteresis:** require N consecutive qualifying readings inside the zone (starting point: 2) before arriving, so one noisy fix at the edge doesn't fire the whole hand-off.
- **Speed gate:** readings faster than a threshold (starting point: ~8 m/s, about 18 mph) don't count toward `insideCount`. Someone pulling in to pick up slows down; someone driving past doesn't. See the threshold check below for why this rule is the one that matters at 100m.

**Checking 100m against the real geometry (the numbers to use in a presentation):**
- **Sitting in a competitor's lot can't trigger this store.** With the nearest competitor 356m away and a 100m threshold, there are over 250m of separation - roughly 5-25x typical consumer GPS error in a lot (the earlier entry's 30-100+ ft, about 10-30m; call it 50m in a bad spot). The neighbouring-lots risk that shaped the original option 2 is essentially designed out by the distances themselves.
- **The false trigger that remains is the pass-by:** a customer heading to Albertsons or Target who drives past this store, inside 100m, or waits at a light beside it. Hysteresis alone mostly handles a moving pass-by (at 35 mph a car crosses a 200m-wide zone in about 13s - usually one reading at a ~15s report interval, and two are required). A red light next to the store can produce two, which is what the speed gate is for.
- **Where the 100m is measured from:** the edge of the pickup-area polygon, so a large lot doesn't eat into the heads-up distance. The 356m figure is store-to-store as the user measured it; the margin shrinks slightly if the competitor's lot edge is closer than its building, which is worth re-measuring on the map once the real polygon is drawn.
- **Plausibility:** reject readings implying an impossible speed since the previous one, and record Android's mock-location flag on each reading.

### Data model

- **`PickupZones`** (new table, store config): `storeId`, `polygon` (GeoJSON-style `[lng, lat]` ring stored as a JSON string), `bufferMeters` (initially 100), `minAccuracyMeters`, `requiredInsideReadings` (initially 2), `maxQualifyingSpeedMps` (initially ~8). Clients get read access only - the customer map outline and the staff lot map both draw it. Writes only via the console or admin script.
- **`CustomerTrips`** (new table): `orderID`, `customerID`, `status` (`active` / `arrived` / `ended` / `expired`), latest reading only (`lat`, `lng`, `accuracy`, `reportedAt`, `isMock`), `insideCount`, `startedAt`, `arrivedAt`. **No route history is stored** - only the latest point, overwritten each time.
- **Row-level security on `CustomerTrips` - the privacy requirement enforced by Appwrite itself, not by UI filtering.** This table gets `rowSecurity: true` and **no** client create/update; every write goes through Function actions, like the three locked tables. The Function sets each row's read permissions: at trip start, only `read(user:<customerID>)`. On arrival, it adds `read(team:shoppers)`. A shopper's app then *cannot* read an approaching customer's location - not "doesn't show it", can't fetch it - and Realtime respects row permissions too, so the staff map's subscription only ever receives arrived customers. This needs an Appwrite **Team** for shoppers (new): membership added server-side at shopper signup (plus a one-time backfill for existing shoppers), since clients shouldn't be able to add themselves to it.

### Function actions (same JWT pattern as the existing 13)
- **`startTrip(orderId)`** - customer-authorized (`order.customerID === caller.$id`). Creates the trip row with owner-only read. Rejects if a trip is already active for that order.
- **`reportLocation(tripId, lat, lng, accuracy, isMock)`** - customer-authorized. Plausibility and accuracy checks, point-in-polygon/buffer test, updates `insideCount`. On crossing the threshold: sets `arrived`, grants shopper-team read, and creates the `CustomerArrival` (which triggers the existing targeted modal). After arrival it keeps accepting updates, so the staff map shows where the car actually parked.
- **`endTrip(tripId)`** - customer cancels sharing ("I'm not coming now"). Also called server-side when the hand-off completes (`completeArrivalHandoff`).
- **Cron sweep (existing schedule):** expires trips with no reading for N minutes or older than a hard cap, so a forgotten trip can't track indefinitely.

### Client work
- **Android background location (the biggest single piece of new native work):** a `location`-type foreground service with a persistent "Sharing your location with Fresh Mart" notification, the `ACCESS_FINE_LOCATION` → `ACCESS_BACKGROUND_LOCATION` two-step permission flow Android requires, and `FOREGROUND_SERVICE_LOCATION` in the manifest. **One non-obvious problem to design for:** with the app in the background the JS thread can be suspended, so readings may need to be sent from native code, not JS - and every `reportLocation` needs a JWT, which Appwrite issues with a short lifetime (15 minutes) against a drive that can take longer. The spike below has to settle how the service gets fresh JWTs.
- **Customer UI:** "On my way" on a pickup order, a sharing banner with distance remaining (straight-line distance, deliberately **not** an ETA - the jumpy ETA that prompted the original proximity discussion is exactly what to avoid), and a stop-sharing control. After arrival: the existing "Staff Has Been Notified" state.
- **Staff lot map:** a MapLibre map in Customer Check-ins showing the pickup-zone outline and a pin per arrived customer (name, order, vehicle), fed by a Realtime subscription on `CustomerTrips`. The pins complement, and may eventually replace, the free-text parking-spot field.

### Build order (server first, each step verifiable before the next)
1. **Spike (time-boxed, decides the native approach):** Transistorsoft's library (TurboModule / new-architecture support since v5; debug builds free, **release builds need a paid license**) vs. a small custom Kotlin foreground service using the Fused Location Provider. Also confirm MapLibre React Native v11 on this app's RN 0.82 (v11 is new-architecture-only and lists RN ≥ 0.80), and pick a keyless vector-tile source - OpenStreetMap's own tile servers don't permit app-scale use, so "OSM" here means OSM data from a provider that allows it.
2. `PickupZones` + `CustomerTrips` tables, the shoppers Team + backfill, the three Function actions, and the test instruments (`TripReadingsLog`, test-mode switch) - verified with REST-simulated readings, the same technique used throughout the permission migration. The zone math is a pure module with layer-1 unit tests (see Testing strategy below).
3. Android background location + permission flow + JWT handling, verified by replaying a GPS route in the emulator (extended controls / `adb emu geo fix`).
4. Customer "On my way" UI.
5. Staff lot map.
6. The demo: a scripted emulator drive that passes, and pulls into, a neighbouring pickup lot with no notification, then triggers the moment it enters this store's zone - the presentation piece this whole feature is built around. Include a drive-*past* this store at road speed (should not trigger - the speed gate and hysteresis) and a stop at the nearest light, since those are the realistic false triggers at 100m, not the competitor lots.

### Testing strategy

**Principle:** driving to the store is the last check, not the place to find bugs. Each layer below is cheaper and more repeatable than the next and catches things the previous one can't; the field test only confirms numbers the earlier layers already predict.

**A Metro-free build is required for anything away from the laptop.** A debug build loads its JavaScript from Metro on the dev machine (over USB or local Wi-Fi), so once the phone leaves the house it can't reach it and a fresh launch fails with "Unable to load script". Layers 3-4 use a build with the JS bundled in (`npx react-native run-android --mode release`; the project already signs release builds with the debug key), which needs only mobile data to reach Appwrite. If the spike picks Transistorsoft's library, release builds need its license - a 30-day trial exists; a custom Kotlin service has no such constraint.

**Designed in from the start, not bolted on later:**
- **A per-reading debug log (`TripReadingsLog`, dev-only table):** trip, time, lat/lng, accuracy, speed, distance to the zone edge, `insideCount`, and the decision taken (`ignored-accuracy`, `ignored-speed`, `outside`, `inside`, `arrived`). The execution log alone is too unstructured to reconstruct a drive. **This deliberately contradicts the "no route history" rule above, so it's fenced:** written only when a trip is flagged as a test trip (test accounts, or a config switch), purged automatically after a short retention window, and off in any production configuration. The privacy rule describes what real customers get; the log is a test instrument.
- **A test-mode switch** that lets mocked locations count, for replaying routes on a real phone (layer 3). Off by default - the mock-location flag stays enforced for real trips.
- **Movable zone config:** already true by design (the zone is a `PickupZones` row, not app code), which is what makes layer 3 possible.

**Layer 1 - unit tests of the zone logic (Jest, seconds to run).** The arrival decision is pure math - point-in-polygon, distance to the polygon edge, the 100m buffer, the accuracy and speed gates, hysteresis - so it lives in a pure module the Function imports, and gets table-driven tests built from the real geometry. Fixture trips (timestamped point sequences) cover:
- approach and park → triggers, at ≤100m
- drive past on the main road at ~35 mph → no trigger
- stop at the nearest light beside the store → no trigger
- pull into and park in each competitor's lot → no trigger
- GPS jitter back and forth across the 100m edge → triggers once, not repeatedly
- poor-accuracy readings, mocked readings → never counted

This is where "are the rules right" gets proven, and it's the first substantive content for the roadmap's "comprehensive testing" item (this project's single existing Jest test is only a render smoke test - see the Jest primer entry and "Jest runs again" below).

**Layer 2 - emulator end-to-end (dual-emulator setup).** The customer emulator replays a route - Extended Controls → Location → Routes (GPX/KML import with playback speed), or a script feeding timed `adb emu geo fix` points - with the app in the background, while the shopper emulator should show the targeted modal at the right moment. Proves the whole pipeline: background service, reporting, the server's decision, Realtime, the hand-off. Repeatable, and the same setup records the demo video. The same fixture trips from layer 1 can be exported as GPX so the two layers test identical routes. A REST-only variant (posting fixtures straight to `reportLocation`) needs a real customer JWT from a script - this failed during the permission-tightening spike; the server SDK's ability to create a session for a user may solve it and is to be confirmed in the spike.

**Layer 3 - the real phone, near home.** Point a test `PickupZones` row at a nearby street and walk or drive around the block. Catches what an emulator can't: real GPS noise, Android throttling or killing the background service (varies a lot between phone makers - battery-optimization and "sleeping apps" settings), the real permission prompts, and battery drain per trip. Route replay on the real device is also possible with a mock-location app selected in Developer Options, with the test-mode switch on.

**Layer 4 - field test at the real store.** Confirms the real numbers with the real zone. Runs:
- a normal pickup approach and park
- driving past at road speed without stopping
- waiting at the nearest light
- pulling into each competitor lot
- phone in a pocket, screen off, another app (navigation) in front

After each run, review the `TripReadingsLog` for that trip on a map rather than watching the phone. The shopper side needn't be at the store: the shopper emulator at home, or the log itself, shows when the notification fired. **Safety:** the trip starts before pulling out; nothing on the phone is touched while driving - the server-side log is exactly what makes that possible.

**What "effective" means - the acceptance criteria, and the numbers for a presentation:**
- **Zero false triggers** across the pass-by, red-light and competitor-lot runs.
- **Every real arrival triggers.**
- **Trigger distance** consistently close to (and not beyond) 100m.
- **Latency** from crossing 100m to the shopper's modal - short enough that the heads-up is still useful.
- **Battery and data cost per trip** - readings per trip, drain on a typical 15-minute drive.

### When resuming: what needs to happen first

1. **Work on a branch** (e.g. `spike/proximity-location`) - spike code is disposable and shouldn't reach `main` until the choices are made.
2. **Connect a real Android phone early**, not at layer 3 - the largest unknown is whether the OS keeps a background location service alive, which varies most by phone maker and which emulators don't show. Developer Options + USB debugging, confirm it in `adb devices`, then install a Metro-free build once (`npx react-native run-android --mode release`; release is already signed with the debug key in `android/app/build.gradle`) and confirm it reaches Appwrite over mobile data.
3. **Run the spike** - time-boxed, output is decisions, not features:
   - **Background location:** Transistorsoft vs. a minimal custom Kotlin service, each at its smallest, judged on the real phone - do readings keep arriving with the screen off and another app in front? How does each get a fresh JWT on a drive longer than Appwrite's 15-minute JWT lifetime?
   - **Map:** MapLibre React Native v11 renders on RN 0.82, with a keyless tile source.
   - **Appwrite:** the plan supports Teams and row-level security; the Function execution quota fits ~60 executions per trip; and a script can obtain a test customer's JWT (failed during the permission-tightening spike - try the server SDK's create-session-for-user).
   - Record the outcome as its own DECISIONS entry, as the caller-identity spike was.
4. **Choose the demo zone's location** (needed by build step 2, not the spike): real store coordinates committed, real coordinates kept in config only, or the same geometry at a stand-in location. Then draw the pickup-area polygon and re-check the 356m figure against the nearest competitor's *lot edge*.

**Alternatives considered:**
- **On-device OS geofencing** (`GeofencingClient` / `CLCircularRegion`) - most battery-efficient, but puts the threshold in the client, can't cleanly express a polygon-plus-buffer (Android geofences are circles), and is the use-case Google Play's 2026 policy moves away from foreground services.
- **Streaming raw location to a table the Function listens on** instead of an HTTP action - would need client `update` on that table, reopening exactly what permission tightening closed.
- **Radius-only zone** - simpler, but the thing the neighbouring-lots requirement rules out.

**Consequences / left open:**
- **iOS is out of scope for now** - this machine can't build iOS. The design is platform-neutral (server-side decision), but iOS background location ("Always" permission, significant-change / region APIs) would be its own pass.
- **Mock-location spoofing** is detected and recorded, not prevented.
- **Order not ready when the customer arrives:** v1 still creates the arrival (staff see a waiting customer). This intersects the existing multi-order gaps (#2 consolidation, #3 warn-before-arriving in the ready-for-pickup entry) - still open.
- **Execution volume:** roughly one Function execution per reading. At one every ~15s, a 15-minute drive is about 60 executions - fine at demo scale, and one of the dials (report interval vs. responsiveness) worth naming for a production conversation.
- **Real coordinates for the demo zone:** the geometry (100m threshold, nearest competitor at 356m) comes from a real store and its real neighbours. Whether its exact coordinates get committed to a public repo is a separate choice - they'd identify a specific real location - versus keeping them in `.env`/console-only config, or shifting the same geometry to a stand-in location for the published demo.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## Open issues from a system-design review (not yet addressed)

**Context (2026-09-27):** With permission tightening done and the post-lock pass verified, the architecture was reviewed as a whole: not "does each action work" (every one was live-verified), but what happens under concurrency, partial failure, and a caller who doesn't use the app. Testing so far has been one action at a time, with one shopper and one customer on two emulators, which by construction can't surface most of what's below. Nothing here has been fixed yet. It's recorded so the gaps are named rather than unknown, and ordered roughly by how much each would matter in a real deployment.

**1. Check-then-act races in assignment and claim.** *(Fixed in code for assignment, claim, swap, rush interrupt and release; live verification pending - see "Race #1 fixed" below. Arrival reassignment is not covered yet.)* `handleClaimOrder` reads the order, checks `status === 'pending' && shopperID === ''`, then writes. Appwrite runs Function executions concurrently, and nothing makes the read and the write one step, so two executions can both pass the check before either writes:
- Two shoppers tap Claim on the same order at the same moment. Both pass, the Order ends with whichever write lands last, and *both* `ShopperStatus.currentOrderId`s point at it.
- Two orders are placed together. Both `orders.create` events call `getNextAvailableShopper`, both get the same idle shopper, and that shopper is assigned twice - one order silently lost from their view.

The same shape exists wherever a handler reads state and then acts on it (swap, arrival reassignment, the interrupt path). *Options:* Appwrite TablesDB transactions, if this instance's version supports them (to confirm); optimistic concurrency - a write that only succeeds if the row is still in the state that was read; or funnelling every assignment decision through a single serialized writer. A good first step is a small script that fires two `claimOrder` calls at once, to reproduce it before fixing it.

**2. Multi-row writes aren't atomic.** `assign()` writes the Order, then looks up and writes the ShopperStatus as a separate call. `reassignStuckArrival`, `handleSwapOrder`, and the unavailable-release path do the same across two or three rows. A timeout, crash, or thrown error between those writes leaves the rows disagreeing - e.g. an order that says `assigned` to a shopper whose `currentOrderId` is still empty, so the Function will happily give them a second order. *Options:* transactions (as above), or a **reconciliation sweep**: a periodic job that finds rows that contradict each other and repairs them. The existing every-minute cron is the natural home for it.

**3. Missed events leave work stuck, with no retry.** The design assumes every `orders`/`shopperStatus` event reaches the Function and succeeds. A failed execution logs an error and stops - nothing retries it. The scheduled sweep only covers stale *arrivals*; a `pending` order whose create event failed just waits until some shopper's status changes and triggers a new search. The general rule is that events will occasionally be lost or delivered twice, so handlers should be idempotent (safe to run twice) and backed by a periodic "is anything stuck?" check. *Option:* extend the cron sweep to also look for pending unassigned orders while an idle available shopper exists, which is the same safety-net pattern the arrival timeout already uses.

**4. The client still supplies values the server should own.**
- **Order contents and price.** `Orders` keeps `create("any")` - including guests - and `totalAmount` is computed on the phone (`getCartTotal()` in `CheckoutScreen.tsx`). A direct API call can create an order for any total. Finding 2 of the post-lock pass stopped the Function from *acting on* crafted orders in the wrong state, but not from them existing. *Option:* move order creation into a Function action that takes product IDs and quantities and computes prices from the `Products` table, then remove client `create` from `Orders` like `update` was removed.
- **Timestamps.** `arrivedAt` and `notifiedShopperAt` on a new arrival come from the customer's phone clock (`arrivalService.ts`), and the 60s hand-off timeout is measured from `notifiedShopperAt`. A phone clock a few minutes off makes the timeout fire immediately or much later than it should. *Option:* the Function (or Appwrite's own `$createdAt`) sets the time; the client's clock is never trusted for anything the server compares against.

**5. Reads are wide open - this exposes personal data.** Permission tightening removed `update` but left `read("any")` on `Orders`, `CustomerArrivals` and `ShopperStatus`, with `rowSecurity: false`. Any guest, logged in or not, can list every customer's delivery address, vehicle description and order history. The app's screens only *display* the signed-in user's own data, but that's UI filtering, not enforcement. In a real deployment this would be the most serious item here. *Option:* the same approach already planned for `CustomerTrips` in the proximity check-in plan - `rowSecurity: true`, with the Function setting each row's read permissions (the customer, plus a shoppers Team), since Realtime respects row permissions too.

**6. Smaller items.**
- **No automated tests for the Function's rules.** Every behaviour was verified live, which is thorough but slow, and bugs like the `isAvailable` revert (the `claimOrder` entry) were only found that way. The assignment and authorization rules in `main.js` are testable without the app, with the `databases` object mocked, and would be the highest-value tests to add.
- **Single store assumed.** Every shopper and order query is global; there's no `storeId`. Fine for the demo; partitioning by store would be the first structural change as this grew.
- **Hard-coded query limits.** `getInterruptCandidateShopper` only considers the first 50 busy shoppers (`Query.limit(50)`), and the sweep only the first 100 stale arrivals, with no paging - the rest are silently ignored.

**Consequences / left open:** All of the above is open. For a portfolio walkthrough, items 1, 2 and 5 are the ones most worth being able to explain even unfixed - "claim is check-then-act, here's the race, here's how I'd close it" demonstrates the understanding either way. Item 1 is the best candidate to actually fix first: it's small, reproducible with a script, and a first hands-on concurrency exercise.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## Jest runs again: the two setup steps the template test was missing

**Context (2026-09-27):** Ahead of presenting the project, `npm test` was the one thing flagged as worth fixing first - the repo is public, and a failing test run is the first thing a technical reviewer is likely to see. The Jest primer entry above diagnosed the first failure (`AsyncStorage is null`) and named the fix, but left it unapplied.

**Decision:** Two standard React Native test-setup steps, no app code changed:
1. **Mock AsyncStorage.** New `jest.setup.js`, registered via `setupFiles` in `jest.config.js`, swaps the native module for the JS mock the library ships (`@react-native-async-storage/async-storage/jest/async-storage-mock`) - exactly the fix the primer described.
2. **Transform ES-module dependencies.** With AsyncStorage fixed, the next failure was `SyntaxError: Unexpected token 'export'` from `@react-navigation/native`. Jest skips transforming anything in `node_modules` by default, but several of this app's libraries (React Navigation, React Native Paper, the vector icons, Appwrite) ship modern `import`/`export` syntax that Node can't run directly. A `transformIgnorePatterns` entry lets Babel transform those specific packages.

`jest.setup.js` also carries `/* eslint-env jest */`, since ESLint otherwise flags the `jest` global as undefined.

**Result:** `npm test` passes (1 suite, 1 test). `npx tsc --noEmit` clean; `npx eslint .` still 0 errors and the same 15 pre-existing warnings.

**Consequences / left open:**
- The one test is still the template's render smoke test - it proves the whole app tree can mount without crashing, which is worth having, but asserts nothing about behaviour. The pure-logic candidates the primer named, and the Function's assignment/authorization rules (see "Open issues from a system-design review"), are still the real testing work.
- Rendering `<App />` runs `AuthContext`'s mount-time `account.get()`, which makes a real network call to whatever `.env` points at (it fails as unauthenticated and is handled, so the test passes). For a clean, offline test, the Appwrite client should be mocked too - not done here.
- Node prints a harmless `--localstorage-file was provided without a valid path` warning at startup; it comes from the Node/Jest environment, not this project.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## Race #1 fixed: claim locks, decided by the database

**Context (2026-10-01):** Item 1 of the system-design review above. Every assignment decision in the auto-assignment Function reads first ("is this shopper idle? is this order still unclaimed?") and writes later, and Appwrite runs executions concurrently, so two executions can both pass the same check before either writes. The user's own experience with a production store app framed it: one order offered to one shopper at a time, others unable to touch it. That exclusive-offer-with-timeout model was considered and deliberately left out of this pass (scope: the race fix only). Fair rotation needed no change - `getNextAvailableShopper` already picks the longest-idle shopper (`orderAsc('lastActiveTimeStamp')`), and finishing an order resets that timestamp, so the same person doesn't get back-to-back orders while others are free.

**Spike first - which Appwrite primitives are actually atomic?** A throwaway-table script (Appwrite 2.3.0, `node-appwrite` 21) tested four candidates live:

| Test | Result |
|---|---|
| A. Read a row inside a transaction, change it outside, then stage a write and commit | Commit **succeeded** - a row that's only *read* isn't conflict-checked, so a transaction alone does **not** close check-then-act |
| B. Two transactions each stage "increment `lock` by 1, max 1", commit together | One commit `400 attribute_limit_exceeded`, the other ok, final `lock = 1` - safe |
| C. 10 concurrent plain `incrementRowColumn(max 1)` | 1 of 10 succeeded (`column_limit_exceeded` for the rest) |
| D. 10 concurrent `createRow` with the same custom ID | 1 of 10 succeeded (`409 row_already_exists`) |

**Decision:** B. `Orders` and `ShopperStatus` each get a `claimLock` integer column (0-1, default 0), written only by the Function:
- An order's lock is 1 while a shopper holds it in the shopping stage (`assigned`/`shopping`), 0 while pending and once it moves past shopping (`completeOrder`, `cancelOrder`).
- A shopper's lock is 1 while their `currentOrderId` points at something.

`assign()` now stages, in one transaction: a capped increment of the order's lock, a capped increment of the shopper's lock, and both relationship writes. Whichever execution commits second is refused by the database, rolls back, and gets `false`; callers re-read and decide again (`assignToIdleShopper`, `handleShopperBecameAvailable`, up to 3 attempts), or return `409` to the app (`claimOrder`, `swapOrder`). Swap and rush interrupt move a shopper straight from one order to another, so instead of the shopper's lock (which stays 1), the guard is a capped *decrement* of the order being left - only one execution can release it, and it also fails if that order has already moved past shopping, so a stale read can no longer drag a `ready_for_pickup` order back to `pending`. Releasing a shopper (`freeShopper`, used by going unavailable and `releaseAfterCompletion`) is transactional the same way.

**Why this over D (lock rows with a fixed ID):** D needs a separate table, and a crash between "create lock" and "write assignment" leaves a lock behind that needs an expiry and a cleanup job. With B the lock lives on the row it protects and is committed in the same transaction as the writes, so there's no state where one exists without the other. As a side effect this also closes item 2 (non-atomic multi-row writes) for every path that goes through `assign()`/`freeShopper()`, and makes those handlers safe against a duplicated event (item 3's idempotency point) - a repeated assignment attempt just loses the lock.

**Migration:** `functions/auto-assignment/scripts/add-claim-locks.js` creates both columns and backfills them from current state (held orders and busy shoppers start at 1). It has to run before the new Function version is deployed.

**Verification (2026-10-09), race test:** Reproduced the bug first: against the old Function, `repro-race.js` double-assigned one shopper on its 2nd attempt (one order orphaned). After migrating and deploying, it *still* double-assigned on the first post-deploy run - the fix hadn't engaged. Cause, found with three throwaway-table spikes: **a capped increment on a row whose column is `null` is a silent no-op** (`null + 1` stays `null`, the cap never fires, every transaction commits). Appwrite doesn't apply a new column's default to rows that existed before it, and the migration's backfill compared `(row.claimLock ?? 0) !== want`, which treated `null` as 0 and skipped every row that should be 0 - 50 orders and the idle shopper stayed `null`. Fixed to a strict compare (re-running the migration is idempotent), and the repro's cleanup now resets the locks too. After that: 7 of 7 runs gave exactly one assigned and one pending order (the repro's two orders race for one idle shopper). The spikes also confirmed the primitive itself is sound once the value is a real integer: concurrent, sequential, and staged-before-commit cases all refuse the second increment, with or without an `updateRow` on the same row in the transaction. **Lesson:** any migration that adds a column the code *depends on being non-null* must write explicit values to every row, and the test must run against migrated rows, not just freshly created ones.

**Verification (2026-10-10), dual-emulator pass:** Customer on one emulator, shopper on the other, against the deployed Function. Every transaction-committed write still fires the events and Realtime the app relies on: (1) a new delivery order auto-assigned to the idle shopper and the "New Order Assigned" modal appeared within seconds; (2) Start Order, mark the item found, Mark Out for Delivery - the shopper's task cleared, Drop Offs went to 1, and the customer's order detail showed Out for Delivery (`freeShopper` path); (3) going Unavailable from the assignment modal while holding an order released it to pending (Pick Tasks 1); (4) going Available again re-assigned that same pending order; (5) a rush pickup order placed mid-task interrupted the shopper: "Order Reassigned" modal, the old order back in the queue, the rush order as the current task; (6) swapping to the queued order from Pick Tasks gave "Order Swapped" and released the rush order back to pending. No Function-key scope errors. *Not covered:* the shopper-claim-from-list path (`claimOrder`) was not exercised separately, and the two-device simultaneous-claim race itself is covered by `repro-race.js`, not by emulator taps.

*Unrelated UI findings noticed during the pass (not caused by this change; both fixed the same day - confirmation screen now uses `slice(-8)`, and `OrdersScreen` subscribes to `subscribeToOrders` and refetches on any event for the customer's orders, verified live on the emulator):* the order confirmation screen shows `orderId.slice(0, 8)` while every other screen uses `slice(-8)`, so the same order has two different "short IDs" (#6ACA5F27 at checkout vs #8330D272 everywhere else); and the customer's My Orders list only loads on mount / pull-to-refresh, so its status badge goes stale while the order detail screen (which subscribes) is current.

*Original verification plan:* Both scripts live in `functions/auto-assignment/scripts/race-test/` (`spike-atomic.js` produced the table above; `repro-race.js` is the reproduction). Plan: run the migration, deploy, then reproduce with `repro-race.js`, which creates two pending orders at the same instant while exactly one shopper is idle (before the fix: both may land on that shopper, one orphaned; after: one assigned, one left pending), plus a dual-emulator pass over claim, swap, completion, going unavailable, and a rush interrupt to confirm the transaction-committed writes still fire the events and Realtime updates the app relies on.

**Consequences / left open:**
- `reassignStuckArrival` (arrival hand-off reassignment) still reads then writes without a lock - two executions could hand the same arrival to two shoppers. Same fix shape, not done in this pass.
- `cancelOrder` on an `assigned` order still leaves the shopper's `currentOrderId` pointing at the cancelled order (a pre-existing gap, not introduced here). The order's lock is cleared, so a swap from it now fails with `409` instead of silently reviving the cancelled order as `pending`, but the shopper still has to go Unavailable/Available to clear it.
- `Orders` keeps `create("any")`, so a crafted create could set `claimLock: 1` and make that order unassignable. Harmless beyond that order, and covered by item 4's proposed fix (server-side order creation).
- The Function's API key scopes are unchanged (`databases.*`, `documents.*`). If transactions turn out to need another scope, the first live execution will say so in its error.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

## Issue #5, smallest slice: who can read an order (Orders only)

*Status 2026-10-22: steps 1-4 done (spike, Team/`joinShoppersTeam`, `createOrder` action, backfill). Steps 5-6 (the `rowSecurity` flip, live verification) not started - `Orders` table permissions are still `create("any")`/`read("any")` as of this date, confirmed live. Scope chosen with the user: Orders only; `CustomerArrivals` and `ShopperStatus` follow the same recipe in later passes once this one is proven. Client-computed totals are kept for now, so the price half of item 4 stays open.*

### The problem, in plain terms

Today every row in `Orders` is readable by anyone, including people who aren't logged in. The app only *shows* you your own orders, but that's the app being polite - anyone calling the database directly could list every customer's delivery address and order history. That is a privacy gap that matters in any real deployment.

### What we want

Each order should be readable by exactly two groups: the customer who placed it, and shoppers (who need to see pending orders to pick them). Appwrite can stamp a "who may read this row" list onto each individual row (this is **row-level security**, `rowSecurity: true`). Two things make it less simple than it sounds:

1. **Appwrite doesn't know what a "shopper" is.** "Shopper" is just a `role` field in this app's own `Users` table; Appwrite's permission engine can't see it. To Appwrite every account is only a user ID. Stamping "readable by shoppers" on a row therefore needs something Appwrite *does* understand.
2. **That something is a Team.** A Team is Appwrite's built-in named group of accounts - a membership list. We create a Team called `shoppers`; a row can then say "readable by the `shoppers` Team", and Appwrite checks the membership list for us on every read (including Realtime subscriptions). Without a Team we'd have to stamp every shopper's individual ID on every order, and rewrite old orders each time a shopper joined.

### Why membership has to be added server-side

If the phone app added accounts to the Team, any user could add themselves to `shoppers` and read everyone's orders - the lock would be decorative. So the add must come from the backend: the Function, running with the project's secret API key, which clients can't tamper with. Flow: someone signs up as a shopper in the app (as today) -> the app asks the Function to finish setup -> the Function adds that account to the Team. A customer can't trigger it, because the Function checks the caller's JWT and their `Users.role` before acting. Existing shopper accounts are added once by a backfill script.

### Why order *creation* has to move into the Function too

When a client creates a row in a table with row security on and doesn't specify permissions, Appwrite gives the **creator** read, update and delete on it. A customer could then edit their own order's status or total directly - quietly undoing the permission-tightening lockdown. And a crafted create could stamp any permissions it liked. So `createOrder` becomes the next Function action (the 14th, same JWT pattern as the existing 13): it verifies the caller, writes the row with exactly `read(user:<customerID>)` + `read(team:shoppers)` and nothing else, and the client's `create("any")` on `Orders` is removed. *(The "creator gets default permissions" behaviour is from the Appwrite docs and should be confirmed with a small throwaway spike before relying on it - same method as the transaction spikes in the race #1 entry.)*

This also closes the last open consequence of race #1 (a crafted create setting `claimLock: 1`), because the Function chooses the initial field values, not the client.

### Plan (server first, each step verifiable on its own)

1. ✅ Throwaway spike on a scratch table: confirm the default-creator-permissions behaviour, that a `read(team:...)` row is readable by a Team member and not by a non-member, and that **Realtime** honours row permissions (the customer's and the shopper's subscriptions are the part most likely to surprise us).
2. ✅ Create the `shoppers` Team; add the `joinShoppersTeam` step (new shopper signup) and a backfill script for existing shoppers.
3. ✅ `createOrder` action; cut the app's checkout over to it while `create("any")` and `read("any")` still exist, so a bug degrades to "doesn't work" and is easy to revert.
4. ✅ Backfill script: rewrite permissions on existing `Orders` rows (customer + Team), idempotent.
5. ✅ Flip `Orders`: `rowSecurity: true`, table permissions down to nothing for clients. Rollback is the same PUT with `read("any")` and `create("any")` added back (the technique from the permission-tightening entry).
6. ◐ Verify live (server side done, in-app dual-emulator pass still to do): guest and wrong-customer reads get nothing; each customer sees only their own orders; shoppers still see pending and active orders; Pick Tasks, Drop Offs, Customer Check-ins, order detail and the live My Orders list all keep updating on both emulators.

### Spike results (2026-10-10, `scripts/race-test/spike-rowsec.js`, throwaway table/team/user, all cleaned up)

- **Creator defaults confirmed.** A client-created row with no permissions given came back with `read/update/delete` for the creator, and the creator could update it. So creation really must move into the Function.
- **Row and Team reads work.** On a server-made row with `read(user:customer)` + `read(team)`: the owner and a Team member could `get` and `list` it; a different user and a guest got 404 and saw 0 rows; the customer's update attempt was refused (401).
- **Realtime honours row permissions.** One update to the row reached the customer (1 event) and the Team member (1 event) and not the outsider (0). (Node needed a `window` shim for the SDK's heartbeat; that is a spike-harness detail, not an app issue.)
- Scopes needed on the dev key: `users.read`, `users.write`, `teams.read`, `teams.write`, `sessions.write`. The Function's own key will need at least `teams.write` for the join step.

### Step 3 done (2026-10-22): `createOrder` as a Function action

> **Correction (later the same day):** this step was committed on `main` but **not deployed** - the live Function was still the Oct 17 build from `feature/proximity-foreground`, which had no `createOrder` case, so checkout on `main` would have failed against production. Found during step 5's pre-flight (by downloading the active deployment and diffing it against the repo). See "Deploy gap and the lost cron schedule" below.

`createOrder` is now the 15th action in `handleHttpAction` (after `joinShoppersTeam`), following the exact shape of every other action: `resolveCaller()` verifies the JWT, then the Function writes the row with its own API key. `CheckoutScreen` now calls `functionActionService.createOrder`; the old client-side `orderService.createOrder` had no other callers and was removed, along with the `CreateOrderData` type it was the only user of.

The Function now owns every identity/integrity field, never taken from the caller: `customerID` (the caller's own `$id`, not whatever the client sends), `shopperID` (`''`), `status` (`'pending'`), `autoAssigned` (`false`), `claimLock` (`0` - closes the "crafted create sets `claimLock: 1`" gap the race-fix entry flagged and left for this step), and `orderDate` (server's own clock - a client-supplied value here would let a crafted call backdate an order to jump `getAvailableTasks`'s FIFO queue, a gap the old client version actually had). `items`, `totalAmount`, `deliveryAddress`/`deliveryNotes`, `priority`, and `scheduledReadyTime` stay client-supplied business data (`totalAmount`'s trust is the price half of item 4, still deliberately open). The row is written with exactly `read(user:<customerID>)` + `read(team:shoppers)`, nothing else - no update/delete, since every later write to an order goes through another Function action with the Function's own key.

**Deliberately not done in this step** (per the plan): `Orders` table permissions still have `create("any")`/`read("any")`. Until the step 5 flip, an old/forged direct write is still possible against the table - a real but narrow window, accepted so a bug in the new path degrades to "checkout doesn't work," not a new security regression on top of what already existed.

### Step 4 done (2026-10-22): backfill

`functions/auto-assignment/scripts/backfill-order-permissions.js` paginates every row in `Orders` (`Query.limit(100)` + `cursorAfter`, same cursor pattern as the race-test scripts) and rewrites each one's permissions to exactly `read(user:<customerID>)` + `read(team:shoppers)`, skipping any row that already matches. Run live against the 71 pre-existing orders: `71 updated, 0 already correct, 0 failed`. Re-run immediately after to confirm idempotency: `0 updated, 71 already correct, 0 failed`. No `customerID`-less rows were found, so the "SKIP (no customerID)" branch never fired. `rowSecurity` is still `false`, so this had no behavioural effect on the running app yet - it only matters once step 5 flips it.

One environment snag, not a code bug: the sandbox's default `node` (v26.8.1) failed every Appwrite SDK call with `TypeError: fetch failed` / `InvalidArgumentError: invalid onError method` from undici - some incompatibility between that Node build's fetch and `node-appwrite`'s HTTP layer, not a project issue. Every script under `functions/auto-assignment/scripts/` (this one and the race-test spikes) needs to run under the nvm-managed `v22.18.0` (`~/.nvm/versions/node/v22.18.0/bin/node <script>`), not whatever `node` resolves to by default.

### Deploy gap and the lost cron schedule (found 2026-10-22, during step 5 pre-flight)

**The live Function wasn't built from `main`.** The active deployment (Oct 17) had been deployed from `feature/proximity-foreground` - it had the trip actions (`startTrip`/`reportLocation`/`endTrip`, plus `expireStaleTrips`/`endTripsForOrder` hooks) but not `createOrder`. Deploying `main` as-is would have silently removed the trip actions from production; not deploying meant step 5 would break checkout. Resolved by merging `main` into `feature/proximity-foreground` and deploying from there (deployment `6ada3f4c91398c537277`). Two conflicts: `main.js` kept both sides of the action switch; `callFunctionAction` kept the branch's `{ success, data }` shape (the trip reporter reads `data.tripId`/`data.arrived`), with the `createOrder` wrapper lifting `data.orderId` so `CheckoutScreen` didn't change. **Lesson:** "done" for a Function change means deployed *and* exercised live, and deploys should come from one agreed branch - check the active deployment against the repo before any step that depends on it.

**The Appwrite plan no longer allows cron schedules.** The first deploy attempt failed with `403 billing_feature_unsupported` ("Your current plan doesn't support cron schedules. Use an interval instead..."). The live schedule had already been cleared to `''` on 2026-10-19 - so since then the every-minute sweep (stuck arrival hand-off reassignment/timeout, stale-trip expiry) has **not been running in production**. Event-triggered and HTTP-action paths are unaffected. `deploy.js` now falls back to no schedule with a loud warning when the plan rejects cron, and reports the live schedule rather than echoing the requested one. **Open:** restore the sweep (plan upgrade, Appwrite's interval option - not yet investigated - or an external trigger). Matters for the proximity demo: an unanswered auto check-in now waits forever instead of being reassigned.

**Step 3 verified live after deploying:** a script minted a real test customer's JWT (server SDK `users.createSession` -> `account.createJWT`), called `createOrder` with forged `customerID`/`status: completed`/`claimLock: 1`/`orderDate: 2000-01-01`, and got back an order with the caller's own `customerID`, `status: pending`, `claimLock: 0`, a server-clock `orderDate`, and exactly `read(user:<customer>)` + `read(team:shoppers)`. Cleaned up through `cancelOrder` (the real path). Every shopper had a current order at the time, so the test order couldn't be auto-assigned. Not yet done: a real checkout tap in the app.

### Step 5 done (2026-10-22): the flip

`Orders` changed from `rowSecurity: false`, `["create(\"any\")","read(\"any\")"]` to `rowSecurity: true`, `[]`, via the dev key's `updateTable` (same operation as the permission-tightening REST `PUT`). The flip ran in one script with checks right after and an automatic rollback to the recorded `before` state if any failed. All passed:

- Guest: `listRows` -> 0 rows; `getRow` on a real order -> 404.
- Customer (session for a test customer): sees exactly their own 64 of 72 orders; `getRow` on another customer's order -> 404; `updateRow` on their own -> 401; direct `createRow` -> 401 (so the creator-defaults hole from the spike is closed).
- Shopper (Team member): sees all 72 orders.
- "Shopper sees pending orders" passed only vacuously (0 of 0 - there were no pending orders at the time) - the in-app pass must cover it with a real pending order.

Rollback if the app turns out to depend on something missed: the same `updateTable` with `rowSecurity: false` and `["create(\"any\")","read(\"any\")"]`.

**Still to do (step 6, in-app):** dual-emulator pass - checkout tap (creates via `createOrder`, appears pending to shoppers), Pick Tasks, Drop Offs, Customer Check-ins, order detail, and the live My Orders list all updating via Realtime now that the server filters events by row permissions.

### Things to watch

- Other tables that expose order-linked data (e.g. anything carrying the same address or customer name) are not covered by this slice; check the `Users` table's read permission before calling #5 closed.
- The Realtime channels are shared and today filter client-side ("no server-side filtering" note in `realtimeService.ts`). Row permissions make the server do that filtering, which is better, but it changes which events each device receives - hence step 6.
- Orders created before the backfill have no row permissions, so the backfill must run *before* the flip.

### The portfolio story

*A privacy gap found by reviewing my own system, fixed the way a production system would be.* The interesting part is not "add a permission" - it's seeing that the obvious fix (turn on row security) is unsafe on its own, because of who owns the row at creation time, and that the real fix is architectural: **the client never writes rows it can later control; the server owns creation, permissions and group membership.** Concretely: row-level security, Teams as an access-control primitive for roles the platform doesn't natively model, server-owned membership so users can't self-promote, a staged rollout that stays reversible until the final flip, and live verification from both sides (the person who should see the data and the person who shouldn't). It builds directly on the earlier work - the JWT-verified Function actions, the permission lockdown and the live dual-emulator verification method - so it reads as one coherent security story rather than a one-off patch.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## Rush notifications and order swapping: before and after (a code and database audit)

**Context:** From my own use of a production seller app (I cannot give a version or date; it was still true after a major update to that app, which did not change anything about rush orders): a rush order raises no alert, so someone has to actively watch for it, and a shopper cannot swap off an auto-assigned order. I observed both myself and believe they are related. Personal experience only; I have no view of that app's internals. This entry answers "what would it take to build that?" with the actual changes in this repo.

**Short answer:** the part that *decides and notifies* is about 100 lines. The rest of the work was making it fast, safe, and correct under concurrency. Counts below are `git show --shortstat` per commit; they include docs (DECISIONS.md/README), and `e5f5712` also carries the arrival hand-off work, so treat them as upper bounds for this feature.

### Before
- `Orders` already had `interruptedAt` / `interruptReason` (README schema table; `src/types/index.ts:96-97`), referenced by no code.
- A rush order was `priority: 1` plus a `scheduledReadyTime` 30 minutes out (`41b6c98`). A busy shopper got no signal at all.
- No swap: leaving an order meant abandoning it via the status dropdown.

### After: the pieces
| Piece | Where | Job |
|---|---|---|
| Pick who to bump | `functions/auto-assignment/src/main.js:114` `getInterruptCandidateShopper` | Busy, available shopper whose current order is due latest |
| Decide when | `main.js:472` `handleNewOrderPlacement` | Idle shopper first; only `priority === 1` may bump someone |
| Write it | `main.js:302` `assign()` | Sets `interruptedAt`/`interruptReason`, moves the shopper to the new order |
| Notify the shopper | `src/context/ShopperAssignmentContext.tsx:328` `checkInterrupt`, `src/components/shopper/OrderInterruptedModal.tsx` | Detects the bump and shows the modal |
| Deliver it live | `src/services/realtimeService.ts` | Appwrite Realtime subscriptions for Orders, ShopperStatus, CustomerArrivals |
| "More urgent order" toast | `ShopperAssignmentContext.tsx:346` `checkUrgentOrder`, `UrgentOrderToast.tsx` | Non-blocking hint for shoppers who were not bumped |
| Swap UI | `src/screens/shopper/TaskDetailScreen.tsx:295-365` | Swap action plus confirm dialog when already mid-task |
| Swap on the server | `main.js:786` `handleSwapOrder`, `src/services/functionActionService.ts:80` | Claim the new order and release the old one in one transaction |

### After: how it grew
| Commit | Change | Size |
|---|---|---|
| `41b6c98` | Rush toggle at checkout | 4 files, +188/-16 |
| `6fb0c83` | Interrupt + modal, client-side, polling every 8s (first working version) | 9 files, +704/-1 |
| `d62b46e` | Polling replaced by Realtime | 11 files, +554/-127 |
| `e5f5712` | Assignment/interrupt moved to a server Function | 17 files, +1750/-629 |
| `e8ad14e` | Remaining client writes moved to server actions | 11 files, +524/-494 |
| `59f8a6d` | Dead client write paths removed | 4 files, +24/-356 |
| `1c24bb9` | Permission fix | 2 files, +38/-5 |
| `a390871`, `f220dfc` | Claim/assignment race fix, null-bug follow-up | 10 files +1012/-161; 9 files +138/-4 |
| `47dc0a7` | Order creation server-side, row permissions backfilled | 8 files, +591/-156 |

### Database / infrastructure changes
- **Schema:** no new fields; reuses `priority`, `interruptedAt`, `interruptReason`.
- **Permissions:** `update("any")` removed from Orders, ShopperStatus, CustomerArrivals; all writes now go through the Function.
- **Infrastructure:** deployed event-triggered Function with a cron schedule; a shoppers Team; row-level permissions on Orders.

### Why it was not a few lines
1. **Latency:** the first version polled; up to 8s late until Realtime.
2. **Races:** two shoppers could claim the same order until claim locks.
3. **Trust:** if clients can write orders, a client can fake an interrupt, so writes moved server-side with JWT-verified callers.
4. **Live-only bugs:** e.g. a dynamic `interruptReason` string failed schema validation, found only by running it against the real Appwrite project.

**Consequence:** roughly 100 lines to make it work, roughly 2,500 net lines across the commits to make it fast, safe and correct.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## Gather alert by ETA, with manual buttons as the fallback (designed 2026-11-21, not built)

**Context:** The live customer app asks the customer to tap "I'm on my way" when they are about 5 minutes out, then "I have arrived". A fixed 5 minutes is unreliable (see pain point #1: Target is across a 5-lane street, so it is under 5 minutes away, and pickup time and traffic can't be predicted). The proximity check-in already built is distance-based: it fires at 100m from the pickup polygon's edge, which for a moving car is only about 10 seconds of warning, too little for a shopper to start gathering items.

**Decision:**
1. **Two separate signals.** A *gather alert* (customer is about to arrive) and *arrival* (customer is at the lot). The existing 100m proximity trigger stays as arrival.
2. **The gather alert fires when the customer's ETA is under 90 seconds and stays under it for a sustained period** (start at 20-30 seconds, tune in testing), whether or not the customer tapped "I'm on my way".
3. **ETA is computed without a routing API:** straight-line distance to the store divided by the customer's measured GPS speed, smoothed over a few readings. Measured speed already reflects traffic. A stopped customer has no ETA, so someone parked at Target never triggers. Also require the distance to be shrinking, so someone driving past on the road does not.
4. **Manual buttons stay as a fallback**, not just a convenience. If the phone is in a power-saver mode, location is off, or the app is closed, the customer can still tap "I'm on my way" / "I have arrived" and the shopper is told. "I'm on my way" alone does not fire the gather alert.
5. **Arrival asks for a parking spot with buttons (1 to 5), not free text.** The schema already requires a number from 1 to 5. This is a usability choice only; the earlier idea of ambiguity between shared lots was wrong (see the pain-point table).

**Why:** the shopper needs lead time before the customer is at the door, and a time-based rule matches what the shopper actually cares about. It also avoids trusting a customer's own guess at "5 minutes".

**Alternatives considered:** a routing API with live traffic (more accurate across the highway, but adds a key, cost and a dependency; revisit only if measured-speed ETA proves too noisy); keeping the manual buttons only (what the live app does); lowering the distance threshold instead of adding ETA (still gives a driving customer almost no warning).

**Consequences / left open:**
- Not built, and not tested on a real phone. Straight-line distance understates the route across the highway; the sustained period and the shrinking-distance check should absorb most of it, but that is a guess until tested.
- The current build is foreground-only. How Android battery saver or iOS Low Power Mode change location updates on real phones has not been tested; this is the reason the manual fallback exists.
- Thresholds (90s, 20-30s sustained, smoothing window) are starting points to tune.
- **Built so far (2026-11-22): the pure ETA decision only** (`evaluateEta` in `functions/auto-assignment/src/zone.js`, fixture tests in `__tests__/zone.test.js`). Not yet wired to the Function, the schema or the shopper UI. "Sustained" is implemented as 2 consecutive trusted readings (about 30s at the 15s report interval) so the reporting interval, and the server-call cost, did not have to change.
- **Server wiring built, schema applied, Function deployed and verified live (2026-11-22).** `reportLocation` now calls `evaluateEta`, keeps its state on the trip row (`smoothedSpeed`, `etaDistance`, `etaUnderCount`, `gatherAlertAt`), and on firing stamps `Orders.gatherAlertAt`, a timestamp with no location, so a shopper can be told without ever being able to read an approaching customer's position. The order is stamped before the trip records the alert, so a failed write retries on the next reading, and an already-stamped order is never restamped. Those five columns were added to the live project with `functions/auto-assignment/scripts/add-gather-alert-fields.js` (idempotent). Order of operations matters: the schema must exist before the new Function is deployed, because writing an unknown column fails the whole `reportLocation` call and would break proximity check-in. Node 26 breaks the `node-appwrite` SDK's HTTP layer ("invalid onError method"), so that script calls the REST API with plain `fetch`; `deploy.js` was ported to REST the same way (it is the only thing that needed the SDK's multipart upload, now a plain `FormData` POST). Deployed as `6b033c13a1da313044fa`; the previous active deployment `6ada3f4c91398c537277` is the rollback target. Live smoke test as the test customer against the real Function and pickup zone, approaching at 6 m/s from 800 m: no alert at 800, 650 or 520 m, alert on the 420 m reading (ETA 70s, second consecutive reading under 90s), none at 330 m; `Orders.gatherAlertAt` and the trip state were written and no arrival was created. The schedule is still empty (the plan rejects cron), so the stuck-arrival and stale-trip sweeps still do not run. Secret variables are never returned by the API, so `deploy.js` reports every variable as "Updated" on every run; that is expected, not a drift.
- **Shopper side built and verified on the emulator (2026-11-22).** Two surfaces from one signal (`Orders.gatherAlertAt`): (1) a persistent "Arriving soon" list on Customer Check-ins (ready pickup orders with the stamp and no check-in yet; refreshes on the orders realtime channel), the source of truth; (2) one toast per order ("<name> is about a minute away (order #X). Bring it out."), only for the shopper the order is assigned to, only while the stamp is under 2 minutes old, and only once per order per app session (`isFreshGatherAlert`, unit tested), because duplicate and mistimed alerts are exactly pain point #5. The toast is handled before the context's "has a current order" guard, since a shopper whose order is already ready usually has none. Not covered: a shopper who is not the order's owner never gets the toast (they see the list); a toast missed during a realtime reconnect is not replayed (the list is the fallback, and it loads on focus). The emulator's realtime socket dropped and reconnected about every two minutes during testing, and one alert was missed that way; the same push, sent again on a stable connection, arrived in under a second.
- **Manual "I'm on my way" fallback built (2026-11-22).** When location sharing can't start (permission denied, error), `OnMyWayCard` offers "Tell the store I'm on my way anyway". It calls a new `onMyWay` Function action that stamps `Orders.onMyWayAt` (new datetime column, applied live; the Function does the write because customers can't update `Orders` directly after the permission tightening). It never sets `gatherAlertAt`, so it cannot fire the gather alert (point 4). The shopper sees it as a row in "Arriving soon" ("says they're on the way (no live location)") and gets no toast, to avoid adding to pain point #5. Verified live: Function stamps onMyWayAt only, and the shopper emulator's list updated over realtime. Not verified in the emulator: the customer-side button itself (needs location to fail); covered by typecheck only. Known gaps: the row stays until the order leaves `ready_for_pickup`; no "cancel on my way". Deployment 6b0345cd0ce921aa2317; rollback 6b033c13a1da313044fa.
- **Correction to decision 3:** the "distance is shrinking" check does *not* stop a drive-past on the road from firing. Until the car passes the lot it looks identical to one arriving, so the alert fires on the way in (the test `known limit: a drive-past...` pins this). Arrival is unaffected: its speed gate still stops a drive-past from checking in. What the shrinking check does stop is a car driving away, and GPS jitter around a fixed point. Accept the occasional early alert for a drive-past, or revisit if real-phone tests show it is common.

**Provenance:** proposed by Claude Code · evidence see entry (not individually re-checked) · approved by author (default; not confirmed per entry)

---

## Auto-assignment Function is plain JavaScript (found 2026-11-23, left as a documented gap)

**Context:** The app is TypeScript, but `functions/auto-assignment/src/` (`main.js`, `trips.js`, `zone.js`) is plain ESM JavaScript on Node 22. It was scaffolded that way in `e5f5712` (2026-09-13) by the AI assistant, without being asked for and without a recorded reason. The probable reason is that Appwrite runs `.js` directly and a TypeScript Function needs a build step; that is a guess.

**Decision:** Leave it as JavaScript for now. Revisit as its own branch off `main`.

**Pros of leaving it:** no build step (`deploy.js` ships the source as written); the Function is small; it is deployed and verified live, so a conversion risks live auto-assignment.

**Cons:** nothing checks that the app and the Function agree on message shapes (the `{ success, data }` shape was already kept in sync by hand once); the most important logic in the project has the least checking; inconsistent with the rest of the repo.

**Options when revisited:** (1) `// @ts-check` with JSDoc types, no build step, cheapest; (2) full TypeScript with shared order/arrival types and `deploy.js` running `tsc` then uploading `dist/` (rollback already exists in the deploy script).

**Provenance:** proposed by Claude Code · evidence none (no reason recorded; the build-step explanation is a guess) · approved by not asked

**Lesson:** the choice was made silently by the AI. Knowing this class of gap in advance is what lets the developer ask at the moment the choice is made.

---
## Arrival modal: remember what it already showed, and stop moving the shopper on accept

**Context:** Two gaps named in the notification before/after audit (see "Rush notifications and order swapping"). (1) `handleArrivalEvent` had no memory of arrivals it had already shown, so any replayed or unrelated realtime update of a still-`waiting` arrival could reopen the modal. (2) `acceptArrival` always navigated to Customer Check-ins, discarding whatever screen the shopper was on.

**Decision:** (1) `isNewArrivalNotice` (`src/utils/arrivalNotice.ts`) keeps a seen set keyed `arrivalId:notifiedShopperAt`, checked after the ownership test so a notice for someone else's order is never marked seen. (2) `acceptArrival` no longer navigates; the now-unused `useNavigation` wiring was removed from the context.

**Why the timestamp is in the key:** the Function reassigns a stuck arrival by resetting `notifiedShopperAt` on the same document. An ID-only key would swallow that reassignment, defeating the hand-off timeout. Including the timestamp makes each assignment a distinct notice while still blocking replays.

**Alternatives considered:** ID-only key (rejected, above); a time-window dedup (arbitrary threshold, same failure on slow reconnects); keeping the navigate but skipping it when already on a related screen (more branching than just not navigating).

**Consequences / left open:** accepting is now quiet, so a shopper who accepts and does nothing must find Customer Check-ins on their own (the Dashboard's live arrival badge points there). The seen set lives in memory, so an app restart forgets it; a still-waiting arrival is then re-fetched and shown once, which is acceptable. **Verified:** fixture test (`__tests__/arrivalNotice.test.ts`, 35 tests pass), typecheck, and live on the emulator (2026-11-24, shopper.tester sitting on the Shopping screen of its current order, arrival created over REST as the customer): the modal appeared once on top of the Shopping screen, accepting it set the arrival to `in_progress` server-side, and the shopper stayed on the Shopping screen. **Not live-verified:** the replay case (a second realtime update of the same waiting arrival); that is covered by the fixture test only, because accepting changes the status and the modal has no dismiss that leaves the arrival `waiting`.

**Provenance:** proposed by Claude Code · evidence fixture test, typecheck, live emulator test (accept path) · approved by author

---
## Real-phone drive test dropped from the video, replaced by a verbal walkthrough (2026-11-24)

**Decision:** the real-phone field test (checklist in "Proximity check-in and the staff lot map") will not be run for the video. The talk presents the emulator route replay and fixture tests as what was verified, says plainly that a real-phone drive was not done, and describes verbally what it would check, including the runs expected to fail (locked screen, backgrounded app).

**Why:** the author's call; the real drive is the last, most expensive layer of the test plan, and the foreground-only version's limits are already documented.

**Consequences / left open:** the 90 s, two-reading and smoothing values stay starting guesses; nothing here has been shown to hold on real GPS. The checklist stays in this file as the plan if the test is ever run. Also dropped in the same pass: time estimates in the script's production map, because none were measured.

**Provenance:** proposed by author · evidence none · approved by author


---

## Arrival hand-off timeout without cron: a client-driven sweep and a visible countdown (2026-11-28)

**Context:** The 60 s arrival hand-off timeout (see "Arrival hand-off corrected" above) depended on an every-minute cron schedule. The Appwrite plan stopped allowing cron (see the 2026-10-22 entry: `403 billing_feature_unsupported`), so since 2026-10-19 an unanswered arrival has waited forever. UI audit #13 also noted the shopper's modal never showed the countdown, which would have been misleading with the timeout not running at all.

**What was tried first:** a one-off delayed execution. When an arrival is created or reassigned, the Function would schedule one run of itself 60 s later with `createExecution` and `scheduledAt`, giving an exact timeout with no cron. Tested live over REST with the project API key: every request was rejected with `400 Execution schedule must be a valid date, and at least 1 minute from now`, for 65 s, 125 s and 1 hour ahead, in ISO, space-separated and zone-less formats, with and without a body. Clocks agree with Appwrite's, so it is not a date problem. Most likely a plan restriction like cron's, but Appwrite did not say so; the cause is unconfirmed. Nothing was written by these attempts.

**Alternatives considered:**
- External pinger (cron-job.org, Cloudflare Worker cron): works, also covers a future 9 pm cancel sweep, but adds a third service and a secret. Not rejected for good; it is the upgrade path.
- Lazy sweep on every Function invocation: free, but nothing fires if the system is idle.
- Self-host Appwrite or upgrade the plan: removes the limit, overkill here.

**Decision:** drive the timeout from the clients, with the server still the only authority on whether an arrival is overdue.
1. **New HTTP action `sweepArrivals`** (`functions/auto-assignment/src/main.js`). It runs the same `handleScheduledSweep` the cron used. Any signed-in caller may trigger it, because it only acts on arrivals the *server's* clock says are older than 60 s; a call too early, or a repeated call, is a no-op.
2. **Countdown in `ArrivalNotificationModal`**, computed from the arrival's server-written `notifiedShopperAt` plus 60 s ("Respond within 55s or this goes to another shopper"). At zero it shows "Time expired - reassigning..." and calls `sweepArrivals`, then retries every 10 s while the modal is still up (a device clock running ahead would otherwise call too early and then never again).
3. **Backstop in the customer's `ArrivalNotificationCard`:** while the customer is waiting, their app calls `sweepArrivals` every 30 s. The customer is at the store with the app open, so this covers a shopper whose app is closed or killed, which is exactly the case the timeout exists for.

**Tradeoffs and limits:**
- The timeout is no longer a guarantee. If the shopper's app and the customer's app are both closed, nothing fires until someone opens one. Cron (or a pinger) would not have this gap.
- Worst case is now about 60 s plus up to 30 s from the customer's backstop, when the shopper's app is not open; with the shopper's modal open it is about 60 s.
- Reassignment itself is unchanged: the sweep marks the timed-out shopper unavailable and the existing `shopperStatus` event handler reassigns. If no one else is free the arrival stays stuck and the modal stays up with live buttons, same as before.
- `sweepArrivals` also runs `expireStaleTrips`, so stale proximity trips are now cleaned up whenever anyone sweeps, which partly addresses the "sweeps not running" note above.
- Not solved: the end-of-day (9 pm) cancel sweep. It needs a trigger that works with every app closed, so it points at the external-pinger option.

**Verification (2026-11-28):**
- REST: a 2-minute-old waiting arrival plus a `sweepArrivals` call as the shopper marked that shopper unavailable; an invalid JWT returned 401.
- Emulator, shopper side: modal showed "Respond within 55s", 29 s later the count matched the 60 s deadline, and at zero it showed "Time expired - reassigning..." while the shopper went Unavailable (status card and database).
- Emulator, customer side (shopper app force-stopped so only the customer could trigger it): after "I've Arrived" at 17:09:49, the Function log shows an HTTP execution every 30 s (17:10:21, 17:10:51, 17:11:21). The 17:10:51 call was 62 s after the arrival, so it timed out and marked the shopper unavailable (17:10:52, plus the follow-on event executions). The backstop works on its own.
- **Overlapping sweeps (added 2026-11-28):** the shopper modal's retries and the customer's 30 s backstop can run `reassignStuckArrival` for the same arrival at once. It now re-reads the arrival just before writing and stands down if it is no longer `waiting` or `notifiedShopperAt` changed. This is read-then-write, not atomic: two runs choose the next shopper the same way, so a double run is normally an idempotent repeat. A truly atomic claim needs a `claimLock` column on `CustomerArrivals` (the existing capped-increment pattern). No test was written (`main.js` is not importable without mocking `node-appwrite`) and the guard is not deployed or verified live.
- **Not yet verified live:** the reassign-to-a-second-shopper path after a client-driven timeout (only one shopper account exists), and a real device with a skewed clock.
- **Test-data note:** the order detail screen decides "pickup" from `deliveryAddress` starting with `PICKUP:`. A hand-patched order with any other text shows no arrival card and an all-Pending timeline.

**Operational note:** `deploy.js` fails on Node 26 (`invalid onError method` from the SDK's bundled fetch). `npx -y -p node@22 node functions/auto-assignment/scripts/deploy.js` works.

## End-of-day cancel sweep: how to cancel unpicked orders at a cutoff (2026-11-28, not built)

**Context:** the production seller cancels and refunds every order that was not picked by 9 pm CST. This app has no payments, so only the cancel half applies. It needs a trigger that fires with every app closed, which is the one thing Appwrite cron would have given us (disabled on this plan, see the arrival-timeout entry above).

**Options:**
1. **Lazy sweep** (on app open, or on any Function call, e.g. piggy-backed on `sweepArrivals`). Free and no new service. Weakness: nothing runs if nobody opens the app, so orders stay `pending` past the cutoff until someone does. Fine for a demo, wrong for a real cutoff.
2. **External pinger** (cron-job.org, or a Cloudflare Worker cron trigger) calling a new HTTP action once a day, or every few minutes. The only option that works with all apps closed. Cost: a third service and one shared secret.
3. **Upgrade the Appwrite plan or self-host.** Restores native cron. Overkill for this project.

**Decision (2026-11-29):** no external pinger will be built. Free-tier platform limitation (no cron); this entry is the production design, and the demo uses option 1 only. **Original recommendation:** option 2, with option 1 as a free safety net (the same action also runs from `sweepArrivals`, so a stray open app catches a missed ping). The pattern already exists: a sweep is idempotent because the server's own clock decides what is overdue.

**Store rules (from the owner, 2026-11-28):** same-day pickup orders must be placed by **7:30 pm**; orders placed for the next day are **never assigned on the current day**, even if the queue is empty. Consequence: at the 9 pm sweep, every order due *today* is either picked or cancelled, and a next-day order is never touched by tonight's sweep.

**Shape of the build:**
- New action `cancelUnpickedOrders`. It is not a user JWT action; it authenticates with a shared secret in a header or the body, compared in constant time, stored as a Function environment variable and in the pinger.
- Cutoff computed on the server, not sent by the caller: 9 pm in the store's timezone (America/Chicago, via `Intl`, so daylight saving is handled). The sweep only runs when now is past it, so an early or repeated call is a no-op.
- Which orders: `scheduledReadyTime` on today's store date (Chicago) and status `pending` or `assigned`. **`shopping` and later are left alone** (decided 2026-11-28): customers cannot cancel once fulfilment has begun, and cancelling at 9 pm would throw away picking work already done; the shopper finishes. Any order still `shopping` at 9 pm should surface to the owner instead of being cancelled silently.
- Writes go through the same cancel write as `handleCancelOrder` (`status: 'cancelled'`, `claimLock: 0`), plus the shopper release below.

**Two gaps this exposed in the app (fixed separately, 2026-11-28):**
- Assignment had no same-day rule: `getNextOrderForAssignment` took the earliest `scheduledReadyTime` with no date filter, so an idle shopper was handed tomorrow's order. It now only considers orders due before the start of the next store day.
- Checkout offered same-day slots up to 9 pm close with a 30 min prep, with no 7:30 pm order cutoff. After 7:30 pm it now offers only tomorrow's slots. Rush orders do not use the slot picker; the owner confirmed (2026-11-29) rush also stops at 7:30 pm, so the checkout hides the Rush toggle and rejects a rush submit after the cutoff (`isPastSameDayCutoff`, shared with the slot picker). Client-side only, like the slot check; the server does not re-check (see the client-trusted-time gap).

**Gaps to settle before building:**
- **Shopper release.** Found 2026-11-28: cancelling an `assigned` order set it `cancelled` but never cleared the shopper's `currentOrderId`/`claimLock`, no event handler reacts to `cancelled`, and the client does not clear it, so the shopper stayed stuck on a dead order. **Resolved for customers by a store rule instead of a fix:** a customer can cancel only while the order is `pending` (before a shopper is assigned); `cancelOrder` returns 409 otherwise and `OrderDetailScreen` only shows Cancel for `pending`. The gap **remains for the sweep**: it will cancel `assigned` orders, so it must release the shopper in the same transaction (capped order-lock decrement, `status: 'cancelled'`, shopper `currentOrderId: ''`/`claimLock: 0`; the shopper's resulting update event then lets the become-available handler give them the next order). A working version of that transaction was written inside `handleCancelOrder` in `1299bbf` and removed again in the next commit; copy it from there. Remaining customer-side race: a cancel that reads `pending` just before the Function assigns it can still overwrite the assignment (cancel's write is not lock-guarded); small window, left as is.
- **Customer notice.** Customers should see why an order vanished ("cancelled - not picked in time"). Not designed.
- ~~Whether rush orders also stop at 7:30 pm.~~ Yes (2026-11-29), built.

**Not started:** nothing is built, deployed or tested. Building the pinger needs an account of yours.
