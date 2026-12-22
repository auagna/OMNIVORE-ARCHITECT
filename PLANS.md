# OMNIVORE ARCHITECT Execution Plans

Use this file for multi-stage work that cannot be completed and verified in one focused change. Keep plans alive: update decisions, evidence, progress, and discoveries as work proceeds.

## Plan status

- `Draft` — scope or acceptance criteria remain unresolved.
- `Ready` — dependencies and acceptance criteria are known.
- `In progress` — implementation has begun.
- `Blocked` — a named dependency or decision prevents progress.
- `Verified` — acceptance evidence is recorded.
- `Superseded` — replaced by a linked decision or plan.

## Home and Explore navigation — Verified locally

Keep Home and Explore in the dock and link the central header mark to Home.
Move the month grid and dated agenda into Explore with shared type/category
filters. Preserve existing calendar links and the signed-in MINE scope.
Place the closest hosted or confirmed event above NEXT, using the same cover
rows without repeating the event in discovery. No schema or permission changes.

Local checks: 358 Vitest tests passed, including personal schedule selection
and authenticated/guest reads. Lint, typecheck and production build passed.
Checked the legacy date redirect, filtered calendar, empty personal schedule,
view switching, header link and keyboard return in a local browser. At 320,
375, 390, 430, 760 and 1280 px the dock split evenly and the 44 px mark link
stayed centered without page overflow. Playwright suite and live account
verification remain separate release checks.

## Mobile reading hierarchy — Verified locally

Check Home → Explore → Detail and the shared layout on Calendar, MY, proposal,
login, and operator pages. Keep OA dark and editorial. Show short categories in
the list, full context on detail, and exceptional states alongside logistics.
Reserve space around navigation, preserve readable form controls, and reflow
long titles. Verify narrow screens, desktop continuity, keyboard, tests and
build. No changes to data, permissions, or production configuration.

### Scope and Coverage

Full pass centered on member Home → Explore → Detail. Sampled the shared
layout on adjacent pages, not all workflows. Next 16, React 19, Tailwind 4
and OA CSS tokens. Project reference: AGENTS.md. Adapted Apple HIG
[layout](https://developer.apple.com/design/human-interface-guidelines/layout)
and [type hierarchy](https://developer.apple.com/design/human-interface-guidelines/typography)
to the dark editorial theme; CSS sizes are project choices.

| Domain | Evidence inspected | Result |
| --- | --- | --- |
| Accessibility | Keyboard TALK, locked state, focus, zoom controls, narrow reflow | 1 resolved |
| Layout | Shared rows, safe area, month and proposal controls, admin lists | 2 resolved |
| Writing | List, category, status, detail, empty, loading and error labels | 1 resolved |
| Typography | Computed headings, long Korean titles, form fields | 1 resolved |
| Colors | Rendered secondary labels, dates, join and navigation | Clear on sampled pairs |
| UI | Header controls, selected tab, navigation states, reduced-motion CSS | 1 resolved |

### Findings

| # | Severity | Domain | Location | Before | After | Why |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | HIGH | Accessibility | src/app/globals.css:63 | 320px minimum on 305px usable width | No document minimum | Prevent horizontal scrolling |
| 2 | MEDIUM | Layout | src/app/globals.css:298 | Text showed beneath floating dock | Solid safe-area backing | Keep content out of the system gesture area |
| 3 | MEDIUM | Typography | src/app/(member)/member.css:130 and src/app/globals.css:272 | 390px headings around 25/20px, larger MY and detail | 20/17px, detail 24px, system 28px | Avoid competing headings |
| 4 | MEDIUM | Layout | src/app/(member)/member.css:131 | 14px rows and 28px group gaps | 20px rows and 44px gaps | Distinguish groups from individual events |
| 5 | MEDIUM | Writing | src/features/programs/views/program-editorial-link.tsx:24 | Three-part overline | Category only, exceptions near location, full detail retained | Shorten scanning path |
| 6 | LOW | UI | src/app/globals.css:286 | Boxes around adjacent header icons | Keep touch targets, lighten icon treatment | Emphasize program content |

### Considered but Rejected

| Location | Candidate | Rejected because |
| --- | --- | --- |
| Member forms | Scale all text down | Keep controls at 16px or larger and support text resizing |
| Program rows | Remove all statuses | A cancelled or full event still needs visible context |
| Shared navigation | Replace the OA design with generic rounded cards | Preserve the existing identity and three-tab navigation |

### Verification

- npm run lint, npm run typecheck, npm run build, npm test -- --maxWorkers=3: passed.
  First run had an asynchronous focus assertion failure. It passed in isolation;
  waited for the effect in the test and reran all 348 tests successfully.
- Mock Home, Explore → exhibition → TALK, Calendar, MY, profile, login,
  admin overview and member list: no document overflow at 320/375/390/430/1280.
  At phone widths: create → workshop → schedule gave aligned times, 16px inputs.
  Sampled dark text contrast ratios: 7.3:1 through 15.4:1.
- Not verified: physical iOS Safari and its changing toolbar, 200% text scaling,
  assistive technologies, the full Playwright suite, or deployed pages.

### Verdict

Approve — local mobile layout scope only.

## Admin member roles — Verified locally and database applied

Keep PENDING approval separate. Add confirmed MEMBER ↔ ADMIN changes to
the existing member list with a session-authorized RPC. No client status
writes, self changes, or implicit membership and profile edits. Lock both
users before deciding so concurrent demotions cannot remove the last admin.
Verify mock transitions, dialog behavior, adapter, migration ordering, and
live permissions before releasing the UI. Rollback: revert the UI first,
then drop the new RPC; retained assignments require a separate decision.

Evidence: 343 Vitest checks, lint, typecheck, and production build passed.
Local browser: granted and revoked a mock operator role and verified the
current account has no edit action. Production catalog: function present,
anonymous execution denied, direct status updates unavailable to clients.
No live account was promoted or demoted as a test.

## MY account access and password recovery — Verified locally

Scope and coverage: focused review of MY header, shared sign-out and LOGIN recovery. Next 16, React 19, Tailwind 4, existing OA tokens and project AGENTS.md. No changes to roles, RLS or regular MY password verification.

| Domain | Evidence | Findings |
| --- | --- | --- |
| Accessibility | Keyboard cancellation, focus return and a 44 × 44 px MENU target | Clear |
| Layout | MY and MENU top coordinates matched at 320, 390 and 1280 px | 1 resolved |
| Writing | Neutral email response, expired-link guidance, retry on failure | 1 resolved |
| Typography | Existing display and label scales retained | Clear |
| Colors | Existing ink on paper, no new colors | Clear |
| UI | Shared confirmation, pending and retry behavior | 1 resolved |

### Findings

| # | Severity | Domain | Location | Before | After | Why |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Medium | UI | src/features/members/components/my-profile-editor.tsx:166 | Sign-out only in other views | Direct profile action with confirmation | Keep session control available even when the profile query fails |
| 2 | Medium | Writing | src/components/layout/sign-out-button.tsx:28 | No visible failure guidance | Inline alert, retry | Avoid suggesting the session ended on failure |
| 3 | Low | Layout | src/components/layout/oa-header.tsx:71 | MENU aligned at the title baseline | Top-aligned | Preserve the title hierarchy without reducing the hit area |

| Considered | Rejected because |
| --- | --- |
| Sign out everywhere | A routine sign-out should not interrupt other devices |
| Reuse a signed-in session for email reset | A regular session must not substitute for a verified recovery code |

Verification: 326 tests in 64 files passed; lint, typecheck and production build passed. Browser: mock sign-out, Escape, back and reload checked. Installed Supabase SDK with mocked transport: request, exchange, invalid verifier, password update and throttling checked. No live email, hosted sessions or production changes.

Verdict: Approve for local use. Before release, allow the exact site origin + `/reset-password` in Supabase Auth redirects and verify actual email delivery, same-browser link opening and sign-in with a designated test account.

## Active plan template

### Title

`[Outcome, not activity]`

### Status

`Draft | Ready | In progress | Blocked | Verified | Superseded`

### Decision

State the smallest decision being made now and what is explicitly outside scope.

### User outcome

Describe the observable change for visitor, member, operator, or participant.

### Current evidence

- User-provided facts:
- Repository facts with file references:
- Assumptions requiring validation:
- Prior decisions that must remain intact:

### Constraints

- Product and program rules:
- Authorization and privacy:
- Data compatibility:
- Design and accessibility:
- Time, budget, or platform:

### Failure and falsification

- Strongest reason this plan may be wrong:
- Evidence that would reject the proposed structure:
- Cheapest discriminating test:

### Affected surfaces

- Routes and navigation:
- Components:
- Data model and migrations:
- Server actions or API:
- Authorization:
- Real-time behavior:
- Tests and documentation:

### Milestones

1. **Inspect** — map the existing implementation and record contradictions.
2. **Decide** — settle the smallest viable structure and acceptance criteria.
3. **Vertical slice** — implement one complete user path with real persistence and authorization.
4. **Expand** — cover remaining states and surfaces without duplicating logic.
5. **Verify** — run checks, review the diff, repair findings, and record evidence.

For each milestone record:

- Scope:
- Files or systems:
- Acceptance criteria:
- Verification command or observable test:
- Result:

### Acceptance matrix

| Actor/state | Expected behavior | Verification | Result |
|---|---|---|---|
| Visitor | | | |
| Member | | | |
| Participant | | | |
| Non-participant | | | |
| Operator | | | |
| Loading/empty/error | | | |
| Mobile/desktop | | | |

### Progress log

- `YYYY-MM-DD` — decision, implementation, discovery, blocker, or test result.

### Completion evidence

- Commands executed and results:
- Manual paths verified:
- Diff review findings and repairs:
- Known limitations:
- Follow-up work deliberately excluded:

## Mobile program browsing and participation

The mobile header gives direct access to MY and proposals. The floating dock keeps Home, Calendar, and Explore together, with a separate link for program updates. Existing routes, program types, and role checks serve the same data.

The plan is complete when a member can find a program by Seoul date, review its time and place, join or enter its waitlist, and open a confirmed program's notice at widths of 320px and above. Verify proposal preview, approval, keyboard access, and desktop navigation as regression checks.

The MY profile supports typed name fields, bio, a social ID and an owner-only avatar. Confirmed MY schedules can be browsed by month and have owner-only personal reviews after a program ends. Verify both writes, persistence, validation, and ownership rules. Official Record remains on Program Detail.

Home and Explore share row typography, spacing, and alignment. Home still highlights NEXT and orders OPEN before FROM OMNIVORE; Explore keeps the date groups and filters. MY adds links to existing operations for the current authenticated ADMIN only. Validate with the local mock MEMBER and ADMIN identities. Supabase migrations, Vercel deployment, and production account provisioning are out of this local review pass.

## Initial recommended plan

### Title

Establish the program-to-record vertical slice

### Status

Draft

### Decision

Validate one end-to-end path—published Beongae discovery, member joining, participant communication, completion, and Record transition—before expanding all program categories or decorative motion.

### User outcome

A member can discover a real Beongae, understand payment and participation conditions, join it, access protected communication, and later return to its Record. A visitor or non-participant cannot access protected chat; an operator can moderate the lifecycle.

### Why first

This slice tests the product's central relationships: program, event state, member role, participation, protected communication, and record continuity. It exposes structural mistakes earlier than building isolated pages.

### Explicitly outside scope

- Opening `Collective`.
- Promoting Workshop to an independent program.
- General-purpose social feeds or direct messages.
- Multiple page-specific showcase animations.
- Full payment processing before payment responsibility and cancellation policy are resolved.

### Smallest test

Use one seeded Beongae and three test identities—visitor, member, operator—to verify the complete lifecycle with real authorization and persistence. Do not substitute clickable mockups for this test.

## Active plan — Program TALK emoji reactions

### Status

Implemented; live Supabase and device/browser release validation pending

### Decision

Add emoji reactions as message metadata, not as messages, Likes, rankings, or a general social feature. Use a small fixed OA reaction set for MVP; participants toggle one reaction row in the existing Program TALK. No free-form picker, custom emoji, reaction notifications, or reaction inbox entries.

### User outcome

A confirmed participant, Program host, or Admin can add and remove an emoji reaction on a visible Program message. Counts and the current viewer's selection update through the existing Program TALK realtime invalidation path.

### Current evidence

- User-provided fact: chat needs emoji display/support.
- Repository fact: `AGENTS.md` requires reaction toggle, aggregate counts, current-user state, realtime updates, and accessible labels.
- Repository fact: Program TALK already has repository-level authorization, RLS-protected messages, and one shared realtime subscription per Program.
- Prior decision: reaction is not a new message type and must not become Like/feed behavior.

### Constraints

- Reuse confirmed-participant/host/Admin TALK authorization at DB and repository boundaries.
- Show reactor names only inside an authorized Program TALK reaction detail; never expose them to locked, logged-out, or unrelated members.
- Use the exact MVP allowlist `👍`, `❤️`, `😂`, `😮`, `👏`, `✅` and permit only one reaction per user/message.
- Preserve NOTICE/QUESTION/CHAT exactly; no schema changes to `program_messages`.
- Use rectangular, divider-led OA UI with 44px touch targets and accessible toggle labels.
- Keep migration additive and deterministic; include rollback notes.

### Failure and falsification

- Strongest risk: reaction metadata leaks Program participation or lets an unauthorized user infer protected messages.
- Reject the structure if a non-participant can select, aggregate, or subscribe to reactions for a protected Program.
- Cheapest test: run repository and SQL policy tests with confirmed, waitlist, cancelled, host, Admin, and logged-out actors.

### Affected surfaces

- Route: `/program/[programId]?tab=talk`
- Components: Program detail TALK message list
- Data: `message_reactions`
- Repository: list/toggle/watch Program TALK
- Authorization: RLS and repository capability checks
- Realtime: invalidate the existing Program TALK query on reaction changes
- Tests: domain/repository/component/SQL/realtime regressions

### Acceptance matrix

| Actor/state | Expected behavior | Verification | Result |
|---|---|---|---|
| Visitor | No TALK or reaction data | Repository/RLS test | PASS — repository + static SQL policy |
| Confirmed participant | Read and toggle reactions | Integration/component test | PASS |
| Waitlist/APPLIED | No reaction read or write | Permission/SQL test | PASS |
| CANCELLED participant | Existing reactions and reactor list remain readable; add/change/remove is denied | Permission/SQL/component test | PASS |
| CANCELLED Program | Existing reactions remain readable; add/change/remove is denied | Permission/SQL/component test | PASS |
| Host | Read and toggle regardless of participation row | Integration test | PASS |
| Admin | Read and toggle on every Program TALK | Permission/SQL test | PASS |
| Loading/empty/error | Existing TALK states remain intact; mutation error is announced | Component test | PASS |
| Mobile/desktop | 44px controls, no horizontal overflow | Component/CSS review | PARTIAL — automated review PASS; physical-device QA pending |

### Milestones

1. Inspect existing TALK, repository, RLS, and realtime implementation.
2. Add the smallest reaction read model and authorization-preserving migration.
3. Implement one message reaction row and toggle path in mock and Supabase adapters.
4. Repair pending Admin/TALK access regressions without broad refactors.
5. Run typecheck, lint, tests, build, diff review, and record evidence.

### Progress log

- `2026-08-31` — Selected fixed-set message reactions after repository guidance clarified the user's emoji request. Began architecture and permission audit.
- `2026-08-31` — Added one-reaction-per-member storage, authorized batch/toggle RPCs, private Program Broadcast invalidation, mock/Supabase adapters, optimistic UI queue, long press, keyboard picker, and reactor list.
- `2026-08-31` — Reaction validation PASS: 7 files / 41 tests; Admin regressions PASS: 3 files / 8 tests; strict TypeScript and targeted ESLint PASS.
- `2026-08-31` — Browser/device and live Supabase validation remain open: the current workspace dependency cache did not return a compiled route, and no linked Supabase CLI/database credential is available.

## Visitor program browsing

- Goal: Home, Explore, and ALL schedules use visible program data and aggregate counts. In the hosted workspace, request sign-in before browsing, then resume the requested route. MINE requires authentication; guest calendars where enabled default to ALL.
- Evidence: production rejected anonymous programs and page_content reads with 42501 (verified workspace account required). A signed-in pending account saw successful empty results.
- Boundary: do not alter production verification, RLS, or account data. Never treat a failed query as an empty list. Keep the static introduction public. The owner selected a login prompt and Vercel rollout over changing database policy.
- Verify: populated and empty lists, guest and member details, stale sessions, restricted workspace login action, retry on genuine errors, and the existing password-change checks.
