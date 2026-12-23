import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { CreerIngredientDto } from './creer-ingredient.dto.js';
import { ListerIngredientsDto } from './lister-ingredients.dto.js';
import { MettreAJourIngredientDto } from './mettre-a-jour-ingredient.dto.js';

const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
});

function valider<T>(
  valeur: unknown,
  metatype: new () => T,
  type: 'body' | 'query' = 'body',
): Promise<T> {
  return pipe.transform(valeur, { type, metatype }) as Promise<T>;
}

describe('DTOs Ingrédients', () => {
  describe('CreerIngredientDto', () => {
    it('trim le nom et accepte une valeur valide', async () => {
      const dto = await valider({ nom: '  Farine  ' }, CreerIngredientDto);
      expect(dto.nom).toBe('Farine');
    });

    it('rejette un nom vide, absent, null ou un champ inconnu', async () => {
      for (const corps of [
        {},
        { nom: '   ' },
        { nom: null },
        { nom: 'Farine', extra: 1 },
      ]) {
        await expect(valider(corps, CreerIngredientDto)).rejects.toBeInstanceOf(
          BadRequestException,
        );
      }
    });
  });

  describe('MettreAJourIngredientDto', () => {
    it('accepte un objet vide ou un nom trimmé', async () => {
      await expect(
        valider({}, MettreAJourIngredientDto),
      ).resolves.toBeDefined();
      await expect(
        valider({ nom: ' Sel fin ' }, MettreAJourIngredientDto),
      ).resolves.toMatchObject({ nom: 'Sel fin' });
    });

    it('rejette un nom vide', async () => {
      await expect(
        valider({ nom: '   ' }, MettreAJourIngredientDto),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('ListerIngredientsDto', () => {
    it('transforme limit et trim recherche', async () => {
      const dto = await valider(
        { recherche: '  tom  ', limit: '10' },
        ListerIngredientsDto,
        'query',
      );
      expect(dto).toMatchObject({ recherche: 'tom', limit: 10 });
    });

    it('accepte une requête vide', async () => {
      const dto = await valider({}, ListerIngredientsDto, 'query');
      expect(dto.recherche).toBeUndefined();
      expect(dto.limit).toBeUndefined();
    });

    it('rejette une limit hors bornes', async () => {
      for (const query of [
        { limit: '0' },
        { limit: '101' },
        { limit: 'abc' },
      ]) {
        await expect(
          valider(query, ListerIngredientsDto, 'query'),
        ).rejects.toBeInstanceOf(BadRequestException);
      }
    });
  });
});
