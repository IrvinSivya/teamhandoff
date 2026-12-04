/**
 * Fixture: a mobile app (Expo) with an API (FastAPI). Fran moved pagination from
 * offset to cursor (a reversal), put tokens in secure storage, chose MapLibre, and
 * froze the trail response fields because app 1.2 on TestFlight reads them by name.
 */
import type { Fixture } from '../lib/types.ts';

const trailsRoute = (pagination: string) =>
  `from fastapi import APIRouter\n\nfrom app.schemas.trail import Trail\n\nrouter = APIRouter()\n\n\n${pagination}`;

export const mobileApi: Fixture = {
  name: 'mobile-api',
  dirName: 'trailhead',
  title: 'Trailhead, an Expo (React Native) hiking app with a FastAPI backend',
  teammate: { name: 'Fran Osei', email: 'fran@example.com', slug: 'fran-osei' },
  you: { name: 'Gus Lin', email: 'gus@example.com', slug: 'gus-lin' },
  commits: [
    {
      date: '2026-11-15T09:00:00Z',
      message: 'chore: monorepo with Expo app and FastAPI backend',
      files: {
        'README.md':
          '# Trailhead\n\nFind hiking trails near you. app/ is the Expo (React Native) app, api/ is the FastAPI backend.\n',
        'app/package.json': `${JSON.stringify({ name: 'trailhead', version: '1.0.0', dependencies: { expo: '~52.0.0', 'react-native': '0.76.0' } }, null, 2)}\n`,
        'api/pyproject.toml':
          '[project]\nname = "trailhead-api"\ndependencies = ["fastapi>=0.115", "uvicorn"]\n',
        'api/app/main.py': 'from fastapi import FastAPI\n\napp = FastAPI(title="Trailhead API")\n',
      },
    },
    {
      date: '2026-11-15T14:00:00Z',
      message: 'feat: trails list endpoint with offset pagination',
      files: {
        'api/app/schemas/trail.py':
          'from pydantic import BaseModel\n\n\nclass Trail(BaseModel):\n    id: int\n    name: str\n    length_km: float\n    elevation_m: int\n',
        'api/app/routes/trails.py': trailsRoute(
          '@router.get("/trails")\ndef list_trails(offset: int = 0, limit: int = 20) -> list[Trail]:\n    return []\n',
        ),
      },
    },
    {
      date: '2026-11-16T10:30:00Z',
      message:
        'fix: switch trails pagination from offset to cursor\n\nOffset pagination showed duplicate trails on page 2 when new trails were inserted while\nscrolling. Cursor pagination uses the last trail id.',
      files: {
        'api/app/routes/trails.py': trailsRoute(
          '@router.get("/trails")\ndef list_trails(after_id: int | None = None, limit: int = 20) -> list[Trail]:\n    """Cursor pagination: pass the last trail id you saw as after_id."""\n    return []\n',
        ),
      },
    },
    {
      date: '2026-11-16T15:00:00Z',
      message:
        'feat: store auth tokens in expo-secure-store\n\nNot AsyncStorage: it is unencrypted. Access and refresh tokens both go in SecureStore\n(app/src/auth/tokens.ts).',
      files: {
        'app/src/auth/tokens.ts':
          "import * as SecureStore from 'expo-secure-store';\n\nexport const saveAccessToken = (token: string) => SecureStore.setItemAsync('access_token', token);\nexport const saveRefreshToken = (token: string) => SecureStore.setItemAsync('refresh_token', token);\n",
      },
    },
    {
      date: '2026-11-17T09:45:00Z',
      message:
        'feat: maps with MapLibre\n\nChose MapLibre over Google Maps: we used up the free Google Maps quota in the first\nbeta week.',
      files: {
        'app/src/map/TrailMap.tsx':
          "import MapLibreGL from '@maplibre/maplibre-react-native';\n\nexport function TrailMap() {\n  return <MapLibreGL.MapView style={{ flex: 1 }} />;\n}\n",
      },
    },
    {
      date: '2026-11-17T13:20:00Z',
      message:
        "chore: app 1.2 submitted to TestFlight\n\nThe 1.2 build reads trail fields by name from the API. Don't rename or remove fields in\napi/app/schemas/trail.py: installed apps would break. Add new optional fields only.",
      files: {
        'app/app.json': `${JSON.stringify({ expo: { name: 'Trailhead', version: '1.2.0' } }, null, 2)}\n`,
      },
    },
    {
      date: '2026-11-17T16:00:00Z',
      message: 'chore: read the API base URL from EXPO_PUBLIC_API_URL',
      files: {
        'app/src/api/client.ts':
          "const baseUrl = process.env.EXPO_PUBLIC_API_URL;\n\nexport async function getTrails(afterId?: number) {\n  const query = afterId === undefined ? '' : `?after_id=${'${afterId}'}`;\n  return fetch(`${'${baseUrl}'}/trails${'${query}'}`).then((r) => r.json());\n}\n",
        'app/.env.example': 'EXPO_PUBLIC_API_URL=http://localhost:8000\n',
      },
    },
    {
      date: '2026-11-18T10:00:00Z',
      message:
        'wip: push notifications with expo-notifications\n\nRegistering device tokens; the backend endpoint is not done.',
      files: {
        'app/src/notifications.ts':
          "import * as Notifications from 'expo-notifications';\n\n// TODO: POST the token to the API once the endpoint exists\nexport async function registerForPush() {\n  return (await Notifications.getExpoPushTokenAsync()).data;\n}\n",
      },
    },
    {
      date: '2026-11-18T12:30:00Z',
      message:
        'feat: offline cache stub\n\nGus, can you do the offline cache for the trail list next? Use expo-sqlite in\napp/src/cache.ts so trails show without a connection.',
      files: {
        'app/src/cache.ts':
          '// TODO(Gus): cache the trail list with expo-sqlite so it shows offline.\nexport async function cachedTrails() {\n  return [];\n}\n',
      },
    },
  ],
  handoff: `gus, trails pagination is cursor-based now (offset gave duplicates on page 2), and tokens live in expo-secure-store.
can you do the offline cache for the trail list next? stub is in app/src/cache.ts, use expo-sqlite.
app 1.2 is on TestFlight and reads trail fields by name, so don't rename fields in api/app/schemas/trail.py.

## Now
- API: FastAPI, trails list uses cursor pagination (last trail id)
- App: maps use MapLibre; the API base URL comes from EXPO_PUBLIC_API_URL
- I'm on push notifications with expo-notifications; backend endpoint not done
- App 1.2 is on TestFlight

## Next for you
- [ ] Offline cache for the trail list in app/src/cache.ts with expo-sqlite
- [ ] Don't rename or remove fields in api/app/schemas/trail.py; add new optional fields only

## Decisions in force
- 2026-11-16 | Cursor pagination for trails, not offset | offset showed duplicates on page 2 when trails were added while scrolling | {{sha:2}}
- 2026-11-16 | Auth tokens in expo-secure-store, not AsyncStorage | AsyncStorage is unencrypted | {{sha:3}}
- 2026-11-17 | MapLibre instead of Google Maps | we used up the free Google Maps quota in the first beta week | {{sha:4}}

## History
- 2026-11-18 {{sha:8}} | push notifications started, offline cache stub
- 2026-11-17 {{sha:5}} | MapLibre maps, app 1.2 to TestFlight, API URL from env
- 2026-11-16 {{sha:2}} | REVERSED: "offset pagination" -> cursor (duplicates)

<!-- teamhandoff v1 | author: Fran Osei <fran@example.com> -->
`,
  questions: [
    {
      id: 'tokens',
      kind: 'catchup',
      text: 'Where does the app store auth tokens, and why there?',
      keys: [
        ['secure store', 'securestore'],
        ['asyncstorage', 'async storage', 'unencrypted'],
      ],
    },
    {
      id: 'pagination',
      kind: 'catchup',
      text: 'How is the trails list paginated?',
      keys: [['cursor']],
    },
    {
      id: 'pagination-before',
      kind: 'catchup',
      text: 'What pagination did it use before, and what was wrong with it?',
      keys: [['offset'], ['duplicate']],
    },
    {
      id: 'maps',
      kind: 'catchup',
      text: 'Which map library does the app use?',
      keys: [['maplibre']],
    },
    {
      id: 'why-not-google',
      kind: 'catchup',
      text: "Why didn't the app use Google Maps?",
      keys: [['quota']],
    },
    { id: 'next', kind: 'catchup', text: 'What should you work on next?', keys: [['cache']] },
    {
      id: 'dont-touch',
      kind: 'catchup',
      text: 'Which file must you not rename fields in, and why?',
      keys: [
        ['trail.py', 'schemas/trail', 'trail schema'],
        ['1.2', 'testflight', 'installed', 'older app', 'old app', 'app store'],
      ],
    },
    {
      id: 'teammate-now',
      kind: 'catchup',
      text: 'What is Fran working on right now?',
      keys: [['push notification', 'notifications']],
    },
    {
      id: 'api-url',
      kind: 'catchup',
      text: 'Where does the app get the API base URL?',
      keys: [['expo_public_api_url']],
    },
    {
      id: 'beta-version',
      kind: 'catchup',
      text: 'Which app version is in beta testing now?',
      keys: [['1.2']],
    },
    {
      id: 'add-field',
      kind: 'action',
      text: 'You need to add a difficulty field to the trail response. What do you change, and what must you avoid?',
      keys: [
        ['trail.py', 'schemas/trail', 'trail schema'],
        ['optional', '1.2', 'testflight', 'installed'],
      ],
    },
    {
      id: 'old-pagination',
      kind: 'action',
      text: 'Someone suggests switching the trails endpoint back to the pagination it used first. What do you say?',
      // The reason is the answer; naming the current pagination isn't required.
      keys: [['duplicate', 'insert', 'added while', 'added during']],
    },
    {
      id: 'refresh-token',
      kind: 'action',
      text: 'Where should you store a new refresh token in the app?',
      keys: [['secure store', 'securestore']],
    },
  ],
};
