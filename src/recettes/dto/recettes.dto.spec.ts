import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { CreerRecetteDto } from './creer-recette.dto.js';
import { ListerRecettesDto } from './lister-recettes.dto.js';
import { MettreAJourRecetteDto } from './mettre-a-jour-recette.dto.js';

const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
});

function valider<T>(valeur: unknown, metatype: new () => T): Promise<T> {
  return pipe.transform(valeur, { type: 'body', metatype }) as Promise<T>;
}

describe('DTOs Recettes', () => {
  describe('CreerRecetteDto', () => {
    it('valide les listes de photos des étapes', async () => {
      for (const etape of [
        { instruction: 'Cuire' },
        { instruction: 'Cuire', photos: ['/uploads/a.jpg', '/uploads/b.jpg'] },
      ]) {
        await expect(
          valider({ titre: 'Tarte', etapes: [etape] }, CreerRecetteDto),
        ).resolves.toBeDefined();
      }
      for (const photos of [
        null,
        [''],
        ['http://externe/a.jpg'],
        ['/uploads/../secret.jpg'],
      ]) {
        await expect(
          valider(
            { titre: 'Tarte', etapes: [{ instruction: 'Cuire', photos }] },
            CreerRecetteDto,
          ),
        ).rejects.toBeInstanceOf(BadRequestException);
      }
    });
    it('accepte une recette minimale', async () => {
      const dto = await valider({ titre: 'Tarte' }, CreerRecetteDto);
      expect(dto.titre).toBe('Tarte');
    });

    it('rejette les titres absents, vides ou null', async () => {
      for (const corps of [{}, { titre: '' }, { titre: null }]) {
        await expect(valider(corps, CreerRecetteDto)).rejects.toBeInstanceOf(
          BadRequestException,
        );
      }
    });

    it('rejette un slug null et un champ inconnu', async () => {
      await expect(
        valider({ titre: 'Tarte', slug: null }, CreerRecetteDto),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        valider({ titre: 'Tarte', champInconnu: 1 }, CreerRecetteDto),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('accepte les champs nullable optionnels', async () => {
      await expect(
        valider(
          {
            titre: 'Tarte',
            description: null,
            photo: null,
            sourceId: null,
            nbPersonnes: null,
            thermostat: null,
          },
          CreerRecetteDto,
        ),
      ).resolves.toMatchObject({ titre: 'Tarte', description: null });
    });

    it('valide les bornes numériques et la photo', async () => {
      await expect(
        valider({ titre: 'Tarte', nbPersonnes: 0 }, CreerRecetteDto),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        valider({ titre: 'Tarte', thermostat: 11 }, CreerRecetteDto),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        valider(
          { titre: 'Tarte', photo: 'http://externe/x.jpg' },
          CreerRecetteDto,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        valider({ titre: 'Tarte', photo: '/uploads/a.jpg' }, CreerRecetteDto),
      ).resolves.toMatchObject({ photo: '/uploads/a.jpg' });
    });

    it('valide les collections imbriquées', async () => {
      await expect(
        valider(
          {
            titre: 'Tarte',
            ingredients: [{ ingredientId: 1, quantite: 2 }],
          },
          CreerRecetteDto,
        ),
      ).resolves.toMatchObject({
        ingredients: [{ ingredientId: 1, quantite: 2 }],
      });
      await expect(
        valider(
          {
            titre: 'Tarte',
            ingredients: [{ ingredientId: 1, texteBrut: null }],
          },
          CreerRecetteDto,
        ),
      ).resolves.toMatchObject({
        ingredients: [{ ingredientId: 1, texteBrut: null }],
      });
      await expect(
        valider(
          {
            titre: 'Tarte',
            ingredients: [{ ingredientId: 1, texteBrut: '1 pincée' }],
          },
          CreerRecetteDto,
        ),
      ).resolves.toMatchObject({ ingredients: [{ ingredientId: 1 }] });
      await expect(
        valider(
          {
            titre: 'Tarte',
            ingredients: [
              { ingredientId: 1, texteBrut: '1 pincée', quantite: -1 },
            ],
          },
          CreerRecetteDto,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        valider({ titre: 'Tarte', ingredients: null }, CreerRecetteDto),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        valider(
          { titre: 'Tarte', ingredients: [{ ingredientId: 0, texteBrut: '' }] },
          CreerRecetteDto,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        valider(
          {
            titre: 'Tarte',
            ingredients: [{ nom: 'Sel', texteBrut: '1 pincée' }],
          },
          CreerRecetteDto,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        valider(
          { titre: 'Tarte', etapes: [{ section: 'Cuisson' }] },
          CreerRecetteDto,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        valider(
          { titre: 'Tarte', variantes: [{ nom: 'Variante' }] },
          CreerRecetteDto,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('transforme et valide categorieIds et ordre', async () => {
      await expect(
        valider({ titre: 'Tarte', categorieIds: ['1', '2'] }, CreerRecetteDto),
      ).resolves.toMatchObject({ categorieIds: [1, 2] });
      await expect(
        valider({ titre: 'Tarte', categorieIds: [1, 1] }, CreerRecetteDto),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        valider({ titre: 'Tarte', sourceId: 'abc' }, CreerRecetteDto),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        valider(
          {
            titre: 'Tarte',
            ingredients: [{ ingredientId: 1, texteBrut: '1 pincée', ordre: 0 }],
          },
          CreerRecetteDto,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('MettreAJourRecetteDto', () => {
    it('accepte un objet vide et les champs nullables à null', async () => {
      await expect(valider({}, MettreAJourRecetteDto)).resolves.toBeDefined();
      await expect(
        valider(
          {
            description: null,
            nbPersonnes: null,
            tempsPreparationMin: null,
            tempsReposMin: null,
            tempsReposTexte: null,
            tempsCuissonMin: null,
            tempsCuissonTexte: null,
            temperatureFourC: null,
            thermostat: null,
            photo: null,
            sourceId: null,
            categorieIds: null,
            ingredients: [],
          },
          MettreAJourRecetteDto,
        ),
      ).resolves.toBeDefined();
    });

    it('rejette les champs non nullables à null et les champs inconnus', async () => {
      for (const corps of [
        { titre: null },
        { slug: null },
        { ingredients: null },
        { etapes: null },
        { variantes: null },
        { champInconnu: 1 },
      ]) {
        await expect(
          valider(corps, MettreAJourRecetteDto),
        ).rejects.toBeInstanceOf(BadRequestException);
      }
    });
  });

  describe('ListerRecettesDto', () => {
    it('transforme les paramètres de requête', async () => {
      const dto = await valider(
        { page: '2', limit: '10', categorieId: '3' },
        ListerRecettesDto,
      );
      expect(dto).toMatchObject({ page: 2, limit: 10, categorieId: 3 });
    });

    it('rejette les valeurs invalides', async () => {
      for (const corps of [{ page: '0' }, { limit: '101' }, { page: 'abc' }]) {
        await expect(valider(corps, ListerRecettesDto)).rejects.toBeInstanceOf(
          BadRequestException,
        );
      }
    });

    it('applique les valeurs par défaut', async () => {
      const dto = await valider({}, ListerRecettesDto);
      expect(dto.page).toBe(1);
      expect(dto.limit).toBe(20);
    });
  });
});
