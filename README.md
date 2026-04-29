# Hermes

An AI-powered email outreach platform built with React, TypeScript, and Supabase Edge Functions. Hermes ingests Google Sheets contact lists, generates personalized email drafts via the Claude API, and orchestrates multi-step send campaigns from a single interface.

---

## Tech Stack

- **React + TypeScript** — Frontend UI
- **Tailwind CSS v4** — Styling and design tokens
- **Shadcn/Radix UI** — Accessible component primitives
- **Hono** — Lightweight backend server on Supabase Edge Functions
- **Anthropic Claude API** — AI email generation
- **Supabase KV** — Persistent campaign and stats storage
- **Google Apps Script** — Fallback sheet ingestion when direct CSV access is blocked

---

## Key Technical Implementations

### Context-Driven State Architecture
Four narrowly-scoped React context providers (`Auth → Settings → Stats → Campaign`) manage global state without an external library. Each provider owns a single concern — connection health polling, funnel state transitions, and KV-backed metric persistence.

### Google Sheets Ingestion Engine (`SpreadsheetUpload.tsx`)
Handles multiple Google Sheets URL shapes, constructs CSV export endpoints, and parses raw CSV with support for quoted fields, embedded commas, newlines, and escaped quotes. Validates parsed rows against the Hermes schema with row-level error reporting. Falls back to a user-deployed Apps Script when sharing permissions block direct CSV access.

### AI Draft Orchestration (`EmailPreviewScreen.tsx`)
Fires parallel Claude API calls per recipient with per-row generation status. Supports regenerate-on-demand with optimistic UI, lockable edits to protect manual revisions, and a queue model that gates sending until every draft is finalized.

### Hono Backend (`supabase/functions/server/index.tsx`)
873-line Edge Function handling Claude API prompt construction, sheet ingestion, email send orchestration, retry/error handling, rate-limit guards, and KV persistence.

### Multi-Step Sequence Engine (`EmailSequence.tsx`)
Relative-date math for follow-up scheduling, sequence-state transitions (`queued → sent → replied → stopped`), and a rule engine that halts sequences when a reply is detected.

### Discriminated-Union Screen Routing
A linear campaign funnel (`setup | preview | confirmation`) modeled as a discriminated union. Transition guards and payload hand-off between screens are explicit and type-safe — no URL router needed.

### Responsive Layout Coordination
Desktop sidebar and mobile bottom nav are sticky/fixed positioned with mathematically coordinated offsets so main content is never occluded across viewports.

### Dual Persistence Strategy
API tokens and ephemeral UI state stay in localStorage. Durable campaign data and aggregate metrics (open rate, reply rate, sends per day) are persisted to Supabase KV so progress survives reloads.

---

## File Overview

| File | Description |
|---|---|
| `src/app/App.tsx` | Provider tree composition, screen routing, dynamic favicon injection |
| `src/app/components/campaign-context.tsx` | Funnel state machine with transition guards |
| `src/app/components/stats-context.tsx` | Metrics reducer, derived selectors, KV persistence |
| `src/app/components/settings-context.tsx` | Connection health polling, localStorage-backed config |
| `src/app/components/SpreadsheetUpload.tsx` | URL parsing, CSV ingestion, schema validation |
| `src/app/components/EmailPreviewScreen.tsx` | Parallel AI generation, draft queue management |
| `src/app/components/EmailSequence.tsx` | Follow-up cadence builder, date math, stop conditions |
| `src/app/components/CampaignTracker.tsx` | Live polling, per-recipient status aggregation |
| `src/app/components/SendConfirmationScreen.tsx` | Chunked send, retry flows, stats context updates |
| `src/app/components/SettingsPage.tsx` | Section-completion derivation, sticky nav rail |
| `src/app/components/google-apps-script.ts` | Google-side endpoint for sheet access fallback |
| `supabase/functions/server/index.tsx` | Hono server, Claude API calls, KV, email orchestration |

---

## Author

**TshephangMakubate** — [github.com/TshephangMakubate](https://github.com/TshephangMakubate)
