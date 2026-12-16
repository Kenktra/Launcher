import {
  COVER_DATA_VERSION,
  matchAutoCover,
  parseAppCatalogFile,
  parseGameIndexText,
  type AppCoverEntry,
  type CoverData,
} from './catalogData';

interface MatchRequest {
  type: 'match';
  id: number;
  title: string;
}

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<MatchRequest>) => void) | null;
  postMessage: (message: unknown) => void;
};

let dataPromise: Promise<CoverData | null> | null = null;

async function loadData(): Promise<CoverData | null> {
  if (dataPromise) return dataPromise;
  dataPromise = (async () => {
    if (typeof fetch !== 'function') return null;
    const base = import.meta.env.BASE_URL || '/';
    try {
      const [gamesResponse, appsResponse] = await Promise.all([
        fetch(`${base}covers/steam-index.txt?v=${COVER_DATA_VERSION}`),
        fetch(`${base}covers/apps.json?v=${COVER_DATA_VERSION}`),
      ]);
      const games = gamesResponse.ok ? parseGameIndexText(await gamesResponse.text()) : new Map();
      let apps = new Map<string, AppCoverEntry>();
      if (appsResponse.ok) {
        try {
          apps = parseAppCatalogFile(await appsResponse.json());
        } catch {
          apps = new Map();
        }
      }
      return games.size > 0 || apps.size > 0 ? { games, apps } : null;
    } catch {
      return null;
    }
  })();
  return dataPromise;
}

scope.onmessage = (event) => {
  const message = event.data;
  if (!message || message.type !== 'match' || typeof message.id !== 'number') return;
  void loadData()
    .then((data) => {
      const match = data ? matchAutoCover(data, message.title) : null;
      scope.postMessage({ type: 'match-result', id: message.id, match });
    })
    .catch(() => {
      scope.postMessage({ type: 'error', id: message.id, message: 'catalogue indisponible' });
    });
};
