import { genererSlug } from './slug.js';

describe('genererSlug', () => {
  it('normalise accents, espaces et ponctuation', () => {
    expect(genererSlug('Tarte aux pommes à la cannelle')).toBe(
      'tarte-aux-pommes-a-la-cannelle',
    );
    expect(genererSlug("  Crème brûlée   de l'été ! ")).toBe(
      'creme-brulee-de-l-ete',
    );
  });

  it('retombe sur recette sans caractère alphanumérique', () => {
    expect(genererSlug('***')).toBe('recette');
    expect(genererSlug('')).toBe('recette');
  });
});
