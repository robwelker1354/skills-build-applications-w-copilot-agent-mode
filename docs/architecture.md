# OctoFit Tracker architecture

OctoFit Tracker is a three-tier application for a school fitness program. The starter code includes API contracts and intentionally incomplete implementation points so you can use GitHub Copilot agent mode in a test-driven loop.

![Three-tier OctoFit architecture](../.github/images/octofit-architecture.svg)

## Tier boundaries

- **Presentation tier**: React 19, Vite, React Router, Bootstrap, and a shared API client in `octofit-tracker/frontend/src`.
- **Logic tier**: Express and TypeScript routes/services in `octofit-tracker/backend/src` expose `/api/*` behavior on port `8000`.
- **Data tier**: Mongoose models and seed data in `octofit-tracker/backend/src/models` and `src/scripts/seed.ts` persist to MongoDB on port `27017`.

## Ports and environment rules

- MongoDB: `27017`
- Express API: `8000`
- Vite frontend: `5173`
- The browser calls relative `/api` paths. Vite proxies them to `http://localhost:8000`, so the unauthenticated API port stays private in Codespaces. `VITE_API_BASE_URL` can override the base URL.

## API contract

| Capability | Method and path | Expected behavior |
| --- | --- | --- |
| Activity tracking | `GET /api/activities`, `POST /api/activities` | List and create valid activity records. POST accepts `userId`, `teamId`, `type`, and `minutes`; `userId` and `teamId` must be well-formed IDs for an existing user and team; otherwise respond with a deliberate 4xx (never a 500 from a cast error). A created activity stores the submitted `user`, `team`, `type`, and `minutes` plus computed `points` and `occurredAt`. |
| Teams | `GET /api/teams`, `POST /api/teams` | List and create teams with members. Created and listed teams keep the submitted `name` and `mascot`. Reject a team without a name with `400`. |
| Leaderboard | `GET /api/leaderboard` | Return teams ordered by the sum of their activity points, highest first. Each entry has `teamName`, `totalPoints`, and a 1-based `rank`. |
| Workout suggestions | `GET /api/workouts/suggestions/:userEmail` | Recommend workouts from recent activity patterns for the matching seeded user's email address. The first suggestion's `focus` matches that user's goal or recent activity, with a `reason` explaining why. An email with no matching user returns a deliberate 4xx (for example, `404`). |

## Implementation decisions

- Presentation tier decision: Keep page components responsible for rendering only. Fetch through the shared API client, retain the existing routes, and provide accessible loading, empty, and error states.
- Logic tier decision: Implement API behavior in the backend service layer behind the existing Express routes. Validate request data and references there, return deliberate 4xx responses for invalid or unknown resources, and do not add authentication.
- Data tier decision: Use Mongoose schemas for required fields, references, and defaults. Keep seed data repeatable and limited to the demo records so unrelated application data is preserved.
- Activity tracking approach: Require valid IDs for an existing user and team, a non-empty activity type, and positive minutes. Store the references, type, and minutes; calculate points as one point per minute and set `occurredAt` on the server.
- Team management approach: Require a non-blank name, persist the submitted name and mascot, and default omitted members to an empty array.
- Leaderboard approach: Sum activity points by team, order teams by total descending, and assign ranks starting at 1.
- Workout suggestions approach: Find the user by email, prefer a workout matching their fitness goal, and use recent activity as a fallback signal. Include a short reason with suggestions and return a 4xx response when the user does not exist.

## Test plan

Run checks in dependency order: data, API, frontend, then both builds. A failure in an earlier tier should be resolved before relying on higher-tier results.

| Check | Command | What a failure indicates |
| --- | --- | --- |
| Data contracts | `npm run test:data --prefix octofit-tracker/backend` | Schema validation/defaults or repeatable, non-destructive demo seeding do not meet the data contract. |
| API contracts | `npm run test:api --prefix octofit-tracker/backend` | A route/service does not meet its create/list, validation, ranking, or recommendation behavior. |
| Presentation contracts | `npm test --prefix octofit-tracker/frontend` | A page does not fetch/render the API data or provide the expected accessible loading, empty, or error state. |
| Backend build | `npm run build --prefix octofit-tracker/backend` | Backend TypeScript does not type-check. |
| Frontend build | `npm run build --prefix octofit-tracker/frontend` | Frontend TypeScript or the Vite production build fails. |
| Architecture-plan check | `node .github/scripts/grade-step.mjs step1-architecture` | Required tier decisions, approaches, or test commands are missing from this document. |

Baseline before implementation (2026-12-10): data contracts had 4 failures and 1 pass; API contracts had 4 failures; presentation contracts had 15 failures. These failures identify the incomplete models, API behavior, and page components, respectively.
