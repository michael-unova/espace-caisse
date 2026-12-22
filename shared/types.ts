export type Mois = string; // "2026-12"
export type Jour = string; // "2026-12-22"
export type Apprentissage = 'presentiel' | 'enligne';
export type Acces = 'complet' | 'partiel' | 'lecture';
export const PARTIES = ['etudiants', 'classes', 'badges', 'encaissements', 'decaissements', 'soldes', 'impayes'] as const;
export type Partie = (typeof PARTIES)[number];
export type Niveau = 0 | 1 | 2;
export type Droits = Record<Partie, Niveau>;

export interface Utilisateur {
  id: string; identifiant: string; nom: string; acces: Acces; droits: Droits;
  toutesEntites: boolean; entites: string[]; totalGroupe: boolean; annuler: boolean; exporter: boolean;
  actif: boolean; doitChanger: boolean; creeLe: string; derniereConnexion: string | null;
}
export interface Config {
  jourImpaye: number;
  matricule: { separateur: '/' | '-' | ''; chiffres: 3 | 4 | 5; reprise: 'jamais' | 'session' | 'annee' };
}
export interface Entite {
  id: string; nom: string; prefixe: string; ordre: number; archive: boolean;
  couleurs: { barre: string; pied: string; pastille: string; accent: string };
  slogan: string; tel: string; web: string; adresse: string; qr: string; logo: string;
}
export interface Tarif { depuis: Mois; droit: number; presentiel: number; enligne: number }
export interface Formation { id: string; entiteId: string; nom: string; code: string; tarifs: Tarif[]; archive: boolean }
export interface Classe { id: string; entiteId: string; formationId: string; nom: string; mode: Apprentissage; archive: boolean }
export interface Session { id: string; nom: string; fin: Mois; archive: boolean }
export interface ModePaiement { id: string; nom: string; refObligatoire: boolean; ordre: number; archive: boolean }
export interface Categorie { id: string; nom: string; archive: boolean }
export interface Etudiant { id: string; nom: string; prenoms: string; tel: string; naissance: string; photo: string; creeLe: string }
export interface Inscription {
  id: string; etudiantId: string; nom: string; prenoms: string; tel: string; naissance: string;
  entiteId: string; formationId: string; mode: Apprentissage; classeId: string | null; sessionId: string;
  matricule: string; debut: Mois; fin: Mois; droitDu: number; droitPaye: number; paye: Record<Mois, number>;
  badgeLe: string | null; creeLe: string; creePar: string;
}
export interface Ligne { type: 'droit' | 'ecolage'; mois: Mois | null; montant: number; reste: number }
interface Annulable { annule: boolean; motifAnnulation: string; annulePar: string; annuleLe: string }
export interface Encaissement extends Annulable {
  id: string; no: string; entiteId: string; inscriptionId: string; etudiantId: string; formationId: string;
  nom: string; matricule: string; date: Jour; lignes: Ligne[]; montant: number; modeId: string; reference: string; note: string;
  par: string; creeLe: string;
}
export interface Decaissement extends Annulable {
  id: string; no: string; entiteId: string; date: Jour; categorieId: string; beneficiaire: string; motif: string;
  montant: number; modeId: string; justificatif: boolean; par: string; creeLe: string;
}
export interface Transfert {
  id: string; entiteId: string; modeId: string; entiteVersId: string; modeVersId: string;
  montant: number; date: Jour; note: string; par: string; creeLe: string;
}
export interface Caisse {
  id: string; entiteId: string; modeId: string; initial: number; initialLe: string;
  entrees: number; sorties: number; transferts: number; solde: number;
}
