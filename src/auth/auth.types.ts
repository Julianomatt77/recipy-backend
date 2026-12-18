export type AnnuaireUtilisateur = {
  id: number;
  nom_utilisateur: string;
  courriel: string;
  roles: string[];
  statut: unknown;
  est_actif: boolean;
};
