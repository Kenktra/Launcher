import { loadCoverCatalog, matchAutoCover, type CoverData } from './catalogData';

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

function loadData(): Promise<CoverData | null> {
  if (!dataPromise) {
    dataPromise = loadCoverCatalog(import.meta.env.BASE_URL || '/').then((data) => {
      // Un échec n'est pas mis en cache : une requête ultérieure pourra réessayer.
      if (!data) dataPromise = null;
      return data;
    });
  }
  return dataPromise;
}

scope.onmessage = (event) => {
  const message = event.data;
  if (!message || message.type !== 'match' || typeof message.id !== 'number') return;
  void loadData()
    .then((data) => {
      if (!data) {
        scope.postMessage({
          type: 'error',
          id: message.id,
          message: 'catalogue indisponible',
        });
        return;
      }
      scope.postMessage({
        type: 'match-result',
        id: message.id,
        match: matchAutoCover(data, message.title),
      });
    })
    .catch(() => {
      scope.postMessage({ type: 'error', id: message.id, message: 'catalogue indisponible' });
    });
};
