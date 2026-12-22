import { ajouterMois, jourMadagascar, moisDe } from '../shared/calcul';
import type { Jour, Mois } from '../shared/types';

export const ar = (n: number) => `${n < 0 ? '- ' : ''}${String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+$)/g, '\u202f')}`;
export const Ar = (n: number) => `${ar(n)}\u00a0Ar`;
export const aujourdhui = (): Jour => jourMadagascar(new Date().toISOString());
export const moisCourant = (): Mois => moisDe(aujourdhui());
const COURT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const LONG = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const moisCourt = (m: Mois, annee = false) => `${COURT[+m.slice(5) - 1]}${annee ? ` ${m.slice(0, 4)}` : ''}`;
export const moisLong = (m: Mois) => `${LONG[+m.slice(5) - 1]} ${m.slice(0, 4)}`;
export const jourFr = (j: string) => (j ? j.slice(0, 10).split('-').reverse().join('/') : '');
export const jourCourt = (j: string) => jourFr(j).slice(0, 5);
export const heureFr = (iso: string | null) => {
  if (!iso) return 'Jamais';
  const t = new Date(Date.parse(iso) + 3 * 3600e3).toISOString();
  return `${jourFr(t)} ${t.slice(11, 16)}`;
};
export const dateLongue = (j: Jour) => new Date(`${j}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
export const optionsMois = (avant: number, apres: number, inclure?: Mois) => {
  const c = moisCourant();
  const l = Array.from({ length: avant + apres + 1 }, (_, i) => ajouterMois(c, i - avant));
  return inclure && !l.includes(inclure) ? [...l, inclure].sort() : l;
};
export const sans = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export const correspond = (q: string, ...t: string[]) => { const x = sans(t.join(' ')).replace(/\s+/g, ' '), y = x.replace(/ /g, ''); return sans(q).split(/\s+/).every((m) => x.includes(m)) || y.includes(sans(q).replace(/\s/g, '') || ' '); };
export const somme = <T,>(l: T[], f: (x: T) => number) => l.reduce((s, x) => s + f(x), 0);
export const nouvelId = () => crypto.randomUUID().replace(/-/g, '');

/** Fichier lisible par Excel (séparateur ; et accents). */
export function exporter(nom: string, lignes: (string | number)[][]) {
  const c = (v: string | number) => {
    if (typeof v === 'number') return String(v);
    const s = /^[=+\-@\t]/.test(v) ? `'${v}` : v; // évite qu'Excel exécute une formule saisie dans un nom
    return `"${s.replace(/"/g, '""')}"`;
  };
  const url = URL.createObjectURL(new Blob(['\ufeff' + lignes.map((l) => l.map(c).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: `${nom} ${aujourdhui()}.csv` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
/** Réduit une image choisie par l'utilisateur. */
export async function reduireImage(fichier: File, max: number, type: 'image/jpeg' | 'image/png', limite: number): Promise<string> {
  const url = URL.createObjectURL(fichier);
  try {
    const im = new Image(); im.src = url; await im.decode();
    for (let m = max; m >= 80; m = Math.round(m * 0.75)) {
      const k = Math.min(1, m / Math.max(im.naturalWidth, im.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
      c.getContext('2d')!.drawImage(im, 0, 0, c.width, c.height);
      const d = c.toDataURL(type, 0.82);
      if (d.length <= limite) return d;
    }
    throw new Error();
  } catch { throw new Error('Cette image ne peut pas être utilisée. Choisissez une photo JPG ou PNG.'); } finally { URL.revokeObjectURL(url); }
}
