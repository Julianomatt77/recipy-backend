-- CreateTable
CREATE TABLE `recette_etape_photos` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `etape_id` INTEGER NOT NULL,
    `ordre` INTEGER NOT NULL,
    `url` VARCHAR(500) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `recette_etape_photos_etape_id_idx`(`etape_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `recette_etape_photos` ADD CONSTRAINT `recette_etape_photos_etape_id_fkey` FOREIGN KEY (`etape_id`) REFERENCES `recette_etapes`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
