-- CreateTable
CREATE TABLE `ingredients` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nom` VARCHAR(255) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    UNIQUE INDEX `ingredients_nom_key`(`nom`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Preserve existing ingredient names before replacing the column with a foreign key
INSERT IGNORE INTO `ingredients` (`nom`)
SELECT DISTINCT `nom` FROM `recette_ingredients`;

-- AlterTable
ALTER TABLE `recette_ingredients` ADD COLUMN `ingredient_id` INTEGER NULL;

UPDATE `recette_ingredients` ri
INNER JOIN `ingredients` i ON i.`nom` = ri.`nom`
SET ri.`ingredient_id` = i.`id`;

ALTER TABLE `recette_ingredients`
    DROP COLUMN `nom`,
    MODIFY COLUMN `ingredient_id` INTEGER NOT NULL;

-- CreateIndex
CREATE INDEX `recette_ingredients_ingredient_id_idx` ON `recette_ingredients`(`ingredient_id`);

-- AddForeignKey
ALTER TABLE `recette_ingredients`
    ADD CONSTRAINT `recette_ingredients_ingredient_id_fkey`
    FOREIGN KEY (`ingredient_id`) REFERENCES `ingredients`(`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE;
