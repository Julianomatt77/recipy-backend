-- CreateTable
CREATE TABLE `recettes` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `slug` VARCHAR(180) NOT NULL,
    `titre` VARCHAR(255) NOT NULL,
    `description` TEXT NULL,
    `nb_personnes` INTEGER NULL,
    `temps_preparation_min` INTEGER NULL,
    `temps_repos_min` INTEGER NULL,
    `temps_repos_texte` VARCHAR(255) NULL,
    `temps_cuisson_min` INTEGER NULL,
    `temps_cuisson_texte` VARCHAR(255) NULL,
    `temperature_four_c` INTEGER NULL,
    `thermostat` INTEGER NULL,
    `photo` VARCHAR(500) NULL,
    `source_id` INTEGER NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `recettes_slug_key`(`slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `recette_ingredients` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `recette_id` INTEGER NOT NULL,
    `ordre` INTEGER NOT NULL,
    `section` VARCHAR(120) NULL,
    `quantite` DECIMAL(10, 2) NULL,
    `unite` VARCHAR(50) NULL,
    `nom` VARCHAR(255) NOT NULL,
    `texte_brut` TEXT NOT NULL,

    INDEX `recette_ingredients_recette_id_idx`(`recette_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `recette_etapes` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `recette_id` INTEGER NOT NULL,
    `ordre` INTEGER NOT NULL,
    `section` VARCHAR(120) NULL,
    `instruction` TEXT NOT NULL,

    INDEX `recette_etapes_recette_id_idx`(`recette_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `recette_variantes` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `recette_id` INTEGER NOT NULL,
    `nom` VARCHAR(120) NOT NULL,
    `ajout` TEXT NOT NULL,

    INDEX `recette_variantes_recette_id_idx`(`recette_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `categories` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nom` VARCHAR(120) NOT NULL,

    UNIQUE INDEX `categories_nom_key`(`nom`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `recette_categories` (
    `recette_id` INTEGER NOT NULL,
    `categorie_id` INTEGER NOT NULL,

    PRIMARY KEY (`recette_id`, `categorie_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sources` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `type` ENUM('SITE', 'LIVRE', 'AUTRE') NOT NULL,
    `nom` VARCHAR(255) NULL,
    `url` VARCHAR(500) NULL,
    `page` INTEGER NULL,
    `credit` TEXT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `recettes` ADD CONSTRAINT `recettes_source_id_fkey` FOREIGN KEY (`source_id`) REFERENCES `sources`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `recette_ingredients` ADD CONSTRAINT `recette_ingredients_recette_id_fkey` FOREIGN KEY (`recette_id`) REFERENCES `recettes`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `recette_etapes` ADD CONSTRAINT `recette_etapes_recette_id_fkey` FOREIGN KEY (`recette_id`) REFERENCES `recettes`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `recette_variantes` ADD CONSTRAINT `recette_variantes_recette_id_fkey` FOREIGN KEY (`recette_id`) REFERENCES `recettes`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `recette_categories` ADD CONSTRAINT `recette_categories_recette_id_fkey` FOREIGN KEY (`recette_id`) REFERENCES `recettes`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `recette_categories` ADD CONSTRAINT `recette_categories_categorie_id_fkey` FOREIGN KEY (`categorie_id`) REFERENCES `categories`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
