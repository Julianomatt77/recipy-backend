import {
  ForbiddenException,
  ServiceUnavailableException,
  UnauthorizedException,
  type ExecutionContext,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthGuard } from './auth.guard.js';

const utilisateur = {
  id: 1,
  nom_utilisateur: 'u',
  courriel: 'u@test.fr',
  roles: ['ROLE_USER'],
  statut: 'actif',
  est_actif: true,
};

type RequeteFactice = {
  method: string;
  headers: Record<string, string>;
  user?: unknown;
};

function creerContexte(requete: RequeteFactice): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => requete,
      getResponse: () => ({}),
    }),
  } as unknown as ExecutionContext;
}

function reponseJson(corps: unknown, status = 200): Response {
  return new Response(JSON.stringify(corps), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('AuthGuard', () => {
  let guard: AuthGuard;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    const config = {
      get: vi.fn((cle: string) =>
        cle === 'ANNUAIRE_URL' ? 'http://annuaire.test' : undefined,
      ),
    } as unknown as ConfigService;
    guard = new AuthGuard(config);
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('laisse passer les requêtes OPTIONS sans appeler l’annuaire', async () => {
    const requete: RequeteFactice = { method: 'OPTIONS', headers: {} };

    await expect(guard.canActivate(creerContexte(requete))).resolves.toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejette en 401 sans en-tête Authorization', async () => {
    const requete: RequeteFactice = { method: 'GET', headers: {} };

    await expect(
      guard.canActivate(creerContexte(requete)),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejette en 401 un en-tête qui n’est pas un Bearer', async () => {
    const requete: RequeteFactice = {
      method: 'GET',
      headers: { authorization: 'Token abc' },
    };

    await expect(
      guard.canActivate(creerContexte(requete)),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('accepte un utilisateur actif et l’attache à la requête', async () => {
    fetchMock.mockResolvedValue(
      reponseJson({ error: false, data: utilisateur }),
    );
    const requete: RequeteFactice = {
      method: 'GET',
      headers: { authorization: 'Bearer jeton' },
    };

    await expect(guard.canActivate(creerContexte(requete))).resolves.toBe(true);

    expect(requete.user).toEqual(utilisateur);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://annuaire.test/verifier-droits');
    expect(options.method).toBeUndefined();
    expect(options.headers).toEqual({ Authorization: 'Bearer jeton' });
    expect(options.signal).toBeInstanceOf(AbortSignal);
  });

  it('retire le slash final de ANNUAIRE_URL', async () => {
    const config = {
      get: vi.fn(() => 'http://annuaire.test/'),
    } as unknown as ConfigService;
    const guardSlash = new AuthGuard(config);
    fetchMock.mockResolvedValue(
      reponseJson({ error: false, data: utilisateur }),
    );

    await guardSlash.canActivate(
      creerContexte({
        method: 'GET',
        headers: { authorization: 'Bearer jeton' },
      }),
    );

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'http://annuaire.test/verifier-droits',
    );
  });

  it('propage un 401 de l’annuaire', async () => {
    fetchMock.mockResolvedValue(reponseJson({ message: 'expiré' }, 401));

    await expect(
      guard.canActivate(
        creerContexte({
          method: 'GET',
          headers: { authorization: 'Bearer jeton' },
        }),
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('propage un 403 de l’annuaire', async () => {
    fetchMock.mockResolvedValue(reponseJson({ message: 'refusé' }, 403));

    await expect(
      guard.canActivate(
        creerContexte({
          method: 'GET',
          headers: { authorization: 'Bearer jeton' },
        }),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejette en 403 un utilisateur désactivé', async () => {
    fetchMock.mockResolvedValue(
      reponseJson({ error: false, data: { ...utilisateur, est_actif: false } }),
    );
    const requete: RequeteFactice = {
      method: 'GET',
      headers: { authorization: 'Bearer jeton' },
    };

    await expect(
      guard.canActivate(creerContexte(requete)),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(requete.user).toBeUndefined();
  });

  it('répond 503 quand l’annuaire est injoignable', async () => {
    fetchMock.mockRejectedValue(new Error('ECONNREFUSED'));

    await expect(
      guard.canActivate(
        creerContexte({
          method: 'GET',
          headers: { authorization: 'Bearer jeton' },
        }),
      ),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('répond 503 quand l’annuaire renvoie une erreur serveur', async () => {
    fetchMock.mockResolvedValue(reponseJson({ message: 'boom' }, 500));

    await expect(
      guard.canActivate(
        creerContexte({
          method: 'GET',
          headers: { authorization: 'Bearer jeton' },
        }),
      ),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('répond 503 quand la réponse n’est pas du JSON', async () => {
    fetchMock.mockResolvedValue(new Response('pas du json', { status: 200 }));

    await expect(
      guard.canActivate(
        creerContexte({
          method: 'GET',
          headers: { authorization: 'Bearer jeton' },
        }),
      ),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('répond 503 quand le corps indique une erreur', async () => {
    fetchMock.mockResolvedValue(
      reponseJson({ error: true, data: utilisateur }),
    );

    await expect(
      guard.canActivate(
        creerContexte({
          method: 'GET',
          headers: { authorization: 'Bearer jeton' },
        }),
      ),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('répond 503 quand data est absent', async () => {
    fetchMock.mockResolvedValue(reponseJson({ error: false }));

    await expect(
      guard.canActivate(
        creerContexte({
          method: 'GET',
          headers: { authorization: 'Bearer jeton' },
        }),
      ),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('répond 503 quand courriel n’est pas une chaîne', async () => {
    fetchMock.mockResolvedValue(
      reponseJson({ error: false, data: { ...utilisateur, courriel: 42 } }),
    );

    await expect(
      guard.canActivate(
        creerContexte({
          method: 'GET',
          headers: { authorization: 'Bearer jeton' },
        }),
      ),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('répond 503 quand roles n’est pas un tableau', async () => {
    fetchMock.mockResolvedValue(
      reponseJson({
        error: false,
        data: { ...utilisateur, roles: 'ROLE_USER' },
      }),
    );

    await expect(
      guard.canActivate(
        creerContexte({
          method: 'GET',
          headers: { authorization: 'Bearer jeton' },
        }),
      ),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('répond 503 quand est_actif n’est pas un booléen', async () => {
    fetchMock.mockResolvedValue(
      reponseJson({ error: false, data: { ...utilisateur, est_actif: 'oui' } }),
    );

    await expect(
      guard.canActivate(
        creerContexte({
          method: 'GET',
          headers: { authorization: 'Bearer jeton' },
        }),
      ),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('répond 503 quand l’annuaire ne répond pas dans les 5 s', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(
      (_url: string, options: RequestInit) =>
        new Promise((_resolve, reject) => {
          options.signal?.addEventListener('abort', () =>
            reject(new Error('aborted')),
          );
        }),
    );

    const promesse = guard.canActivate(
      creerContexte({
        method: 'GET',
        headers: { authorization: 'Bearer jeton' },
      }),
    );
    const attente = expect(promesse).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    await vi.advanceTimersByTimeAsync(5000);

    await attente;
  });
});
