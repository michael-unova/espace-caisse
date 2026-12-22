import type { Apprentissage, Droits, Formation, Inscription, Jour, Ligne, Mois, Partie, Tarif, Utilisateur } from './types';

export const pad = (n: number, l = 2) => String(n).padStart(l, '0');
export const moisDe = (j: Jour): Mois => j.slice(0, 7);
export function ajouterMois(m: Mois, k: number): Mois {
  const [a, b] = m.split('-').map(Number);
  const t = a * 12 + (b - 1) + k;
  return `${Math.floor(t / 12)}-${pad((t % 12) + 1)}`;
}
export function plageMois(a: Mois, b: Mois): Mois[] {
  const r: Mois[] = [];
  for (let m = a; m <= b && r.length < 240; m = ajouterMois(m, 1)) r.push(m);
  return r;
}
/** Date du jour à Madagascar (UTC+3, sans heure d'été). */
export const jourMadagascar = (iso: string): Jour => new Date(Date.parse(iso) + 3 * 3600e3).toISOString().slice(0, 10);
export const estMois = (m: unknown): m is Mois => typeof m === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(m);
export const estJour = (j: unknown): j is Jour =>
  typeof j === 'string' && /^\d{4}-\d\d-\d\d$/.test(j) && !Number.isNaN(Date.parse(j)) && new Date(j).toISOString().slice(0, 10) === j;

/** Tarif en vigueur pour un mois : le dernier dont la date de départ est passée, sinon le premier. */
export function tarifDuMois(f: Pick<Formation, 'tarifs'>, m: Mois): Tarif {
  const t = [...f.tarifs].sort((a, b) => a.depuis.localeCompare(b.depuis));
  return t.filter((x) => x.depuis <= m).pop() ?? t[0];
}
export const ecolageDuMois = (f: Pick<Formation, 'tarifs'>, mode: Apprentissage, m: Mois) => tarifDuMois(f, m)[mode];

export type InsCalc = Pick<Inscription, 'mode' | 'debut' | 'fin' | 'droitDu' | 'droitPaye' | 'paye'>;
type For = Pick<Formation, 'tarifs'>;
export const resteDuMois = (i: InsCalc, f: For, m: Mois) => Math.max(0, ecolageDuMois(f, i.mode, m) - (i.paye[m] ?? 0));
export const resteDroit = (i: InsCalc) => Math.max(0, i.droitDu - i.droitPaye);

/** Dernier mois exigible aujourd'hui : le mois courant compte à partir du jour choisi dans les paramètres. */
export const dernierMoisExigible = (aujourdhui: Jour, jourImpaye: number): Mois =>
  Number(aujourdhui.slice(8)) >= jourImpaye ? moisDe(aujourdhui) : ajouterMois(moisDe(aujourdhui), -1);

export interface Du { droit: number; mois: { mois: Mois; reste: number; partiel: boolean }[]; total: number }
export function calculerDu(i: InsCalc, f: For, aujourdhui: Jour, jourImpaye: number): Du {
  const limite = dernierMoisExigible(aujourdhui, jourImpaye);
  const mois = plageMois(i.debut, i.fin < limite ? i.fin : limite)
    .map((m) => ({ mois: m, reste: resteDuMois(i, f, m), partiel: (i.paye[m] ?? 0) > 0 }))
    .filter((x) => x.reste > 0);
  const droit = resteDroit(i);
  return { droit, mois, total: droit + mois.reduce((s, x) => s + x.reste, 0) };
}
/** Répartit un montant d'écolage sur les mois non soldés, du plus ancien au plus récent. */
export function repartir(i: InsCalc, f: For, montant: number): { lignes: Ligne[]; surplus: number } {
  const lignes: Ligne[] = [];
  let reste = montant;
  for (const m of plageMois(i.debut, i.fin)) {
    if (reste <= 0) break;
    const du = resteDuMois(i, f, m);
    if (du <= 0) continue;
    const v = Math.min(du, reste);
    lignes.push({ type: 'ecolage', mois: m, montant: v, reste: du - v });
    reste -= v;
  }
  return { lignes, surplus: reste };
}
/** Montant pour solder les n prochains mois non soldés. */
export const montantPourMois = (i: InsCalc, f: For, n: number): number =>
  plageMois(i.debut, i.fin).map((m) => resteDuMois(i, f, m)).filter((x) => x > 0).slice(0, n).reduce((s, x) => s + x, 0);

export const peut = (u: Utilisateur, p: Partie, niveau: 1 | 2): boolean =>
  u.acces === 'complet' || (u.acces === 'lecture' ? niveau === 1 : (u.droits?.[p] ?? 0) >= niveau);
export const voitEntite = (u: Utilisateur, e: string) => u.toutesEntites || u.entites.includes(e);
export const AUCUN_DROIT: Droits = { etudiants: 0, classes: 0, badges: 0, encaissements: 0, decaissements: 0, soldes: 0, impayes: 0 };

export const formaterMatricule = (code: string, sep: string, n: number, chiffres: number) => `${code}${sep}${pad(n, chiffres)}`;
export const normaliserIdentifiant = (s: string) => s.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export const emailInterne = (identifiant: string) => `${normaliserIdentifiant(identifiant)}@espace-caisse.local`;
