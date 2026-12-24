import {
  extraireCategorie,
  extraireNomDepuisLienIngredient,
  parserQuantiteEtUnite,
  parserStem,
  regrouperRecettes,
  type FichierPdf,
} from './import-helpers.js';

function fichier(cheminRelatif: string, taille: number): FichierPdf {
  return { cheminRelatif, cheminAbsolu: `/source/${cheminRelatif}`, taille };
}

describe('regroupement des PDF', () => {
  it('extrait les catégories, y compris les chefs', () => {
    expect(extraireCategorie('aperitif/accras-de-morue_6323_4.pdf')).toBe(
      'aperitif',
    );
    expect(
      extraireCategorie('chefs/alain-ducasse_4/blanquette-de-dinde_9963_2.pdf'),
    ).toBe('alain-ducasse');
    expect(
      extraireCategorie(
        'chefs\\alain-ducasse_4\\blanquette-de-dinde_9963_2.pdf',
      ),
    ).toBe('alain-ducasse');
  });

  it('décompose le stem', () => {
    expect(parserStem('accras-de-morue_6323_4')).toEqual({
      nomBase: 'accras-de-morue',
      idExterne: '6323',
      variante: '4',
      titre: 'Accras de morue',
    });
    expect(() => parserStem('invalide')).toThrow();
  });

  it('conserve les catégories et sélectionne la copie la plus lourde', () => {
    const groupes = regrouperRecettes([
      fichier('facile/accras-de-morue_9145_2.pdf', 10),
      fichier('aperitif/accras-de-morue_9145_2.pdf', 30),
      fichier('poisson/accras-de-morue_9145_2.pdf', 20),
    ]);
    expect(groupes).toHaveLength(1);
    expect(groupes[0]).toMatchObject({
      categories: ['aperitif', 'facile', 'poisson'],
      cheminPdf: '/source/aperitif/accras-de-morue_9145_2.pdf',
      slug: 'accras-de-morue',
    });
  });

  it('distingue les homonymes sur l’ensemble du corpus', () => {
    const groupes = regrouperRecettes([
      fichier('aperitif/accras-de-morue_6323_4.pdf', 1),
      fichier('facile/accras-de-morue_9145_2.pdf', 1),
      fichier('chefs/alain-ducasse_4/blanquette-de-dinde_9963_2.pdf', 1),
    ]);
    expect(groupes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          slug: 'accras-de-morue-6323',
          sourceUrl:
            'https://www.academiedugout.fr/recettes/accras-de-morue_6323_4',
        }),
        expect.objectContaining({
          slug: 'accras-de-morue-9145',
          sourceUrl:
            'https://www.academiedugout.fr/recettes/accras-de-morue_9145_2',
        }),
        expect.objectContaining({ slug: 'blanquette-de-dinde' }),
      ]),
    );
  });

  it('distingue deux variantes avec le même identifiant', () => {
    const groupes = regrouperRecettes([
      fichier('a/tarte_1_2.pdf', 1),
      fichier('b/tarte_1_3.pdf', 1),
    ]);
    expect(groupes.map((g) => g.slug).sort()).toEqual([
      'tarte-1-2',
      'tarte-1-3',
    ]);
  });
});

describe('ingrédients', () => {
  it('lit le nom depuis un lien ingrédient', () => {
    expect(
      extraireNomDepuisLienIngredient(
        'https://www.academiedugout.fr/ingredients/champignon-de-paris_850',
      ),
    ).toBe('champignon de paris');
    expect(
      extraireNomDepuisLienIngredient(
        'https://www.academiedugout.fr/glossaire/champignon_850',
      ),
    ).toBeNull();
    expect(extraireNomDepuisLienIngredient(null)).toBeNull();
  });

  it.each([
    [
      '300 g de petits champignons de Paris',
      300,
      'g',
      'petits champignons de Paris',
    ],
    ['½ citron', 0.5, null, 'citron'],
    ['1/4 de piment antillais', 0.25, null, 'piment antillais'],
    ['1,5 l de bouillon', 1.5, 'l', 'bouillon'],
    ['2 cuillères à soupe d’huile', 2, 'cuillères à soupe', 'huile'],
    ['Sel', null, null, 'Sel'],
    ['1/3 g de safran', 0.33, 'g', 'safran'],
    ['1/0 g de sel', null, null, '1/0 g de sel'],
  ])('interprète %s', (texte, quantite, unite, nomFallback) => {
    expect(parserQuantiteEtUnite(texte as string)).toEqual({
      quantite,
      unite,
      nomFallback,
    });
  });
});
