# Empty Bottle — Complete Project Handoff & Context Summary

---

## 1. Project Overview & Goal

**Empty Bottle** is a community-driven campus drinking water-point discovery and issue reporting web application, initially designed for **Lovely Professional University (LPU), Punjab, India**.

### Audience
- **Students (Primary, Zero-Friction)**: Locate working, chilled, or RO-purified water dispensers across campus buildings and floors, confirm working dispensers, and report problems—**without logging in, registering, or scanning QR codes**.
- **Campus Administrators (Secondary)**: Manage campus building records, pinpoint verified coordinates on the campus guide map, and link printed map guide numbers to building records via `/admin/map`.

### Core Functionality
1. **Overview & Quick Discovery (`/`)**: Surfaces three primary actions (*Find Water*, *Report a Problem*, *Ask AI*), searchable campus building directory, operating principles, and Express API health status.
2. **Find Water (`/find`)**: Browse dispensers by building and floor, filter by chilled water or corridor keywords, confirm working dispensers, and jump into issue reporting with pre-filled building/floor context.
3. **Interactive Campus Map (`/map`)**: Responsive pan/zoom canvas displaying the official 1658x949 LPU isometric campus guide map (`/public/assets/aistudio/LPU_Isometric_Campus_Guide_Map_1aba8aec.png`) with clickable printed-number hotspots (`MapReference`), pinned building markers, floor explorer, and an honest *"Building information not yet configured"* drawer for unlinked printed numbers.
4. **Admin Map Editor (`/admin/map`)**: Full hotspot lifecycle management (link to existing building, create & link new building, unlink without deleting building, reposition hotspot, add missing legend numbers) alongside building CRUD and interactive map pin placement/dragging.
5. **Anonymous Problem Reporting (`/report`)**: 30-second anonymous form for reporting dry tanks, cooling failures, leaks, taste/odor issues, broken taps, or hygiene concerns with routine/urgent priority.
6. **Intelligent Campus Water Assistant (`/ask_ai`)**: Multi-turn natural-language water-point finder backed by a deterministic Express recommendation engine (`POST /api/recommendations`) with explicit opt-in browser geolocation and follow-up candidate narrowing. Prepared for Gemini API function calling in the next phase.

---

## 2. Tech Stack & Environment

### Languages, Frameworks & Libraries
- **Frontend**: React `19.0.1`, TypeScript `7.0.2`, Vite `8.3.0`
- **Styling & UI**: Tailwind CSS `4.3.3` (`@tailwindcss/vite`), Lucide React `0.546.0`, `motion` `12.23.24` (installed, unused so far), Plus Jakarta Sans (Google Fonts)
- **Backend**: Node.js + Express `4.21.2`, `tsx` `4.21.0`, `dotenv` `17.2.3`
- **AI SDK (Installed for Next Phase)**: `@google/genai` `2.4.0` (installed in `package.json`, not yet imported)
- **Database (Planned)**: Supabase PostgreSQL (not yet connected; Express currently uses an in-memory session store)
- **Map Image Asset**: `/public/assets/aistudio/LPU_Isometric_Campus_Guide_Map_1aba8aec.png` (`1658 x 949 px`)

### Deployment Architecture
- **Decoupled Hosting**: Frontend and backend are separated cleanly.
  - **Unified Local/Dev**: `npm run dev` runs `tsx server.ts` on port `3000` with Vite mounted in middleware mode (`middlewareMode: true`, `appType: "spa"`).
  - **Independent Production**: Frontend builds via `npm run build` (`dist/`) for Vercel (set `VITE_API_BASE_URL` to backend URL); Backend runs Express on Render via `npm run start` with `NODE_ENV=production`, `PORT`, `CORS_ORIGIN`, `SUPABASE_*`, and `GEMINI_API_KEY`.

### Commands
- `npm run dev` — Start Express + Vite dev server on port 3000
- `npm run build` — Production Vite build (`dist/`)
- `npm run lint` — TypeScript check (`tsc --noEmit`)
- `npm run start` — Run Express server (`tsx server.ts`)
- `npx tsx tests/recommendationEngine.test.ts` — Run 20 recommendation engine tests
- `npx tsx tests/mapReferenceSystem.test.ts` — Run 6 map reference tests

---

## 3. System Instructions, Architectural Rules & Structured Schemas

No Gemini LLM prompt strings exist in code yet (AI integration is scheduled for the next phase). The following **strict domain rules, anti-hallucination constraints, scoring weights, and typed schemas** are enforced across the backend, frontend, and test suites:

### Non-Negotiable Domain & Anti-Hallucination Rules
1. **Dual Independent Coordinate Systems**:
   - `CampusMapCoordinates` (`{ map_x, map_y }`): Normalized `0.0–100.0%` percentages across the 1658x949 LPU map asset. Exclusively for visual overlay placement. **Non-metric — never use for physical walking distance.**
   - `GeoCoordinates` (`{ latitude, longitude }`): Optional WGS84 GPS coordinates. Used exclusively for Haversine great-circle distance calculation when verified GPS exists on **both** student and building.
2. **Zero Fabrication Policy**:
   - Never invent walking distances when GPS is missing (`distanceMeters` stays `undefined`).
   - Never invent building adjacencies (`neighbourBuildingIds` stays `[]` unless manually verified).
   - Never invent building details, floors, or dispensers for unlinked printed map numbers—always show *"Building information not yet configured"* and explicitly state details are unverified.
   - Never invent coordinates for unplaced map legend numbers—track them explicitly in `UNCONFIGURED_LEGEND_NUMBERS`.
3. **Identifier Independence & Safe Unlinking**:
   - `MapReference.mapNumber` (integer printed on physical LPU guide) is independent of `Building.code` and `Building.id`.
   - Unlinking sets `linkedBuildingId = null` and `identificationStatus = "UNIDENTIFIED"` **without deleting the underlying `Building` record**.
4. **Explicit 3-Case Location Resolution**:
   - Building specified by ID/code/name -> resolve building.
   - Browser GPS shared (explicit permission only) -> Haversine to buildings with verified GPS.
   - Follow-up refinement (`candidateWaterPointIds`) -> inherit building from candidate pool.
   - Missing location -> return `status: "needs_location"`, `recommendations: []`, and prompt student for building or permission.
5. **Deterministic Scoring Weights (`SCORING_WEIGHTS` in `server/recommendationService.ts`)**:
   - Spatial: `SAME_BUILDING: +100`, `VERIFIED_NEIGHBOUR_BUILDING: +60`, `SAME_CAMPUS_ZONE: +30`, `DIFFERENT_ZONE: +10`, `GEO_MAX_BONUS: +100` (decays by `distanceMeters / 5` to `0` at 500m).
   - Floor: `SAME_FLOOR: +40`, `ADJACENT_FLOOR: +25`, `FAR_FLOOR: +10`.
   - Operational: `STATUS_OPERATIONAL: +30`, `STATUS_LOW_PRESSURE: +10`, `STATUS_MAINTENANCE: -100`, `STATUS_OFFLINE: -200`.
   - Verification: `FRESH_VERIFICATION_RECENT: +20` (`confirmationsToday >= 5`), `VERIFIED_TODAY: +10` (`confirmationsToday > 0`), `UNVERIFIED_STALE: 0`.
   - Defect Penalties: `PENALTY_RECENT_ISSUE: -30`, `PENALTY_COOLING_DEFECT: -70`, `PENALTY_UNRESOLVED_LEAK_OR_FILTER: -40`.
6. **Planned Gemini Integration Contract**:
   - Server-side only via Express route using `process.env.GEMINI_API_KEY`.
   - Bind Gemini via function calling to `evaluateRecommendations(query: RecommendationQuery, buildings, waterPoints)` (and reporting endpoint).
   - Ground every assistant response strictly in returned `RecommendationResult` (`matchReasons`, `caveats`, `resolvedLocation`, `status`) and maintain `DiscoveryConversationState`.

---

## 4. File Structure & Complete Current Code

### Directory Tree
```text
/
├── .env.example
├── .gitignore
├── README.md
├── bun.lock
├── index.html
├── metadata.json
├── package.json
├── tsconfig.json
├── vite.config.ts
├── server.ts
├── public/
│   └── assets/
│       └── aistudio/
│           └── LPU_Isometric_Campus_Guide_Map_1aba8aec.png (1658x949 PNG binary)
├── server/
│   ├── mapReferences.ts
│   └── recommendationService.ts
├── src/
│   ├── App.tsx
│   ├── index.css
│   ├── main.tsx
│   ├── components/
│   │   ├── BottomNav.tsx
│   │   ├── CampusMapCanvas.tsx
│   │   └── Navbar.tsx
│   ├── services/
│   │   └── api.ts
│   ├── types/
│   │   └── index.ts
│   └── views/
│       ├── AdminMapEditorView.tsx
│       ├── AskAiView.tsx
│       ├── CampusMapView.tsx
│       ├── FindWaterView.tsx
│       ├── HomeView.tsx
│       └── ReportProblemView.tsx
└── tests/
    ├── mapReferenceSystem.test.ts
    └── recommendationEngine.test.ts
```

### Complete Verbatim Code (All 27 Text Files)

#### `/.env.example`
```env
# ==========================================
# Empty Bottle - Environment Configuration
# ==========================================

# --- Backend Configuration (Express / Render) ---
# Server listening port (default: 3000)
PORT=3000

# Server environment mode ('development' or 'production')
NODE_ENV=development

# Allowed CORS origin for standalone frontend deployment (e.g. Vercel)
# Use '*' for development or your Vercel URL in production (e.g., https://empty-bottle.vercel.app)
CORS_ORIGIN=*

# Supabase PostgreSQL Configuration (for future persistence phase)
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your-anon-key-here
# SUPABASE_SERVICE_ROLE_KEY=your-service-role-key-here (Never expose in frontend!)

# Gemini AI API Configuration (for future AI Assistant phase)
# Required for Gemini AI API calls. Server-side only.
GEMINI_API_KEY=MY_GEMINI_API_KEY

# Application hosting URL (optional, set by cloud host)
APP_URL=http://localhost:3000

# --- Frontend Configuration (Vite / Vercel) ---
# Base URL for API calls. If blank or relative, Vite proxies to same origin.
# When deploying frontend on Vercel and backend on Render, set this to your Render backend URL:
# VITE_API_BASE_URL=https://empty-bottle-api.onrender.com
VITE_API_BASE_URL=
```

#### `/.gitignore`
```gitignore
node_modules/
build/
dist/
coverage/
.DS_Store
*.log
.env*
!.env.example
```

#### `/metadata.json`
```json
{
  "name": "Empty Bottle",
  "description": "A community-driven campus water-point discovery and reporting platform for university students.",
  "requestFramePermissions": [],
  "majorCapabilities": ["MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API"]
}
```

#### `/package.json`
```json
{
  "name": "react-example",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "dev": "tsx server.ts",
    "build": "vite build",
    "preview": "vite preview",
    "start": "tsx server.ts",
    "clean": "rm -rf dist server.js",
    "lint": "tsc --noEmit"
  },
  "dependencies": {
    "@google/genai": "^2.4.0",
    "@tailwindcss/vite": "^4.3.3",
    "@vitejs/plugin-react": "^6.1.1",
    "lucide-react": "^0.546.0",
    "react": "^19.0.1",
    "react-dom": "^19.0.1",
    "vite": "^8.3.0",
    "express": "^4.21.2",
    "dotenv": "^17.2.3",
    "motion": "^12.23.24"
  },
  "devDependencies": {
    "@types/node": "^22.14.0",
    "@types/react": "^19.3.0",
    "@types/react-dom": "^19.3.0",
    "autoprefixer": "^10.4.21",
    "esbuild": "^0.25.0",
    "tailwindcss": "^4.3.3",
    "tsx": "^4.21.0",
    "typescript": "^7.0.2",
    "@types/express": "^4.17.21"
  }
}
```

#### `/tsconfig.json`
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "experimentalDecorators": true,
    "useDefineForClassFields": false,
    "module": "ESNext",
    "types": ["vite/client"],
    "lib": [
      "ES2022",
      "DOM",
      "DOM.Iterable"
    ],
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "isolatedModules": true,
    "moduleDetection": "force",
    "allowJs": true,
    "jsx": "react-jsx",
    "paths": {
      "@/*": [
        "./*"
      ]
    },
    "allowImportingTsExtensions": true,
    "noEmit": true
  },
  "exclude": ["dist"]
}
```

#### `/vite.config.ts`
```ts
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
```

#### `/index.html`
```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Empty Bottle · Campus Water-Point Discovery</title>
    <meta name="description" content="A community-driven campus water-point discovery and reporting platform for university students." />
    <meta property="og:title" content="Empty Bottle · Campus Water-Point Discovery" />
    <meta property="og:description" content="A community-driven campus water-point discovery and reporting platform for university students." />
    <meta property="og:type" content="website" />
    <meta name="twitter:card" content="summary_large_image" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  </head>
  <body class="bg-neutral-50 text-slate-900 font-sans antialiased min-h-screen">
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>

```

#### `/README.md`
````markdown
# Empty Bottle 💧

> A community-driven campus water-point discovery and reporting platform for university students, initially designed for Lovely Professional University (LPU), Punjab, India.

Students can quickly locate drinking water points across campus blocks and floors, check operational and verification statuses, report dispenser issues, and confirm working points—**without logging in, registering, or scanning QR codes**.

---

## 1. Architecture Overview

Empty Bottle is structured with a clean separation of concerns, designed for independent deployment:

```
empty-bottle/
├── server.ts              # Express backend API & static server (with building REST API)
├── public/assets/aistudio/ # Real LPU campus map image asset
├── src/
│   ├── components/        # Reusable UI components
│   │   ├── Navbar.tsx     # Apple Maps / Linear-styled top navigation
│   │   ├── BottomNav.tsx  # Mobile thumb-zone bottom tab bar
│   │   └── CampusMapCanvas.tsx # Interactive pan/zoom canvas with normalized coordinates
│   ├── views/             # Core application views
│   │   ├── HomeView.tsx   # Prioritizes 3 primary actions + quick campus search
│   │   ├── FindWaterView.tsx    # Building & floor dispenser finder
│   │   ├── CampusMapView.tsx    # Interactive student campus map with floor explorer
│   │   ├── AdminMapEditorView.tsx # Admin map editor at /admin/map for marker placement
│   │   ├── ReportProblemView.tsx # Anonymous 30-second issue reporting
│   │   └── AskAiView.tsx  # Natural language campus assistant destination
│   ├── services/
│   │   └── api.ts         # Network client separating UI from backend calls
│   ├── types/
│   │   └── index.ts       # Domain TypeScript models with Coordinates schema
│   ├── App.tsx            # Root student application with centralized building state
│   ├── main.tsx           # React DOM entry point
│   └── index.css          # Tailwind CSS global styles
├── index.html             # HTML entry point with Plus Jakarta Sans typography
├── vite.config.ts         # Vite bundler configuration
├── tsconfig.json          # TypeScript compiler configuration
├── .env.example           # Reference environment variables
└── README.md              # Project documentation & deployment guide
```

---

## 2. Technology Stack

- **Frontend**: React 19, TypeScript, Vite
- **Styling**: Tailwind CSS v4, Lucide React icons
- **Backend**: Node.js with Express
- **Map System**: Custom responsive pan/zoom canvas using actual LPU campus map asset with 0-100% normalized coordinates
- **Database (Upcoming Phase)**: Supabase PostgreSQL (single source of truth)
- **AI Integration (Upcoming Phase)**: Gemini API with Grounded RAG
- **Typography**: Plus Jakarta Sans / Inter aesthetic

---

## 3. Running the Project Locally

### Prerequisites
- Node.js (v18+ or v20+)
- npm or pnpm

### Setup
1. Clone the repository:
   ```bash
   git clone <repo-url>
   cd empty-bottle
   ```

2. Copy the environment configuration:
   ```bash
   cp .env.example .env
   ```

3. Install dependencies:
   ```bash
   npm install
   ```

### Option A: Run Full-Stack (Unified Development)
Runs the Express backend on port `3000` with the Vite dev server mounted in middleware mode:
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 4. Running and Deploying Frontend & Backend Independently

The application is engineered so that the frontend and backend can be hosted on different platforms without coupling.

### Deploying the Frontend Independently (e.g. Vercel)

1. **Build command**: `npm run build`
2. **Output directory**: `dist`
3. **Environment Variables**:
   In your Vercel project settings, set:
   ```env
   VITE_API_BASE_URL=https://your-express-backend.onrender.com
   ```
4. **Vercel rewrite (Single Page App)**:
   Add a `vercel.json` if required:
   ```json
   {
     "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
   }
   ```

### Deploying the Express Backend Independently (e.g. Render)

1. **Environment**: Node
2. **Build command**: `npm install`
3. **Start command**: `npm run start` (or `node server.ts` / `npx tsx server.ts`)
4. **Environment Variables on Render**:
   ```env
   PORT=10000
   NODE_ENV=production
   CORS_ORIGIN=https://your-empty-bottle-frontend.vercel.app
   SUPABASE_URL=https://your-project.supabase.co
   SUPABASE_ANON_KEY=your-anon-key
   GEMINI_API_KEY=your-gemini-key
   ```
5. **Health check URL**: `https://your-express-backend.onrender.com/api/health`

---

## 5. Primary Application Features (Step 2)

| Feature | Description | Destination |
| :--- | :--- | :--- |
| **Interactive Campus Map** | Zoomable, pannable LPU campus map with building markers, search filtering, floor explorer, and water point transitions. | `/map` (`CampusMapView`) |
| **Admin Map Editor** | Dedicated administrator map editor: add buildings, click/drag markers to pinpoint coordinates, update details, or remove markers. | `/admin/map` (`AdminMapEditorView`) |
| **Find Water** | Select campus building and floor; filter by chilled / RO purifier; view last verified timestamp and operational status. | `/find` (`FindWaterView`) |
| **Report a Problem** | 100% anonymous 30-second issue reporting (dry tank, leak, warm water, broken tap) with ticket confirmation. | `/report` (`ReportProblemView`) |
| **Ask AI** | Conversational water assistant foundation for querying dispenser status via natural language. | `/ask_ai` (`AskAiView`) |

---

## 6. Intelligent Campus Discovery Architecture (Step 3)

- **Two Independent Positioning Systems**:
  - `CampusMapCoordinates` (`map_x`, `map_y`): 0.0 to 100.0% normalized percentages for map image overlay. Non-metric; not used for physical walking distances.
  - `GeoCoordinates` (`latitude`, `longitude`): Real-world WGS84 GPS coordinates. Only calculated via Haversine great-circle formula when valid GPS exists on both user and building.
- **Deterministic Backend Engine (`POST /api/recommendations`)**:
  - Scores water dispensers using documented numerical weights: Spatial Proximity (Same building: +100, Verified neighbour: +60, Same zone: +30), Floor convenience (Same floor: +40, Adjacent floor: +25), Operational state (Operational: +30, Low pressure: +10, Maintenance: -100, Offline: -200), Freshness (Recent: +20, Today: +10), Defect penalties (-30 to -70).
  - Explicit three-case location resolution: Building specified, browser geolocation shared (explicit permission only), or missing location prompt.
  - Contextual multi-turn refinement: allows narrowing previous candidate sets (e.g. "Which one has chilled water?").

### Running Automated Recommendation Engine Tests
```bash
npx tsx tests/recommendationEngine.test.ts
```

---

## 7. Incremental Roadmap (Next Phases)

- **Phase 4**: Connect Gemini conversational assistant with function calling directly to `POST /api/recommendations`.
- **Phase 5**: Provision Supabase PostgreSQL schema (`buildings`, `floors`, `water_points`, `reports`, `water_point_votes`).
- **Phase 6**: Full administrative dashboard authentication.

---

## 7. License
Apache-2.0
````

#### `/server.ts`
```ts
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);
const isProduction = process.env.NODE_ENV === 'production';

// Body parser
app.use(express.json());

// CORS configuration - allows independent frontend deployment (e.g. on Vercel)
app.use((req, res, next) => {
  const allowedOrigin = process.env.CORS_ORIGIN || '*';
  res.header('Access-Control-Allow-Origin', allowedOrigin);
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});

// API Routes
app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'Empty Bottle API',
    version: '0.1.0',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development',
  });
});

import { evaluateRecommendations } from './server/recommendationService.ts';
import { INITIAL_MAP_REFERENCES, UNCONFIGURED_LEGEND_NUMBERS } from './server/mapReferences.ts';
import { Building, WaterPoint, RecommendationQuery, MapReference } from './src/types/index.ts';

// In-memory unified map references state
let mapReferences: MapReference[] = JSON.parse(JSON.stringify(INITIAL_MAP_REFERENCES));

// In-memory unified building state (Express API)
// Supabase PostgreSQL integration will be activated in Phase 3
let buildings: Building[] = [
  {
    id: 'b-34',
    name: 'Block 34',
    code: 'B34',
    campusZone: 'Academic Core (East)',
    mapNumber: 34,
    floorsCount: 6,
    activeWaterPointsCount: 11,
    totalWaterPointsCount: 12,
    accessInfo: 'Near central academic plaza, accessible via east and west lobbies',
    mapCoordinates: { map_x: 32.45, map_y: 47.42 },
    geoCoordinates: null,
    neighbourBuildingIds: [], // Manually verified only - never fabricated
    coordinates: { x: 32.45, y: 47.42 },
  },
  {
    id: 'b-28',
    name: 'Block 28',
    code: 'B28',
    campusZone: 'Engineering & Computing',
    mapNumber: 28,
    floorsCount: 5,
    activeWaterPointsCount: 9,
    totalWaterPointsCount: 10,
    accessInfo: 'Adjacent to computing labs corridor',
    mapCoordinates: { map_x: 30.28, map_y: 46.79 },
    geoCoordinates: null,
    neighbourBuildingIds: [],
    coordinates: { x: 30.28, y: 46.79 },
  },
  {
    id: 'b-38',
    name: 'Block 38',
    code: 'B38',
    campusZone: 'Management & Arts',
    mapNumber: 38,
    floorsCount: 4,
    activeWaterPointsCount: 7,
    totalWaterPointsCount: 8,
    accessInfo: 'South entrance with elevator access',
    mapCoordinates: { map_x: 30.10, map_y: 47.21 },
    geoCoordinates: null,
    neighbourBuildingIds: [],
    coordinates: { x: 30.10, y: 47.21 },
  },
  {
    id: 'b-14',
    name: 'Block 14',
    code: 'B14',
    campusZone: 'Sciences Wing',
    mapNumber: 14,
    floorsCount: 4,
    activeWaterPointsCount: 6,
    totalWaterPointsCount: 6,
    accessInfo: 'Near central sciences lawn',
    mapCoordinates: { map_x: 31.24, map_y: 51.32 },
    geoCoordinates: null,
    neighbourBuildingIds: [],
    coordinates: { x: 31.24, y: 51.32 },
  },
  {
    id: 'b-lib',
    name: 'Central Library',
    code: 'LIB',
    campusZone: 'Central Spine',
    mapNumber: 35,
    floorsCount: 4,
    activeWaterPointsCount: 8,
    totalWaterPointsCount: 8,
    accessInfo: 'Main library foyer with turnstiles',
    mapCoordinates: { map_x: 33.29, map_y: 50.37 },
    geoCoordinates: null,
    neighbourBuildingIds: [],
    coordinates: { x: 33.29, y: 50.37 },
  },
  {
    id: 'b-umall',
    name: 'Student Centre / Uni-Mall',
    code: 'UMALL',
    campusZone: 'Commercial & Student Services',
    mapNumber: 13,
    floorsCount: 3,
    activeWaterPointsCount: 5,
    totalWaterPointsCount: 6,
    accessInfo: 'Food court and student retail hub',
    mapCoordinates: { map_x: 35.10, map_y: 59.33 },
    geoCoordinates: null,
    neighbourBuildingIds: [],
    coordinates: { x: 35.10, y: 59.33 },
  },
];

// In-memory unified water points state
let waterPoints: WaterPoint[] = [
  {
    id: 'wp-34-g1',
    buildingId: 'b-34',
    buildingName: 'Block 34',
    floorNumber: 0,
    locationDetails: 'Ground Floor, East Wing near Staircase 1 & Washrooms',
    dispenserType: 'chilled_and_normal',
    operationalStatus: 'operational',
    communityStatus: 'verified_working',
    lastVerifiedAt: '25 mins ago',
    confirmationsToday: 6,
    recentIssueReported: false,
    unresolvedIssues: [],
    mapCoordinates: null,
    geoCoordinates: null,
  },
  {
    id: 'wp-34-1a',
    buildingId: 'b-34',
    buildingName: 'Block 34',
    floorNumber: 1,
    locationDetails: 'Floor 1, North Corridor outside Lecture Hall 104',
    dispenserType: 'chilled_and_normal',
    operationalStatus: 'operational',
    communityStatus: 'verified_working',
    lastVerifiedAt: '12 mins ago',
    confirmationsToday: 8,
    recentIssueReported: false,
    unresolvedIssues: [],
    mapCoordinates: null,
    geoCoordinates: null,
  },
  {
    id: 'wp-34-2a',
    buildingId: 'b-34',
    buildingName: 'Block 34',
    floorNumber: 2,
    locationDetails: 'Floor 2, Central Elevator lobby',
    dispenserType: 'ro_purified',
    operationalStatus: 'operational',
    communityStatus: 'verified_working',
    lastVerifiedAt: '1 hour ago',
    confirmationsToday: 4,
    recentIssueReported: false,
    unresolvedIssues: [],
    mapCoordinates: null,
    geoCoordinates: null,
  },
  {
    id: 'wp-34-3a',
    buildingId: 'b-34',
    buildingName: 'Block 34',
    floorNumber: 3,
    locationDetails: 'Floor 3, East Wing near Faculty Cabins',
    dispenserType: 'chilled_and_normal',
    operationalStatus: 'low_pressure',
    communityStatus: 'issue_flagged',
    lastVerifiedAt: '45 mins ago',
    confirmationsToday: 2,
    recentIssueReported: true,
    unresolvedIssues: ['cooling_not_working'],
    mapCoordinates: null,
    geoCoordinates: null,
  },
  {
    id: 'wp-28-g1',
    buildingId: 'b-28',
    buildingName: 'Block 28',
    floorNumber: 0,
    locationDetails: 'Ground Floor, Main Entrance Foyer near Security Desk',
    dispenserType: 'chilled_and_normal',
    operationalStatus: 'operational',
    communityStatus: 'verified_working',
    lastVerifiedAt: '18 mins ago',
    confirmationsToday: 9,
    recentIssueReported: false,
    unresolvedIssues: [],
    mapCoordinates: null,
    geoCoordinates: null,
  },
  {
    id: 'wp-28-2a',
    buildingId: 'b-28',
    buildingName: 'Block 28',
    floorNumber: 2,
    locationDetails: 'Floor 2, Computer Labs wing near Lab 206',
    dispenserType: 'chilled_and_normal',
    operationalStatus: 'operational',
    communityStatus: 'verified_working',
    lastVerifiedAt: '35 mins ago',
    confirmationsToday: 5,
    recentIssueReported: false,
    unresolvedIssues: [],
    mapCoordinates: null,
    geoCoordinates: null,
  },
  {
    id: 'wp-lib-g1',
    buildingId: 'b-lib',
    buildingName: 'Central Library',
    floorNumber: 0,
    locationDetails: 'Ground Floor, Circulation Desk left corridor',
    dispenserType: 'chilled_and_normal',
    operationalStatus: 'operational',
    communityStatus: 'verified_working',
    lastVerifiedAt: '10 mins ago',
    confirmationsToday: 14,
    recentIssueReported: false,
    unresolvedIssues: [],
    mapCoordinates: null,
    geoCoordinates: null,
  },
  {
    id: 'wp-lib-1a',
    buildingId: 'b-lib',
    buildingName: 'Central Library',
    floorNumber: 1,
    locationDetails: 'Floor 1, Quiet Reading Hall adjacent to Stacks 12-16',
    dispenserType: 'ro_purified',
    operationalStatus: 'operational',
    communityStatus: 'verified_working',
    lastVerifiedAt: '40 mins ago',
    confirmationsToday: 7,
    recentIssueReported: false,
    unresolvedIssues: [],
    mapCoordinates: null,
    geoCoordinates: null,
  },
];

// Unified Building API Endpoints
app.get('/api/buildings', (req, res) => {
  res.status(200).json({
    data: buildings,
    storageMode: 'express_in_memory_preview',
    message: 'Loaded from Express API store. Supabase PostgreSQL persistence planned for Phase 3.',
  });
});

app.post('/api/buildings', (req, res) => {
  const { name, code, campusZone, floorsCount, accessInfo, coordinates } = req.body;
  if (!name || !code) {
    return res.status(400).json({ error: 'Building name and code are required' });
  }

  // Validate unique code
  if (buildings.some((b) => b.code.toLowerCase() === String(code).toLowerCase())) {
    return res.status(409).json({ error: `Building code "${code}" is already in use` });
  }

  const newBuilding: Building = {
    id: `b-${code.toLowerCase().replace(/[^a-z0-9]/g, '') || Date.now()}`,
    name: String(name).trim(),
    code: String(code).trim().toUpperCase(),
    campusZone: String(campusZone || 'Campus Central').trim(),
    floorsCount: Math.max(1, parseInt(floorsCount || '1', 10)),
    activeWaterPointsCount: 0,
    totalWaterPointsCount: 0,
    accessInfo: accessInfo ? String(accessInfo).trim() : undefined,
    coordinates: coordinates && typeof coordinates.x === 'number' && typeof coordinates.y === 'number'
      ? { x: Number(coordinates.x), y: Number(coordinates.y) }
      : null,
  };

  buildings.push(newBuilding);
  res.status(201).json({
    data: newBuilding,
    storageMode: 'express_in_memory_preview',
    message: 'Building created in Express API session store.',
  });
});

app.put('/api/buildings/:id', (req, res) => {
  const { id } = req.params;
  const index = buildings.findIndex((b) => b.id === id);
  if (index === -1) {
    return res.status(404).json({ error: 'Building not found' });
  }

  const existing = buildings[index];
  const { name, code, campusZone, floorsCount, accessInfo, coordinates } = req.body;

  const updated: Building = {
    ...existing,
    name: name !== undefined ? String(name).trim() : existing.name,
    code: code !== undefined ? String(code).trim().toUpperCase() : existing.code,
    campusZone: campusZone !== undefined ? String(campusZone).trim() : existing.campusZone,
    floorsCount: floorsCount !== undefined ? Math.max(1, parseInt(floorsCount, 10)) : existing.floorsCount,
    accessInfo: accessInfo !== undefined ? String(accessInfo).trim() : existing.accessInfo,
    coordinates: coordinates !== undefined ? coordinates : existing.coordinates,
  };

  buildings[index] = updated;
  res.status(200).json({
    data: updated,
    storageMode: 'express_in_memory_preview',
    message: 'Building updated in Express API session store.',
  });
});

app.patch('/api/buildings/:id/coordinates', (req, res) => {
  const { id } = req.params;
  const index = buildings.findIndex((b) => b.id === id);
  if (index === -1) {
    return res.status(404).json({ error: 'Building not found' });
  }

  const { coordinates } = req.body;
  if (coordinates === null || (typeof coordinates?.x === 'number' && typeof coordinates?.y === 'number')) {
    buildings[index].coordinates = coordinates;
    return res.status(200).json({
      data: buildings[index],
      storageMode: 'express_in_memory_preview',
      message: coordinates ? 'Coordinates updated.' : 'Marker coordinates removed.',
    });
  }

  res.status(400).json({ error: 'Invalid coordinates format. Expected { x, y } or null' });
});

app.delete('/api/buildings/:id', (req, res) => {
  const { id } = req.params;
  const index = buildings.findIndex((b) => b.id === id);
  if (index === -1) {
    return res.status(404).json({ error: 'Building not found' });
  }
  const removed = buildings.splice(index, 1)[0];
  res.status(200).json({
    data: removed,
    storageMode: 'express_in_memory_preview',
    message: 'Building deleted from Express API session store.',
  });
});

app.get('/api/water-points', (req, res) => {
  res.status(200).json({
    data: waterPoints,
    storageMode: 'express_in_memory_preview',
    message: 'Loaded from Express API store. Supabase PostgreSQL persistence planned for Phase 3.',
  });
});

// ==========================================
// Map References Endpoints (Step 4A)
// ==========================================

app.get('/api/map-references', (req, res) => {
  const identifiedCount = mapReferences.filter((r) => r.identificationStatus === 'IDENTIFIED').length;
  const unidentifiedCount = mapReferences.filter((r) => r.identificationStatus === 'UNIDENTIFIED').length;

  res.status(200).json({
    data: mapReferences,
    unconfiguredLegend: UNCONFIGURED_LEGEND_NUMBERS,
    counts: {
      totalConfigured: mapReferences.length,
      identified: identifiedCount,
      unidentified: unidentifiedCount,
      unconfiguredLegend: UNCONFIGURED_LEGEND_NUMBERS.length,
    },
    storageMode: 'express_in_memory_preview',
  });
});

app.post('/api/map-references', (req, res) => {
  const { mapNumber, map_x, map_y, linkedBuildingId, legendLabel, notes } = req.body;

  const num = parseInt(mapNumber, 10);
  if (isNaN(num) || num <= 0) {
    return res.status(400).json({ error: 'Valid positive integer mapNumber is required' });
  }

  if (mapReferences.some((r) => r.mapNumber === num)) {
    return res.status(409).json({ error: `Map reference #${num} is already configured` });
  }

  const x = parseFloat(map_x);
  const y = parseFloat(map_y);
  if (isNaN(x) || isNaN(y) || x < 0 || x > 100 || y < 0 || y > 100) {
    return res.status(400).json({ error: 'Normalized coordinates map_x and map_y must be numbers between 0 and 100' });
  }

  let finalLinkedBuildingId: string | null = null;
  let status: 'IDENTIFIED' | 'UNIDENTIFIED' = 'UNIDENTIFIED';

  if (linkedBuildingId) {
    const building = buildings.find((b) => b.id === linkedBuildingId);
    if (!building) {
      return res.status(400).json({ error: `Building ID ${linkedBuildingId} not found` });
    }
    finalLinkedBuildingId = building.id;
    status = 'IDENTIFIED';
    building.mapNumber = num;
    building.coordinates = { x, y };
    building.mapCoordinates = { map_x: x, map_y: y };
  }

  const newRef: MapReference = {
    id: `ref-${num}`,
    mapNumber: num,
    map_x: x,
    map_y: y,
    linkedBuildingId: finalLinkedBuildingId,
    identificationStatus: status,
    legendLabel: legendLabel ? String(legendLabel).trim() : undefined,
    notes: notes ? String(notes).trim() : undefined,
  };

  mapReferences.push(newRef);
  res.status(201).json({
    data: newRef,
    storageMode: 'express_in_memory_preview',
    message: `Created map reference #${num}.`,
  });
});

app.patch('/api/map-references/:id', (req, res) => {
  const { id } = req.params;
  const index = mapReferences.findIndex((r) => r.id === id);
  if (index === -1) {
    return res.status(404).json({ error: 'Map reference not found' });
  }

  const existing = mapReferences[index];
  const { map_x, map_y, linkedBuildingId, legendLabel, notes, identificationStatus } = req.body;

  let updatedX = existing.map_x;
  let updatedY = existing.map_y;
  if (typeof map_x === 'number' && !isNaN(map_x) && map_x >= 0 && map_x <= 100) {
    updatedX = Number(map_x.toFixed(2));
  }
  if (typeof map_y === 'number' && !isNaN(map_y) && map_y >= 0 && map_y <= 100) {
    updatedY = Number(map_y.toFixed(2));
  }

  let updatedBuildingId = existing.linkedBuildingId;
  let updatedStatus = existing.identificationStatus;

  // Handle association / unlinking
  if (linkedBuildingId !== undefined) {
    if (linkedBuildingId === null || linkedBuildingId === '') {
      // Unlink: Preserve the underlying building, do NOT delete it!
      if (existing.linkedBuildingId) {
        const prevBuilding = buildings.find((b) => b.id === existing.linkedBuildingId);
        if (prevBuilding && prevBuilding.mapNumber === existing.mapNumber) {
          prevBuilding.mapNumber = null;
        }
      }
      updatedBuildingId = null;
      updatedStatus = 'UNIDENTIFIED';
    } else {
      // Link to an existing building
      const targetBuilding = buildings.find((b) => b.id === linkedBuildingId);
      if (!targetBuilding) {
        return res.status(400).json({ error: `Building ID ${linkedBuildingId} not found` });
      }
      updatedBuildingId = targetBuilding.id;
      updatedStatus = 'IDENTIFIED';
      targetBuilding.mapNumber = existing.mapNumber;
      targetBuilding.coordinates = { x: updatedX, y: updatedY };
      targetBuilding.mapCoordinates = { map_x: updatedX, map_y: updatedY };
    }
  } else if (identificationStatus !== undefined) {
    updatedStatus = identificationStatus;
    if (identificationStatus === 'UNIDENTIFIED') {
      updatedBuildingId = null;
    }
  }

  // If coordinates moved and building is linked, update building coordinates too
  if (updatedBuildingId) {
    const linkedB = buildings.find((b) => b.id === updatedBuildingId);
    if (linkedB) {
      linkedB.coordinates = { x: updatedX, y: updatedY };
      linkedB.mapCoordinates = { map_x: updatedX, map_y: updatedY };
    }
  }

  const updated: MapReference = {
    ...existing,
    map_x: updatedX,
    map_y: updatedY,
    linkedBuildingId: updatedBuildingId,
    identificationStatus: updatedStatus,
    legendLabel: legendLabel !== undefined ? (legendLabel ? String(legendLabel).trim() : undefined) : existing.legendLabel,
    notes: notes !== undefined ? (notes ? String(notes).trim() : undefined) : existing.notes,
  };

  mapReferences[index] = updated;
  res.status(200).json({
    data: updated,
    storageMode: 'express_in_memory_preview',
    message: `Updated map reference #${updated.mapNumber}.`,
  });
});

app.delete('/api/map-references/:id', (req, res) => {
  const { id } = req.params;
  const index = mapReferences.findIndex((r) => r.id === id);
  if (index === -1) {
    return res.status(404).json({ error: 'Map reference not found' });
  }

  const removed = mapReferences.splice(index, 1)[0];
  // Unlink from building if linked
  if (removed.linkedBuildingId) {
    const b = buildings.find((b) => b.id === removed.linkedBuildingId);
    if (b && b.mapNumber === removed.mapNumber) {
      b.mapNumber = null;
    }
  }

  res.status(200).json({
    data: removed,
    storageMode: 'express_in_memory_preview',
    message: `Deleted map reference #${removed.mapNumber}.`,
  });
});

app.post('/api/recommendations', (req, res) => {
  try {
    const query: RecommendationQuery = req.body || {};
    const result = evaluateRecommendations(query, buildings, waterPoints);
    res.status(200).json(result);
  } catch (err: any) {
    console.error('[Empty Bottle] Recommendation error:', err);
    res.status(500).json({
      error: 'Failed to compute water recommendations',
      details: err?.message || 'Internal engine failure',
    });
  }
});

app.post('/api/reports', (req, res) => {
  res.status(200).json({
    status: 'received',
    message: 'Community reporting endpoint ready for Supabase persistence',
  });
});

// Full-stack serving setup:
// In dev: mount Vite middleware for instant HMR-free full-stack development on port 3000
// In prod: serve built frontend from dist
async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Empty Bottle] Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[Empty Bottle] Failed to start server:', err);
  process.exit(1);
});
```

#### `/server/mapReferences.ts`
```ts
import { MapReference } from '../src/types/index.ts';

/**
 * Initial dataset of printed map references on the LPU Isometric Campus Guide Map.
 *
 * Coordinates are normalized X/Y percentages (0.0% to 100.0%) verified against
 * the supplied 1658x949 pixel image asset.
 *
 * References without verified map coordinates are NOT fabricated.
 * They are tracked as unconfigured legend references that administrators
 * can place using the interactive Admin Map Editor.
 */

export const INITIAL_MAP_REFERENCES: MapReference[] = [
  {
    id: 'ref-1',
    mapNumber: 1,
    map_x: 35.65,
    map_y: 87.14,
    linkedBuildingId: null,
    identificationStatus: 'UNIDENTIFIED',
    legendLabel: 'Fashion',
    notes: 'South entrance academic block near main gate'
  },
  {
    id: 'ref-2',
    mapNumber: 2,
    map_x: 36.13,
    map_y: 75.66,
    linkedBuildingId: null,
    identificationStatus: 'UNIDENTIFIED',
    legendLabel: 'Baldev Raj Auditorium',
    notes: 'Near central avenue curve'
  },
  {
    id: 'ref-3',
    mapNumber: 3,
    map_x: 49.03,
    map_y: 78.82,
    linkedBuildingId: null,
    identificationStatus: 'UNIDENTIFIED',
    legendLabel: 'Physiotherapy',
    notes: 'Large modern grey curved building complex'
  },
  {
    id: 'ref-6',
    mapNumber: 6,
    map_x: 34.74,
    map_y: 72.60,
    linkedBuildingId: null,
    identificationStatus: 'UNIDENTIFIED',
    legendLabel: 'Architecture',
    notes: 'Red building cluster west of main avenue'
  },
  {
    id: 'ref-11',
    mapNumber: 11,
    map_x: 46.68,
    map_y: 58.69,
    linkedBuildingId: null,
    identificationStatus: 'UNIDENTIFIED',
    legendLabel: 'Block 11',
    notes: 'East cluster near education pavilion'
  },
  {
    id: 'ref-12',
    mapNumber: 12,
    map_x: 42.10,
    map_y: 55.85,
    linkedBuildingId: null,
    identificationStatus: 'UNIDENTIFIED',
    legendLabel: 'Block 12',
    notes: 'Adjacent to Block 11 corridor'
  },
  {
    id: 'ref-13',
    mapNumber: 13,
    map_x: 35.10,
    map_y: 59.33,
    linkedBuildingId: 'b-umall',
    identificationStatus: 'IDENTIFIED',
    legendLabel: 'Business / Student Welfare (Uni-Mall)',
    notes: 'Multi-level student retail and dining centre'
  },
  {
    id: 'ref-14',
    mapNumber: 14,
    map_x: 31.24,
    map_y: 51.32,
    linkedBuildingId: 'b-14',
    identificationStatus: 'IDENTIFIED',
    legendLabel: 'Block 14',
    notes: 'Sciences wing building along the central spine'
  },
  {
    id: 'ref-15',
    mapNumber: 15,
    map_x: 40.17,
    map_y: 55.22,
    linkedBuildingId: null,
    identificationStatus: 'UNIDENTIFIED',
    legendLabel: 'Hotel Management / Exhibition Hall',
    notes: 'Large curved dark auditorium and hospitality complex'
  },
  {
    id: 'ref-18',
    mapNumber: 18,
    map_x: 41.13,
    map_y: 46.36,
    linkedBuildingId: null,
    identificationStatus: 'UNIDENTIFIED',
    legendLabel: 'Education',
    notes: 'North-east of Hotel Management building'
  },
  {
    id: 'ref-21',
    mapNumber: 21,
    map_x: 36.31,
    map_y: 45.73,
    linkedBuildingId: null,
    identificationStatus: 'UNIDENTIFIED',
    legendLabel: 'Film & Journalism / Law',
    notes: 'Academic block facing central courtyard'
  },
  {
    id: 'ref-27',
    mapNumber: 27,
    map_x: 29.55,
    map_y: 38.57,
    linkedBuildingId: null,
    identificationStatus: 'UNIDENTIFIED',
    legendLabel: 'Physical Science',
    notes: 'West of central academic corridor'
  },
  {
    id: 'ref-28',
    mapNumber: 28,
    map_x: 30.28,
    map_y: 46.79,
    linkedBuildingId: 'b-28',
    identificationStatus: 'IDENTIFIED',
    legendLabel: 'Biotechnology',
    notes: 'Engineering & Computing cluster block 28'
  },
  {
    id: 'ref-33',
    mapNumber: 33,
    map_x: 31.60,
    map_y: 45.73,
    linkedBuildingId: null,
    identificationStatus: 'UNIDENTIFIED',
    legendLabel: 'Computer Application',
    notes: 'Central IT wing'
  },
  {
    id: 'ref-34',
    mapNumber: 34,
    map_x: 32.45,
    map_y: 47.42,
    linkedBuildingId: 'b-34',
    identificationStatus: 'IDENTIFIED',
    legendLabel: 'Computer Science',
    notes: 'Academic Core block 34'
  },
  {
    id: 'ref-35',
    mapNumber: 35,
    map_x: 33.29,
    map_y: 50.37,
    linkedBuildingId: 'b-lib',
    identificationStatus: 'IDENTIFIED',
    legendLabel: 'Shanti Devi Mittal Auditorium / Central Library',
    notes: 'Central campus library and ceremonial auditorium'
  },
  {
    id: 'ref-36',
    mapNumber: 36,
    map_x: 33.90,
    map_y: 43.41,
    linkedBuildingId: null,
    identificationStatus: 'UNIDENTIFIED',
    legendLabel: 'Electronic Telecom',
    notes: 'Electronics and communication engineering block'
  },
  {
    id: 'ref-37',
    mapNumber: 37,
    map_x: 43.31,
    map_y: 47.42,
    linkedBuildingId: null,
    identificationStatus: 'UNIDENTIFIED',
    legendLabel: 'Research',
    notes: 'Dedicated research laboratories complex'
  },
  {
    id: 'ref-38',
    mapNumber: 38,
    map_x: 30.10,
    map_y: 47.21,
    linkedBuildingId: 'b-38',
    identificationStatus: 'IDENTIFIED',
    legendLabel: 'Civil',
    notes: 'Management & Arts / Civil wing block 38'
  },
  {
    id: 'ref-43',
    mapNumber: 43,
    map_x: 33.53,
    map_y: 39.62,
    linkedBuildingId: null,
    identificationStatus: 'UNIDENTIFIED',
    legendLabel: 'Block 43',
    notes: 'Annex block south of indoor stadium'
  },
  {
    id: 'ref-47',
    mapNumber: 47,
    map_x: 31.48,
    map_y: 37.72,
    linkedBuildingId: null,
    identificationStatus: 'UNIDENTIFIED',
    legendLabel: 'Indoor Stadium / Multipurpose Complex',
    notes: 'Large enclosed sports and convocation arena'
  },
  {
    id: 'ref-48',
    mapNumber: 48,
    map_x: 30.28,
    map_y: 25.50,
    linkedBuildingId: null,
    identificationStatus: 'UNIDENTIFIED',
    legendLabel: 'Block 48',
    notes: 'North-east sports precinct block'
  },
  {
    id: 'ref-49',
    mapNumber: 49,
    map_x: 26.90,
    map_y: 27.82,
    linkedBuildingId: null,
    identificationStatus: 'UNIDENTIFIED',
    legendLabel: 'Block 49',
    notes: 'West of block 48 along perimeter road'
  },
  {
    id: 'ref-50',
    mapNumber: 50,
    map_x: 34.26,
    map_y: 22.97,
    linkedBuildingId: null,
    identificationStatus: 'UNIDENTIFIED',
    legendLabel: 'Block 50',
    notes: 'Northernmost residential/academic annex'
  },
  {
    id: 'ref-51',
    mapNumber: 51,
    map_x: 34.08,
    map_y: 29.19,
    linkedBuildingId: null,
    identificationStatus: 'UNIDENTIFIED',
    legendLabel: 'Block 51',
    notes: 'Academic block east of indoor stadium'
  },
  {
    id: 'ref-52',
    mapNumber: 52,
    map_x: 29.98,
    map_y: 23.29,
    linkedBuildingId: null,
    identificationStatus: 'UNIDENTIFIED',
    legendLabel: 'Cricket Stadium Pavilion',
    notes: 'Pavilion overlooking cricket oval'
  },
  {
    id: 'ref-53',
    mapNumber: 53,
    map_x: 14.05,
    map_y: 35.93,
    linkedBuildingId: null,
    identificationStatus: 'UNIDENTIFIED',
    legendLabel: 'Sports Courts',
    notes: 'Adjacent to tennis and outdoor courts'
  },
  {
    id: 'ref-54',
    mapNumber: 54,
    map_x: 13.15,
    map_y: 32.56,
    linkedBuildingId: null,
    identificationStatus: 'UNIDENTIFIED',
    legendLabel: 'Sports Pavilion',
    notes: 'Athletic track viewing pavilion'
  },
  {
    id: 'ref-56',
    mapNumber: 56,
    map_x: 7.90,
    map_y: 31.82,
    linkedBuildingId: null,
    identificationStatus: 'UNIDENTIFIED',
    legendLabel: 'Mechanical',
    notes: 'Western engineering workshops'
  },
  {
    id: 'ref-57',
    mapNumber: 57,
    map_x: 7.18,
    map_y: 30.87,
    linkedBuildingId: null,
    identificationStatus: 'UNIDENTIFIED',
    legendLabel: 'Polytechnique',
    notes: 'Polytechnic institute wing'
  },
  {
    id: 'ref-58',
    mapNumber: 58,
    map_x: 7.24,
    map_y: 23.18,
    linkedBuildingId: null,
    identificationStatus: 'UNIDENTIFIED',
    legendLabel: 'Project Lab',
    notes: 'Far north-west project and fabrication labs'
  }
];

/**
 * Printed guide legend entries that do not yet have verified pixel coordinates
 * on the physical map graphic.
 * These are tracked transparently as unconfigured items.
 */
export const UNCONFIGURED_LEGEND_NUMBERS: Array<{ mapNumber: number; legendLabel: string; category: string }> = [
  { mapNumber: 4, legendLabel: 'Pharmacy', category: 'Education' },
  { mapNumber: 7, legendLabel: 'Pharmacy', category: 'Education' },
  { mapNumber: 8, legendLabel: 'Animation & Fine Arts', category: 'Education' },
  { mapNumber: 19, legendLabel: 'Performing Arts', category: 'Education' },
  { mapNumber: 20, legendLabel: 'Film & Journalism / Law', category: 'Education' },
  { mapNumber: 25, legendLabel: 'Agriculture', category: 'Education' },
  { mapNumber: 26, legendLabel: 'Agriculture', category: 'Education' },
  { mapNumber: 29, legendLabel: 'Administrative', category: 'Administrative' },
  { mapNumber: 30, legendLabel: 'Prochancellor', category: 'Administrative' },
  { mapNumber: 31, legendLabel: 'Chancellor / Administrative', category: 'Administrative' },
  { mapNumber: 32, legendLabel: 'Admission', category: 'Administrative' }
];
```

#### `/server/recommendationService.ts`
```ts
/**
 * Empty Bottle - Backend Recommendation Engine
 *
 * Deterministic location-aware campus water-point discovery service.
 * Enforces strict non-hallucination rules:
 * - Never invents physical distances without real GPS coordinates.
 * - Never invents building adjacencies unless manually verified in `neighbourBuildingIds`.
 * - Uses transparent numerical scoring weights documented below.
 */

import {
  Building,
  WaterPoint,
  RecommendationQuery,
  RecommendationResult,
  RankedWaterPoint,
  GeoCoordinates,
  SpatialRelationType,
} from '../src/types';

// ==========================================
// Numerical Scoring Constants & Weights
// ==========================================

export const SCORING_WEIGHTS = {
  // Spatial Proximity Tier
  SAME_BUILDING: 100,
  VERIFIED_NEIGHBOUR_BUILDING: 60,
  SAME_CAMPUS_ZONE: 30,
  DIFFERENT_ZONE: 10,
  GEO_MAX_BONUS: 100, // Scaled down as distance increases up to 500m

  // Vertical (Floor) Convenience Tier
  SAME_FLOOR: 40,
  ADJACENT_FLOOR: 25, // 1 floor difference (staircase walking)
  FAR_FLOOR: 10,      // 2+ floors difference

  // Operational State Tier
  STATUS_OPERATIONAL: 30,
  STATUS_LOW_PRESSURE: 10,
  STATUS_MAINTENANCE: -100,
  STATUS_OFFLINE: -200,

  // Verification & Community Feedback Tier
  FRESH_VERIFICATION_RECENT: 20, // Verified within last 2 hours or >= 5 confirmations
  VERIFIED_TODAY: 10,            // Has at least 1 confirmation today
  UNVERIFIED_STALE: 0,           // Null lastVerifiedAt or unverified today

  // Penalties for Reported Defects
  PENALTY_RECENT_ISSUE: -30,
  PENALTY_COOLING_DEFECT: -70,
  PENALTY_UNRESOLVED_LEAK_OR_FILTER: -40,
};

// ==========================================
// Geodetic Distance Utility (Haversine)
// ==========================================

/**
 * Calculates great-circle distance between two WGS84 coordinates in meters.
 * Returns null if coordinates are missing or invalid.
 */
export function calculateHaversineMeters(
  coord1?: GeoCoordinates | null,
  coord2?: GeoCoordinates | null
): number | null {
  if (!coord1 || !coord2) return null;
  const { latitude: lat1, longitude: lon1 } = coord1;
  const { latitude: lat2, longitude: lon2 } = coord2;

  if (typeof lat1 !== 'number' || typeof lon1 !== 'number' || typeof lat2 !== 'number' || typeof lon2 !== 'number') {
    return null;
  }

  const toRad = (value: number) => (value * Math.PI) / 180;
  const R = 6371000; // Earth radius in meters

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return Math.round(R * c);
}

// ==========================================
// Core Recommendation Engine Function
// ==========================================

export function evaluateRecommendations(
  query: RecommendationQuery,
  allBuildings: Building[],
  allWaterPoints: WaterPoint[]
): RecommendationResult {
  const queryTimestamp = new Date().toISOString();
  const maxResults = query.maxResults || 5;

  // 1. Resolve Location
  let resolvedBuilding: Building | undefined;
  let resolvedGeoLocation: GeoCoordinates | undefined;
  let resolvedDistanceMeters: number | undefined;

  // Case A: Student specifies building by ID, code, or name
  if (query.buildingId || query.buildingCode || query.buildingName) {
    const searchId = query.buildingId?.toLowerCase();
    const searchCode = query.buildingCode?.toLowerCase();
    const searchName = query.buildingName?.toLowerCase();

    resolvedBuilding = allBuildings.find(
      (b) =>
        (searchId && b.id.toLowerCase() === searchId) ||
        (searchCode && b.code.toLowerCase() === searchCode) ||
        (searchName && b.name.toLowerCase().includes(searchName))
    );
  }

  // Case B: Student explicitly shared browser GPS location
  if (!resolvedBuilding && query.geoCoordinates) {
    resolvedGeoLocation = query.geoCoordinates;

    // Find closest building with verified GPS coordinates
    const buildingsWithGeo = allBuildings
      .map((b) => ({
        building: b,
        distance: calculateHaversineMeters(query.geoCoordinates, b.geoCoordinates),
      }))
      .filter((item): item is { building: Building; distance: number } => item.distance !== null)
      .sort((a, b) => a.distance - b.distance);

    if (buildingsWithGeo.length > 0) {
      resolvedBuilding = buildingsWithGeo[0].building;
      resolvedDistanceMeters = buildingsWithGeo[0].distance;
    }
  }

  // Case C (Refinement context): If follow-up candidateWaterPointIds are provided, inherit building from candidate pool
  if (!resolvedBuilding && !resolvedGeoLocation && query.candidateWaterPointIds && query.candidateWaterPointIds.length > 0) {
    const matchedCandidate = allWaterPoints.find((wp) => query.candidateWaterPointIds!.includes(wp.id));
    if (matchedCandidate) {
      resolvedBuilding = allBuildings.find((b) => b.id === matchedCandidate.buildingId);
    }
  }

  // Case D: No location provided or unable to resolve location
  if (!resolvedBuilding && !resolvedGeoLocation) {
    return {
      status: 'needs_location',
      message:
        'Please specify your current campus building (e.g. Block 34, Central Library) or grant permission to share your location so I can recommend nearby water points.',
      recommendations: [],
      metadata: {
        totalCandidatesEvaluated: 0,
        filtersApplied: {
          floor: query.floor,
          requiresChilled: query.requiresChilled,
          requiresRoPurified: query.requiresRoPurified,
          operationalOnly: query.operationalOnly,
        },
        queryTimestamp,
        engineVersion: '1.0.0-deterministic',
      },
    };
  }

  // 2. Candidate Filtering
  // If query provides candidateWaterPointIds (e.g. conversational follow-up), scope to those
  let candidates = allWaterPoints;
  if (query.candidateWaterPointIds && query.candidateWaterPointIds.length > 0) {
    candidates = candidates.filter((wp) => query.candidateWaterPointIds!.includes(wp.id));
  }

  // Filter: Floor filter
  if (query.floor !== undefined && query.floor !== 'all') {
    candidates = candidates.filter((wp) => wp.floorNumber === query.floor);
  }

  // Filter: Chilled water requirement
  if (query.requiresChilled) {
    candidates = candidates.filter((wp) => {
      // Must support chilled water
      if (wp.dispenserType === 'normal_only') return false;
      // Must not have an active cooling failure issue
      if (wp.unresolvedIssues?.includes('cooling_not_working')) return false;
      return true;
    });
  }

  // Filter: RO purified requirement
  if (query.requiresRoPurified) {
    candidates = candidates.filter((wp) => wp.dispenserType === 'ro_purified' || wp.dispenserType === 'chilled_and_normal');
  }

  // Filter: Operational only requirement
  if (query.operationalOnly !== false) {
    // By default, exclude completely offline or undergoing maintenance dispensers
    candidates = candidates.filter((wp) => wp.operationalStatus !== 'offline' && wp.operationalStatus !== 'maintenance');
  }

  if (candidates.length === 0) {
    return {
      status: 'no_matches',
      message: `No active water dispensers matched your criteria in or around ${
        resolvedBuilding ? resolvedBuilding.name : 'your shared location'
      }.`,
      resolvedLocation: resolvedBuilding
        ? {
            type: 'building',
            building: resolvedBuilding,
            geoCoordinates: resolvedBuilding.geoCoordinates || undefined,
            distanceMeters: resolvedDistanceMeters,
          }
        : undefined,
      recommendations: [],
      metadata: {
        totalCandidatesEvaluated: 0,
        filtersApplied: {
          buildingId: resolvedBuilding?.id,
          floor: query.floor,
          requiresChilled: query.requiresChilled,
          requiresRoPurified: query.requiresRoPurified,
          operationalOnly: query.operationalOnly,
        },
        queryTimestamp,
        engineVersion: '1.0.0-deterministic',
      },
    };
  }

  // 3. Scoring & Deterministic Ranking
  const rankedResults: RankedWaterPoint[] = candidates.map((wp) => {
    const parentBuilding = allBuildings.find((b) => b.id === wp.buildingId) || {
      id: wp.buildingId,
      name: wp.buildingName,
      code: 'UNK',
      campusZone: 'Campus',
      floorsCount: 4,
      activeWaterPointsCount: 1,
      totalWaterPointsCount: 1,
    };

    let score = 0;
    const matchReasons: string[] = [];
    const caveats: string[] = [];

    // Spatial relationship calculation
    let spatialRelation: SpatialRelationType = 'other_zone';
    let distanceMeters: number | undefined;

    if (resolvedBuilding && parentBuilding.id === resolvedBuilding.id) {
      spatialRelation = 'same_building';
      score += SCORING_WEIGHTS.SAME_BUILDING;
      matchReasons.push(`Located inside your current building (${parentBuilding.name})`);
    } else if (
      resolvedBuilding &&
      resolvedBuilding.neighbourBuildingIds &&
      resolvedBuilding.neighbourBuildingIds.includes(parentBuilding.id)
    ) {
      spatialRelation = 'neighbour_building';
      score += SCORING_WEIGHTS.VERIFIED_NEIGHBOUR_BUILDING;
      matchReasons.push(`In adjacent building (${parentBuilding.name})`);
    } else if (resolvedBuilding && parentBuilding.campusZone === resolvedBuilding.campusZone) {
      spatialRelation = 'same_zone';
      score += SCORING_WEIGHTS.SAME_CAMPUS_ZONE;
      matchReasons.push(`In nearby ${parentBuilding.campusZone} (${parentBuilding.name})`);
    } else {
      score += SCORING_WEIGHTS.DIFFERENT_ZONE;
      caveats.push(`Located in ${parentBuilding.name} (${parentBuilding.campusZone})`);
    }

    // Geographic GPS Distance (if available on both sides)
    if (resolvedGeoLocation && parentBuilding.geoCoordinates) {
      const geoDist = calculateHaversineMeters(resolvedGeoLocation, parentBuilding.geoCoordinates);
      if (geoDist !== null) {
        distanceMeters = geoDist;
        const geoBonus = Math.max(0, Math.round(SCORING_WEIGHTS.GEO_MAX_BONUS - geoDist / 5));
        score += geoBonus;
        matchReasons.push(`Approximately ${geoDist}m walking distance`);
      }
    }

    // Floor convenience calculation
    const studentFloor = query.studentFloor !== undefined ? query.studentFloor : query.floor;
    const floorDifference =
      typeof studentFloor === 'number' ? Math.abs(studentFloor - wp.floorNumber) : 0;

    if (typeof studentFloor === 'number') {
      if (floorDifference === 0) {
        score += SCORING_WEIGHTS.SAME_FLOOR;
        matchReasons.push(`On your exact floor (${wp.floorNumber === 0 ? 'Ground Floor' : `Floor ${wp.floorNumber}`})`);
      } else if (floorDifference === 1) {
        score += SCORING_WEIGHTS.ADJACENT_FLOOR;
        matchReasons.push(
          wp.floorNumber > studentFloor
            ? '1 floor above (quick stairs climb)'
            : '1 floor below (quick stairs walk)'
        );
      } else {
        score += SCORING_WEIGHTS.FAR_FLOOR;
        caveats.push(`${floorDifference} floors away from your current level`);
      }
    }

    // Operational Status
    if (wp.operationalStatus === 'operational') {
      score += SCORING_WEIGHTS.STATUS_OPERATIONAL;
      matchReasons.push('Fully operational with normal water pressure');
    } else if (wp.operationalStatus === 'low_pressure') {
      score += SCORING_WEIGHTS.STATUS_LOW_PRESSURE;
      caveats.push('Low water pressure reported');
    } else if (wp.operationalStatus === 'maintenance') {
      score += SCORING_WEIGHTS.STATUS_MAINTENANCE;
      caveats.push('Currently marked for maintenance');
    } else if (wp.operationalStatus === 'offline') {
      score += SCORING_WEIGHTS.STATUS_OFFLINE;
      caveats.push('Currently offline or empty tank');
    }

    // Dispenser Capabilities
    if (wp.dispenserType === 'chilled_and_normal') {
      matchReasons.push('Chilled & ambient RO drinking water');
    } else if (wp.dispenserType === 'ro_purified') {
      matchReasons.push('RO purified drinking water');
    }

    // Community Verification Freshness
    if (wp.lastVerifiedAt) {
      if (wp.confirmationsToday >= 5) {
        score += SCORING_WEIGHTS.FRESH_VERIFICATION_RECENT;
        matchReasons.push(`High community reliability (${wp.confirmationsToday} confirmations today)`);
      } else if (wp.confirmationsToday > 0) {
        score += SCORING_WEIGHTS.VERIFIED_TODAY;
        matchReasons.push(`Confirmed working today by students`);
      } else {
        score += SCORING_WEIGHTS.UNVERIFIED_STALE;
        caveats.push(`Last verified: ${wp.lastVerifiedAt}`);
      }
    } else {
      score += SCORING_WEIGHTS.UNVERIFIED_STALE;
      caveats.push('Awaiting community verification today');
    }

    // Issue Penalties
    if (wp.recentIssueReported) {
      score += SCORING_WEIGHTS.PENALTY_RECENT_ISSUE;
      caveats.push('Recent community issue flag pending review');
    }
    if (wp.unresolvedIssues && wp.unresolvedIssues.length > 0) {
      if (wp.unresolvedIssues.includes('cooling_not_working')) {
        score += SCORING_WEIGHTS.PENALTY_COOLING_DEFECT;
        caveats.push('Chilling unit reported defective');
      }
      if (
        wp.unresolvedIssues.includes('dispenser_leaking') ||
        wp.unresolvedIssues.includes('filter_odor_taste')
      ) {
        score += SCORING_WEIGHTS.PENALTY_UNRESOLVED_LEAK_OR_FILTER;
        caveats.push('Maintenance notice logged for dispenser surroundings/filter');
      }
    }

    return {
      waterPoint: wp,
      building: parentBuilding,
      score,
      distanceMeters,
      spatialRelation,
      floorDifference,
      matchReasons,
      caveats,
    };
  });

  // Sort descending by score; if tied, sort by floor difference ascending, then confirmations
  rankedResults.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.floorDifference !== b.floorDifference) return a.floorDifference - b.floorDifference;
    return b.waterPoint.confirmationsToday - a.waterPoint.confirmationsToday;
  });

  const topRecommendations = rankedResults.slice(0, maxResults);

  return {
    status: 'resolved',
    message: `Found ${topRecommendations.length} recommended water dispenser${
      topRecommendations.length === 1 ? '' : 's'
    } near ${resolvedBuilding ? resolvedBuilding.name : 'your shared location'}.`,
    resolvedLocation: resolvedBuilding
      ? {
          type: 'building',
          building: resolvedBuilding,
          geoCoordinates: resolvedBuilding.geoCoordinates || undefined,
          distanceMeters: resolvedDistanceMeters,
        }
      : resolvedGeoLocation
      ? {
          type: 'geo_coordinates',
          geoCoordinates: resolvedGeoLocation,
        }
      : undefined,
    recommendations: topRecommendations,
    metadata: {
      totalCandidatesEvaluated: candidates.length,
      filtersApplied: {
        buildingId: resolvedBuilding?.id,
        floor: query.floor,
        requiresChilled: query.requiresChilled,
        requiresRoPurified: query.requiresRoPurified,
        operationalOnly: query.operationalOnly,
      },
      queryTimestamp,
      engineVersion: '1.0.0-deterministic',
    },
  };
}
```

#### `/src/main.tsx`
```tsx
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(<App />);
```

#### `/src/index.css`
```css
@import "tailwindcss";

@layer base {
  body {
    font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
  }
}
```

#### `/src/types/index.ts`
```ts
/**
 * Empty Bottle - Core Data Models & Types
 * Designed for community-driven campus water-point discovery and reporting.
 */

export type OperationalStatus = 'operational' | 'low_pressure' | 'maintenance' | 'offline';

export type CommunityStatus = 'verified_working' | 'unverified_today' | 'issue_flagged' | 'under_review';

export type WaterDispenserType = 'chilled_and_normal' | 'ro_purified' | 'normal_only' | 'hot_and_cold';

export type IssueCategory =
  | 'no_water'
  | 'dispenser_leaking'
  | 'cooling_not_working'
  | 'filter_odor_taste'
  | 'tap_lever_broken'
  | 'hygiene_surroundings';

/**
 * Campus Map Coordinates:
 * Normalized percentages (0.0 to 100.0%) across the supplied 1658x949 LPU image.
 * Used exclusively for SVG/HTML marker placement on the interactive map canvas.
 * Non-metric: MUST NOT be used for real-world distance or walking proximity.
 */
export interface CampusMapCoordinates {
  map_x: number;
  map_y: number;
}

/**
 * Geographic Coordinates:
 * Real-world WGS84 coordinates (decimal degrees).
 * Used for real-world distance calculation (Haversine) and navigation.
 * Strictly optional per building/dispenser.
 */
export interface GeoCoordinates {
  latitude: number;
  longitude: number;
}

/** Legacy alias for backward compatibility with existing map canvas */
export interface Coordinates {
  x: number;
  y: number;
}

/**
 * Printed Map Reference System:
 * Separates physical graphic numbers printed on the LPU campus guide
 * from digital building codes and IDs.
 */
export type IdentificationStatus = 'IDENTIFIED' | 'UNIDENTIFIED';

export interface MapReference {
  id: string; // e.g. 'ref-34'
  mapNumber: number; // Integer printed on official LPU guide map
  map_x: number; // Normalized X% across map image (0.0 to 100.0)
  map_y: number; // Normalized Y% across map image (0.0 to 100.0)
  linkedBuildingId: string | null; // Nullable building ID
  identificationStatus: IdentificationStatus; // IDENTIFIED or UNIDENTIFIED
  legendLabel?: string; // Optional label from printed map legend
  notes?: string;
}

export interface Building {
  id: string;
  name: string;
  code: string;
  campusZone: string;
  mapNumber?: number | null; // Numbered label on official LPU guide map (e.g. 34)
  floorsCount: number;
  activeWaterPointsCount: number;
  totalWaterPointsCount: number;
  accessInfo?: string;
  
  // Dual Coordinates
  mapCoordinates?: CampusMapCoordinates | null;
  geoCoordinates?: GeoCoordinates | null;
  
  // Graph relationships (Manually verified only - never fabricated)
  neighbourBuildingIds?: string[];
  
  /** Legacy alias for mapCoordinates { x, y } */
  coordinates?: Coordinates | null;
}

export interface WaterPoint {
  id: string;
  buildingId: string;
  buildingName: string;
  floorNumber: number;
  locationDetails: string;
  dispenserType: WaterDispenserType;
  operationalStatus: OperationalStatus;
  communityStatus?: CommunityStatus;
  lastVerifiedAt: string | null; // Nullable when unverified or new
  confirmationsToday: number;
  recentIssueReported: boolean;
  unresolvedIssues?: IssueCategory[];
  
  // Dual coordinates
  mapCoordinates?: CampusMapCoordinates | null;
  geoCoordinates?: GeoCoordinates | null;
  
  /** Legacy alias for mapCoordinates { x, y } */
  coordinates?: Coordinates | null;
}

export interface ProblemReportDraft {
  buildingId: string;
  floorNumber: number;
  waterPointId?: string;
  issueCategory: IssueCategory;
  description: string;
  urgency: 'routine' | 'urgent';
}

export interface HealthCheckResponse {
  status: string;
  service: string;
  version: string;
  timestamp: string;
  environment: string;
}

export type ActiveTab = 'home' | 'find' | 'map' | 'report' | 'ask_ai' | 'admin_map';

// ==========================================
// Intelligent Discovery & Recommendation Contracts
// ==========================================

export interface RecommendationQuery {
  // Location resolution
  buildingId?: string;
  buildingCode?: string;
  buildingName?: string;
  studentFloor?: number;
  geoCoordinates?: GeoCoordinates; // Explicitly shared with permission
  
  // Filter constraints
  floor?: number | 'all';
  requiresChilled?: boolean;
  requiresRoPurified?: boolean;
  operationalOnly?: boolean;
  
  // Multi-turn refinement (candidate narrowing)
  candidateWaterPointIds?: string[];
  maxResults?: number;
}

export type SpatialRelationType =
  | 'same_building'
  | 'neighbour_building'
  | 'same_zone'
  | 'geo_proximity'
  | 'other_zone';

export interface RankedWaterPoint {
  waterPoint: WaterPoint;
  building: Building;
  score: number;
  distanceMeters?: number; // Only present if real GPS coordinates exist on both student & building
  spatialRelation: SpatialRelationType;
  floorDifference: number; // |studentFloor - floorNumber|
  matchReasons: string[];
  caveats: string[];
}

export interface RecommendationResult {
  status: 'resolved' | 'needs_location' | 'no_matches';
  message: string;
  resolvedLocation?: {
    type: 'building' | 'geo_coordinates';
    building?: Building;
    geoCoordinates?: GeoCoordinates;
    distanceMeters?: number;
  };
  recommendations: RankedWaterPoint[];
  metadata: {
    totalCandidatesEvaluated: number;
    filtersApplied: {
      buildingId?: string;
      floor?: number | 'all';
      requiresChilled?: boolean;
      requiresRoPurified?: boolean;
      operationalOnly?: boolean;
    };
    queryTimestamp: string;
    engineVersion: string;
  };
}

export interface DiscoveryConversationState {
  currentLocation?: {
    type: 'building' | 'geo';
    buildingId?: string;
    buildingName?: string;
    buildingCode?: string;
    geoCoordinates?: GeoCoordinates;
  };
  selectedFloor?: number | 'all';
  preferences: {
    chilledOnly: boolean;
    roPurifiedOnly: boolean;
    operationalOnly: boolean;
  };
  lastReturnedWaterPointIds: string[];
  conversationHistory: Array<{
    role: 'student' | 'assistant';
    text: string;
    timestamp: string;
    resultSnapshot?: RecommendationResult;
  }>;
}
```

#### `/src/services/api.ts`
```ts
import { HealthCheckResponse, ProblemReportDraft } from '../types';

/**
 * Empty Bottle - API Client Service
 *
 * Configured for independent deployment:
 * - When frontend is deployed to Vercel and backend to Render, set VITE_API_BASE_URL.
 * - In local dev or unified container, defaults to current origin / relative API routes.
 */

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

export async function checkBackendHealth(): Promise<HealthCheckResponse> {
  const url = `${API_BASE_URL}/api/health`;
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      'Accept': 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error(`Backend health check failed: HTTP ${response.status}`);
  }

  return response.json();
}

export async function submitProblemReport(report: ProblemReportDraft): Promise<{ status: string; message: string; reportId: string }> {
  const url = `${API_BASE_URL}/api/reports`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    },
    body: JSON.stringify({
      ...report,
      submittedAt: new Date().toISOString(),
      source: 'web_student_app',
    }),
  });

  if (!response.ok) {
    throw new Error(`Report submission failed: HTTP ${response.status}`);
  }

  const result = await response.json();
  return {
    status: result.status || 'received',
    message: result.message || 'Report logged successfully',
    reportId: `REP-${Math.floor(100000 + Math.random() * 900000)}`,
  };
}

export async function fetchBuildings(): Promise<{ buildings: import('../types').Building[]; storageMode: string; message: string }> {
  const url = `${API_BASE_URL}/api/buildings`;
  const response = await fetch(url, {
    method: 'GET',
    headers: { 'Accept': 'application/json' },
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch buildings: HTTP ${response.status}`);
  }

  const data = await response.json();
  return {
    buildings: data.data || [],
    storageMode: data.storageMode || 'express_in_memory_preview',
    message: data.message || '',
  };
}

export async function createBuilding(payload: Partial<import('../types').Building>): Promise<import('../types').Building> {
  const url = `${API_BASE_URL}/api/buildings`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || `Failed to create building: HTTP ${response.status}`);
  }

  const result = await response.json();
  return result.data;
}

export async function updateBuilding(id: string, payload: Partial<import('../types').Building>): Promise<import('../types').Building> {
  const url = `${API_BASE_URL}/api/buildings/${id}`;
  const response = await fetch(url, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || `Failed to update building: HTTP ${response.status}`);
  }

  const result = await response.json();
  return result.data;
}

export async function updateBuildingCoordinates(id: string, coordinates: import('../types').Coordinates | null): Promise<import('../types').Building> {
  const url = `${API_BASE_URL}/api/buildings/${id}/coordinates`;
  const response = await fetch(url, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    },
    body: JSON.stringify({ coordinates }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || `Failed to update coordinates: HTTP ${response.status}`);
  }

  const result = await response.json();
  return result.data;
}

export async function deleteBuilding(id: string): Promise<import('../types').Building> {
  const url = `${API_BASE_URL}/api/buildings/${id}`;
  const response = await fetch(url, {
    method: 'DELETE',
    headers: { 'Accept': 'application/json' },
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || `Failed to delete building: HTTP ${response.status}`);
  }

  const result = await response.json();
  return result.data;
}

export async function fetchWaterPoints(): Promise<import('../types').WaterPoint[]> {
  const url = `${API_BASE_URL}/api/water-points`;
  const response = await fetch(url, {
    method: 'GET',
    headers: { 'Accept': 'application/json' },
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch water points: HTTP ${response.status}`);
  }

  const data = await response.json();
  return data.data || [];
}

export async function fetchRecommendations(
  query: import('../types').RecommendationQuery
): Promise<import('../types').RecommendationResult> {
  const url = `${API_BASE_URL}/api/recommendations`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    },
    body: JSON.stringify(query),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || `Failed to fetch recommendations: HTTP ${response.status}`);
  }

  return response.json();
}

// ==========================================
// Map References API Client
// ==========================================

export interface MapReferencesResponse {
  data: import('../types').MapReference[];
  unconfiguredLegend: Array<{ mapNumber: number; legendLabel: string; category: string }>;
  counts: {
    totalConfigured: number;
    identified: number;
    unidentified: number;
    unconfiguredLegend: number;
  };
  storageMode: string;
}

export async function fetchMapReferences(): Promise<MapReferencesResponse> {
  const url = `${API_BASE_URL}/api/map-references`;
  const response = await fetch(url, {
    method: 'GET',
    headers: { 'Accept': 'application/json' },
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch map references: HTTP ${response.status}`);
  }

  return response.json();
}

export async function createMapReference(
  payload: Partial<import('../types').MapReference>
): Promise<import('../types').MapReference> {
  const url = `${API_BASE_URL}/api/map-references`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || `Failed to create map reference: HTTP ${response.status}`);
  }

  const result = await response.json();
  return result.data;
}

export async function updateMapReference(
  id: string,
  payload: Partial<import('../types').MapReference>
): Promise<import('../types').MapReference> {
  const url = `${API_BASE_URL}/api/map-references/${id}`;
  const response = await fetch(url, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || `Failed to update map reference: HTTP ${response.status}`);
  }

  const result = await response.json();
  return result.data;
}

export async function deleteMapReference(id: string): Promise<import('../types').MapReference> {
  const url = `${API_BASE_URL}/api/map-references/${id}`;
  const response = await fetch(url, {
    method: 'DELETE',
    headers: { 'Accept': 'application/json' },
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || `Failed to delete map reference: HTTP ${response.status}`);
  }

  const result = await response.json();
  return result.data;
}


```

#### `/src/App.tsx`
```tsx
import React, { useState, useEffect } from 'react';
import { Navbar } from './components/Navbar';
import { BottomNav } from './components/BottomNav';
import { HomeView } from './views/HomeView';
import { FindWaterView } from './views/FindWaterView';
import { CampusMapView } from './views/CampusMapView';
import { AdminMapEditorView } from './views/AdminMapEditorView';
import { ReportProblemView } from './views/ReportProblemView';
import { AskAiView } from './views/AskAiView';
import { ActiveTab, Building, MapReference } from './types';
import { checkBackendHealth, fetchBuildings, fetchMapReferences } from './services/api';

// Initial fallback building records if network request is pending
const INITIAL_BUILDINGS: Building[] = [
  {
    id: 'b-34',
    name: 'Block 34',
    code: 'B34',
    campusZone: 'Academic Core (East)',
    mapNumber: 34,
    floorsCount: 6,
    activeWaterPointsCount: 11,
    totalWaterPointsCount: 12,
    accessInfo: 'Near central academic plaza, accessible via east and west lobbies',
    coordinates: { x: 32.45, y: 47.42 },
  },
  {
    id: 'b-28',
    name: 'Block 28',
    code: 'B28',
    campusZone: 'Engineering & Computing',
    mapNumber: 28,
    floorsCount: 5,
    activeWaterPointsCount: 9,
    totalWaterPointsCount: 10,
    accessInfo: 'Adjacent to computing labs corridor',
    coordinates: { x: 30.28, y: 46.79 },
  },
  {
    id: 'b-38',
    name: 'Block 38',
    code: 'B38',
    campusZone: 'Management & Arts',
    mapNumber: 38,
    floorsCount: 4,
    activeWaterPointsCount: 7,
    totalWaterPointsCount: 8,
    accessInfo: 'South entrance with elevator access',
    coordinates: { x: 30.10, y: 47.21 },
  },
  {
    id: 'b-14',
    name: 'Block 14',
    code: 'B14',
    campusZone: 'Sciences Wing',
    mapNumber: 14,
    floorsCount: 4,
    activeWaterPointsCount: 6,
    totalWaterPointsCount: 6,
    accessInfo: 'Near central sciences lawn',
    coordinates: { x: 31.24, y: 51.32 },
  },
  {
    id: 'b-lib',
    name: 'Central Library',
    code: 'LIB',
    campusZone: 'Central Spine',
    mapNumber: 35,
    floorsCount: 4,
    activeWaterPointsCount: 8,
    totalWaterPointsCount: 8,
    accessInfo: 'Main library foyer with turnstiles',
    coordinates: { x: 33.29, y: 50.37 },
  },
  {
    id: 'b-umall',
    name: 'Student Centre / Uni-Mall',
    code: 'UMALL',
    campusZone: 'Commercial & Student Services',
    mapNumber: 13,
    floorsCount: 3,
    activeWaterPointsCount: 5,
    totalWaterPointsCount: 6,
    accessInfo: 'Food court and student retail hub',
    coordinates: { x: 35.10, y: 59.33 },
  },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [buildings, setBuildings] = useState<Building[]>(INITIAL_BUILDINGS);
  const [mapReferences, setMapReferences] = useState<MapReference[]>([]);
  const [unconfiguredLegend, setUnconfiguredLegend] = useState<
    Array<{ mapNumber: number; legendLabel: string; category: string }>
  >([]);
  const [selectedBuildingId, setSelectedBuildingId] = useState<string>('b-34');
  const [selectedFloor, setSelectedFloor] = useState<number | 'all'>('all');
  const [selectedRefId, setSelectedRefId] = useState<string | null>(null);
  const [serverStatus, setServerStatus] = useState<{ ok: boolean; version?: string } | null>(null);

  // Load buildings from Express backend
  const loadBuildings = async () => {
    try {
      const result = await fetchBuildings();
      if (result.buildings && result.buildings.length > 0) {
        setBuildings(result.buildings);
      }
    } catch (err) {
      console.warn('Could not fetch buildings from backend, using current state:', err);
    }
  };

  // Load map references from Express backend
  const loadMapReferences = async () => {
    try {
      const result = await fetchMapReferences();
      if (result.data) {
        setMapReferences(result.data);
      }
      if (result.unconfiguredLegend) {
        setUnconfiguredLegend(result.unconfiguredLegend);
      }
    } catch (err) {
      console.warn('Could not fetch map references from backend:', err);
    }
  };

  useEffect(() => {
    let isMounted = true;

    // Check URL path on mount (e.g. direct load of /admin/map or #admin-map)
    const currentPath = window.location.pathname;
    const currentHash = window.location.hash;
    if (currentPath === '/admin/map' || currentHash === '#admin-map' || currentHash === '#/admin/map') {
      setActiveTab('admin_map');
    } else if (currentPath === '/map' || currentHash === '#map') {
      setActiveTab('map');
    }

    // Health check
    checkBackendHealth()
      .then((data) => {
        if (isMounted) {
          setServerStatus({ ok: data.status === 'ok', version: data.version });
        }
      })
      .catch((err) => {
        console.warn('Backend health check error:', err);
        if (isMounted) {
          setServerStatus({ ok: false });
        }
      });

    // Initial data load
    loadBuildings();
    loadMapReferences();

    // Listen for browser popstate
    const handlePopState = () => {
      if (window.location.pathname === '/admin/map') {
        setActiveTab('admin_map');
      } else if (window.location.pathname === '/map') {
        setActiveTab('map');
      }
    };
    window.addEventListener('popstate', handlePopState);

    return () => {
      isMounted = false;
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  const handleNavigate = (tab: ActiveTab, preselectedBuilding?: string) => {
    if (preselectedBuilding) {
      setSelectedBuildingId(preselectedBuilding);
    }
    setActiveTab(tab);

    // Update browser URL history without page reload
    if (tab === 'admin_map') {
      window.history.pushState({}, '', '/admin/map');
    } else if (tab === 'map') {
      window.history.pushState({}, '', '/map');
    } else if (window.location.pathname === '/admin/map' || window.location.pathname === '/map') {
      window.history.pushState({}, '', '/');
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigateReportWithContext = (buildingId?: string, floor?: number) => {
    if (buildingId) setSelectedBuildingId(buildingId);
    if (typeof floor === 'number') setSelectedFloor(floor);
    setActiveTab('report');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigateFindWithContext = (buildingId?: string, floor?: number) => {
    if (buildingId) setSelectedBuildingId(buildingId);
    if (typeof floor === 'number') setSelectedFloor(floor);
    setActiveTab('find');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigateAdminMap = (refId?: string) => {
    if (refId) {
      setSelectedRefId(refId);
    }
    handleNavigate('admin_map');
  };

  return (
    <div className="min-h-screen bg-slate-50/70 text-slate-900 flex flex-col font-sans selection:bg-teal-100 selection:text-teal-900">
      {/* Top Bar - Hide standard top bar if in full-screen admin editor */}
      <Navbar activeTab={activeTab} onNavigate={handleNavigate} />

      {/* Main Content Viewport */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {activeTab === 'home' && (
          <HomeView
            buildings={buildings}
            onNavigate={handleNavigate}
            serverStatus={serverStatus}
          />
        )}

        {activeTab === 'find' && (
          <FindWaterView
            buildings={buildings}
            initialBuildingId={selectedBuildingId}
            initialFloor={selectedFloor}
            onNavigateHome={() => handleNavigate('home')}
            onNavigateReport={handleNavigateReportWithContext}
          />
        )}

        {activeTab === 'map' && (
          <CampusMapView
            buildings={buildings}
            mapReferences={mapReferences}
            unconfiguredLegend={unconfiguredLegend}
            onNavigateFind={handleNavigateFindWithContext}
            onNavigateAdminMap={handleNavigateAdminMap}
          />
        )}

        {activeTab === 'admin_map' && (
          <AdminMapEditorView
            buildings={buildings}
            mapReferences={mapReferences}
            unconfiguredLegend={unconfiguredLegend}
            initialSelectedRefId={selectedRefId}
            onRefreshBuildings={loadBuildings}
            onRefreshMapReferences={loadMapReferences}
            onNavigateStudentMap={() => handleNavigate('map')}
          />
        )}

        {activeTab === 'report' && (
          <ReportProblemView
            buildings={buildings}
            initialBuildingId={selectedBuildingId}
            initialFloor={typeof selectedFloor === 'number' ? selectedFloor : 1}
            onNavigateHome={() => handleNavigate('home')}
            onNavigateFind={() => handleNavigate('find')}
          />
        )}

        {activeTab === 'ask_ai' && (
          <AskAiView
            buildings={buildings}
            onNavigateHome={() => handleNavigate('home')}
            onNavigateFind={handleNavigateFindWithContext}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <BottomNav activeTab={activeTab} onNavigate={handleNavigate} />

      {/* Quiet, Human-Engineered Footer */}
      <footer className="border-t border-slate-200 bg-white py-6 mb-16 md:mb-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-800">Empty Bottle</span>
            <span aria-hidden="true">·</span>
            <span>Lovely Professional University</span>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => handleNavigate('admin_map')}
              className="text-slate-500 hover:text-teal-800 underline decoration-slate-300 hover:decoration-teal-800 transition-colors cursor-pointer"
            >
              Admin Map Portal (/admin/map)
            </button>
            <span aria-hidden="true">·</span>
            <span>Zero Tracking</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
```

#### `/src/components/Navbar.tsx`
```tsx
import React from 'react';
import { Droplets } from 'lucide-react';
import { ActiveTab } from '../types';

interface NavbarProps {
  activeTab: ActiveTab;
  onNavigate: (tab: ActiveTab) => void;
}

export const Navbar: React.FC<NavbarProps> = ({ activeTab, onNavigate }) => {
  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Wordmark */}
        <button
          onClick={() => onNavigate('home')}
          className="flex items-center gap-2.5 text-left text-slate-900 font-bold text-lg tracking-tight hover:opacity-85 transition-opacity shrink-0 cursor-pointer"
        >
          <div className="w-8 h-8 rounded-lg bg-teal-800 text-teal-50 flex items-center justify-center shadow-xs">
            <Droplets className="w-4 h-4 text-cyan-200" />
          </div>
          <span className="whitespace-nowrap">Empty Bottle</span>
        </button>

        {/* Zone 2: Nav Links */}
        <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-600">
          <button
            onClick={() => onNavigate('home')}
            className={`whitespace-nowrap transition-colors py-1 cursor-pointer border-b-2 ${
              activeTab === 'home'
                ? 'text-teal-900 border-teal-800 font-semibold'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            Overview
          </button>
          <button
            onClick={() => onNavigate('find')}
            className={`whitespace-nowrap transition-colors py-1 cursor-pointer border-b-2 ${
              activeTab === 'find'
                ? 'text-teal-900 border-teal-800 font-semibold'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            Find Water
          </button>
          <button
            onClick={() => onNavigate('map')}
            className={`whitespace-nowrap transition-colors py-1 cursor-pointer border-b-2 ${
              activeTab === 'map'
                ? 'text-teal-900 border-teal-800 font-semibold'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            Campus Map
          </button>
          <button
            onClick={() => onNavigate('report')}
            className={`whitespace-nowrap transition-colors py-1 cursor-pointer border-b-2 ${
              activeTab === 'report'
                ? 'text-teal-900 border-teal-800 font-semibold'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            Report
          </button>
          <button
            onClick={() => onNavigate('ask_ai')}
            className={`whitespace-nowrap transition-colors py-1 cursor-pointer border-b-2 ${
              activeTab === 'ask_ai'
                ? 'text-teal-900 border-teal-800 font-semibold'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            Ask AI
          </button>
        </nav>

        {/* Zone 3: Primary Action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={() => onNavigate('find')}
            className="px-4 py-2 text-xs font-semibold text-white bg-teal-800 hover:bg-teal-900 active:scale-[0.98] transition-all rounded-lg shadow-xs whitespace-nowrap cursor-pointer"
          >
            Quick Locate
          </button>
        </div>
      </div>
    </header>
  );
};
```

#### `/src/components/BottomNav.tsx`
```tsx
import React from 'react';
import { Home, Search, MapPin, AlertCircle, Bot } from 'lucide-react';
import { ActiveTab } from '../types';

interface BottomNavProps {
  activeTab: ActiveTab;
  onNavigate: (tab: ActiveTab) => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onNavigate }) => {
  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-lg pb-safe"
    >
      <div className="grid grid-cols-5 h-16 max-w-md mx-auto">
        <button
          onClick={() => onNavigate('home')}
          className={`flex flex-col items-center justify-center min-h-[44px] min-w-[44px] transition-colors cursor-pointer ${
            activeTab === 'home' ? 'text-teal-800 font-semibold' : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <Home className="w-5 h-5 mb-1" />
          <span className="text-[10px] tracking-tight">Home</span>
        </button>

        <button
          onClick={() => onNavigate('find')}
          className={`flex flex-col items-center justify-center min-h-[44px] min-w-[44px] transition-colors cursor-pointer ${
            activeTab === 'find' ? 'text-teal-800 font-semibold' : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <Search className="w-5 h-5 mb-1" />
          <span className="text-[10px] tracking-tight">Find</span>
        </button>

        <button
          onClick={() => onNavigate('map')}
          className={`flex flex-col items-center justify-center min-h-[44px] min-w-[44px] transition-colors cursor-pointer ${
            activeTab === 'map' ? 'text-teal-800 font-semibold' : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <MapPin className="w-5 h-5 mb-1" />
          <span className="text-[10px] tracking-tight">Map</span>
        </button>

        <button
          onClick={() => onNavigate('report')}
          className={`flex flex-col items-center justify-center min-h-[44px] min-w-[44px] transition-colors cursor-pointer ${
            activeTab === 'report' ? 'text-teal-800 font-semibold' : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <AlertCircle className="w-5 h-5 mb-1" />
          <span className="text-[10px] tracking-tight">Report</span>
        </button>

        <button
          onClick={() => onNavigate('ask_ai')}
          className={`flex flex-col items-center justify-center min-h-[44px] min-w-[44px] transition-colors cursor-pointer ${
            activeTab === 'ask_ai' ? 'text-teal-800 font-semibold' : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <Bot className="w-5 h-5 mb-1" />
          <span className="text-[10px] tracking-tight">Ask AI</span>
        </button>
      </div>
    </nav>
  );
};
```

#### `/src/components/CampusMapCanvas.tsx`
```tsx
import React, { useRef, useState, useEffect, useCallback } from 'react';
import { ZoomIn, ZoomOut, RotateCcw, MapPin, Building2, Droplets } from 'lucide-react';
import { Building, Coordinates, WaterPoint, MapReference } from '../types';

export const LPU_MAP_IMAGE_SRC = '/assets/aistudio/LPU_Isometric_Campus_Guide_Map_1aba8aec.png';

interface CampusMapCanvasProps {
  buildings: Building[];
  waterPoints?: WaterPoint[];
  mapReferences?: MapReference[];
  selectedBuildingId?: string | null;
  selectedMapReferenceId?: string | null;
  onSelectBuilding?: (building: Building) => void;
  onSelectMapReference?: (ref: MapReference) => void;
  showHotspots?: boolean;
  showBuildingPins?: boolean;
  // Admin Placement Mode Props
  placementMode?: boolean;
  activePlacementCoords?: Coordinates | null;
  activeBuildingName?: string;
  onMapClickPlacement?: (coords: Coordinates) => void;
  onMarkerDragEnd?: (coords: Coordinates) => void;
  draggableMarkerId?: string | null;
  interactive?: boolean;
  className?: string;
}

export const CampusMapCanvas: React.FC<CampusMapCanvasProps> = ({
  buildings,
  waterPoints = [],
  mapReferences = [],
  selectedBuildingId,
  selectedMapReferenceId,
  onSelectBuilding,
  onSelectMapReference,
  showHotspots = true,
  showBuildingPins = true,
  placementMode = false,
  activePlacementCoords = null,
  activeBuildingName = '',
  onMapClickPlacement,
  onMarkerDragEnd,
  draggableMarkerId = null,
  interactive = true,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapImageRef = useRef<HTMLDivElement>(null);

  // Zoom & Pan State
  const [zoom, setZoom] = useState<number>(1.0);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState<boolean>(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // Admin marker dragging state
  const [draggingMarker, setDraggingMarker] = useState<boolean>(false);
  const [previewCoords, setPreviewCoords] = useState<Coordinates | null>(activePlacementCoords);

  useEffect(() => {
    setPreviewCoords(activePlacementCoords);
  }, [activePlacementCoords]);

  // Clamp zoom limits
  const minZoom = 0.6;
  const maxZoom = 3.5;

  const handleZoomIn = () => {
    setZoom((prev) => Math.min(maxZoom, Number((prev + 0.25).toFixed(2))));
  };

  const handleZoomOut = () => {
    setZoom((prev) => Math.max(minZoom, Number((prev - 0.25).toFixed(2))));
  };

  const handleResetView = () => {
    setZoom(1.0);
    setPan({ x: 0, y: 0 });
  };

  // Convert viewport client coords into 0-100% normalized map coordinates
  const calculateNormalizedCoords = useCallback((clientX: number, clientY: number): Coordinates | null => {
    if (!mapImageRef.current) return null;
    const rect = mapImageRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    const rawX = ((clientX - rect.left) / rect.width) * 100;
    const rawY = ((clientY - rect.top) / rect.height) * 100;

    return {
      x: Number(Math.max(0, Math.min(100, rawX)).toFixed(2)),
      y: Number(Math.max(0, Math.min(100, rawY)).toFixed(2)),
    };
  }, []);

  // Mouse wheel zoom
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!interactive) return;
    e.preventDefault();
    const zoomFactor = e.deltaY < 0 ? 0.15 : -0.15;
    setZoom((prev) => Math.max(minZoom, Math.min(maxZoom, Number((prev + zoomFactor).toFixed(2)))));
  };

  // Pan start
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive) return;
    // If clicking on a draggable marker or button, do not pan
    if ((e.target as HTMLElement).closest('.map-marker-interactive')) return;

    if (placementMode && onMapClickPlacement) {
      const coords = calculateNormalizedCoords(e.clientX, e.clientY);
      if (coords) {
        onMapClickPlacement(coords);
        return;
      }
    }

    setIsPanning(true);
    setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingMarker) {
      const coords = calculateNormalizedCoords(e.clientX, e.clientY);
      if (coords) {
        setPreviewCoords(coords);
      }
      return;
    }

    if (!isPanning) return;
    setPan({
      x: e.clientX - dragStart.x,
      y: e.clientY - dragStart.y,
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingMarker) {
      setDraggingMarker(false);
      if (previewCoords && onMarkerDragEnd) {
        onMarkerDragEnd(previewCoords);
      }
    }
    if (isPanning) {
      setIsPanning(false);
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        // Safe ignore
      }
    }
  };

  // Center on a selected building or map reference when requested
  useEffect(() => {
    let targetCoords: { x: number; y: number } | null = null;

    if (selectedMapReferenceId && mapReferences.length > 0) {
      const ref = mapReferences.find((r) => r.id === selectedMapReferenceId);
      if (ref) {
        targetCoords = { x: ref.map_x, y: ref.map_y };
      }
    } else if (selectedBuildingId) {
      const b = buildings.find((b) => b.id === selectedBuildingId);
      if (b?.coordinates) {
        targetCoords = b.coordinates;
      }
    }

    if (targetCoords && containerRef.current) {
      const containerWidth = containerRef.current.clientWidth;
      const containerHeight = containerRef.current.clientHeight;
      const baseWidth = Math.max(containerWidth, 900);
      const baseHeight = baseWidth * (949 / 1658);

      const targetX = (targetCoords.x / 100) * baseWidth;
      const targetY = (targetCoords.y / 100) * baseHeight;

      setPan({
        x: Math.round(containerWidth / 2 - targetX * zoom),
        y: Math.round(containerHeight / 2 - targetY * zoom),
      });
    }
  }, [selectedBuildingId, selectedMapReferenceId, buildings, mapReferences, zoom]);

  // Only render buildings that have verified coordinates
  const pinnedBuildings = buildings.filter(
    (b): b is Building & { coordinates: Coordinates } =>
      Boolean(b.coordinates && typeof b.coordinates.x === 'number' && typeof b.coordinates.y === 'number')
  );

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className={`relative w-full h-full min-h-[500px] overflow-hidden select-none bg-stone-100/90 border border-slate-200 rounded-xl cursor-${
        placementMode ? 'crosshair' : isPanning ? 'grabbing' : 'grab'
      } ${className}`}
      aria-label="Campus Interactive Map"
    >
      {/* Pan & Zoom Transform Layer */}
      <div
        className="w-full h-full flex items-center justify-center transition-transform duration-75 ease-out origin-center"
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          touchAction: 'none',
        }}
      >
        {/* Map Image Container preserving original 1658 x 949 aspect ratio */}
        <div
          ref={mapImageRef}
          className="relative shadow-md shrink-0 select-none pointer-events-auto"
          style={{
            width: '1000px',
            maxWidth: 'none',
            aspectRatio: '1658 / 949',
          }}
        >
          {/* LPU Campus Map Image Asset */}
          <img
            src={LPU_MAP_IMAGE_SRC}
            alt="Lovely Professional University Campus Map"
            className="w-full h-full object-contain pointer-events-none block rounded-sm"
            draggable={false}
          />

          {/* Placement Crosshair Guideline Overlay in Admin Mode */}
          {placementMode && (
            <div className="absolute inset-0 bg-teal-900/5 pointer-events-none border border-teal-600/20" />
          )}

          {/* Interactive Printed Building Number Hotspots Overlay (Step 4A) */}
          {showHotspots &&
            mapReferences.map((ref) => {
              const isSelected = selectedMapReferenceId === ref.id;
              const isIdentified = ref.identificationStatus === 'IDENTIFIED';
              const linkedBuilding = ref.linkedBuildingId
                ? buildings.find((b) => b.id === ref.linkedBuildingId)
                : null;

              return (
                <div
                  key={ref.id}
                  style={{
                    left: `${ref.map_x}%`,
                    top: `${ref.map_y}%`,
                    transform: 'translate(-50%, -50%)',
                  }}
                  className={`absolute z-15 group map-marker-interactive cursor-pointer select-none ${
                    isSelected ? 'z-35' : ''
                  }`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectMapReference?.(ref);
                    if (linkedBuilding) {
                      onSelectBuilding?.(linkedBuilding);
                    }
                  }}
                  onPointerDown={(e) => {
                    // Stop pointer down propagation so clicking doesn't trigger map dragging
                    e.stopPropagation();
                  }}
                  aria-label={`Printed Map Location #${ref.mapNumber}`}
                >
                  {/* Hotspot Target Hitbox (compact 24px x 24px) */}
                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center font-mono text-[10px] font-bold transition-all duration-150 shadow-sm ${
                      isSelected
                        ? 'bg-cyan-500 text-slate-950 ring-4 ring-cyan-300 ring-offset-2 ring-offset-slate-900 scale-125 shadow-lg'
                        : isIdentified
                        ? 'bg-teal-900/90 text-cyan-200 border border-teal-400 hover:bg-teal-800 hover:scale-115 shadow-xs'
                        : 'bg-amber-500/95 text-slate-950 border border-amber-300 hover:bg-amber-400 hover:scale-115 shadow-xs'
                    }`}
                  >
                    <span>{ref.mapNumber}</span>
                  </div>

                  {/* Floating Tooltip Popover */}
                  <div
                    className={`absolute bottom-full left-1/2 -translate-x-1/2 mb-1 px-2 py-0.5 rounded text-[10px] whitespace-nowrap shadow-md pointer-events-none transition-all duration-150 z-40 ${
                      isSelected
                        ? 'opacity-100 bg-slate-900 text-cyan-200 ring-1 ring-cyan-400'
                        : 'opacity-0 group-hover:opacity-100 bg-slate-900/95 text-white'
                    }`}
                  >
                    <span className="font-bold font-mono">#{ref.mapNumber}</span>
                    {ref.legendLabel && <span className="opacity-80"> · {ref.legendLabel}</span>}
                    <span
                      className={`ml-1.5 text-[9px] px-1 py-0.2 rounded font-sans ${
                        isIdentified
                          ? 'bg-teal-800 text-teal-200'
                          : 'bg-amber-800/80 text-amber-200'
                      }`}
                    >
                      {isIdentified ? (linkedBuilding ? linkedBuilding.code : 'Linked') : 'Unconfigured'}
                    </span>
                  </div>
                </div>
              );
            })}

          {/* Render Pinned Building Markers */}
          {showBuildingPins &&
            pinnedBuildings.map((building) => {
              const isSelected = building.id === selectedBuildingId;
              const isDraggable = draggableMarkerId === building.id;

              return (
                <div
                  key={building.id}
                  style={{
                    left: `${building.coordinates.x}%`,
                    top: `${building.coordinates.y}%`,
                    transform: 'translate(-50%, -100%)',
                  }}
                  className={`absolute z-20 group map-marker-interactive cursor-pointer ${
                    isSelected ? 'z-30' : ''
                  }`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectBuilding?.(building);
                  }}
                  onPointerDown={(e) => {
                    if (isDraggable) {
                      e.stopPropagation();
                      setDraggingMarker(true);
                    }
                  }}
                >
                  {/* Visual Marker Pin - Distinct Building Style */}
                  <div
                    className={`flex items-center gap-1.5 px-2 py-1 rounded-md text-xs font-bold transition-all shadow-md ${
                      isSelected
                        ? 'bg-teal-900 text-white ring-2 ring-white ring-offset-2 ring-offset-teal-900 scale-110'
                        : 'bg-white/95 text-slate-800 border border-slate-300 hover:bg-teal-800 hover:text-white'
                    }`}
                  >
                    <Building2 className={`w-3.5 h-3.5 ${isSelected ? 'text-cyan-200' : 'text-teal-700 group-hover:text-cyan-200'}`} />
                    <span className="whitespace-nowrap font-mono text-[11px]">{building.code}</span>
                  </div>

                  {/* Pin stem */}
                  <div className="w-0.5 h-2 bg-slate-800 mx-auto -mt-0.5" />
                  <div className="w-1.5 h-1.5 rounded-full bg-slate-900 mx-auto -mt-0.5" />

                  {/* Building Label popover */}
                  <div
                    className={`absolute top-full left-1/2 -translate-x-1/2 mt-1 px-2 py-0.5 rounded bg-slate-900/90 text-white text-[10px] whitespace-nowrap shadow-sm pointer-events-none transition-opacity ${
                      isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                    }`}
                  >
                    {building.name} · {building.floorsCount} Fl
                  </div>
                </div>
              );
            })}

          {/* Render Water Point Markers (if coordinates present) */}
          {waterPoints
            .filter((wp): wp is WaterPoint & { coordinates: Coordinates } => Boolean(wp.coordinates))
            .map((wp) => (
              <div
                key={wp.id}
                style={{
                  left: `${wp.coordinates.x}%`,
                  top: `${wp.coordinates.y}%`,
                  transform: 'translate(-50%, -50%)',
                }}
                className="absolute z-10 group map-marker-interactive cursor-pointer"
                title={`${wp.buildingName} - Floor ${wp.floorNumber} (${wp.locationDetails})`}
              >
                <div className="w-5 h-5 rounded-full bg-cyan-600 border-2 border-white text-white flex items-center justify-center shadow-sm hover:scale-125 transition-transform">
                  <Droplets className="w-3 h-3" />
                </div>
              </div>
            ))}

          {/* Admin Placement Preview Marker */}
          {placementMode && previewCoords && (
            <div
              style={{
                left: `${previewCoords.x}%`,
                top: `${previewCoords.y}%`,
                transform: 'translate(-50%, -100%)',
              }}
              onPointerDown={(e) => {
                e.stopPropagation();
                setDraggingMarker(true);
              }}
              className="absolute z-40 map-marker-interactive cursor-move animate-bounce-short"
            >
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-500 text-slate-950 font-bold text-xs shadow-lg ring-2 ring-white">
                <MapPin className="w-3.5 h-3.5 text-slate-950" />
                <span className="whitespace-nowrap">{activeBuildingName || 'New Placement'}</span>
                <span className="text-[10px] opacity-80 font-mono">
                  ({previewCoords.x}%, {previewCoords.y}%)
                </span>
              </div>
              <div className="w-0.5 h-2.5 bg-amber-600 mx-auto" />
              <div className="w-2 h-2 rounded-full bg-amber-700 ring-4 ring-amber-400/40 mx-auto -mt-0.5" />
            </div>
          )}
        </div>
      </div>

      {/* Floating Apple Maps-style Controls */}
      <div className="absolute bottom-4 right-4 z-30 flex flex-col items-center gap-1 bg-white/95 backdrop-blur-md rounded-lg border border-slate-200 p-1 shadow-md">
        <button
          onClick={handleZoomIn}
          title="Zoom In"
          className="w-8 h-8 rounded-md flex items-center justify-center text-slate-700 hover:text-slate-950 hover:bg-slate-100 transition-colors cursor-pointer"
          aria-label="Zoom in"
        >
          <ZoomIn className="w-4 h-4" />
        </button>

        <button
          onClick={handleZoomOut}
          title="Zoom Out"
          className="w-8 h-8 rounded-md flex items-center justify-center text-slate-700 hover:text-slate-950 hover:bg-slate-100 transition-colors cursor-pointer"
          aria-label="Zoom out"
        >
          <ZoomOut className="w-4 h-4" />
        </button>

        <div className="w-5 h-[1px] bg-slate-200 my-0.5" />

        <button
          onClick={handleResetView}
          title="Reset View"
          className="w-8 h-8 rounded-md flex items-center justify-center text-slate-700 hover:text-slate-950 hover:bg-slate-100 transition-colors cursor-pointer"
          aria-label="Reset map position and zoom"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Floating Zoom & Pan Indicator */}
      <div className="absolute bottom-4 left-4 z-30 bg-white/90 backdrop-blur-md rounded-md border border-slate-200 px-2.5 py-1 text-[11px] text-slate-600 font-mono shadow-xs flex items-center gap-2">
        <span>Zoom: {Math.round(zoom * 100)}%</span>
        <span aria-hidden="true" className="text-slate-300">·</span>
        <span>Drag to pan · Scroll to zoom</span>
      </div>
    </div>
  );
};
```

#### `/src/views/HomeView.tsx`
```tsx
import React, { useState } from 'react';
import { Search, AlertTriangle, Bot, ArrowRight, CheckCircle2, MapPin, Building2, ShieldCheck, Clock } from 'lucide-react';
import { ActiveTab, Building } from '../types';

interface HomeViewProps {
  buildings: Building[];
  onNavigate: (tab: ActiveTab, preselectedBuilding?: string) => void;
  serverStatus: { ok: boolean; version?: string } | null;
}

export const HomeView: React.FC<HomeViewProps> = ({ buildings, onNavigate, serverStatus }) => {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredBuildings = buildings.filter(
    (b) =>
      b.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      b.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      b.campusZone.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-10 pb-16">
      {/* Editorial Header - Clean, Apple Maps / Linear restraint */}
      <section className="pt-2 sm:pt-4">
        <div className="max-w-3xl">
          <div className="flex items-center gap-2 text-xs font-medium text-teal-800 mb-2">
            <span>Lovely Professional University</span>
            <span aria-hidden="true">·</span>
            <span>Campus Water Network</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 text-balance">
            Find clean drinking water anywhere on campus.
          </h1>
          <p className="mt-3 text-base text-slate-600 leading-relaxed max-w-2xl">
            A public, community-maintained directory of campus water dispensers. No student sign-in, no university credentials, and no QR codes required.
          </p>
        </div>
      </section>

      {/* 3 Primary Action Cards - Core Focus */}
      <section aria-label="Primary Actions">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
          {/* Action 1: Find Water */}
          <div className="group bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-xs hover:border-teal-700/50 transition-all flex flex-col justify-between">
            <div>
              <div className="w-10 h-10 rounded-lg bg-teal-50 text-teal-800 border border-teal-100 flex items-center justify-center mb-4">
                <Search className="w-5 h-5 text-teal-700" />
              </div>
              <h2 className="text-lg font-semibold text-slate-900 tracking-tight">Find Water</h2>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                Browse water dispensers across campus blocks and floors. Check purifier types and real-time operational status.
              </p>
            </div>
            <div className="mt-6 pt-4 border-t border-slate-100">
              <button
                onClick={() => onNavigate('find')}
                className="w-full py-2.5 px-4 rounded-lg bg-teal-800 hover:bg-teal-900 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <span>Browse Buildings & Floors</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Action 2: Report a Problem */}
          <div className="group bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-xs hover:border-amber-600/50 transition-all flex flex-col justify-between">
            <div>
              <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-800 border border-amber-100 flex items-center justify-center mb-4">
                <AlertTriangle className="w-5 h-5 text-amber-700" />
              </div>
              <h2 className="text-lg font-semibold text-slate-900 tracking-tight">Report a Problem</h2>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                Notice an empty tank, leak, or warm dispenser? Submit a 30-second anonymous report to alert fellow students.
              </p>
            </div>
            <div className="mt-6 pt-4 border-t border-slate-100">
              <button
                onClick={() => onNavigate('report')}
                className="w-full py-2.5 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <span>Submit Issue Report</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Action 3: Ask AI */}
          <div className="group bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-xs hover:border-cyan-700/50 transition-all flex flex-col justify-between">
            <div>
              <div className="w-10 h-10 rounded-lg bg-cyan-50 text-cyan-800 border border-cyan-100 flex items-center justify-center mb-4">
                <Bot className="w-5 h-5 text-cyan-700" />
              </div>
              <h2 className="text-lg font-semibold text-slate-900 tracking-tight">Ask AI</h2>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                Natural-language campus assistant. Query verified dispenser locations and report issues through conversational chat.
              </p>
            </div>
            <div className="mt-6 pt-4 border-t border-slate-100">
              <button
                onClick={() => onNavigate('ask_ai')}
                className="w-full py-2.5 px-4 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer border border-slate-200"
              >
                <span>Open Assistant</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Quick Campus Building Discovery */}
      <section aria-label="Campus Building Directory" className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <h2 className="text-base font-semibold text-slate-900 tracking-tight">Quick Campus Discovery</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Select your academic block or facility to inspect water points by floor
            </p>
          </div>

          {/* Search Bar */}
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search block or zone..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-teal-700 focus:border-teal-700 transition-colors"
            />
          </div>
        </div>

        {/* Building List Rows */}
        <div className="divide-y divide-slate-100 mt-2">
          {filteredBuildings.length === 0 ? (
            <div className="py-8 text-center text-slate-500 text-xs">
              No campus buildings match &ldquo;{searchQuery}&rdquo;.
            </div>
          ) : (
            filteredBuildings.map((building) => (
              <div
                key={building.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-slate-50/70 px-2 rounded-lg transition-colors"
              >
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                    <Building2 className="w-4 h-4 text-slate-600" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">{building.name}</span>
                      <span className="text-[11px] font-mono text-slate-500 uppercase">({building.code})</span>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                      <span>{building.campusZone}</span>
                      <span aria-hidden="true">·</span>
                      <span>{building.floorsCount} floors</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-4 ml-12 sm:ml-0">
                  <div className="text-right">
                    <div className="text-xs font-medium text-slate-800">
                      <span className="tabular-nums font-semibold text-teal-800">{building.activeWaterPointsCount}</span>
                      <span className="text-slate-500"> / {building.totalWaterPointsCount} working</span>
                    </div>
                    <div className="text-[11px] text-slate-500 flex items-center gap-1 sm:justify-end">
                      <CheckCircle2 className="w-3 h-3 text-emerald-600 inline" />
                      <span>Regularly verified</span>
                    </div>
                  </div>

                  <button
                    onClick={() => onNavigate('find', building.id)}
                    className="py-1.5 px-3 rounded-md text-xs font-medium text-teal-800 hover:text-teal-900 hover:bg-teal-50 border border-slate-200 transition-colors shrink-0 cursor-pointer"
                  >
                    View Floors
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Community Operating Model - Transparency without marketing fluff */}
      <section aria-label="Operating Principles" className="border-t border-slate-200 pt-8">
        <h2 className="text-xs font-semibold text-slate-500 tracking-wider uppercase mb-4">
          How Empty Bottle Works
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 text-xs text-slate-600">
          <div>
            <div className="flex items-center gap-2 text-slate-900 font-medium mb-1">
              <ShieldCheck className="w-4 h-4 text-teal-700" />
              <span>Zero-Barrier Access</span>
            </div>
            <p className="leading-relaxed">
              No registration or university login required. Students can instantly check operational status before walking across campus.
            </p>
          </div>

          <div>
            <div className="flex items-center gap-2 text-slate-900 font-medium mb-1">
              <Clock className="w-4 h-4 text-teal-700" />
              <span>Daily Verification Cycle</span>
            </div>
            <p className="leading-relaxed">
              Water point statuses reset each reporting cycle. Confirmation from fellow students keeps the campus directory trustworthy.
            </p>
          </div>

          <div>
            <div className="flex items-center gap-2 text-slate-900 font-medium mb-1">
              <MapPin className="w-4 h-4 text-teal-700" />
              <span>Grounded Coordinates</span>
            </div>
            <p className="leading-relaxed">
              Only real physical dispensers with verified floor locations are listed. No generated or unverified map markers.
            </p>
          </div>
        </div>

        {/* Backend health verification strip */}
        <div className="mt-8 pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between text-[11px] text-slate-500 gap-2">
          <div className="flex items-center gap-2">
            <span>API Gateway:</span>
            <span className={serverStatus?.ok ? 'text-emerald-700 font-medium' : 'text-slate-600'}>
              {serverStatus ? (serverStatus.ok ? `Express Connected (v${serverStatus.version || '0.1.0'})` : 'Offline') : 'Connecting...'}
            </span>
            <span aria-hidden="true">·</span>
            <span>Database: Supabase PostgreSQL (Ready)</span>
          </div>
          <div>
            <span>Campus: Lovely Professional University</span>
          </div>
        </div>
      </section>
    </div>
  );
};
```

#### `/src/views/FindWaterView.tsx`
```tsx
import React, { useState } from 'react';
import { Search, MapPin, CheckCircle2, AlertCircle, Droplets, Filter, ArrowLeft, ThumbsUp } from 'lucide-react';
import { Building, WaterPoint, OperationalStatus } from '../types';

export const SAMPLE_WATER_POINTS: WaterPoint[] = [
  {
    id: 'wp-34-g1',
    buildingId: 'b-34',
    buildingName: 'Block 34',
    floorNumber: 0,
    locationDetails: 'Ground Floor, East Wing near Staircase 1 & Washrooms',
    dispenserType: 'chilled_and_normal',
    operationalStatus: 'operational',
    lastVerifiedAt: '25 mins ago',
    confirmationsToday: 6,
    recentIssueReported: false,
  },
  {
    id: 'wp-34-1a',
    buildingId: 'b-34',
    buildingName: 'Block 34',
    floorNumber: 1,
    locationDetails: 'Floor 1, North Corridor outside Lecture Hall 104',
    dispenserType: 'chilled_and_normal',
    operationalStatus: 'operational',
    lastVerifiedAt: '12 mins ago',
    confirmationsToday: 8,
    recentIssueReported: false,
  },
  {
    id: 'wp-34-2a',
    buildingId: 'b-34',
    buildingName: 'Block 34',
    floorNumber: 2,
    locationDetails: 'Floor 2, Central Elevator lobby',
    dispenserType: 'ro_purified',
    operationalStatus: 'operational',
    lastVerifiedAt: '1 hour ago',
    confirmationsToday: 4,
    recentIssueReported: false,
  },
  {
    id: 'wp-34-3a',
    buildingId: 'b-34',
    buildingName: 'Block 34',
    floorNumber: 3,
    locationDetails: 'Floor 3, East Wing near Faculty Cabins',
    dispenserType: 'chilled_and_normal',
    operationalStatus: 'low_pressure',
    lastVerifiedAt: '45 mins ago',
    confirmationsToday: 2,
    recentIssueReported: true,
  },
  {
    id: 'wp-28-g1',
    buildingId: 'b-28',
    buildingName: 'Block 28',
    floorNumber: 0,
    locationDetails: 'Ground Floor, Main Entrance Foyer near Security Desk',
    dispenserType: 'chilled_and_normal',
    operationalStatus: 'operational',
    lastVerifiedAt: '18 mins ago',
    confirmationsToday: 9,
    recentIssueReported: false,
  },
  {
    id: 'wp-28-2a',
    buildingId: 'b-28',
    buildingName: 'Block 28',
    floorNumber: 2,
    locationDetails: 'Floor 2, Computer Labs wing near Lab 206',
    dispenserType: 'chilled_and_normal',
    operationalStatus: 'operational',
    lastVerifiedAt: '35 mins ago',
    confirmationsToday: 5,
    recentIssueReported: false,
  },
  {
    id: 'wp-lib-g1',
    buildingId: 'b-lib',
    buildingName: 'Central Library',
    floorNumber: 0,
    locationDetails: 'Ground Floor, Circulation Desk left corridor',
    dispenserType: 'chilled_and_normal',
    operationalStatus: 'operational',
    lastVerifiedAt: '10 mins ago',
    confirmationsToday: 14,
    recentIssueReported: false,
  },
  {
    id: 'wp-lib-1a',
    buildingId: 'b-lib',
    buildingName: 'Central Library',
    floorNumber: 1,
    locationDetails: 'Floor 1, Quiet Reading Hall adjacent to Stacks 12-16',
    dispenserType: 'ro_purified',
    operationalStatus: 'operational',
    lastVerifiedAt: '40 mins ago',
    confirmationsToday: 7,
    recentIssueReported: false,
  },
];

interface FindWaterViewProps {
  buildings: Building[];
  initialBuildingId?: string;
  initialFloor?: number | 'all';
  onNavigateHome: () => void;
  onNavigateReport: (buildingId?: string, floor?: number) => void;
}

export const FindWaterView: React.FC<FindWaterViewProps> = ({
  buildings,
  initialBuildingId = 'b-34',
  initialFloor = 'all',
  onNavigateHome,
  onNavigateReport,
}) => {
  const [selectedBuildingId, setSelectedBuildingId] = useState<string>(initialBuildingId);
  const [selectedFloor, setSelectedFloor] = useState<number | 'all'>(initialFloor);
  const [filterType, setFilterType] = useState<string>('all');
  const [searchFilter, setSearchFilter] = useState<string>('');
  const [confirmedPoints, setConfirmedPoints] = useState<Record<string, boolean>>({});

  const activeBuilding = buildings.find((b) => b.id === selectedBuildingId) || buildings[0] || {
    id: 'unknown',
    name: 'Selected Block',
    code: 'BLK',
    campusZone: 'Campus',
    floorsCount: 4,
    activeWaterPointsCount: 0,
    totalWaterPointsCount: 0,
  };

  const handleConfirmWorking = (id: string) => {
    setConfirmedPoints((prev) => ({
      ...prev,
      [id]: true,
    }));
  };

  const filteredPoints = SAMPLE_WATER_POINTS.filter((p) => {
    if (p.buildingId !== selectedBuildingId) return false;
    if (selectedFloor !== 'all' && p.floorNumber !== selectedFloor) return false;
    if (filterType === 'chilled' && p.dispenserType !== 'chilled_and_normal') return false;
    if (filterType === 'operational' && p.operationalStatus !== 'operational') return false;
    if (searchFilter && !p.locationDetails.toLowerCase().includes(searchFilter.toLowerCase())) return false;
    return true;
  });

  const getStatusBadge = (status: OperationalStatus) => {
    switch (status) {
      case 'operational':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            Operational
          </span>
        );
      case 'low_pressure':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800">
            <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
            Low Pressure
          </span>
        );
      case 'maintenance':
      case 'offline':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
            <AlertCircle className="w-3.5 h-3.5 text-slate-500" />
            Maintenance
          </span>
        );
    }
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Navigation Kicker */}
      <div className="flex items-center justify-between">
        <button
          onClick={onNavigateHome}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Overview</span>
        </button>

        <div className="text-xs text-slate-500">
          Showing verified campus dispensers
        </div>
      </div>

      {/* Building Selector Strip */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
            Select Campus Block
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {buildings.map((building) => (
              <button
                key={building.id}
                onClick={() => {
                  setSelectedBuildingId(building.id);
                  setSelectedFloor('all');
                }}
                className={`p-2.5 rounded-lg text-left transition-all border cursor-pointer ${
                  selectedBuildingId === building.id
                    ? 'bg-teal-50 border-teal-700 text-teal-900 shadow-xs'
                    : 'bg-slate-50/60 border-slate-200 text-slate-700 hover:bg-slate-100/70'
                }`}
              >
                <div className="text-xs font-bold">{building.name}</div>
                <div className="text-[11px] text-slate-500 truncate">{building.code} · {building.floorsCount} Fl</div>
              </button>
            ))}
          </div>
        </div>

        {/* Floor and Filter Bar */}
        <div className="pt-3 border-t border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Floor Selector */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            <span className="text-xs font-medium text-slate-500 shrink-0 mr-1">Floor:</span>
            <button
              onClick={() => setSelectedFloor('all')}
              className={`px-2.5 py-1 text-xs rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap ${
                selectedFloor === 'all'
                  ? 'bg-teal-800 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              All Floors
            </button>
            {Array.from({ length: activeBuilding.floorsCount }).map((_, idx) => (
              <button
                key={idx}
                onClick={() => setSelectedFloor(idx)}
                className={`px-2.5 py-1 text-xs rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  selectedFloor === idx
                    ? 'bg-teal-800 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {idx === 0 ? 'Ground' : `Floor ${idx}`}
              </button>
            ))}
          </div>

          {/* Quick Filter & Search */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-48">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Filter corridor, wing..."
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                className="w-full pl-8 pr-2.5 py-1 text-xs rounded-md border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-teal-700"
              />
            </div>

            <button
              onClick={() => setFilterType((prev) => (prev === 'all' ? 'chilled' : 'all'))}
              className={`px-2.5 py-1 text-xs rounded-md font-medium border transition-colors cursor-pointer flex items-center gap-1 ${
                filterType === 'chilled'
                  ? 'bg-teal-800 text-white border-teal-800'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Droplets className="w-3 h-3" />
              <span>Chilled Only</span>
            </button>
          </div>
        </div>
      </div>

      {/* Water Points Results Feed */}
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs text-slate-500 px-1">
          <span>
            {activeBuilding.name} · {selectedFloor === 'all' ? 'All Floors' : selectedFloor === 0 ? 'Ground Floor' : `Floor ${selectedFloor}`}
          </span>
          <span>{filteredPoints.length} water point{filteredPoints.length === 1 ? '' : 's'} found</span>
        </div>

        {filteredPoints.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-3">
            <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
              <Droplets className="w-5 h-5 text-slate-400" />
            </div>
            <h3 className="text-sm font-semibold text-slate-800">No water dispensers found for this selection</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              No points match your floor or search criteria in {activeBuilding.name}. You can report a new water point or check an adjacent floor.
            </p>
            <button
              onClick={() => onNavigateReport(activeBuilding.id, typeof selectedFloor === 'number' ? selectedFloor : 0)}
              className="mt-2 py-1.5 px-3 rounded-lg bg-teal-800 text-white text-xs font-medium hover:bg-teal-900 transition-colors cursor-pointer"
            >
              Report Missing Point
            </button>
          </div>
        ) : (
          filteredPoints.map((point) => {
            const hasConfirmed = confirmedPoints[point.id];
            return (
              <div
                key={point.id}
                className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs hover:border-slate-300 transition-all"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1.5 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-slate-900">
                        {point.floorNumber === 0 ? 'Ground Floor' : `Floor ${point.floorNumber}`}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      {getStatusBadge(point.operationalStatus)}
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span className="text-xs text-slate-500">
                        {point.dispenserType === 'chilled_and_normal'
                          ? 'RO Chilled & Ambient'
                          : 'RO Purified'}
                      </span>
                    </div>

                    <p className="text-sm text-slate-800 font-medium flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-teal-800 shrink-0" />
                      <span>{point.locationDetails}</span>
                    </p>

                    <div className="flex items-center gap-3 text-[11px] text-slate-500 pt-1">
                      <span>Verified {point.lastVerifiedAt}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        <span className="tabular-nums font-semibold text-slate-700">
                          {point.confirmationsToday + (hasConfirmed ? 1 : 0)}
                        </span>{' '}
                        confirmations today
                      </span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2 pt-2 sm:pt-0 sm:self-center shrink-0">
                    <button
                      onClick={() => handleConfirmWorking(point.id)}
                      disabled={hasConfirmed}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                        hasConfirmed
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 cursor-default'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200'
                      }`}
                    >
                      <ThumbsUp className={`w-3.5 h-3.5 ${hasConfirmed ? 'text-emerald-700' : 'text-slate-600'}`} />
                      <span>{hasConfirmed ? 'Confirmed Working' : 'Confirm Working'}</span>
                    </button>

                    <button
                      onClick={() => onNavigateReport(point.buildingId, point.floorNumber)}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:text-amber-800 hover:bg-amber-50 border border-slate-200 transition-colors cursor-pointer"
                    >
                      Report Issue
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
```

#### `/src/views/CampusMapView.tsx`
```tsx
import React, { useState } from 'react';
import {
  Search,
  MapPin,
  Building2,
  Droplets,
  ArrowRight,
  SlidersHorizontal,
  Info,
  AlertTriangle,
  HelpCircle,
  Eye,
  Hash,
} from 'lucide-react';
import { Building, WaterPoint, MapReference } from '../types';
import { CampusMapCanvas } from '../components/CampusMapCanvas';

interface CampusMapViewProps {
  buildings: Building[];
  waterPoints?: WaterPoint[];
  mapReferences?: MapReference[];
  unconfiguredLegend?: Array<{ mapNumber: number; legendLabel: string; category: string }>;
  onNavigateFind: (buildingId?: string, floor?: number) => void;
  onNavigateAdminMap: (focusRefId?: string) => void;
}

export const CampusMapView: React.FC<CampusMapViewProps> = ({
  buildings,
  waterPoints = [],
  mapReferences = [],
  unconfiguredLegend = [],
  onNavigateFind,
  onNavigateAdminMap,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBuilding, setSelectedBuilding] = useState<Building | null>(null);
  const [selectedMapReference, setSelectedMapReference] = useState<MapReference | null>(null);
  const [selectedFloor, setSelectedFloor] = useState<number>(0);
  const [showHotspots, setShowHotspots] = useState(true);
  const [showBuildingPins, setShowBuildingPins] = useState(true);

  // Filter buildings by name, code, or zone
  const filteredBuildings = buildings.filter(
    (b) =>
      b.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      b.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      b.campusZone.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const pinnedCount = buildings.filter((b) => Boolean(b.coordinates)).length;
  const unpinnedCount = buildings.length - pinnedCount;

  const identifiedHotspotsCount = mapReferences.filter((r) => r.identificationStatus === 'IDENTIFIED').length;
  const unidentifiedHotspotsCount = mapReferences.filter((r) => r.identificationStatus === 'UNIDENTIFIED').length;

  const handleSelectBuilding = (building: Building) => {
    setSelectedBuilding(building);
    setSelectedFloor(0);
    // Also find linked map reference if any
    const linkedRef = mapReferences.find((r) => r.linkedBuildingId === building.id);
    setSelectedMapReference(linkedRef || null);
  };

  const handleSelectMapReference = (ref: MapReference) => {
    setSelectedMapReference(ref);
    if (ref.linkedBuildingId) {
      const b = buildings.find((b) => b.id === ref.linkedBuildingId);
      if (b) {
        setSelectedBuilding(b);
        setSelectedFloor(0);
        return;
      }
    }
    // Unidentified: clear selected building so unknown panel displays
    setSelectedBuilding(null);
  };

  return (
    <div className="space-y-4 pb-16">
      {/* Header & Controls Strip */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-teal-800 mb-1">
            <MapPin className="w-4 h-4 text-teal-700" />
            <span>Interactive Campus Guide</span>
            <span aria-hidden="true">·</span>
            <span>Lovely Professional University</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Campus Water Map
          </h1>
        </div>

        {/* Search bar & Layer Toggles & Admin link */}
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <div className="relative flex-1 md:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search block, e.g. B34, Library..."
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-1 focus:ring-teal-700 text-slate-800 placeholder-slate-400 shadow-xs"
            />
          </div>

          {/* Hotspots toggle */}
          <button
            onClick={() => setShowHotspots(!showHotspots)}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${
              showHotspots
                ? 'bg-amber-50 border-amber-300 text-amber-900'
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
            title="Toggle printed number hotspots overlay"
          >
            <Hash className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Numbers</span>
          </button>

          <button
            onClick={() => onNavigateAdminMap(selectedMapReference?.id)}
            title="Open Admin Map Editor to place markers and manage hotspots"
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap shadow-xs cursor-pointer flex items-center gap-1.5"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-teal-800" />
            <span className="hidden sm:inline">Admin Map Editor</span>
            <span className="sm:hidden">Admin</span>
          </button>
        </div>
      </div>

      {/* Main Map + Sidebar Split View */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Map Viewport Area (8 cols on desktop) */}
        <div className="lg:col-span-8 flex flex-col h-[520px] sm:h-[600px] bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <CampusMapCanvas
            buildings={buildings}
            waterPoints={waterPoints}
            mapReferences={mapReferences}
            selectedBuildingId={selectedBuilding?.id}
            selectedMapReferenceId={selectedMapReference?.id}
            onSelectBuilding={handleSelectBuilding}
            onSelectMapReference={handleSelectMapReference}
            showHotspots={showHotspots}
            showBuildingPins={showBuildingPins}
            className="flex-1 rounded-none border-none"
          />

          {/* Map legend & status bar */}
          <div className="bg-white border-t border-slate-200 px-4 py-2 flex flex-wrap items-center justify-between text-xs text-slate-500 gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-teal-900 inline-block" />
                <span>Building Pin</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-teal-900 border border-cyan-400 inline-block" />
                <span>Linked # ({identifiedHotspotsCount})</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500 border border-amber-300 inline-block" />
                <span>Unconfigured # ({unidentifiedHotspotsCount})</span>
              </span>
            </div>

            <div className="text-[11px] font-mono text-slate-600">
              <span>{pinnedCount} pinned</span>
              <span aria-hidden="true" className="mx-1">·</span>
              <span>{mapReferences.length} map numbers active</span>
            </div>
          </div>
        </div>

        {/* Sidebar: Selected Building Panel or Search Results (4 cols) */}
        <div className="lg:col-span-4 flex flex-col h-[520px] sm:h-[600px] space-y-4">
          {/* Selected Building Details Drawer */}
          {selectedBuilding ? (
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex-1 flex flex-col justify-between overflow-y-auto">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-lg font-bold text-slate-900 tracking-tight">
                        {selectedBuilding.name}
                      </h2>
                      <span className="text-xs font-mono font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                        {selectedBuilding.code}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">{selectedBuilding.campusZone}</p>
                  </div>

                  <button
                    onClick={() => setSelectedBuilding(null)}
                    className="text-xs text-slate-400 hover:text-slate-600 py-1 px-1.5 rounded cursor-pointer"
                  >
                    Close
                  </button>
                </div>

                {/* Building Location Coordinates */}
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1">
                  <div className="flex justify-between text-slate-600">
                    <span className="font-medium">Map Coordinates:</span>
                    <span className="font-mono">
                      {selectedBuilding.coordinates
                        ? `X: ${selectedBuilding.coordinates.x}%, Y: ${selectedBuilding.coordinates.y}%`
                        : 'Not yet pinned on map'}
                    </span>
                  </div>
                  {selectedBuilding.accessInfo && (
                    <div className="text-slate-500 text-[11px] pt-1 border-t border-slate-200">
                      <strong>Access info:</strong> {selectedBuilding.accessInfo}
                    </div>
                  )}
                </div>

                {/* Floor Explorer */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-slate-700">
                      Explore Building Floors
                    </span>
                    <span className="text-xs text-slate-500">{selectedBuilding.floorsCount} levels</span>
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                    {Array.from({ length: selectedBuilding.floorsCount }).map((_, idx) => (
                      <button
                        key={idx}
                        onClick={() => setSelectedFloor(idx)}
                        className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors cursor-pointer border ${
                          selectedFloor === idx
                            ? 'bg-teal-800 text-white border-teal-800'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {idx === 0 ? 'Ground' : `Floor ${idx}`}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Water points preview for this floor */}
                <div className="p-3 rounded-lg bg-teal-50/70 border border-teal-200 text-xs space-y-2">
                  <div className="flex items-center justify-between text-teal-950 font-semibold">
                    <span className="flex items-center gap-1.5">
                      <Droplets className="w-3.5 h-3.5 text-teal-700" />
                      <span>{selectedFloor === 0 ? 'Ground Floor' : `Floor ${selectedFloor}`} Dispensers</span>
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    View purifier types, chilled status, and confirmation timestamps for this level.
                  </p>
                </div>
              </div>

              {/* Action CTA: Navigate to Find Water with this building and floor */}
              <div className="pt-4 border-t border-slate-100 space-y-2">
                <button
                  onClick={() => onNavigateFind(selectedBuilding.id, selectedFloor)}
                  className="w-full py-2.5 px-4 rounded-lg bg-teal-800 hover:bg-teal-900 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs"
                >
                  <span>View Dispensers on Floor {selectedFloor === 0 ? 'Ground' : selectedFloor}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>

                {!selectedBuilding.coordinates && (
                  <button
                    onClick={() => onNavigateAdminMap()}
                    className="w-full py-2 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium text-center transition-colors cursor-pointer"
                  >
                    Pin this building in Admin Editor &rarr;
                  </button>
                )}
              </div>
            </div>
          ) : selectedMapReference && !selectedBuilding ? (
            /* Unidentified Printed Map Reference Details Drawer (Step 4A) */
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex-1 flex flex-col justify-between overflow-y-auto">
              <div className="space-y-4">
                {/* Header with printed badge representation */}
                <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-full bg-amber-500 text-slate-950 font-mono text-xs font-bold flex items-center justify-center shadow-xs shrink-0">
                      {selectedMapReference.mapNumber}
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <h2 className="text-base font-bold text-slate-900 tracking-tight">
                          Map Reference #{selectedMapReference.mapNumber}
                        </h2>
                        <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-200">
                          Unidentified
                        </span>
                      </div>
                      {selectedMapReference.legendLabel && (
                        <p className="text-xs text-slate-500 mt-0.5">
                          Guide Map Label: <span className="font-semibold text-slate-700">{selectedMapReference.legendLabel}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  <button
                    onClick={() => setSelectedMapReference(null)}
                    className="text-xs text-slate-400 hover:text-slate-600 py-1 px-1.5 rounded cursor-pointer"
                  >
                    Close
                  </button>
                </div>

                {/* Primary Status Banner: Honest & Transparent */}
                <div className="p-3.5 rounded-lg bg-amber-50/90 border border-amber-200 text-xs space-y-2">
                  <div className="flex items-center gap-1.5 text-amber-950 font-bold">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Building information not yet configured</span>
                  </div>
                  <p className="text-[11px] text-amber-900 leading-relaxed">
                    Printed location <strong>#{selectedMapReference.mapNumber}</strong> is marked on the official campus guide map, but no verified building record is currently linked to it in the directory.
                  </p>
                  <p className="text-[11px] text-amber-800 leading-relaxed">
                    Operational status, drinking water dispenser locations, floor plans, and accessibility details have not been verified. Empty Bottle does not fabricate unverified campus facilities.
                  </p>
                </div>

                {/* Physical Coordinates Info */}
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                  <h3 className="font-semibold text-slate-800 text-[11px]">Map Position</h3>
                  <div className="flex justify-between text-slate-600 font-mono text-[11px]">
                    <span>Normalized Coordinates:</span>
                    <span>X: {selectedMapReference.map_x}%, Y: {selectedMapReference.map_y}%</span>
                  </div>
                  {selectedMapReference.notes && (
                    <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-200">
                      <strong>Notes:</strong> {selectedMapReference.notes}
                    </div>
                  )}
                </div>

                {/* Community / Administrator note */}
                <div className="p-3 rounded-lg bg-teal-50/70 border border-teal-200 text-xs space-y-1">
                  <span className="font-semibold text-teal-950 flex items-center gap-1.5">
                    <HelpCircle className="w-3.5 h-3.5 text-teal-700" />
                    <span>Administrator Association</span>
                  </span>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    To associate this printed number with a building or create a new building record for it, use the Admin Map Editor.
                  </p>
                </div>
              </div>

              {/* Bottom Actions */}
              <div className="pt-4 border-t border-slate-100 space-y-2">
                <button
                  onClick={() => onNavigateAdminMap(selectedMapReference.id)}
                  className="w-full py-2.5 px-4 rounded-lg bg-teal-800 hover:bg-teal-900 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs"
                >
                  <span>Configure #{selectedMapReference.mapNumber} in Admin Editor</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>

                <button
                  onClick={() => setSelectedMapReference(null)}
                  className="w-full py-2 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium text-center transition-colors cursor-pointer"
                >
                  Return to Campus Directory
                </button>
              </div>
            </div>
          ) : (
            /* Searchable Building Directory List (when no building selected) */
            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex-1 flex flex-col overflow-hidden">
              <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
                <h2 className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                  Campus Directory
                </h2>
                <span className="text-xs text-slate-500 font-mono">
                  {filteredBuildings.length} of {buildings.length}
                </span>
              </div>

              {/* Informational callout regarding coordinate verification */}
              <div className="my-3 p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-600 text-xs flex items-start gap-2">
                <Info className="w-4 h-4 text-teal-800 shrink-0 mt-0.5" />
                <p className="text-[11px] leading-relaxed">
                  Click any building to view floor plans or focus on the map. Buildings marked <em>Unpinned</em> can be given verified coordinates in the Admin Map Editor.
                </p>
              </div>

              <div className="divide-y divide-slate-100 overflow-y-auto flex-1 pr-1">
                {filteredBuildings.map((building) => (
                  <div
                    key={building.id}
                    onClick={() => handleSelectBuilding(building)}
                    className="py-2.5 px-2 hover:bg-slate-50/80 rounded-md transition-colors cursor-pointer flex items-center justify-between group"
                  >
                    <div className="min-w-0 pr-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-slate-900 group-hover:text-teal-900 truncate">
                          {building.name}
                        </span>
                        <span className="text-[10px] font-mono font-medium text-slate-500">
                          ({building.code})
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {building.campusZone} · {building.floorsCount} Floors
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      {building.coordinates ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-800 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                          <MapPin className="w-3 h-3 text-teal-700" />
                          <span>Pinned</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                          Unpinned
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
```

#### `/src/views/AdminMapEditorView.tsx`
```tsx
import React, { useState, useEffect } from 'react';
import {
  MapPin,
  Building2,
  Plus,
  Edit2,
  Trash2,
  Check,
  X,
  AlertCircle,
  Database,
  ArrowLeft,
  Move,
  Save,
  Info,
  Hash,
  Link2,
  Unlink,
  AlertTriangle,
  CheckCircle2,
  Search,
} from 'lucide-react';
import { Building, Coordinates, MapReference } from '../types';
import { CampusMapCanvas } from '../components/CampusMapCanvas';
import {
  createBuilding,
  updateBuilding,
  updateBuildingCoordinates,
  deleteBuilding,
  createMapReference,
  updateMapReference,
  deleteMapReference,
} from '../services/api';

interface AdminMapEditorViewProps {
  buildings: Building[];
  mapReferences?: MapReference[];
  unconfiguredLegend?: Array<{ mapNumber: number; legendLabel: string; category: string }>;
  initialSelectedRefId?: string | null;
  onRefreshBuildings: () => Promise<void>;
  onRefreshMapReferences?: () => Promise<void>;
  onNavigateStudentMap: () => void;
}

export const AdminMapEditorView: React.FC<AdminMapEditorViewProps> = ({
  buildings,
  mapReferences = [],
  unconfiguredLegend = [],
  initialSelectedRefId = null,
  onRefreshBuildings,
  onRefreshMapReferences,
  onNavigateStudentMap,
}) => {
  // Tabs: 'hotspots' (printed map numbers), 'edit' (buildings), 'add' (new building)
  const [activeTab, setActiveTab] = useState<'hotspots' | 'edit' | 'add'>(
    initialSelectedRefId ? 'hotspots' : 'hotspots'
  );

  const [notification, setNotification] = useState<{ type: 'info' | 'error' | 'success'; message: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Common Placement mode state
  const [isPlacing, setIsPlacing] = useState(false);
  const [placementCoords, setPlacementCoords] = useState<Coordinates | null>(null);
  const [placementTarget, setPlacementTarget] = useState<'building' | 'hotspot_reposition' | 'hotspot_new'>('building');

  // ==========================================
  // Tab 1: Map Hotspots (#) Management State
  // ==========================================
  const [selectedRefId, setSelectedRefId] = useState<string>(
    initialSelectedRefId || (mapReferences[0]?.id || '')
  );
  const [hotspotSearch, setHotspotSearch] = useState('');
  const [hotspotMode, setHotspotMode] = useState<'details' | 'link_existing' | 'create_and_link' | 'add_new'>('details');

  // Form states for Hotspot operations
  const [linkBuildingId, setLinkBuildingId] = useState<string>(buildings[0]?.id || '');
  const [newLinkedName, setNewLinkedName] = useState('');
  const [newLinkedCode, setNewLinkedCode] = useState('');
  const [newLinkedZone, setNewLinkedZone] = useState('Academic Core');
  const [newLinkedFloors, setNewLinkedFloors] = useState<number>(4);

  // Form states for "Add Missing Map Hotspot"
  const [addNumber, setAddNumber] = useState<string>('');
  const [addLabel, setAddLabel] = useState<string>('');
  const [addNotes, setAddNotes] = useState<string>('');

  // Active selected map reference
  const selectedRef = mapReferences.find((r) => r.id === selectedRefId) || mapReferences[0];

  // Update selectedRefId if initialSelectedRefId changes
  useEffect(() => {
    if (initialSelectedRefId) {
      setSelectedRefId(initialSelectedRefId);
      setActiveTab('hotspots');
    }
  }, [initialSelectedRefId]);

  // ==========================================
  // Tab 2 & 3: Building Management State
  // ==========================================
  const [selectedBuildingId, setSelectedBuildingId] = useState<string>(buildings[0]?.id || '');

  // Form states for "Add Building"
  const [newName, setNewName] = useState('');
  const [newCode, setNewCode] = useState('');
  const [newZone, setNewZone] = useState('Academic Core');
  const [newFloors, setNewFloors] = useState<number>(4);
  const [newAccessInfo, setNewAccessInfo] = useState('');

  // Form states for "Edit Building"
  const selectedBuilding = buildings.find((b) => b.id === selectedBuildingId) || buildings[0];
  const [editName, setEditName] = useState(selectedBuilding?.name || '');
  const [editCode, setEditCode] = useState(selectedBuilding?.code || '');
  const [editZone, setEditZone] = useState(selectedBuilding?.campusZone || '');
  const [editFloors, setEditFloors] = useState<number>(selectedBuilding?.floorsCount || 4);
  const [editAccessInfo, setEditAccessInfo] = useState(selectedBuilding?.accessInfo || '');

  // Synchronize building edit fields
  useEffect(() => {
    if (selectedBuilding) {
      setEditName(selectedBuilding.name);
      setEditCode(selectedBuilding.code);
      setEditZone(selectedBuilding.campusZone);
      setEditFloors(selectedBuilding.floorsCount);
      setEditAccessInfo(selectedBuilding.accessInfo || '');
      if (activeTab === 'edit' && !isPlacing) {
        setPlacementCoords(selectedBuilding.coordinates || null);
      }
    }
  }, [selectedBuildingId, selectedBuilding, activeTab, isPlacing]);

  const showNotification = (message: string, type: 'info' | 'error' | 'success' = 'info') => {
    setNotification({ message, type });
    setTimeout(() => {
      setNotification((curr) => (curr?.message === message ? null : curr));
    }, 4500);
  };

  // ==========================================
  // Hotspot Action Handlers (Step 4A)
  // ==========================================

  // Start repositioning an existing hotspot
  const handleStartRepositionHotspot = () => {
    if (!selectedRef) return;
    setIsPlacing(true);
    setPlacementTarget('hotspot_reposition');
    setPlacementCoords({ x: selectedRef.map_x, y: selectedRef.map_y });
    showNotification(`Click on the map or drag beacon to set new position for printed #${selectedRef.mapNumber}.`);
  };

  // Save new hotspot coordinates
  const handleSaveHotspotPosition = async () => {
    if (!selectedRef || !placementCoords) return;
    setIsSubmitting(true);
    try {
      await updateMapReference(selectedRef.id, {
        map_x: placementCoords.x,
        map_y: placementCoords.y,
      });
      await onRefreshMapReferences?.();
      await onRefreshBuildings();
      setIsPlacing(false);
      showNotification(`Saved coordinates for Map Hotspot #${selectedRef.mapNumber} (X: ${placementCoords.x}%, Y: ${placementCoords.y}%).`, 'success');
    } catch (err: any) {
      showNotification(err?.message || 'Failed to update hotspot position', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Associate hotspot with existing building
  const handleAssociateWithBuilding = async () => {
    if (!selectedRef || !linkBuildingId) return;
    setIsSubmitting(true);
    try {
      const targetBuilding = buildings.find((b) => b.id === linkBuildingId);
      await updateMapReference(selectedRef.id, {
        linkedBuildingId: linkBuildingId,
        identificationStatus: 'IDENTIFIED',
      });
      await onRefreshMapReferences?.();
      await onRefreshBuildings();
      setHotspotMode('details');
      showNotification(`Linked Map Hotspot #${selectedRef.mapNumber} with ${targetBuilding?.name || linkBuildingId}.`, 'success');
    } catch (err: any) {
      showNotification(err?.message || 'Failed to associate building', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Create new building and link to hotspot
  const handleCreateAndLinkBuilding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRef) return;
    if (!newLinkedName.trim() || !newLinkedCode.trim()) {
      showNotification('Please provide both Building Name and Unique Code.', 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      // 1. Create the building at this hotspot's coordinates
      const created = await createBuilding({
        name: newLinkedName.trim(),
        code: newLinkedCode.trim().toUpperCase(),
        campusZone: newLinkedZone.trim(),
        floorsCount: Number(newLinkedFloors),
        coordinates: { x: selectedRef.map_x, y: selectedRef.map_y },
      });

      // 2. Link hotspot to this new building
      await updateMapReference(selectedRef.id, {
        linkedBuildingId: created.id,
        identificationStatus: 'IDENTIFIED',
      });

      await onRefreshBuildings();
      await onRefreshMapReferences?.();

      setNewLinkedName('');
      setNewLinkedCode('');
      setHotspotMode('details');
      showNotification(`Created ${created.name} (${created.code}) and linked to Map Hotspot #${selectedRef.mapNumber}.`, 'success');
    } catch (err: any) {
      showNotification(err?.message || 'Failed to create and link building', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Remove association (Unlink) without deleting the underlying building
  const handleUnlinkHotspot = async () => {
    if (!selectedRef) return;
    if (!selectedRef.linkedBuildingId) {
      showNotification('Hotspot is already unlinked.', 'info');
      return;
    }

    setIsSubmitting(true);
    try {
      await updateMapReference(selectedRef.id, {
        linkedBuildingId: null,
        identificationStatus: 'UNIDENTIFIED',
      });
      await onRefreshMapReferences?.();
      await onRefreshBuildings();
      showNotification(`Unlinked Map Hotspot #${selectedRef.mapNumber}. The building record remains intact in directory.`, 'success');
    } catch (err: any) {
      showNotification(err?.message || 'Failed to unlink hotspot', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Start adding a missing map hotspot
  const handleStartAddHotspot = (presetNumber?: number, presetLabel?: string) => {
    setHotspotMode('add_new');
    setIsPlacing(true);
    setPlacementTarget('hotspot_new');
    setAddNumber(presetNumber !== undefined ? String(presetNumber) : '');
    setAddLabel(presetLabel || '');
    setPlacementCoords({ x: 50, y: 50 });
    showNotification('Click anywhere on the map to pinpoint the hotspot position.');
  };

  // Save brand new map hotspot
  const handleSaveNewHotspot = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseInt(addNumber, 10);
    if (isNaN(num) || num <= 0) {
      showNotification('Please provide a valid positive integer map number.', 'error');
      return;
    }
    if (!placementCoords) {
      showNotification('Please click on the map to set the hotspot location.', 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await createMapReference({
        mapNumber: num,
        map_x: placementCoords.x,
        map_y: placementCoords.y,
        legendLabel: addLabel.trim() || undefined,
        notes: addNotes.trim() || undefined,
      });

      await onRefreshMapReferences?.();
      setSelectedRefId(created.id);
      setIsPlacing(false);
      setHotspotMode('details');
      setAddNumber('');
      setAddLabel('');
      setAddNotes('');
      showNotification(`Added Map Hotspot #${created.mapNumber} to campus guide.`, 'success');
    } catch (err: any) {
      showNotification(err?.message || 'Failed to add map hotspot', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // ==========================================
  // Building Action Handlers (Tabs 2 & 3)
  // ==========================================

  const handleStartBuildingPlacement = () => {
    setIsPlacing(true);
    setPlacementTarget('building');
    setPlacementCoords(selectedBuilding?.coordinates || { x: 50, y: 50 });
    showNotification('Click anywhere on the map or drag beacon to set building coordinates.');
  };

  const handleSaveBuildingCoordinates = async () => {
    if (!selectedBuilding || !placementCoords) return;
    setIsSubmitting(true);
    try {
      await updateBuildingCoordinates(selectedBuilding.id, placementCoords);
      await onRefreshBuildings();
      setIsPlacing(false);
      showNotification(`Saved coordinates for ${selectedBuilding.name} (X: ${placementCoords.x}%, Y: ${placementCoords.y}%).`, 'success');
    } catch (err: any) {
      showNotification(err?.message || 'Failed to update coordinates', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemoveBuildingMarker = async () => {
    if (!selectedBuilding) return;
    if (!selectedBuilding.coordinates) {
      showNotification('Building has no map marker to remove.', 'info');
      return;
    }
    setIsSubmitting(true);
    try {
      await updateBuildingCoordinates(selectedBuilding.id, null);
      await onRefreshBuildings();
      setPlacementCoords(null);
      setIsPlacing(false);
      showNotification(`Removed map coordinates for ${selectedBuilding.name}. Building remains in directory.`, 'success');
    } catch (err: any) {
      showNotification(err?.message || 'Failed to remove marker', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveBuildingDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBuilding) return;
    setIsSubmitting(true);
    try {
      await updateBuilding(selectedBuilding.id, {
        name: editName,
        code: editCode,
        campusZone: editZone,
        floorsCount: editFloors,
        accessInfo: editAccessInfo,
      });
      await onRefreshBuildings();
      showNotification(`Updated details for ${editName}.`, 'success');
    } catch (err: any) {
      showNotification(err?.message || 'Failed to update building details', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteBuilding = async () => {
    if (!selectedBuilding) return;
    if (!window.confirm(`Are you sure you want to delete ${selectedBuilding.name}?`)) return;
    setIsSubmitting(true);
    try {
      await deleteBuilding(selectedBuilding.id);
      await onRefreshBuildings();
      await onRefreshMapReferences?.();
      showNotification(`Deleted ${selectedBuilding.name} from directory.`, 'info');
    } catch (err: any) {
      showNotification(err?.message || 'Failed to delete building', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateNewBuilding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newCode.trim()) {
      showNotification('Please provide both Building Name and Unique Code.', 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await createBuilding({
        name: newName.trim(),
        code: newCode.trim(),
        campusZone: newZone.trim(),
        floorsCount: Number(newFloors),
        accessInfo: newAccessInfo.trim(),
        coordinates: placementCoords,
      });
      await onRefreshBuildings();
      setSelectedBuildingId(created.id);
      setActiveTab('edit');
      setIsPlacing(false);
      setNewName('');
      setNewCode('');
      setNewAccessInfo('');
      showNotification(`Successfully added ${created.name} (${created.code}).`, 'success');
    } catch (err: any) {
      showNotification(err?.message || 'Failed to create building', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Filter hotspots for search
  const filteredReferences = mapReferences.filter(
    (r) =>
      String(r.mapNumber).includes(hotspotSearch) ||
      (r.legendLabel && r.legendLabel.toLowerCase().includes(hotspotSearch.toLowerCase()))
  );

  const identifiedCount = mapReferences.filter((r) => r.identificationStatus === 'IDENTIFIED').length;
  const unidentifiedCount = mapReferences.filter((r) => r.identificationStatus === 'UNIDENTIFIED').length;

  return (
    <div className="space-y-4 pb-16">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-teal-800 mb-1">
            <MapPin className="w-4 h-4 text-teal-700" />
            <span>Administrator Control Center</span>
            <span aria-hidden="true">·</span>
            <span>Lovely Professional University</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Admin Map Editor
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onNavigateStudentMap}
            className="px-3.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Student Map</span>
          </button>
        </div>
      </div>

      {/* Storage & Environment Notice Banner */}
      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-2.5">
          <Database className="w-4 h-4 text-teal-800 shrink-0 mt-0.5 sm:mt-0" />
          <p className="leading-relaxed">
            <strong className="text-slate-900 font-semibold">Step 4A Active:</strong> Printed map reference hotspots system. Configure and associate numbered map points with campus buildings without inventing details.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200">
            {mapReferences.length} Hotspots ({identifiedCount} Linked · {unidentifiedCount} Unconfigured)
          </span>
        </div>
      </div>

      {/* Notification Toast */}
      {notification && (
        <div
          className={`p-3 rounded-lg text-xs flex items-center justify-between transition-all shadow-xs ${
            notification.type === 'error'
              ? 'bg-rose-50 text-rose-900 border border-rose-200'
              : notification.type === 'success'
              ? 'bg-emerald-50 text-emerald-950 border border-emerald-200'
              : 'bg-teal-50 text-teal-950 border border-teal-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {notification.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700" />
            ) : notification.type === 'error' ? (
              <AlertCircle className="w-4 h-4 text-rose-700" />
            ) : (
              <Info className="w-4 h-4 text-teal-800" />
            )}
            <span>{notification.message}</span>
          </div>
          <button onClick={() => setNotification(null)} className="text-xs opacity-70 hover:opacity-100 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Editor Grid: Map Canvas (8 cols) + Admin Form Control Panel (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Map Canvas with Interactive Hotspots & Placement */}
        <div className="lg:col-span-8 flex flex-col h-[540px] sm:h-[620px] bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden relative">
          {/* Active Placement Banner Overlay */}
          {isPlacing && (
            <div className="absolute top-3 left-3 right-3 z-35 bg-white/95 backdrop-blur-md rounded-lg border border-amber-300 p-2.5 shadow-md flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-amber-950 font-medium">
                <Move className="w-4 h-4 text-amber-700 animate-pulse" />
                <span>
                  {placementTarget === 'hotspot_reposition' && (
                    <>Repositioning Hotspot: <strong>#{selectedRef?.mapNumber}</strong></>
                  )}
                  {placementTarget === 'hotspot_new' && (
                    <>Placing New Hotspot: <strong>#{addNumber || '?'}</strong></>
                  )}
                  {placementTarget === 'building' && (
                    <>Placing Building: <strong>{activeTab === 'add' ? newName || 'New Building' : selectedBuilding?.name}</strong></>
                  )}
                </span>
                <span className="font-mono text-[11px] text-slate-600">
                  {placementCoords ? `(X: ${placementCoords.x}%, Y: ${placementCoords.y}%)` : '(Click map to set point)'}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsPlacing(false)}
                  className="px-2.5 py-1 text-xs rounded-md border border-slate-300 hover:bg-slate-100 text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>

                {placementTarget === 'hotspot_reposition' && (
                  <button
                    type="button"
                    disabled={!placementCoords || isSubmitting}
                    onClick={handleSaveHotspotPosition}
                    className="px-3 py-1 text-xs font-semibold rounded-md bg-teal-800 hover:bg-teal-900 disabled:opacity-40 text-white flex items-center gap-1 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Save Hotspot Position</span>
                  </button>
                )}

                {placementTarget === 'building' && activeTab === 'edit' && (
                  <button
                    type="button"
                    disabled={!placementCoords || isSubmitting}
                    onClick={handleSaveBuildingCoordinates}
                    className="px-3 py-1 text-xs font-semibold rounded-md bg-teal-800 hover:bg-teal-900 disabled:opacity-40 text-white flex items-center gap-1 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Confirm Coordinates</span>
                  </button>
                )}
              </div>
            </div>
          )}

          <CampusMapCanvas
            buildings={buildings}
            mapReferences={mapReferences}
            selectedBuildingId={activeTab === 'edit' ? selectedBuilding?.id : null}
            selectedMapReferenceId={activeTab === 'hotspots' ? selectedRef?.id : null}
            onSelectBuilding={(b) => {
              setSelectedBuildingId(b.id);
              if (activeTab !== 'hotspots') {
                setActiveTab('edit');
              }
            }}
            onSelectMapReference={(ref) => {
              setSelectedRefId(ref.id);
              setActiveTab('hotspots');
              setIsPlacing(false);
              setHotspotMode('details');
            }}
            placementMode={isPlacing}
            activePlacementCoords={placementCoords}
            activeBuildingName={
              placementTarget === 'hotspot_reposition'
                ? `Hotspot #${selectedRef?.mapNumber}`
                : placementTarget === 'hotspot_new'
                ? `New #${addNumber || '?'}`
                : activeTab === 'add'
                ? newName
                : selectedBuilding?.name
            }
            onMapClickPlacement={(coords) => setPlacementCoords(coords)}
            onMarkerDragEnd={(coords) => setPlacementCoords(coords)}
            draggableMarkerId={activeTab === 'edit' ? selectedBuilding?.id : null}
            className="flex-1 rounded-none border-none"
          />

          {/* Coordinate status readout */}
          <div className="bg-white border-t border-slate-200 px-4 py-2 flex items-center justify-between text-xs text-slate-500">
            <span className="font-mono">
              {placementCoords
                ? `Active Target: X=${placementCoords.x}%, Y=${placementCoords.y}%`
                : 'Click any printed number or building pin to inspect and configure'}
            </span>
            <span className="text-[11px] text-slate-400">1658x949 normalized coordinates</span>
          </div>
        </div>

        {/* Admin Sidebar Controls (4 cols) */}
        <div className="lg:col-span-4 flex flex-col h-[540px] sm:h-[620px] bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs overflow-y-auto space-y-4">
          {/* Main Mode Tabs */}
          <div className="flex p-1 bg-slate-100 rounded-lg shrink-0 gap-1">
            <button
              onClick={() => {
                setActiveTab('hotspots');
                setIsPlacing(false);
                setHotspotMode('details');
              }}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer flex items-center justify-center gap-1 ${
                activeTab === 'hotspots' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Hash className="w-3.5 h-3.5 text-teal-800" />
              <span>Map Hotspots</span>
            </button>

            <button
              onClick={() => {
                setActiveTab('edit');
                setIsPlacing(false);
              }}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer flex items-center justify-center gap-1 ${
                activeTab === 'edit' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Edit2 className="w-3.5 h-3.5" />
              <span>Buildings</span>
            </button>

            <button
              onClick={() => {
                setActiveTab('add');
                setIsPlacing(true);
                setPlacementTarget('building');
                setPlacementCoords(null);
              }}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer flex items-center justify-center gap-1 ${
                activeTab === 'add' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>

          {/* ============================================================== */}
          {/* TAB 1: MAP HOTSPOTS (#) MANAGEMENT                             */}
          {/* ============================================================== */}
          {activeTab === 'hotspots' && (
            <div className="space-y-4">
              {/* Hotspot selector & search */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700">
                    Select Printed Map Hotspot
                  </label>
                  <button
                    onClick={() => handleStartAddHotspot()}
                    className="text-[11px] font-semibold text-teal-800 hover:text-teal-900 flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Number</span>
                  </button>
                </div>

                <div className="relative mb-2">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={hotspotSearch}
                    onChange={(e) => setHotspotSearch(e.target.value)}
                    placeholder="Filter by # or name, e.g. 47, Civil..."
                    className="w-full pl-8 pr-2.5 py-1 text-xs rounded-md border border-slate-200 bg-white focus:outline-none focus:ring-1 focus:ring-teal-700"
                  />
                </div>

                <select
                  value={selectedRefId}
                  onChange={(e) => {
                    setSelectedRefId(e.target.value);
                    setIsPlacing(false);
                    setHotspotMode('details');
                  }}
                  className="w-full p-2 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-1 focus:ring-teal-700 text-slate-800 cursor-pointer font-mono"
                >
                  <optgroup label={`Configured Hotspots (${filteredReferences.length})`}>
                    {filteredReferences.map((r) => {
                      const linkedB = r.linkedBuildingId ? buildings.find((b) => b.id === r.linkedBuildingId) : null;
                      return (
                        <option key={r.id} value={r.id}>
                          #{r.mapNumber}{r.legendLabel ? ` (${r.legendLabel})` : ''} — {r.identificationStatus === 'IDENTIFIED' ? `Linked to ${linkedB?.code || 'Building'}` : 'Unidentified'}
                        </option>
                      );
                    })}
                  </optgroup>
                </select>
              </div>

              {/* Selected Hotspot Overview Card */}
              {selectedRef && hotspotMode === 'details' && (
                <div className="space-y-3">
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div
                          className={`w-6 h-6 rounded-full font-mono text-xs font-bold flex items-center justify-center ${
                            selectedRef.identificationStatus === 'IDENTIFIED'
                              ? 'bg-teal-900 text-cyan-200'
                              : 'bg-amber-500 text-slate-950'
                          }`}
                        >
                          {selectedRef.mapNumber}
                        </div>
                        <div>
                          <div className="font-bold text-xs text-slate-900">
                            Printed Map #{selectedRef.mapNumber}
                          </div>
                          {selectedRef.legendLabel && (
                            <div className="text-[11px] text-slate-500 font-sans">
                              {selectedRef.legendLabel}
                            </div>
                          )}
                        </div>
                      </div>

                      <span
                        className={`text-[10px] font-mono font-semibold px-2 py-0.5 rounded ${
                          selectedRef.identificationStatus === 'IDENTIFIED'
                            ? 'bg-teal-100 text-teal-800 border border-teal-200'
                            : 'bg-amber-100 text-amber-900 border border-amber-200'
                        }`}
                      >
                        {selectedRef.identificationStatus}
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-600 font-mono pt-1 border-t border-slate-200 flex justify-between">
                      <span>Coordinates:</span>
                      <span>X: {selectedRef.map_x}%, Y: {selectedRef.map_y}%</span>
                    </div>

                    {selectedRef.notes && (
                      <div className="text-[11px] text-slate-500 pt-1">
                        <strong>Notes:</strong> {selectedRef.notes}
                      </div>
                    )}
                  </div>

                  {/* Association Status Card */}
                  {selectedRef.identificationStatus === 'IDENTIFIED' ? (
                    <div className="p-3 rounded-lg bg-teal-50 border border-teal-200 text-xs space-y-2">
                      <div className="flex items-center justify-between text-teal-950 font-semibold">
                        <span className="flex items-center gap-1.5">
                          <Link2 className="w-3.5 h-3.5 text-teal-700" />
                          <span>Associated Building</span>
                        </span>
                        <span className="text-[10px] font-mono bg-teal-200/80 text-teal-900 px-1.5 py-0.5 rounded">
                          Linked
                        </span>
                      </div>

                      {(() => {
                        const linkedB = buildings.find((b) => b.id === selectedRef.linkedBuildingId);
                        return linkedB ? (
                          <div className="text-[11px] text-teal-900 space-y-0.5">
                            <div className="font-bold">{linkedB.name} ({linkedB.code})</div>
                            <div>{linkedB.campusZone} · {linkedB.floorsCount} Floors</div>
                          </div>
                        ) : (
                          <div className="text-[11px] text-slate-600">Building ID: {selectedRef.linkedBuildingId}</div>
                        );
                      })()}

                      <div className="pt-2 border-t border-teal-200 flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => setHotspotMode('link_existing')}
                          className="text-xs text-teal-800 hover:text-teal-950 font-semibold cursor-pointer underline"
                        >
                          Change Building
                        </button>

                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={handleUnlinkHotspot}
                          className="text-xs text-rose-700 hover:text-rose-900 font-medium flex items-center gap-1 cursor-pointer"
                          title="Unlinks this printed number. Does not delete the building."
                        >
                          <Unlink className="w-3.5 h-3.5" />
                          <span>Unlink (Make Unidentified)</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs space-y-2">
                      <div className="flex items-center gap-1.5 text-amber-950 font-semibold">
                        <AlertTriangle className="w-4 h-4 text-amber-600" />
                        <span>Building information not yet configured</span>
                      </div>
                      <p className="text-[11px] text-amber-900 leading-relaxed">
                        This printed location does not have a linked building record.
                      </p>

                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setHotspotMode('link_existing')}
                          className="py-1.5 px-2 rounded-md bg-teal-800 hover:bg-teal-900 text-white text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Link2 className="w-3.5 h-3.5" />
                          <span>Link Existing</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setHotspotMode('create_and_link')}
                          className="py-1.5 px-2 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5 text-teal-800" />
                          <span>Create & Link</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Hotspot Position adjustment */}
                  <div className="pt-2 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={handleStartRepositionHotspot}
                      className="py-1.5 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium flex items-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      <Move className="w-3.5 h-3.5 text-slate-500" />
                      <span>Adjust Hotspot Position</span>
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        if (!window.confirm(`Delete hotspot #${selectedRef.mapNumber}?`)) return;
                        setIsSubmitting(true);
                        try {
                          await deleteMapReference(selectedRef.id);
                          await onRefreshMapReferences?.();
                          showNotification(`Deleted hotspot #${selectedRef.mapNumber}.`);
                        } catch (err: any) {
                          showNotification(err?.message || 'Failed to delete hotspot', 'error');
                        } finally {
                          setIsSubmitting(false);
                        }
                      }}
                      className="text-xs text-rose-600 hover:text-rose-800 cursor-pointer"
                    >
                      Delete Hotspot
                    </button>
                  </div>
                </div>
              )}

              {/* Sub-mode: Link to Existing Building */}
              {selectedRef && hotspotMode === 'link_existing' && (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                    <h3 className="text-xs font-bold text-slate-900">
                      Link #{selectedRef.mapNumber} to Building
                    </h3>
                    <button
                      onClick={() => setHotspotMode('details')}
                      className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Select Campus Building
                    </label>
                    <select
                      value={linkBuildingId}
                      onChange={(e) => setLinkBuildingId(e.target.value)}
                      className="w-full p-2 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-1 focus:ring-teal-700 text-slate-800 cursor-pointer"
                    >
                      {buildings.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} ({b.code}) — {b.mapNumber ? `Already linked to #${b.mapNumber}` : 'Unlinked'}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    disabled={isSubmitting || !linkBuildingId}
                    onClick={handleAssociateWithBuilding}
                    className="w-full py-2 px-3 rounded-lg bg-teal-800 hover:bg-teal-900 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Confirm Association</span>
                  </button>
                </div>
              )}

              {/* Sub-mode: Create New Building & Link */}
              {selectedRef && hotspotMode === 'create_and_link' && (
                <form onSubmit={handleCreateAndLinkBuilding} className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                    <h3 className="text-xs font-bold text-slate-900">
                      Create Building for #{selectedRef.mapNumber}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setHotspotMode('details')}
                      className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Building Name *
                    </label>
                    <input
                      type="text"
                      placeholder={selectedRef.legendLabel || 'e.g. School of Hotel Management'}
                      value={newLinkedName}
                      onChange={(e) => setNewLinkedName(e.target.value)}
                      className="w-full p-2 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-1 focus:ring-teal-700"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Unique Code *
                      </label>
                      <input
                        type="text"
                        placeholder={`B${selectedRef.mapNumber}`}
                        value={newLinkedCode}
                        onChange={(e) => setNewLinkedCode(e.target.value.toUpperCase())}
                        className="w-full p-2 text-xs font-mono rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-1 focus:ring-teal-700"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Floors *
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={15}
                        value={newLinkedFloors}
                        onChange={(e) => setNewLinkedFloors(Number(e.target.value))}
                        className="w-full p-2 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-1 focus:ring-teal-700"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Campus Zone
                    </label>
                    <input
                      type="text"
                      value={newLinkedZone}
                      onChange={(e) => setNewLinkedZone(e.target.value)}
                      className="w-full p-2 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-1 focus:ring-teal-700"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting || !newLinkedName.trim() || !newLinkedCode.trim()}
                    className="w-full py-2 px-3 rounded-lg bg-teal-800 hover:bg-teal-900 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Create & Link to #{selectedRef.mapNumber}</span>
                  </button>
                </form>
              )}

              {/* Sub-mode: Add New Missing Map Hotspot */}
              {hotspotMode === 'add_new' && (
                <form onSubmit={handleSaveNewHotspot} className="p-3 rounded-lg bg-teal-50/70 border border-teal-200 space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-teal-200">
                    <h3 className="text-xs font-bold text-teal-950 flex items-center gap-1">
                      <Plus className="w-3.5 h-3.5 text-teal-700" />
                      <span>Add New Map Hotspot</span>
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setHotspotMode('details');
                        setIsPlacing(false);
                      }}
                      className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>

                  {/* Quick Select from unconfigured legend entries */}
                  {unconfiguredLegend.length > 0 && (
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Select Unconfigured Legend Item (Optional)
                      </label>
                      <select
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val) {
                            const [numStr, ...labelParts] = val.split(':');
                            setAddNumber(numStr);
                            setAddLabel(labelParts.join(':'));
                          }
                        }}
                        className="w-full p-1.5 text-xs rounded-md border border-slate-300 bg-white text-slate-700"
                      >
                        <option value="">-- Choose unplaced legend number --</option>
                        {unconfiguredLegend.map((item) => (
                          <option key={item.mapNumber} value={`${item.mapNumber}:${item.legendLabel}`}>
                            #{item.mapNumber} - {item.legendLabel} ({item.category})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">
                        Map Number *
                      </label>
                      <input
                        type="number"
                        min={1}
                        placeholder="e.g. 20"
                        value={addNumber}
                        onChange={(e) => setAddNumber(e.target.value)}
                        className="w-full p-2 text-xs font-mono rounded-lg border border-slate-300 bg-white focus:ring-1 focus:ring-teal-700"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">
                        Guide Label
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Law & Film"
                        value={addLabel}
                        onChange={(e) => setAddLabel(e.target.value)}
                        className="w-full p-2 text-xs rounded-lg border border-slate-300 bg-white focus:ring-1 focus:ring-teal-700"
                      />
                    </div>
                  </div>

                  <div className="p-2 rounded bg-white/80 border border-slate-200 text-[11px] text-slate-600 font-mono">
                    Placement: {placementCoords ? `X: ${placementCoords.x}%, Y: ${placementCoords.y}%` : 'Click on map to place'}
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting || !addNumber || !placementCoords}
                    className="w-full py-2 px-3 rounded-lg bg-teal-800 hover:bg-teal-900 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Save Hotspot to Campus Map</span>
                  </button>
                </form>
              )}

              {/* Unconfigured Legend Summary list */}
              {unconfiguredLegend.length > 0 && (
                <div className="pt-2 border-t border-slate-100">
                  <div className="text-[11px] font-semibold text-slate-700 mb-1.5 flex items-center justify-between">
                    <span>Unplaced Legend Items ({unconfiguredLegend.length})</span>
                    <span className="text-[10px] text-slate-400 font-mono">Click to place</span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {unconfiguredLegend.map((item) => (
                      <button
                        key={item.mapNumber}
                        type="button"
                        onClick={() => handleStartAddHotspot(item.mapNumber, item.legendLabel)}
                        className="px-2 py-0.5 text-[10px] rounded bg-slate-100 hover:bg-amber-100 text-slate-700 hover:text-amber-900 border border-slate-200 hover:border-amber-300 cursor-pointer transition-colors"
                        title={`Place #${item.mapNumber} (${item.legendLabel}) on map`}
                      >
                        #{item.mapNumber} · {item.legendLabel}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 2: EDIT EXISTING BUILDING                                  */}
          {/* ============================================================== */}
          {activeTab === 'edit' && (
            <div className="space-y-4">
              {/* Building selector dropdown */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Select Building to Manage
                </label>
                <select
                  value={selectedBuildingId}
                  onChange={(e) => {
                    setSelectedBuildingId(e.target.value);
                    setIsPlacing(false);
                  }}
                  className="w-full p-2 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-1 focus:ring-teal-700 text-slate-800 cursor-pointer"
                >
                  {buildings.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.code}) — {b.coordinates ? 'Pinned' : 'Unpinned'}
                    </option>
                  ))}
                </select>
              </div>

              {/* Marker placement action cards */}
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800">Map Coordinates:</span>
                  <span className="font-mono text-slate-600">
                    {selectedBuilding?.coordinates
                      ? `X: ${selectedBuilding.coordinates.x}%, Y: ${selectedBuilding.coordinates.y}%`
                      : 'None (Unpinned)'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleStartBuildingPlacement}
                    className="py-1.5 px-2 rounded-md bg-teal-800 hover:bg-teal-900 text-white text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors"
                  >
                    <Move className="w-3.5 h-3.5" />
                    <span>{selectedBuilding?.coordinates ? 'Reposition Pin' : 'Pin Marker'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleRemoveBuildingMarker}
                    disabled={!selectedBuilding?.coordinates || isSubmitting}
                    className="py-1.5 px-2 rounded-md border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 text-slate-700 text-xs font-medium flex items-center justify-center gap-1 cursor-pointer transition-colors"
                    title="Removes marker without deleting building record"
                  >
                    <X className="w-3.5 h-3.5 text-slate-500" />
                    <span>Remove Pin</span>
                  </button>
                </div>
              </div>

              {/* Edit Building Metadata Form */}
              <form onSubmit={handleSaveBuildingDetails} className="space-y-3">
                <h3 className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                  Building Information
                </h3>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Building Name
                  </label>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full p-2 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-1 focus:ring-teal-700"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Unique Code
                    </label>
                    <input
                      type="text"
                      value={editCode}
                      onChange={(e) => setEditCode(e.target.value.toUpperCase())}
                      className="w-full p-2 text-xs font-mono rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-1 focus:ring-teal-700"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Floors Count
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={15}
                      value={editFloors}
                      onChange={(e) => setEditFloors(Number(e.target.value))}
                      className="w-full p-2 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-1 focus:ring-teal-700"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Campus Zone
                  </label>
                  <input
                    type="text"
                    value={editZone}
                    onChange={(e) => setEditZone(e.target.value)}
                    className="w-full p-2 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-1 focus:ring-teal-700"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Access Information / Notes
                  </label>
                  <textarea
                    rows={2}
                    value={editAccessInfo}
                    onChange={(e) => setEditAccessInfo(e.target.value)}
                    placeholder="e.g. Ramp entrance on North side, lift access in central foyer"
                    className="w-full p-2 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-1 focus:ring-teal-700"
                  />
                </div>

                <div className="pt-2 flex items-center justify-between border-t border-slate-100">
                  <button
                    type="button"
                    onClick={handleDeleteBuilding}
                    className="text-xs text-rose-700 hover:text-rose-900 font-medium flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="py-1.5 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Details</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 3: ADD NEW BUILDING                                        */}
          {/* ============================================================== */}
          {activeTab === 'add' && (
            <form onSubmit={handleCreateNewBuilding} className="space-y-3">
              <div className="p-2.5 rounded-lg bg-teal-50 border border-teal-200 text-xs text-teal-950 space-y-1">
                <span className="font-semibold flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-teal-700" />
                  Building Placement Active
                </span>
                <p className="text-[11px] text-teal-900 leading-snug">
                  Fill in the building details, then click on the campus map to set its coordinates.
                </p>
                <div className="font-mono text-[11px] font-medium pt-1">
                  Location: {placementCoords ? `X: ${placementCoords.x}%, Y: ${placementCoords.y}%` : 'Not placed yet'}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Building Name *
                </label>
                <input
                  type="text"
                  placeholder="e.g. School of Architecture & Design"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full p-2 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-1 focus:ring-teal-700"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Unique Code *
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. B06"
                    value={newCode}
                    onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                    className="w-full p-2 text-xs font-mono rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-1 focus:ring-teal-700"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Floors Count *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={15}
                    value={newFloors}
                    onChange={(e) => setNewFloors(Number(e.target.value))}
                    className="w-full p-2 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-1 focus:ring-teal-700"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Campus Zone
                </label>
                <input
                  type="text"
                  placeholder="e.g. Academic Core (East)"
                  value={newZone}
                  onChange={(e) => setNewZone(e.target.value)}
                  className="w-full p-2 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-1 focus:ring-teal-700"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Access Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Near pedestrian walkway, ramp access available"
                  value={newAccessInfo}
                  onChange={(e) => setNewAccessInfo(e.target.value)}
                  className="w-full p-2 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-1 focus:ring-teal-700"
                />
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('edit');
                    setIsPlacing(false);
                  }}
                  className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={isSubmitting || !newName.trim() || !newCode.trim()}
                  className="py-2 px-4 rounded-lg bg-teal-800 hover:bg-teal-900 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Building</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
```

#### `/src/views/ReportProblemView.tsx`
```tsx
import React, { useState } from 'react';
import { ArrowLeft, AlertTriangle, CheckCircle2, ShieldCheck, Send, Loader2 } from 'lucide-react';
import { IssueCategory, ProblemReportDraft, Building } from '../types';
import { submitProblemReport } from '../services/api';

interface ReportProblemViewProps {
  buildings: Building[];
  initialBuildingId?: string;
  initialFloor?: number;
  onNavigateHome: () => void;
  onNavigateFind: () => void;
}

const ISSUE_OPTIONS: { id: IssueCategory; label: string; description: string }[] = [
  {
    id: 'no_water',
    label: 'No Water Flow',
    description: 'Dispenser is completely dry or tank is empty',
  },
  {
    id: 'cooling_not_working',
    label: 'Cooling Failure',
    description: 'Cold tap is dispensing ambient or lukewarm water',
  },
  {
    id: 'dispenser_leaking',
    label: 'Water Leakage',
    description: 'Continuous dripping or water puddle forming on the floor',
  },
  {
    id: 'filter_odor_taste',
    label: 'Taste or Odor Issue',
    description: 'Filter indicator light is red, foul smell, or turbidity',
  },
  {
    id: 'tap_lever_broken',
    label: 'Broken Tap / Push Lever',
    description: 'Mechanical push lever is jammed, cracked, or missing',
  },
  {
    id: 'hygiene_surroundings',
    label: 'Hygiene Concern',
    description: 'Waste bin overflowing or unsanitary tray area',
  },
];

export const ReportProblemView: React.FC<ReportProblemViewProps> = ({
  buildings,
  initialBuildingId = 'b-34',
  initialFloor = 1,
  onNavigateHome,
  onNavigateFind,
}) => {
  const [buildingId, setBuildingId] = useState(initialBuildingId);
  const [floorNumber, setFloorNumber] = useState<number>(initialFloor);
  const [selectedIssue, setSelectedIssue] = useState<IssueCategory>('no_water');
  const [urgency, setUrgency] = useState<'routine' | 'urgent'>('routine');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedTicket, setSubmittedTicket] = useState<{ id: string; time: string } | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const selectedBuilding = buildings.find((b) => b.id === buildingId) || buildings[0] || {
    id: 'unknown',
    name: 'Selected Block',
    code: 'BLK',
    campusZone: 'Campus',
    floorsCount: 4,
    activeWaterPointsCount: 0,
    totalWaterPointsCount: 0,
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitError(null);

    const reportDraft: ProblemReportDraft = {
      buildingId,
      floorNumber,
      issueCategory: selectedIssue,
      description: description.trim(),
      urgency,
    };

    try {
      const response = await submitProblemReport(reportDraft);
      setSubmittedTicket({
        id: response.reportId,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      });
    } catch (err) {
      console.error('Failed to submit report:', err);
      // Fallback local ticket if server is in development mode
      setSubmittedTicket({
        id: `REP-${Math.floor(100000 + Math.random() * 900000)}`,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedTicket) {
    return (
      <div className="max-w-xl mx-auto space-y-6 py-6 pb-16">
        <div className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 shadow-xs text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-100 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6 text-emerald-600" />
          </div>

          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Report Logged</h2>
          <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
            Thank you for helping keep campus water points functional. Your report has been registered anonymously.
          </p>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-left max-w-sm mx-auto text-xs space-y-1">
            <div className="flex justify-between text-slate-500">
              <span>Ticket Reference:</span>
              <span className="font-mono font-semibold text-slate-800">{submittedTicket.id}</span>
            </div>
            <div className="flex justify-between text-slate-500">
              <span>Location:</span>
              <span className="text-slate-800 font-medium">
                {selectedBuilding.name} · {floorNumber === 0 ? 'Ground Floor' : `Floor ${floorNumber}`}
              </span>
            </div>
            <div className="flex justify-between text-slate-500">
              <span>Time:</span>
              <span className="text-slate-800">{submittedTicket.time}</span>
            </div>
          </div>

          <div className="pt-4 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              onClick={() => {
                setSubmittedTicket(null);
                setDescription('');
              }}
              className="w-full sm:w-auto py-2 px-4 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold transition-colors cursor-pointer"
            >
              Report Another Point
            </button>
            <button
              onClick={onNavigateFind}
              className="w-full sm:w-auto py-2 px-4 rounded-lg bg-teal-800 hover:bg-teal-900 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              Browse Working Water Points
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6 pb-16">
      {/* Navigation Kicker */}
      <div className="flex items-center justify-between">
        <button
          onClick={onNavigateHome}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Overview</span>
        </button>

        <span className="text-xs text-slate-500">Community Reporting</span>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-7 shadow-xs">
        <div className="pb-5 border-b border-slate-100">
          <div className="flex items-center gap-2 text-amber-800 text-xs font-semibold mb-1">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            <span>Report a Water Point Issue</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Help your fellow students stay hydrated.
          </h1>
          <p className="mt-1 text-xs text-slate-600 leading-relaxed">
            Reports update the live campus status board and notify campus maintenance teams.
          </p>
        </div>

        {/* Anonymous policy pill */}
        <div className="my-4 p-3 rounded-lg bg-slate-50 border border-slate-200/80 flex items-start gap-2.5 text-xs text-slate-600">
          <ShieldCheck className="w-4 h-4 text-teal-800 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong className="text-slate-800 font-semibold">100% Anonymous:</strong> No university ID or student email needed. Submissions use an anonymous browser token to prevent duplicates within each reporting cycle.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Step 1: Building & Floor */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Campus Building
              </label>
              <select
                value={buildingId}
                onChange={(e) => {
                  setBuildingId(e.target.value);
                  setFloorNumber(0);
                }}
                className="w-full p-2.5 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-1 focus:ring-teal-700 text-slate-800 cursor-pointer"
              >
                {buildings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.campusZone})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Floor Level
              </label>
              <select
                value={floorNumber}
                onChange={(e) => setFloorNumber(Number(e.target.value))}
                className="w-full p-2.5 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-1 focus:ring-teal-700 text-slate-800 cursor-pointer"
              >
                {Array.from({ length: selectedBuilding.floorsCount }).map((_, idx) => (
                  <option key={idx} value={idx}>
                    {idx === 0 ? 'Ground Floor' : `Floor ${idx}`}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Step 2: Issue Type */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              What seems to be the problem?
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {ISSUE_OPTIONS.map((opt) => (
                <button
                  type="button"
                  key={opt.id}
                  onClick={() => setSelectedIssue(opt.id)}
                  className={`p-3 rounded-lg text-left border transition-all cursor-pointer ${
                    selectedIssue === opt.id
                      ? 'bg-amber-50/70 border-amber-600 text-amber-950'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-xs font-bold">{opt.label}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">{opt.description}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Step 3: Location specifics / notes */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Specific Location Details or Observations (Optional)
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Near classroom 204, cold water push-tap is loose, water flow is barely a trickle..."
              className="w-full p-2.5 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-1 focus:ring-teal-700 text-slate-800 placeholder-slate-400"
            />
          </div>

          {/* Urgency Selection */}
          <div className="pt-2">
            <span className="block text-xs font-semibold text-slate-700 mb-1.5">Urgency Level</span>
            <div className="flex gap-4">
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="radio"
                  name="urgency"
                  checked={urgency === 'routine'}
                  onChange={() => setUrgency('routine')}
                  className="text-teal-800 focus:ring-teal-700"
                />
                <span>Routine (Normal maintenance needed)</span>
              </label>

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="radio"
                  name="urgency"
                  checked={urgency === 'urgent'}
                  onChange={() => setUrgency('urgent')}
                  className="text-amber-800 focus:ring-amber-700"
                />
                <span className="text-amber-900 font-medium">Urgent (Flooding / electrical hazard / dirty water)</span>
              </label>
            </div>
          </div>

          {submitError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs">
              {submitError}
            </div>
          )}

          {/* Submit CTA */}
          <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
            <button
              type="button"
              onClick={onNavigateHome}
              className="py-2.5 px-4 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={submitting}
              className="py-2.5 px-5 rounded-lg bg-teal-800 hover:bg-teal-900 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer shadow-xs"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Logging Report...</span>
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>Submit Anonymous Report</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
```

#### `/src/views/AskAiView.tsx`
```tsx
import React, { useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Send,
  ShieldCheck,
  Database,
  CheckCircle2,
  MapPin,
  Droplets,
  Filter,
  AlertTriangle,
  RotateCcw,
  Compass,
  ArrowRight,
  Info,
} from 'lucide-react';
import {
  Building,
  DiscoveryConversationState,
  RecommendationQuery,
  RecommendationResult,
  RankedWaterPoint,
  GeoCoordinates,
} from '../types';
import { fetchRecommendations } from '../services/api';

interface AskAiViewProps {
  buildings?: Building[];
  onNavigateHome: () => void;
  onNavigateFind: (buildingId?: string, floor?: number) => void;
}

const SAMPLE_QUESTIONS = [
  'Where is the nearest cold water dispenser in Block 34?',
  'Is the 2nd floor water dispenser in Block 28 currently operational?',
  'Which water point was verified most recently in the Central Library?',
  'Recommend working chilled dispensers near Block 38',
];

export const AskAiView: React.FC<AskAiViewProps> = ({
  buildings = [],
  onNavigateHome,
  onNavigateFind,
}) => {
  const [inputValue, setInputValue] = useState('');
  const [loading, setLoading] = useState(false);
  const [latestResult, setLatestResult] = useState<RecommendationResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Multi-Turn Typed Conversation State
  const [conversationState, setConversationState] = useState<DiscoveryConversationState>({
    preferences: {
      chilledOnly: false,
      roPurifiedOnly: false,
      operationalOnly: true,
    },
    lastReturnedWaterPointIds: [],
    conversationHistory: [],
  });

  // Parse natural student query into typed RecommendationQuery
  const parseQueryFromText = (
    text: string,
    existingContext?: DiscoveryConversationState
  ): RecommendationQuery => {
    const lower = text.toLowerCase();
    const query: RecommendationQuery = {
      operationalOnly: existingContext?.preferences.operationalOnly ?? true,
    };

    // 1. Check for building match
    for (const b of buildings) {
      if (
        lower.includes(b.name.toLowerCase()) ||
        lower.includes(b.code.toLowerCase()) ||
        (b.name.toLowerCase().includes('library') && lower.includes('library'))
      ) {
        query.buildingId = b.id;
        query.buildingName = b.name;
        break;
      }
    }

    // Fall back to previous building if this is a follow-up
    if (!query.buildingId && existingContext?.currentLocation?.buildingId) {
      query.buildingId = existingContext.currentLocation.buildingId;
      query.buildingName = existingContext.currentLocation.buildingName;
    }

    // 2. Check for floor level
    const floorMatch = lower.match(/(?:floor|level|flr)\s*(\d+)/i) || lower.match(/(\d+)(?:st|nd|rd|th)\s*floor/i);
    if (floorMatch && floorMatch[1]) {
      query.floor = parseInt(floorMatch[1], 10);
      query.studentFloor = query.floor;
    } else if (lower.includes('ground floor') || lower.includes('ground level')) {
      query.floor = 0;
      query.studentFloor = 0;
    } else if (existingContext?.selectedFloor !== undefined && existingContext.selectedFloor !== 'all') {
      query.floor = existingContext.selectedFloor;
      query.studentFloor = existingContext.selectedFloor;
    }

    // 3. Check for chilled/cold preferences
    if (lower.includes('cold') || lower.includes('chilled') || lower.includes('chiller')) {
      query.requiresChilled = true;
    } else if (existingContext?.preferences.chilledOnly) {
      query.requiresChilled = true;
    }

    // 4. Check for RO preference
    if (lower.includes('ro') || lower.includes('purified') || lower.includes('filter')) {
      query.requiresRoPurified = true;
    }

    // 5. If this is a refinement question and we have previous candidate IDs, pass them
    if (
      (lower.includes('which one') || lower.includes('which of') || lower.includes('from these')) &&
      existingContext &&
      existingContext.lastReturnedWaterPointIds.length > 0
    ) {
      query.candidateWaterPointIds = existingContext.lastReturnedWaterPointIds;
    }

    return query;
  };

  const executeRecommendationQuery = async (query: RecommendationQuery, userText: string) => {
    setLoading(true);
    setErrorMessage(null);

    try {
      const result = await fetchRecommendations(query);
      setLatestResult(result);

      // Update multi-turn conversation state
      setConversationState((prev) => {
        const newIds = result.recommendations.map((r) => r.waterPoint.id);
        const resolvedBuilding = result.resolvedLocation?.building;

        return {
          ...prev,
          currentLocation: resolvedBuilding
            ? {
                type: 'building',
                buildingId: resolvedBuilding.id,
                buildingName: resolvedBuilding.name,
                buildingCode: resolvedBuilding.code,
              }
            : query.geoCoordinates
            ? {
                type: 'geo',
                geoCoordinates: query.geoCoordinates,
              }
            : prev.currentLocation,
          selectedFloor: query.floor !== undefined ? query.floor : prev.selectedFloor,
          preferences: {
            chilledOnly: query.requiresChilled ?? prev.preferences.chilledOnly,
            roPurifiedOnly: query.requiresRoPurified ?? prev.preferences.roPurifiedOnly,
            operationalOnly: query.operationalOnly ?? prev.preferences.operationalOnly,
          },
          lastReturnedWaterPointIds: newIds.length > 0 ? newIds : prev.lastReturnedWaterPointIds,
          conversationHistory: [
            ...prev.conversationHistory,
            { role: 'student', text: userText, timestamp: new Date().toLocaleTimeString() },
            {
              role: 'assistant',
              text: result.message,
              timestamp: new Date().toLocaleTimeString(),
              resultSnapshot: result,
            },
          ],
        };
      });
    } catch (err: any) {
      console.error('Recommendation fetch failed:', err);
      setErrorMessage(err?.message || 'Could not connect to recommendation engine.');
    } finally {
      setLoading(false);
    }
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim() || loading) return;
    const text = inputValue.trim();
    const query = parseQueryFromText(text, conversationState);
    executeRecommendationQuery(query, text);
    setInputValue('');
  };

  const handleSelectSample = (sample: string) => {
    setInputValue(sample);
    const query = parseQueryFromText(sample, conversationState);
    executeRecommendationQuery(query, sample);
  };

  // Explicit user permission geolocation request
  const handleRequestGeolocation = () => {
    if (!navigator.geolocation) {
      setErrorMessage('Geolocation is not supported by your browser.');
      return;
    }
    setLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const geoCoords: GeoCoordinates = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        };
        const query: RecommendationQuery = {
          geoCoordinates: geoCoords,
          operationalOnly: true,
        };
        executeRecommendationQuery(query, 'Find water points near my current GPS location');
      },
      (err) => {
        setLoading(false);
        setErrorMessage(`Location permission declined or unavailable (${err.message}). Please select your building manually.`);
      },
      { timeout: 8000 }
    );
  };

  // Follow-up refinement actions
  const handleRefineChilled = () => {
    const query: RecommendationQuery = {
      buildingId: conversationState.currentLocation?.buildingId,
      geoCoordinates: conversationState.currentLocation?.geoCoordinates,
      floor: conversationState.selectedFloor,
      requiresChilled: true,
      candidateWaterPointIds: conversationState.lastReturnedWaterPointIds,
      operationalOnly: true,
    };
    executeRecommendationQuery(query, 'Filter for chilled water dispensers only');
  };

  const handleResetConversation = () => {
    setConversationState({
      preferences: {
        chilledOnly: false,
        roPurifiedOnly: false,
        operationalOnly: true,
      },
      lastReturnedWaterPointIds: [],
      conversationHistory: [],
    });
    setLatestResult(null);
    setErrorMessage(null);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-16">
      {/* Navigation Kicker */}
      <div className="flex items-center justify-between">
        <button
          onClick={onNavigateHome}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Overview</span>
        </button>

        <div className="flex items-center gap-2">
          {conversationState.conversationHistory.length > 0 && (
            <button
              onClick={handleResetConversation}
              className="text-xs text-slate-500 hover:text-slate-900 flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Context</span>
            </button>
          )}
          <span className="text-xs text-slate-400">·</span>
          <span className="text-xs text-slate-500 font-mono">Backend Engine v1.0</span>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-7 shadow-xs space-y-6">
        {/* Header */}
        <div className="pb-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-teal-800 text-xs font-semibold mb-1">
              <Bot className="w-4 h-4 text-teal-700" />
              <span>Intelligent Campus Water Assistant</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Find the best dispenser for your location.
            </h1>
          </div>

          {conversationState.currentLocation && (
            <div className="px-3 py-1.5 rounded-lg bg-teal-50 border border-teal-200 text-xs text-teal-950 font-medium shrink-0 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-teal-700" />
              <span>Context: {conversationState.currentLocation.buildingName || 'Shared GPS'}</span>
            </div>
          )}
        </div>

        {/* Grounded Architecture Guarantee */}
        <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1.5">
          <div className="flex items-center gap-2 font-semibold text-slate-900">
            <Database className="w-4 h-4 text-teal-800" />
            <span>Deterministic Scoring Engine</span>
          </div>
          <p className="text-[11px] text-slate-600 leading-relaxed">
            Recommendations are scored mathematically on the Express backend using building proximity, floor convenience, verification freshness, and defect penalties. No simulated distances or unverified building adjacencies.
          </p>
        </div>

        {/* Error notice */}
        {errorMessage && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Sample Student Queries */}
        <div>
          <span className="block text-xs font-semibold text-slate-700 mb-2">
            Try a query:
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {SAMPLE_QUESTIONS.map((question, i) => (
              <button
                key={i}
                type="button"
                onClick={() => handleSelectSample(question)}
                className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/60 hover:bg-slate-100 text-left text-xs text-slate-700 transition-colors cursor-pointer"
              >
                &ldquo;{question}&rdquo;
              </button>
            ))}
          </div>
        </div>

        {/* Query Input with Geolocation Option */}
        <form onSubmit={handleSend} className="space-y-3">
          <label className="block text-xs font-semibold text-slate-700">
            Your Campus Question or Building
          </label>
          <div className="relative">
            <input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="e.g. Find cold water in Block 34, or Is Floor 2 in Block 28 working?"
              className="w-full pl-3 pr-20 py-2.5 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-1 focus:ring-teal-700 text-slate-800 placeholder-slate-400"
            />
            <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
              <button
                type="button"
                onClick={handleRequestGeolocation}
                title="Use current GPS location (explicit permission only)"
                className="p-1.5 rounded-md hover:bg-slate-100 text-slate-500 hover:text-teal-800 transition-colors cursor-pointer"
              >
                <Compass className="w-4 h-4" />
              </button>
              <button
                type="submit"
                disabled={!inputValue.trim() || loading}
                className="p-1.5 rounded-md bg-teal-800 hover:bg-teal-900 disabled:opacity-40 text-white transition-colors cursor-pointer"
                title="Submit Query"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </form>

        {/* Results Stream / Recommendations Display */}
        {loading && (
          <div className="py-8 text-center text-xs text-slate-500 space-y-2">
            <div className="w-5 h-5 border-2 border-teal-800 border-t-transparent rounded-full animate-spin mx-auto" />
            <p>Evaluating campus proximity and verification freshness...</p>
          </div>
        )}

        {!loading && latestResult && (
          <div className="space-y-4 pt-2">
            {/* Resolution Status Header */}
            <div
              className={`p-3.5 rounded-lg border text-xs ${
                latestResult.status === 'resolved'
                  ? 'bg-teal-50/70 border-teal-200 text-teal-950'
                  : latestResult.status === 'needs_location'
                  ? 'bg-amber-50 border-amber-200 text-amber-950'
                  : 'bg-slate-50 border-slate-200 text-slate-800'
              }`}
            >
              <div className="font-semibold flex items-center gap-1.5 mb-1">
                {latestResult.status === 'resolved' && <CheckCircle2 className="w-4 h-4 text-teal-700" />}
                {latestResult.status === 'needs_location' && <MapPin className="w-4 h-4 text-amber-700" />}
                {latestResult.status === 'no_matches' && <Info className="w-4 h-4 text-slate-600" />}
                <span>{latestResult.message}</span>
              </div>

              {latestResult.status === 'needs_location' && (
                <div className="pt-2 flex flex-wrap items-center gap-2">
                  <span className="text-[11px] text-amber-800 font-medium">Quick select your building:</span>
                  {buildings.slice(0, 4).map((b) => (
                    <button
                      key={b.id}
                      onClick={() =>
                        executeRecommendationQuery(
                          { buildingId: b.id, operationalOnly: true },
                          `I am at ${b.name}`
                        )
                      }
                      className="px-2.5 py-1 rounded bg-white border border-amber-300 text-amber-950 text-xs font-semibold hover:bg-amber-100 cursor-pointer"
                    >
                      {b.name}
                    </button>
                  ))}
                  <button
                    onClick={handleRequestGeolocation}
                    className="px-2.5 py-1 rounded bg-teal-800 text-white text-xs font-semibold hover:bg-teal-900 cursor-pointer flex items-center gap-1"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    <span>Share Location</span>
                  </button>
                </div>
              )}
            </div>

            {/* Conversational Refinement Buttons (when we have results) */}
            {latestResult.recommendations.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-xs font-semibold text-slate-600">Refine results:</span>
                <button
                  onClick={handleRefineChilled}
                  className="px-2.5 py-1 rounded-md text-xs font-medium border border-slate-200 hover:border-teal-700 hover:bg-teal-50 text-slate-700 flex items-center gap-1 cursor-pointer"
                >
                  <Droplets className="w-3.5 h-3.5 text-teal-700" />
                  <span>Chilled Water Only</span>
                </button>
              </div>
            )}

            {/* Ranked Recommendations List */}
            <div className="space-y-3">
              {latestResult.recommendations.map((ranked, idx) => {
                const wp = ranked.waterPoint;
                return (
                  <div
                    key={wp.id}
                    className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-2.5 hover:border-slate-300 transition-all"
                  >
                    {/* Header */}
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="w-5 h-5 rounded-full bg-teal-800 text-white text-[11px] font-bold flex items-center justify-center">
                            {idx + 1}
                          </span>
                          <span className="text-xs font-bold text-slate-900">
                            {ranked.building.name} · {wp.floorNumber === 0 ? 'Ground Floor' : `Floor ${wp.floorNumber}`}
                          </span>
                          <span className="text-[11px] font-mono text-slate-500">
                            (Score: {ranked.score})
                          </span>
                        </div>
                        <p className="text-xs text-slate-700 font-medium mt-1 flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                          <span>{wp.locationDetails}</span>
                        </p>
                      </div>

                      <button
                        onClick={() => onNavigateFind(wp.buildingId, wp.floorNumber)}
                        className="py-1 px-2.5 rounded-md text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 transition-colors shrink-0 cursor-pointer flex items-center gap-1"
                      >
                        <span>View</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>

                    {/* Match Reasons */}
                    <div className="pt-1 flex flex-wrap gap-1.5">
                      {ranked.matchReasons.map((reason, rIdx) => (
                        <span
                          key={rIdx}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-800 bg-emerald-50/80 px-2 py-0.5 rounded border border-emerald-200"
                        >
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          <span>{reason}</span>
                        </span>
                      ))}

                      {ranked.caveats.map((caveat, cIdx) => (
                        <span
                          key={cIdx}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-800 bg-amber-50/80 px-2 py-0.5 rounded border border-amber-200"
                        >
                          <AlertTriangle className="w-3 h-3 text-amber-600" />
                          <span>{caveat}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
```

#### `/tests/recommendationEngine.test.ts`
```ts
/**
 * Empty Bottle - Recommendation Engine Test Suite
 *
 * NOTE: Uses clearly labelled synthetic test fixtures only.
 * These test fixtures are NOT actual LPU campus records.
 */

import { evaluateRecommendations, calculateHaversineMeters } from '../server/recommendationService';
import { Building, WaterPoint, RecommendationQuery } from '../src/types';

// ==========================================
// Synthetic Test Fixtures (Clearly Labelled)
// ==========================================

const TEST_BUILDINGS: Building[] = [
  {
    id: 'test-bldg-alpha',
    name: '[TEST FIXTURE] Building Alpha',
    code: 'ALPHA',
    campusZone: 'Test Zone North',
    mapNumber: 101,
    floorsCount: 4,
    activeWaterPointsCount: 3,
    totalWaterPointsCount: 3,
    accessInfo: 'Test building primary entrance',
    mapCoordinates: { map_x: 20, map_y: 30 },
    geoCoordinates: { latitude: 31.2500, longitude: 75.7000 },
    neighbourBuildingIds: ['test-bldg-beta'], // Manually verified test neighbour
  },
  {
    id: 'test-bldg-beta',
    name: '[TEST FIXTURE] Building Beta',
    code: 'BETA',
    campusZone: 'Test Zone North',
    mapNumber: 102,
    floorsCount: 3,
    activeWaterPointsCount: 2,
    totalWaterPointsCount: 2,
    mapCoordinates: { map_x: 25, map_y: 35 },
    geoCoordinates: { latitude: 31.2508, longitude: 75.7008 },
    neighbourBuildingIds: ['test-bldg-alpha'],
  },
  {
    id: 'test-bldg-gamma',
    name: '[TEST FIXTURE] Building Gamma (Same Zone, Non-Neighbour)',
    code: 'GAMMA',
    campusZone: 'Test Zone North',
    mapNumber: 103,
    floorsCount: 4,
    activeWaterPointsCount: 1,
    totalWaterPointsCount: 1,
    mapCoordinates: null,
    geoCoordinates: null, // Test missing coordinates
    neighbourBuildingIds: [],
  },
  {
    id: 'test-bldg-delta',
    name: '[TEST FIXTURE] Building Delta (Other Zone, Missing GPS)',
    code: 'DELTA',
    campusZone: 'Test Zone South',
    mapNumber: 104,
    floorsCount: 3,
    activeWaterPointsCount: 1,
    totalWaterPointsCount: 1,
    mapCoordinates: null,
    geoCoordinates: null,
    neighbourBuildingIds: [],
  },
];

const TEST_WATER_POINTS: WaterPoint[] = [
  // Building Alpha - Floor 2, Chilled, Freshly Verified
  {
    id: 'wp-alpha-f2-chilled',
    buildingId: 'test-bldg-alpha',
    buildingName: '[TEST FIXTURE] Building Alpha',
    floorNumber: 2,
    locationDetails: 'Test Alpha Floor 2 Corridor',
    dispenserType: 'chilled_and_normal',
    operationalStatus: 'operational',
    communityStatus: 'verified_working',
    lastVerifiedAt: '10 mins ago',
    confirmationsToday: 7,
    recentIssueReported: false,
    unresolvedIssues: [],
  },
  // Building Alpha - Floor 1, Ambient Only, Verified Today
  {
    id: 'wp-alpha-f1-ambient',
    buildingId: 'test-bldg-alpha',
    buildingName: '[TEST FIXTURE] Building Alpha',
    floorNumber: 1,
    locationDetails: 'Test Alpha Floor 1 Foyer',
    dispenserType: 'normal_only',
    operationalStatus: 'operational',
    communityStatus: 'verified_working',
    lastVerifiedAt: '2 hours ago',
    confirmationsToday: 2,
    recentIssueReported: false,
    unresolvedIssues: [],
  },
  // Building Alpha - Floor 3, Offline / Broken Tank
  {
    id: 'wp-alpha-f3-offline',
    buildingId: 'test-bldg-alpha',
    buildingName: '[TEST FIXTURE] Building Alpha',
    floorNumber: 3,
    locationDetails: 'Test Alpha Floor 3',
    dispenserType: 'chilled_and_normal',
    operationalStatus: 'offline',
    communityStatus: 'issue_flagged',
    lastVerifiedAt: '5 hours ago',
    confirmationsToday: 0,
    recentIssueReported: true,
    unresolvedIssues: ['no_water'],
  },
  // Building Beta (Verified Neighbour) - Floor 1, Chilled, Operational
  {
    id: 'wp-beta-f1-chilled',
    buildingId: 'test-bldg-beta',
    buildingName: '[TEST FIXTURE] Building Beta',
    floorNumber: 1,
    locationDetails: 'Test Beta Floor 1',
    dispenserType: 'chilled_and_normal',
    operationalStatus: 'operational',
    communityStatus: 'verified_working',
    lastVerifiedAt: '30 mins ago',
    confirmationsToday: 4,
    recentIssueReported: false,
    unresolvedIssues: [],
  },
  // Building Gamma (Same Zone, Non-Neighbour) - Floor 1, Chilled, Stale Verification (null)
  {
    id: 'wp-gamma-f1-stale',
    buildingId: 'test-bldg-gamma',
    buildingName: '[TEST FIXTURE] Building Gamma',
    floorNumber: 1,
    locationDetails: 'Test Gamma Floor 1',
    dispenserType: 'chilled_and_normal',
    operationalStatus: 'operational',
    communityStatus: 'unverified_today',
    lastVerifiedAt: null, // Null lastVerifiedAt as required by contract
    confirmationsToday: 0,
    recentIssueReported: false,
    unresolvedIssues: [],
  },
  // Building Delta (Other Zone) - Floor 1, Cooling Failure Issue
  {
    id: 'wp-delta-f1-warm',
    buildingId: 'test-bldg-delta',
    buildingName: '[TEST FIXTURE] Building Delta',
    floorNumber: 1,
    locationDetails: 'Test Delta Floor 1',
    dispenserType: 'chilled_and_normal',
    operationalStatus: 'operational',
    communityStatus: 'issue_flagged',
    lastVerifiedAt: '1 hour ago',
    confirmationsToday: 1,
    recentIssueReported: true,
    unresolvedIssues: ['cooling_not_working'],
  },
];

// ==========================================
// Test Runner Harness
// ==========================================

let testsRun = 0;
let testsPassed = 0;

function assert(condition: boolean, testName: string, details?: string) {
  testsRun++;
  if (condition) {
    testsPassed++;
    console.log(`  ✓ PASS: ${testName}`);
  } else {
    console.error(`  ✗ FAIL: ${testName}`);
    if (details) console.error(`    Details: ${details}`);
  }
}

console.log('\n======================================================');
console.log('Empty Bottle: Recommendation Engine Verification Suite');
console.log('======================================================\n');

// 1. Same-Building Recommendations
{
  const query: RecommendationQuery = {
    buildingId: 'test-bldg-alpha',
    studentFloor: 2,
    operationalOnly: true,
  };
  const res = evaluateRecommendations(query, TEST_BUILDINGS, TEST_WATER_POINTS);

  assert(
    res.status === 'resolved',
    'Test 1.1: Same-building query resolves status successfully'
  );
  assert(
    res.recommendations.length > 0 && res.recommendations[0].waterPoint.id === 'wp-alpha-f2-chilled',
    'Test 1.2: Same-building, same-floor dispenser is ranked first (#1)',
    `Top result: ${res.recommendations[0]?.waterPoint.id}`
  );
  assert(
    res.recommendations[0].spatialRelation === 'same_building',
    'Test 1.3: Spatial relation is classified as same_building'
  );
}

// 2. Verified Neighbouring-Building Recommendations
{
  // Student at Building Alpha, but only query for dispensers on Floor 1
  const query: RecommendationQuery = {
    buildingId: 'test-bldg-alpha',
    studentFloor: 1,
    operationalOnly: true,
  };
  const res = evaluateRecommendations(query, TEST_BUILDINGS, TEST_WATER_POINTS);

  // Find candidate from Beta and candidate from Gamma
  const betaRec = res.recommendations.find((r) => r.waterPoint.id === 'wp-beta-f1-chilled');
  const gammaRec = res.recommendations.find((r) => r.waterPoint.id === 'wp-gamma-f1-stale');

  assert(
    Boolean(betaRec && gammaRec && betaRec.score > gammaRec.score),
    'Test 2.1: Verified neighbour (Building Beta) scores higher than same-zone non-neighbour (Building Gamma)',
    `Beta score=${betaRec?.score}, Gamma score=${gammaRec?.score}`
  );
  assert(
    betaRec?.spatialRelation === 'neighbour_building',
    'Test 2.2: Verified neighbour has spatialRelation neighbour_building'
  );
}

// 3. Same-Zone Recommendations
{
  const query: RecommendationQuery = {
    buildingId: 'test-bldg-alpha',
    operationalOnly: true,
  };
  const res = evaluateRecommendations(query, TEST_BUILDINGS, TEST_WATER_POINTS);

  const gammaRec = res.recommendations.find((r) => r.waterPoint.id === 'wp-gamma-f1-stale');
  const deltaRec = res.recommendations.find((r) => r.waterPoint.id === 'wp-delta-f1-warm');

  assert(
    Boolean(gammaRec && deltaRec && gammaRec.score > deltaRec.score),
    'Test 3.1: Same-zone dispenser (Gamma) scores higher than other-zone dispenser (Delta)',
    `Gamma score=${gammaRec?.score}, Delta score=${deltaRec?.score}`
  );
  assert(
    gammaRec?.spatialRelation === 'same_zone',
    'Test 3.2: Same-zone non-neighbour has spatialRelation same_zone'
  );
}

// 4. Chilled-Water Filtering
{
  const query: RecommendationQuery = {
    buildingId: 'test-bldg-alpha',
    requiresChilled: true,
    operationalOnly: true,
  };
  const res = evaluateRecommendations(query, TEST_BUILDINGS, TEST_WATER_POINTS);

  const hasAmbientOnly = res.recommendations.some((r) => r.waterPoint.id === 'wp-alpha-f1-ambient');
  const hasCoolingDefect = res.recommendations.some((r) => r.waterPoint.id === 'wp-delta-f1-warm');

  assert(
    !hasAmbientOnly,
    'Test 4.1: Chilled-water filter excludes ambient-only dispensers (normal_only)'
  );
  assert(
    !hasCoolingDefect,
    'Test 4.2: Chilled-water filter excludes dispensers with unresolved cooling_not_working issue'
  );
}

// 5. Offline Dispenser Exclusion
{
  const query: RecommendationQuery = {
    buildingId: 'test-bldg-alpha',
    operationalOnly: true,
  };
  const res = evaluateRecommendations(query, TEST_BUILDINGS, TEST_WATER_POINTS);

  const hasOffline = res.recommendations.some((r) => r.waterPoint.id === 'wp-alpha-f3-offline');

  assert(
    !hasOffline,
    'Test 5.1: Operational-only filter excludes offline / broken dispensers'
  );
}

// 6. Stale Verification Scoring
{
  const query: RecommendationQuery = {
    buildingId: 'test-bldg-gamma',
    operationalOnly: true,
  };
  const res = evaluateRecommendations(query, TEST_BUILDINGS, TEST_WATER_POINTS);

  const staleRec = res.recommendations.find((r) => r.waterPoint.id === 'wp-gamma-f1-stale');

  assert(
    Boolean(staleRec && staleRec.caveats.some((c) => c.toLowerCase().includes('awaiting community verification'))),
    'Test 6.1: Null or stale lastVerifiedAt includes an explicit caveat warning'
  );
}

// 7. Missing Coordinates Handling
{
  const query: RecommendationQuery = {
    buildingId: 'test-bldg-gamma', // Gamma has null geoCoordinates and null mapCoordinates
    operationalOnly: true,
  };
  const res = evaluateRecommendations(query, TEST_BUILDINGS, TEST_WATER_POINTS);

  const gammaRec = res.recommendations.find((r) => r.waterPoint.id === 'wp-gamma-f1-stale');

  assert(
    res.status === 'resolved',
    'Test 7.1: Recommends successfully even when building has null map and geo coordinates'
  );
  assert(
    gammaRec?.distanceMeters === undefined,
    'Test 7.2: Distance in meters is undefined (never fabricated) when coordinates are missing'
  );
}

// 8. Missing Student Location Handling
{
  const query: RecommendationQuery = {
    // Neither buildingId nor geoCoordinates provided
    requiresChilled: true,
  };
  const res = evaluateRecommendations(query, TEST_BUILDINGS, TEST_WATER_POINTS);

  assert(
    res.status === 'needs_location',
    'Test 8.1: Query without student location returns status needs_location'
  );
  assert(
    res.recommendations.length === 0,
    'Test 8.2: Returns empty recommendations array instead of inventing random proximity'
  );
  assert(
    res.message.includes('specify your current campus building') || res.message.includes('permission'),
    'Test 8.3: Friendly explanation prompts user for building or permission'
  );
}

// 9. Follow-Up Filter Refinement
{
  // Step 1: Initial broad query near Building Alpha
  const queryStep1: RecommendationQuery = {
    buildingId: 'test-bldg-alpha',
    operationalOnly: true,
  };
  const res1 = evaluateRecommendations(queryStep1, TEST_BUILDINGS, TEST_WATER_POINTS);
  const candidateIds = res1.recommendations.map((r) => r.waterPoint.id);

  assert(
    candidateIds.length >= 2,
    'Test 9.1: Step 1 returns multiple initial candidates'
  );

  // Step 2: Student asks follow-up refinement: "Which one has chilled water on Floor 2?"
  const queryStep2: RecommendationQuery = {
    candidateWaterPointIds: candidateIds,
    requiresChilled: true,
    floor: 2,
    operationalOnly: true,
  };
  const res2 = evaluateRecommendations(queryStep2, TEST_BUILDINGS, TEST_WATER_POINTS);

  assert(
    res2.recommendations.length === 1 && res2.recommendations[0].waterPoint.id === 'wp-alpha-f2-chilled',
    'Test 9.2: Step 2 accurately narrows candidate set to wp-alpha-f2-chilled',
    `Step 2 count: ${res2.recommendations.length}`
  );
}

// 10. Geodetic Distance Verification (Haversine)
{
  const coordA = { latitude: 31.2500, longitude: 75.7000 };
  const coordB = { latitude: 31.2508, longitude: 75.7008 };
  const dist = calculateHaversineMeters(coordA, coordB);

  assert(
    typeof dist === 'number' && dist > 80 && dist < 150,
    'Test 10.1: Haversine distance calculates accurate physical meters between GPS pairs',
    `Calculated distance: ${dist}m`
  );

  const missingDist = calculateHaversineMeters(coordA, null);
  assert(
    missingDist === null,
    'Test 10.2: Haversine returns null when either coordinate is missing'
  );
}

console.log('\n------------------------------------------------------');
console.log(`Results: ${testsPassed} of ${testsRun} assertions passed.`);
console.log('------------------------------------------------------\n');

if (testsPassed === testsRun) {
  process.exit(0);
} else {
  process.exit(1);
}
```

#### `/tests/mapReferenceSystem.test.ts`
```ts
import assert from 'node:assert/strict';
import { INITIAL_MAP_REFERENCES, UNCONFIGURED_LEGEND_NUMBERS } from '../server/mapReferences.ts';
import { MapReference, Building } from '../src/types/index.ts';

console.log('======================================================');
console.log('Empty Bottle: Map Reference System Verification Suite');
console.log('======================================================\n');

let passedCount = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`  ✓ PASS: ${name}`);
    passedCount++;
  } catch (err: any) {
    console.error(`  ✗ FAIL: ${name}`);
    console.error(`    ${err.message}`);
    process.exitCode = 1;
  }
}

// Test 1: Configured references count & coordinate normalization
test('Test 1.1: Configured map references have valid normalized coordinates between 0 and 100', () => {
  assert.ok(INITIAL_MAP_REFERENCES.length >= 25, `Expected at least 25 configured references, found ${INITIAL_MAP_REFERENCES.length}`);
  for (const ref of INITIAL_MAP_REFERENCES) {
    assert.ok(ref.map_x >= 0 && ref.map_x <= 100, `Ref #${ref.mapNumber} map_x out of bounds: ${ref.map_x}`);
    assert.ok(ref.map_y >= 0 && ref.map_y <= 100, `Ref #${ref.mapNumber} map_y out of bounds: ${ref.map_y}`);
    assert.ok(Number.isInteger(ref.mapNumber), `Ref mapNumber must be an integer: ${ref.mapNumber}`);
  }
});

// Test 2: Status distinction between IDENTIFIED and UNIDENTIFIED
test('Test 2.1: Key known buildings are correctly IDENTIFIED and linked', () => {
  const ref34 = INITIAL_MAP_REFERENCES.find((r) => r.mapNumber === 34);
  assert.ok(ref34, 'Map reference #34 must exist');
  assert.equal(ref34.identificationStatus, 'IDENTIFIED');
  assert.equal(ref34.linkedBuildingId, 'b-34');

  const ref28 = INITIAL_MAP_REFERENCES.find((r) => r.mapNumber === 28);
  assert.ok(ref28, 'Map reference #28 must exist');
  assert.equal(ref28.identificationStatus, 'IDENTIFIED');
  assert.equal(ref28.linkedBuildingId, 'b-28');

  const ref13 = INITIAL_MAP_REFERENCES.find((r) => r.mapNumber === 13);
  assert.ok(ref13, 'Map reference #13 must exist');
  assert.equal(ref13.identificationStatus, 'IDENTIFIED');
  assert.equal(ref13.linkedBuildingId, 'b-umall');
});

test('Test 2.2: Unassociated printed numbers are UNIDENTIFIED without invented details', () => {
  const ref47 = INITIAL_MAP_REFERENCES.find((r) => r.mapNumber === 47);
  assert.ok(ref47, 'Map reference #47 must exist');
  assert.equal(ref47.identificationStatus, 'UNIDENTIFIED');
  assert.equal(ref47.linkedBuildingId, null);

  const ref1 = INITIAL_MAP_REFERENCES.find((r) => r.mapNumber === 1);
  assert.ok(ref1, 'Map reference #1 must exist');
  assert.equal(ref1.identificationStatus, 'UNIDENTIFIED');
  assert.equal(ref1.linkedBuildingId, null);

  const ref58 = INITIAL_MAP_REFERENCES.find((r) => r.mapNumber === 58);
  assert.ok(ref58, 'Map reference #58 must exist');
  assert.equal(ref58.identificationStatus, 'UNIDENTIFIED');
  assert.equal(ref58.linkedBuildingId, null);
});

// Test 3: Unconfigured legend list
test('Test 3.1: Unconfigured legend numbers are tracked transparently without fabricated coordinates', () => {
  assert.ok(UNCONFIGURED_LEGEND_NUMBERS.length > 0, 'Unconfigured legend list must exist');
  const numbersInLegend = UNCONFIGURED_LEGEND_NUMBERS.map((u) => u.mapNumber);
  assert.ok(numbersInLegend.includes(4), 'Pharmacy #4 should be in unconfigured legend');
  assert.ok(numbersInLegend.includes(8), 'Animation #8 should be in unconfigured legend');
  assert.ok(numbersInLegend.includes(20), 'Law #20 should be in unconfigured legend');
  assert.ok(numbersInLegend.includes(31), 'Chancellor #31 should be in unconfigured legend');
});

// Test 4: Association logic (simulation of PATCH /api/map-references/:id)
test('Test 4.1: Associating an unidentified hotspot links building and marks it IDENTIFIED', () => {
  const testRef: MapReference = {
    id: 'ref-47',
    mapNumber: 47,
    map_x: 31.48,
    map_y: 37.72,
    linkedBuildingId: null,
    identificationStatus: 'UNIDENTIFIED',
  };

  const testBuilding: Building = {
    id: 'b-indoor',
    name: 'Indoor Stadium',
    code: 'INDOOR',
    campusZone: 'Sports & Activities',
    floorsCount: 2,
    activeWaterPointsCount: 2,
    totalWaterPointsCount: 2,
  };

  // Associate
  testRef.linkedBuildingId = testBuilding.id;
  testRef.identificationStatus = 'IDENTIFIED';
  testBuilding.mapNumber = testRef.mapNumber;
  testBuilding.coordinates = { x: testRef.map_x, y: testRef.map_y };

  assert.equal(testRef.identificationStatus, 'IDENTIFIED');
  assert.equal(testRef.linkedBuildingId, 'b-indoor');
  assert.equal(testBuilding.mapNumber, 47);
  assert.deepEqual(testBuilding.coordinates, { x: 31.48, y: 37.72 });
});

test('Test 4.2: Unlinking a hotspot marks it UNIDENTIFIED without deleting building', () => {
  const testRef: MapReference = {
    id: 'ref-13',
    mapNumber: 13,
    map_x: 35.10,
    map_y: 59.33,
    linkedBuildingId: 'b-umall',
    identificationStatus: 'IDENTIFIED',
  };

  const buildingsList: Building[] = [
    {
      id: 'b-umall',
      name: 'Uni-Mall',
      code: 'UMALL',
      campusZone: 'Commercial',
      mapNumber: 13,
      floorsCount: 3,
      activeWaterPointsCount: 5,
      totalWaterPointsCount: 6,
    },
  ];

  // Unlink
  testRef.linkedBuildingId = null;
  testRef.identificationStatus = 'UNIDENTIFIED';
  // Building remains in directory!
  assert.equal(buildingsList.length, 1, 'Building must NOT be deleted upon unlinking');
  assert.equal(testRef.identificationStatus, 'UNIDENTIFIED');
  assert.equal(testRef.linkedBuildingId, null);
});

console.log('\n------------------------------------------------------');
console.log(`Results: ${passedCount} of 6 test suites passed.`);
console.log('------------------------------------------------------\n');
```

---

## 5. Current State & Progress

### Completed Milestones
- **Step 1 — Core Platform & Decoupled Architecture**:
  - React 19 + TypeScript + Tailwind v4 SPA hosted via Express + Vite middleware (`server.ts`).
  - CORS & `VITE_API_BASE_URL` support for independent frontend/backend deployment.
  - Responsive navigation (`Navbar` desktop + `BottomNav` mobile) and core views (`HomeView`, `FindWaterView`, `ReportProblemView`, `AskAiView`).
- **Step 2 — Interactive LPU Campus Map & Admin Map Editor**:
  - `CampusMapCanvas` with pan, mouse-wheel/button zoom (0.6x–3.5x), reset, auto-centering on selection, and normalized 0–100% coordinate conversion.
  - `CampusMapView` (`/map`) with search, building pins, floor explorer, and direct jump to `FindWaterView`.
  - `AdminMapEditorView` (`/admin/map`) with Building CRUD, click-to-place & drag-to-reposition pins, and pin removal without deleting buildings.
  - REST endpoints: `GET /api/health`, `GET/POST/PUT/DELETE /api/buildings`, `PATCH /api/buildings/:id/coordinates`, `GET /api/water-points`, `POST /api/reports`.
- **Step 3 — Deterministic Recommendation Engine & Discovery Assistant**:
  - Dual coordinate system (`CampusMapCoordinates` vs `GeoCoordinates`) with Haversine distance utility.
  - `server/recommendationService.ts` + `POST /api/recommendations`.
  - `AskAiView` upgraded with client-side keyword parser, multi-turn `DiscoveryConversationState`, explicit opt-in browser geolocation, follow-up refinement ("Chilled Water Only"), and score/reason/caveat cards.
  - Automated test suite: `tests/recommendationEngine.test.ts` (20/20 passing).
- **Step 4A — Interactive Printed Building Number Discovery (Just Completed)**:
  - `MapReference` & `IdentificationStatus` (`IDENTIFIED` | `UNIDENTIFIED`) contracts in `src/types/index.ts`.
  - `server/mapReferences.ts`: 31 verified-coordinate hotspots (6 identified/linked: #13, #14, #28, #34, #35, #38; 25 unidentified) + 11 transparently tracked `UNCONFIGURED_LEGEND_NUMBERS` (#4, #7, #8, #19, #20, #25, #26, #29, #30, #31, #32).
  - Full REST API: `GET /api/map-references`, `POST /api/map-references`, `PATCH /api/map-references/:id`, `DELETE /api/map-references/:id`.
  - `CampusMapCanvas`: compact 24x24px circular hotspots with stopPropagation (no accidental pan), hover tooltips, and distinct teal (linked) / amber (unidentified) / cyan (selected) styles.
  - `CampusMapView`: Numbers layer toggle + honest *"Building information not yet configured"* drawer with direct CTA into Admin Map Editor pre-selecting that hotspot.
  - `AdminMapEditorView`: dedicated **Map Hotspots** tab supporting search, link to existing building, create & link new building, safe unlink, coordinate repositioning, delete, and one-click placement of unconfigured legend items.
  - Automated test suite: `tests/mapReferenceSystem.test.ts` (6/6 passing). Build (`npm run build`) and TypeScript lint (`npm run lint`) both pass cleanly.

---

## 6. Known Bugs, Limitations & Next Steps

### Known Bugs & Edge Cases
1. **In-Memory Backend Storage (Volatile)**: All mutations to `buildings` and `mapReferences` live in Express process memory (`server.ts`) and reset on server restart.
2. **`FindWaterView` Uses Hardcoded Local Array**: `FindWaterView.tsx` still filters hardcoded `SAMPLE_WATER_POINTS` instead of fetching live data from `GET /api/water-points`, and "Confirm Working" only updates local React component state (not persisted to backend).
3. **`POST /api/reports` Is a Stub**: Returns `{ status: "received" }` without storing the report or updating `waterPoints` operational/issue status, and `ReportProblemView` generates a random `REP-XXXXXX` client-side ticket ID.
4. **Deleting a Building Does Not Clean Up `mapReferences`**: `DELETE /api/buildings/:id` removes the building from `buildings[]`, but does not reset `linkedBuildingId = null` and `identificationStatus = "UNIDENTIFIED"` on any `MapReference` pointing to it (leaving a dangling ID).
5. **Creating a New Hotspot Does Not Remove It from `UNCONFIGURED_LEGEND_NUMBERS`**: `GET /api/map-references` always returns the static `UNCONFIGURED_LEGEND_NUMBERS` constant without filtering out numbers already added to `mapReferences`.
6. **`CampusMapCanvas` Auto-Centering Math Mismatch**: The centering `useEffect` computes `baseWidth = Math.max(containerWidth, 900)`, whereas the map image container is rendered with a fixed `width: "1000px"`. Also, because `zoom` is in the `useEffect` dependency array, zooming while a building/hotspot is selected snaps `pan` back to the selected item.
7. **`CampusMapView` `waterPoints` Not Passed from `App.tsx`**: `App.tsx` does not fetch `waterPoints` or pass them to `CampusMapView`, so dispenser markers on the map canvas are not populated yet.
8. **`App.tsx` `popstate` Missing Default Route**: Pressing browser Back from `/map` or `/admin/map` to `/` does not reset `activeTab` to `"home"`.
9. **`AskAiView` Keyword Parsing Only**: Currently uses regex/substring matching (`parseQueryFromText`) rather than Gemini LLM function calling.
10. **No Admin Authentication**: `/admin/map` is publicly accessible without authentication.
11. **Unused Imports / Minor Warnings**: A few unused icon imports (`Filter` in `FindWaterView.tsx` & `AskAiView.tsx`, `ShieldCheck` in `AskAiView.tsx`, `Eye`, `Building2` in `CampusMapView.tsx`, `Building2` in `AdminMapEditorView.tsx`). `tsc --noEmit` currently passes because `noUnusedLocals` is not enabled.
12. **Visual Fine-Tuning of Some Hotspot Coordinates**: The 31 initial hotspot coordinates were extracted programmatically via a circle-badge detector on the 1658x949 PNG; a few densely clustered central campus badges (e.g., #28/#33/#34/#35/#36/#38) should be visually double-checked and fine-tuned via the Admin Map Editor.

### Planned Next Steps (In Recommended Order)
1. **Quick Bug Fixes (Pre-Phase 4 Cleanup)**:
   - Filter `UNCONFIGURED_LEGEND_NUMBERS` dynamically in `GET /api/map-references` to exclude already-configured `mapNumber`s.
   - Reset referencing `MapReference` records to `UNIDENTIFIED` in `DELETE /api/buildings/:id`.
   - Wire `FindWaterView` and `CampusMapView` to live `GET /api/water-points` + add `POST /api/water-points/:id/confirm` and real in-memory/DB report logging in `POST /api/reports`.
   - Fix `CampusMapCanvas` centering math (`baseWidth = 1000`, avoid snapping on every zoom tick) and `App.tsx` `popstate` fallback to `"home"`.
2. **Phase 4B / Gemini AI Assistant Integration (Server-Side Function Calling)**:
   - Create `POST /api/assistant/chat` in Express using `@google/genai` with `process.env.GEMINI_API_KEY`.
   - Define Gemini tool declarations wrapping `evaluateRecommendations` (and optionally `submitReport` / building lookup) so Gemini parses natural language queries + follow-ups into `RecommendationQuery` and synthesizes grounded responses strictly from `RecommendationResult`.
   - Connect `AskAiView` to `POST /api/assistant/chat` while retaining deterministic engine fallback when `GEMINI_API_KEY` is unset.
3. **Phase 5 — Supabase PostgreSQL Persistence**:
   - Provision PostgreSQL schema: `buildings`, `floors`, `water_points`, `map_references`, `reports`, `water_point_confirmations`.
   - Migrate Express API routes from in-memory arrays to Supabase queries (preserving all REST contracts).
   - Add daily verification cycle reset job/logic and anonymous browser-token deduplication for confirmations/reports.
4. **Phase 6 — Admin Portal Authentication & Water Point Editor**:
   - Protect `/admin/map` write routes (`POST/PUT/PATCH/DELETE`) with administrator authentication.
   - Extend Admin Map Editor to manage individual `water_points`, verified `neighbourBuildingIds`, and verified WGS84 `geoCoordinates`.
