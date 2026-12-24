import { parserXmlRecette, extrairePdf } from './import-parser.js';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const xml = `<pdf2xml>
<page number="1">
  <fontspec id="0" size="27"/>
  <fontspec id="1" size="18"/>
  <fontspec id="2" size="21"/>
  <text top="10" left="51" font="0"><b>Ingrédients (4 personnes)</b></text>
  <text top="40" left="51" font="1">Pour la sauce</text>
  <text top="60" left="96" font="1"><a href="https://www.academiedugout.fr/ingredients/beurre_825">50 g de beurre</a></text>
  <text top="80" left="96" font="1">½ citron</text>
  <text top="100" left="51" font="1">Ouvrir la liste d'ingrédients</text>
  <text top="130" left="51" font="0"><b>Préparation</b></text>
  <text top="180" left="51" font="2"><b>Étape 1 : Cuisson</b></text>
  <text top="220" left="51" font="1">Faire </text>
  <text top="220" left="90" font="1"><a href="https://example.test">fondre</a></text>
  <text top="240" left="51" font="1">le beurre &amp; le sel.</text>
  <image top="280" left="51" src="/tmp/a.jpg"/>
  <image top="300" left="51" src="/tmp/b.jpg"/>
  <text top="350" left="51" font="2"><b>Étape 2 : Service</b></text>
</page>
<page number="2">
  <text top="10" left="51" font="1">Servir &lt;chaud&gt; &#x26; frais &#33;</text>
  <image top="40" left="51" src="/tmp/c.jpg"/>
</page></pdf2xml>`;

describe('parserXmlRecette', () => {
  it('associe les ingrédients, textes et photos dans l’ordre des pages et positions', () => {
    expect(parserXmlRecette(xml)).toEqual({
      nbPersonnes: 4,
      ingredients: [
        {
          ordre: 1,
          section: 'Pour la sauce',
          quantite: 50,
          unite: 'g',
          nom: 'beurre',
          texteBrut: '50 g de beurre',
        },
        {
          ordre: 2,
          section: 'Pour la sauce',
          quantite: 0.5,
          unite: null,
          nom: 'citron',
          texteBrut: '½ citron',
        },
      ],
      etapes: [
        {
          ordre: 1,
          section: 'Étape 1 : Cuisson',
          instruction: 'Faire fondre le beurre & le sel.',
          photos: ['/tmp/a.jpg', '/tmp/b.jpg'],
        },
        {
          ordre: 2,
          section: 'Étape 2 : Service',
          instruction: 'Servir <chaud> & frais !',
          photos: ['/tmp/c.jpg'],
        },
      ],
    });
  });

  it('conserve une image située avant le premier titre d’étape', () => {
    const avecImage = xml.replace(
      '<text top="180"',
      '<image top="160" left="51" src="/tmp/avant.jpg"/><text top="180"',
    );
    expect(parserXmlRecette(avecImage).etapes[0].photos).toEqual([
      '/tmp/avant.jpg',
      '/tmp/a.jpg',
      '/tmp/b.jpg',
    ]);
  });

  it('reconnaît un titre de grande taille sans balise de gras', () => {
    const sansGras = xml.replace('<b>Étape 1 : Cuisson</b>', 'Cuisson');
    expect(parserXmlRecette(sansGras).etapes[0].section).toBe('Cuisson');
  });

  it('rejette un document sans sections de recette', () => {
    expect(() =>
      parserXmlRecette('<pdf2xml><page number="1"/></pdf2xml>'),
    ).toThrow();
  });
});

it.runIf(Boolean(process.env.RECIPY_PDF_TEST))(
  'extrait un PDF réel avec Poppler',
  async () => {
    const dossier = await mkdtemp(join(tmpdir(), 'recipy-parser-test-'));
    try {
      const recette = await extrairePdf(process.env.RECIPY_PDF_TEST!, dossier);
      expect(recette.nbPersonnes).toBe(4);
      expect(recette.ingredients.length).toBeGreaterThan(0);
      expect(recette.etapes.map((etape) => etape.photos.length)).toEqual([
        0, 0, 2, 1, 1, 1,
      ]);
    } finally {
      await rm(dossier, { recursive: true, force: true });
    }
  },
);
