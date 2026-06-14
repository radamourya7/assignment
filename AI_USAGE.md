# AI Usage Documentation

## Frontend Architecture (Phase 9)
- **Vite & React 18**: Chosen for speed, execution stability, and native modern ES Modules support, fundamentally bypassing Webpack bottlenecks.
- **State Management**: Extracted global session requirements (JWTs, Active User Groups) explicitly into `React Context API` (`AuthContext` and `GroupContext`). We completely avoided `Redux` and `Zustand` to minimize boilerplate overhead considering our audit structures are isolated efficiently across standard API boundaries.
- **Routing**: `react-router-dom` drives the public/protected contexts. `App.tsx` guards the internal applications cleanly rendering the `Navigate` hooks pushing unauthenticated requests back to `/login` safely.

## Backend Architecture
- **Controllers & Services**: Deployed a standard 3-tier architecture isolating `Controllers` directly mapping HTTP definitions into structured, scalable `Services` natively isolating Postgres interactions via `Prisma` clients explicitly tracking the `Decimal` conversions.
- **Explainability API**: Driven by explicit nested queries inside Prisma mapping exact `originalAmount` tracing algorithms seamlessly verifying identical historical markers natively securing audits.

## AI Mistake Log

### AI Mistake #1
**Description**: 
Initially attempted to run the backend as CommonJS while using ESM import/export syntax, leading to compilation failures.
**Fix**: 
Adjusted `tsconfig.json` and ensured proper execution via `tsx`.

### AI Mistake #2
**Description**: 
Frontend Vite configuration became unreadable/corrupted due to invalid UTF-8 and was missing the proxy configuration for API requests.
**Detection**: 
Discovered during local startup verification (Vite error) and manual integration testing (404 Not Found on API calls).
**Fix**: 
Rebuilt valid `vite.config.ts` with UTF-8 encoding and the required `server.proxy` block.

### AI Mistake #3
**Description**: 
Import review workflow sent invalid payload keys (`resolution: SKIP`) instead of strictly matching the backend's `ImportStatus` enum requirements (`status: SKIPPED`), causing all manual resolutions to fail with 400 errors.
**Fix**: 
Updated `ImportWorkflow.tsx` to use the correct `status` property and `APPROVED`/`SKIPPED` values.

### AI Mistake #4
**Description**: 
Participant matching logic incorrectly rejected valid existing users because it only searched current group members instead of all system users.
**Fix**: 
Expanded lookup to `allUsers` and implemented auto-membership during the `Commit` phase for approved records.

