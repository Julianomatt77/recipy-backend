import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import {
  extraireNomDepuisLienIngredient,
  parserQuantiteEtUnite,
} from './import-helpers.js';

export * from './import-helpers.js';

export interface IngredientParse {
  ordre: number;
  section: string | null;
  quantite: number | null;
  unite: string | null;
  nom: string;
  texteBrut: string;
}

export interface EtapeParsee {
  ordre: number;
  section: string | null;
  instruction: string;
  photos: string[];
}

export interface RecetteParsee {
  nbPersonnes: number | null;
  ingredients: IngredientParse[];
  etapes: EtapeParsee[];
}

type Segment = {
  page: number;
  top: number;
  left: number;
  width: number;
  taille: number;
  gras: boolean;
  texte: string;
  lien: string | null;
};

type Image = {
  type: 'image';
  page: number;
  top: number;
  left: number;
  src: string;
};
type Ligne = {
  type: 'texte';
  page: number;
  top: number;
  left: number;
  taille: number;
  gras: boolean;
  texte: string;
  lien: string | null;
};

function decoder(texte: string): string {
  const entites: Record<string, string> = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    nbsp: ' ',
  };
  return texte.replace(
    /&(#x[\da-f]+|#\d+|[a-z]+);/giu,
    (original, valeur: string) => {
      if (valeur[0] !== '#') return entites[valeur] ?? original;
      const hex = valeur[1]?.toLowerCase() === 'x';
      const code = Number.parseInt(valeur.slice(hex ? 2 : 1), hex ? 16 : 10);
      return code >= 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : original;
    },
  );
}

function attributs(texte: string): Record<string, string> {
  return Object.fromEntries(
    [...texte.matchAll(/([\w:-]+)\s*=\s*"([^"]*)"/gu)].map((m) => [
      m[1],
      decoder(m[2]),
    ]),
  );
}

function lireElements(xml: string): (Ligne | Image)[] {
  const segments: Segment[] = [];
  const images: Image[] = [];
  const tailles = new Map<string, number>();
  for (const page of xml.matchAll(/<page\b([^>]*)>([\s\S]*?)<\/page>/gu)) {
    const numero = Number(attributs(page[1]).number);
    const contenu = page[2];
    for (const spec of contenu.matchAll(/<fontspec\b([^>]*?)\/>/gu)) {
      const a = attributs(spec[1]);
      tailles.set(a.id, Number(a.size));
    }
    for (const element of contenu.matchAll(
      /<(text|image)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/gu,
    )) {
      const a = attributs(element[2]);
      const top = Number(a.top);
      const left = Number(a.left);
      if (!Number.isFinite(top) || !Number.isFinite(left)) continue;
      if (element[1] === 'image') {
        if (a.src)
          images.push({ type: 'image', page: numero, top, left, src: a.src });
        continue;
      }
      const contenuTexte = element[3] ?? '';
      segments.push({
        page: numero,
        top,
        left,
        width: Number(a.width ?? 0),
        taille: tailles.get(a.font) ?? 0,
        gras: /<b>/u.test(contenuTexte),
        texte: decoder(contenuTexte.replace(/<[^>]*>/gu, '')),
        lien: decoder(
          contenuTexte.match(/<a\b[^>]*href="([^"]+)"/u)?.[1] ?? '',
        ),
      });
    }
  }
  segments.sort((a, b) => a.page - b.page || a.top - b.top || a.left - b.left);
  const groupes: Segment[][] = [];
  for (const segment of segments) {
    const dernier = groupes.at(-1);
    if (
      dernier &&
      dernier[0].page === segment.page &&
      Math.abs(dernier[0].top - segment.top) <= 4
    ) {
      dernier.push(segment);
    } else {
      groupes.push([segment]);
    }
  }
  const lignes: Ligne[] = groupes.map((groupe) => {
    groupe.sort((a, b) => a.left - b.left);
    let texte = '';
    let precedent: Segment | undefined;
    for (const segment of groupe) {
      if (
        precedent &&
        texte &&
        !/\s$/u.test(texte) &&
        !/^\s|^[,.;:!?]/u.test(segment.texte) &&
        segment.left - (precedent.left + precedent.width) > 1
      )
        texte += ' ';
      texte += segment.texte;
      precedent = segment;
    }
    return {
      type: 'texte',
      page: groupe[0].page,
      top: Math.min(...groupe.map((s) => s.top)),
      left: groupe[0].left,
      taille: groupe[0].taille,
      gras: groupe.some((s) => s.gras),
      texte: texte.replace(/\s+/gu, ' ').trim(),
      lien: groupe.find((s) => s.lien?.includes('/ingredients/'))?.lien ?? null,
    };
  });
  return [...lignes, ...images].sort(
    (a, b) => a.page - b.page || a.top - b.top || a.left - b.left,
  );
}

export function parserXmlRecette(xml: string): RecetteParsee {
  const elements = lireElements(xml);
  const estTexte = (e: Ligne | Image): e is Ligne => e.type === 'texte';
  const indexIngredients = elements.findIndex(
    (e) => estTexte(e) && /^Ingr[ée]dients\b/iu.test(e.texte),
  );
  const indexPreparation = elements.findIndex(
    (e, i) =>
      i > indexIngredients &&
      estTexte(e) &&
      /^Pr[ée]paration\s*$/iu.test(e.texte),
  );
  if (indexIngredients < 0 || indexPreparation < 0)
    throw new Error('Sections ingrédients ou préparation absentes');
  const entete = elements[indexIngredients] as Ligne;
  const preparation = elements[indexPreparation] as Ligne;
  const personnes = entete.texte.match(/\((\d+)\s+personnes?\)/iu);
  const nbPersonnes =
    personnes && Number(personnes[1]) > 0 ? Number(personnes[1]) : null;
  const ingredients: IngredientParse[] = [];
  let section: string | null = null;
  for (const element of elements.slice(
    indexIngredients + 1,
    indexPreparation,
  )) {
    if (!estTexte(element) || !element.texte || element.texte === '☐') continue;
    if (/^Ouvrir la liste d['’]ingr[ée]dients/iu.test(element.texte)) break;
    if (element.left <= entete.left + 20 && !element.lien) {
      section = element.texte;
      continue;
    }
    const { quantite, unite, nomFallback } = parserQuantiteEtUnite(
      element.texte,
    );
    ingredients.push({
      ordre: ingredients.length + 1,
      section,
      quantite,
      unite,
      nom: extraireNomDepuisLienIngredient(element.lien) ?? nomFallback,
      texteBrut: element.texte,
    });
  }

  const etapes: EtapeParsee[] = [];
  let courante: EtapeParsee | undefined;
  let photosAvant: string[] = [];
  const corps = elements.slice(indexPreparation + 1).filter(estTexte);
  const taillesCorps = new Map<number, number>();
  for (const ligne of corps) {
    if (!ligne.gras && ligne.texte)
      taillesCorps.set(ligne.taille, (taillesCorps.get(ligne.taille) ?? 0) + 1);
  }
  const tailleCorps =
    [...taillesCorps].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 18;
  const nouvelleEtape = (titre: string | null): EtapeParsee => {
    const etape = {
      ordre: etapes.length + 1,
      section: titre,
      instruction: '',
      photos: photosAvant,
    };
    photosAvant = [];
    etapes.push(etape);
    return etape;
  };
  // Les images précédant le premier titre restent associées à la première étape.
  for (const element of elements.slice(0, indexPreparation)) {
    if (element.type === 'image') photosAvant.push(element.src);
  }
  for (const element of elements.slice(indexPreparation + 1)) {
    if (element.type === 'image') {
      if (courante) courante.photos.push(element.src);
      else photosAvant.push(element.src);
      continue;
    }
    if (!element.texte || element.texte === '☐') continue;
    if (
      /^(?:Conseils|Variantes|Cette recette est issue du livre|Voir tous les crédits)\b/iu.test(
        element.texte,
      )
    )
      break;
    const titre =
      /^(?:Étape\s+\d+|En amont)\s*:/iu.test(element.texte) ||
      element.taille >= Math.max(tailleCorps + 1, preparation.taille - 8) ||
      (element.gras && element.taille >= tailleCorps + 2);
    if (titre) {
      courante = nouvelleEtape(element.texte);
    } else {
      courante ??= nouvelleEtape(null);
      courante.instruction = [courante.instruction, element.texte]
        .filter(Boolean)
        .join(' ');
    }
  }
  if (photosAvant.length) nouvelleEtape(null);
  return { nbPersonnes, ingredients, etapes };
}

const executer = promisify(execFile);

export async function extrairePdf(
  cheminPdf: string,
  tempDir: string,
): Promise<RecetteParsee> {
  const fichierXml = join(tempDir, 'recette.xml');
  await executer('pdftohtml', ['-xml', '-fmt', 'jpg', cheminPdf, fichierXml]);
  return parserXmlRecette(await readFile(fichierXml, 'utf8'));
}
