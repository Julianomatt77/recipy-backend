import {
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AnnuaireUtilisateur } from './auth.types.js';

const DELAI_ANNUAIRE_MS = 5000;

@Injectable()
export class AuthGuard implements CanActivate {
  private readonly annuaireUrl: string;

  constructor(config: ConfigService) {
    this.annuaireUrl = (
      config.get<string>('ANNUAIRE_URL') ?? 'http://127.0.0.1:8000'
    ).replace(/\/$/, '');
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requete = context.switchToHttp().getRequest();
    if (requete.method === 'OPTIONS') {
      return true;
    }

    const entete: unknown = requete.headers?.authorization;
    if (typeof entete !== 'string' || !/^Bearer\s+(.+)$/i.test(entete)) {
      throw new UnauthorizedException('Jeton Bearer manquant');
    }

    const controleur = new AbortController();
    const minuteur = setTimeout(() => controleur.abort(), DELAI_ANNUAIRE_MS);
    let reponse: Response;
    try {
      reponse = await fetch(`${this.annuaireUrl}/verifier-droits`, {
        headers: { Authorization: entete },
        signal: controleur.signal,
      });
    } catch {
      throw new ServiceUnavailableException('Annuaire indisponible');
    } finally {
      clearTimeout(minuteur);
    }

    if (reponse.status === 401) {
      throw new UnauthorizedException('Jeton invalide');
    }
    if (reponse.status === 403) {
      throw new ForbiddenException('Accès refusé');
    }
    if (!reponse.ok) {
      throw new ServiceUnavailableException('Annuaire indisponible');
    }

    let corps: unknown;
    try {
      corps = await reponse.json();
    } catch {
      throw new ServiceUnavailableException('Réponse annuaire invalide');
    }

    const utilisateur = validerReponse(corps);
    if (utilisateur.est_actif !== true) {
      throw new ForbiddenException('Utilisateur désactivé');
    }

    requete.user = utilisateur;
    return true;
  }
}

function validerReponse(corps: unknown): AnnuaireUtilisateur {
  const invalide = () =>
    new ServiceUnavailableException('Réponse annuaire invalide');
  if (typeof corps !== 'object' || corps === null) {
    throw invalide();
  }
  const { error, data } = corps as { error?: unknown; data?: unknown };
  if (error !== false || typeof data !== 'object' || data === null) {
    throw invalide();
  }
  const utilisateur = data as Record<string, unknown>;
  if (
    typeof utilisateur.id !== 'number' ||
    typeof utilisateur.nom_utilisateur !== 'string' ||
    typeof utilisateur.courriel !== 'string' ||
    !Array.isArray(utilisateur.roles) ||
    typeof utilisateur.est_actif !== 'boolean'
  ) {
    throw invalide();
  }
  return data as AnnuaireUtilisateur;
}
