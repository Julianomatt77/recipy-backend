import { basename, extname } from 'node:path';
import { genererSlug } from '../../src/recettes/slug.js';

export interface FichierPdf {
  cheminAbsolu: string;
  cheminRelatif: string;
  taille: number;
}

export interface RecetteGroupee {
  stem: string;
  nomBase: string;
  idExterne: string;
  titre: string;
  slug: string;
  sourceUrl: string;
  categories: string[];
  cheminPdf: string;
}

export function extraireCategorie(cheminRelatif: string): string {
  const [racine, dossier] = cheminRelatif.split(/[\\/]/u);
  if (!racine || !dossier) throw new Error('Catégorie absente');
  if (racine === 'chefs') {
    if (!dossier || !cheminRelatif.split(/[\\/]/u)[2]) {
      throw new Error('Catégorie chef absente');
    }
    return dossier.replace(/_\d+$/u, '');
  }
  return racine;
}

export function parserStem(stem: string): {
  nomBase: string;
  idExterne: string;
  variante: string;
  titre: string;
} {
  const correspondance = stem.match(/^(.+)_(\d+)_(\d+)$/u);
  if (!correspondance) throw new Error(`Stem invalide : ${stem}`);
  const [, nomBase, idExterne, variante] = correspondance;
  const titre = nomBase.replace(/-/gu, ' ');
  return {
    nomBase,
    idExterne,
    variante,
    titre: titre.charAt(0).toLocaleUpperCase('fr') + titre.slice(1),
  };
}

export function regrouperRecettes(fichiers: FichierPdf[]): RecetteGroupee[] {
  const groupes = new Map<
    string,
    {
      informations: ReturnType<typeof parserStem>;
      fichier: FichierPdf;
      categories: Set<string>;
    }
  >();
  for (const fichier of fichiers) {
    const nom = basename(fichier.cheminAbsolu.replace(/\\/gu, '/'));
    if (extname(nom).toLowerCase() !== '.pdf') continue;
    const stem = nom.slice(0, -4);
    const categorie = extraireCategorie(fichier.cheminRelatif);
    const groupe = groupes.get(stem);
    if (groupe) {
      groupe.categories.add(categorie);
      if (
        fichier.taille > groupe.fichier.taille ||
        (fichier.taille === groupe.fichier.taille &&
          fichier.cheminAbsolu.localeCompare(
            groupe.fichier.cheminAbsolu,
            'fr',
          ) < 0)
      ) {
        groupe.fichier = fichier;
      }
    } else {
      groupes.set(stem, {
        informations: parserStem(stem),
        fichier,
        categories: new Set([categorie]),
      });
    }
  }
  // Les collisions sont calculées sur tous les fichiers, avant les filtres CLI.
  const comptes = new Map<string, number>();
  for (const { informations } of groupes.values()) {
    const base = genererSlug(informations.nomBase);
    comptes.set(base, (comptes.get(base) ?? 0) + 1);
  }
  const candidats = [...groupes.entries()].map(([stem, groupe]) => {
    const { nomBase, idExterne, variante, titre } = groupe.informations;
    const base = genererSlug(nomBase);
    const slug =
      (comptes.get(base) ?? 0) > 1
        ? genererSlug(`${nomBase}-${idExterne}`)
        : base;
    return {
      stem,
      nomBase,
      idExterne,
      variante,
      titre,
      slug,
      sourceUrl: `https://www.academiedugout.fr/recettes/${stem}`,
      categories: [...groupe.categories].sort((a, b) =>
        a.localeCompare(b, 'fr'),
      ),
      cheminPdf: groupe.fichier.cheminAbsolu,
    };
  });
  const comptesSlugs = new Map<string, number>();
  for (const candidat of candidats) {
    comptesSlugs.set(candidat.slug, (comptesSlugs.get(candidat.slug) ?? 0) + 1);
  }
  return candidats
    .map(({ variante, ...recette }) => ({
      ...recette,
      slug:
        (comptesSlugs.get(recette.slug) ?? 0) > 1
          ? genererSlug(`${recette.slug}-${variante}`)
          : recette.slug,
    }))
    .sort((a, b) => a.stem.localeCompare(b.stem, 'fr'));
}

export function extraireNomDepuisLienIngredient(
  href: string | null,
): string | null {
  if (!href) return null;
  try {
    const url = new URL(href);
    if (!['academiedugout.fr', 'www.academiedugout.fr'].includes(url.hostname))
      return null;
    const correspondance = url.pathname.match(
      /^\/ingredients\/([^/]+)_\d+\/?$/u,
    );
    if (!correspondance) return null;
    return (
      decodeURIComponent(correspondance[1]).replace(/-/gu, ' ').trim() || null
    );
  } catch {
    return null;
  }
}

export function parserQuantiteEtUnite(texteBrut: string): {
  quantite: number | null;
  unite: string | null;
  nomFallback: string;
} {
  const texte = texteBrut.trim().replace(/\s+/gu, ' ');
  const fractions: Record<string, number> = {
    '½': 0.5,
    '¼': 0.25,
    '¾': 0.75,
    '⅓': 1 / 3,
    '⅔': 2 / 3,
    '⅛': 0.125,
    '⅜': 0.375,
    '⅝': 0.625,
    '⅞': 0.875,
  };
  const nombre = texte.match(/^(\d+\/\d+|\d+(?:[,.]\d+)?|[½¼¾⅓⅔⅛⅜⅝⅞])/u);
  if (!nombre) return { quantite: null, unite: null, nomFallback: texte };
  const valeur = nombre[1];
  const [numerateur, denominateur] = valeur.split('/');
  const quantite =
    fractions[valeur] ??
    (denominateur !== undefined
      ? Number(numerateur) / Number(denominateur)
      : Number(valeur.replace(',', '.')));
  if (!Number.isFinite(quantite) || quantite < 0 || quantite >= 100000000) {
    return { quantite: null, unite: null, nomFallback: texte };
  }
  let reste = texte.slice(valeur.length).trim();
  const uniteMatch = reste.match(
    /^(cuill[èe]res?\s+[àa]\s+(?:soupe|caf[ée]|th[ée])|c\.?\s*[àa]\s*[sc]\.?|kg|mg|g|ml|cl|dl|l|litres?|grammes?|pinc[ée]es?|gousses?|verres?|bottes?|tranches?)(?=\s|$|d['’])/iu,
  );
  const unite = uniteMatch?.[1] ?? null;
  if (uniteMatch) reste = reste.slice(uniteMatch[0].length).trim();
  reste = reste.replace(/^(?:de\s+|d['’])/iu, '').trim();
  return {
    quantite: Math.round((quantite + Number.EPSILON) * 100) / 100,
    unite,
    nomFallback: reste || texte,
  };
}
