/** Mode démo : tout reste dans la mémoire du navigateur. Absent de la version en ligne. */
import { ajouterMois, emailInterne } from '../shared/calcul';
import { Memoire } from '../shared/memoire';
import { HorsLigne } from './backend';
import type { Backend, Doc } from './backend';
import { aujourdhui, moisCourant } from './util';

async function remplir(m: Memoire) {
  const { id: a } = await m.appeler(null, 'installer', { cle: 'demo', identifiant: 'direction', nom: 'Direction', motDePasse: 'demo1234' });
  const A = async (x: string, d: object) => (await m.appeler(a, x, d)).id;
  const logos = import.meta.glob('./demo-logos/*.png', { eager: true, query: '?inline', import: 'default' }) as Record<string, string>;
  const adresse = "Andravoahangy, en face Look's, 3ème étage", slogan = 'Apprendre, Progresser, Réussir', logo = (n: string) => logos[`./demo-logos/${n}.png`] ?? '';
  const hl = await A('enregistrerEntite', { nom: 'Horizon Langues', prefixe: 'HL', slogan, adresse, logo: logo('hl'), couleurs: { barre: '#77b844', pied: '#293366', pastille: '#77b844', accent: '#293366' } });
  const cav = await A('enregistrerEntite', { nom: 'CAV', prefixe: 'CAV', slogan, adresse, tel: '034 70 202 22', web: 'cav.mg', qr: 'https://www.facebook.com/share/p/1GxfYRoyqs/', logo: logo('cav'), couleurs: { barre: '#027cd2', pied: '#002551', pastille: '#ffc017', accent: '#1565b0' } });
  const aca = await A('enregistrerEntite', { nom: 'Academia', prefixe: 'ACA', slogan, adresse, logo: logo('aca'), couleurs: { barre: '#af1c43', pied: '#3a3a3c', pastille: '#00aeef', accent: '#af1c43' } });
  const evo = await A('enregistrerEntite', { nom: 'Evolutiv', prefixe: 'EVO', slogan, adresse, logo: logo('evo'), couleurs: { barre: '#ffb622', pied: '#3a3a38', pastille: '#ffb622', accent: '#3a3a38' } });
  const F = (entiteId: string, nom: string, code: string, droit: number, e: number) => A('enregistrerFormation', { entiteId, nom, code, droit, presentiel: e, enligne: e });
  const f = [await F(cav, 'Concours Paramédical', 'PAR', 50000, 80000), await F(cav, 'Concours ENS', 'ENS', 50000, 70000), await F(hl, 'Anglais A1', 'ANG', 30000, 50000), await F(hl, 'Français B1', 'FRA', 30000, 55000), await F(aca, 'Enseignement', 'ENE', 30000, 60000), await F(evo, 'Bureautique', 'BUR', 30000, 75000), await F(evo, 'Développement web', 'WEB', 50000, 120000)];
  const c = []; for (const x of f) c.push(await A('enregistrerClasse', { formationId: x, nom: 'Groupe A', mode: 'presentiel' }));
  const cur = moisCourant(), auj = aujourdhui(), fin = ajouterMois(cur, 8), M = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
  const s = await A('enregistrerSession', { nom: `${M[+fin.slice(5) - 1]} ${fin.slice(0, 4)}`, fin });
  const cat: string[] = []; for (const n of ['Salaires', 'Loyer', 'Fournitures', 'Marketing']) cat.push(await A('enregistrerCategorie', { nom: n }));
  for (const [e, v] of [[cav, 800000], [hl, 300000], [aca, 300000], [evo, 350000]] as const) await A('soldeInitial', { entiteId: e, modeId: 'especes', montant: v, date: `${ajouterMois(cur, -3)}-01` });
  const N = ['ANDRIAMIHAJA Kanto', 'ANDRIANINA Fitia', 'ANDRIANTSOA Ny Aina', 'HERINIAINA Tsiky', 'RABE Nomena', 'RAHARISOA Volana', 'RAKOTO Hery', 'RAKOTOMALALA Sitraka', 'RAMANANTSOA Lova', 'RANAIVO Toky', 'RANDRIA Tiana', 'RASOA Lalaina', 'RASOLOFO Fanja', 'RAVELO Miora', 'RAZAFY Mamy', 'RAZANAKOTO Onja', 'FANOMEZANTSOA Rindra', 'MAHEFARISOA Elia'];
  let r = 3104728850;
  for (const [n, x] of N.entries()) {
    const k = [0, 0, 2, 4, 5, 6, 0, 1, 3][n % 9], [nom, ...p] = x.split(' '), debut = ajouterMois(cur, -(n % 3)), paie = ['especes', 'mvola', 'autres'][n % 7 === 6 ? 2 : n % 2], j = (m: string, d: number) => { const v = `${m}-${String(d).padStart(2, '0')}`; return v > auj ? auj : v; };
    const i = await m.appeler(a, 'inscrire', { nom, prenoms: p.join(' '), tel: `034 ${10 + n} ${200 + n * 7} ${10 + n}`, formationId: f[k], mode: 'presentiel', classeId: n % 8 === 7 ? null : c[k], sessionId: s, debut, droit: n % 9 === 8 ? 0 : [50000, 50000, 30000, 30000, 30000, 30000, 50000][k], modeId: paie, reference: paie === 'mvola' ? String((r += 7919)) : '', date: j(debut, 2 + (n % 5)) });
    const e = [80000, 70000, 50000, 55000, 60000, 75000, 120000][k];
    for (let q = 0; q <= n % 3; q++) { if (n % 6 === 5 && q === n % 3) break; await m.appeler(a, 'encaisser', { inscriptionId: i.inscriptionId, ecolage: n === 6 && q === 0 ? 30000 : e, modeId: paie, reference: paie === 'mvola' ? String((r += 7919)) : '', date: j(ajouterMois(debut, q), 6 + (n % 14)) }); }
  }
  for (const [e, k, b, t, v, mo, d] of [[cav, 1, 'Propriétaire des locaux', 'Loyer', 250000, -1, 5], [cav, 0, 'Équipe enseignante', 'Salaires', 300000, -1, 28], [hl, 3, 'Publicité Facebook', 'Rentrée', 60000, -1, 12], [aca, 2, 'Papeterie', 'Craies et cahiers', 40000, 0, 10], [evo, 2, 'Papeterie', 'Papier et encre', 35000, 0, 3]] as const) { const x = `${ajouterMois(cur, mo)}-${String(d).padStart(2, '0')}`; await A('decaisser', { entiteId: e, modeId: 'especes', categorieId: cat[k], montant: v, beneficiaire: b, motif: t, date: x > auj ? auj : x }); }
  await m.appeler(a, 'creerUtilisateur', { identifiant: 'caisse2', nom: 'Voahangy', motDePasse: 'demo1234', acces: 'partiel', droits: { etudiants: 2, classes: 1, badges: 2, encaissements: 2, decaissements: 0, soldes: 1, impayes: 1 }, entites: [cav, aca] });
}
export async function creerDemo(): Promise<Backend> {
  const m = new Memoire();
  if (!location.search.includes('vide')) await remplir(m);
  let uid: string | null = null; const f = new Set<(u: string | null) => void>(), dire = () => f.forEach((x) => x(uid));
  (window as unknown as { demo: Memoire }).demo = m;
  return {
    demo: true, surSession: (x) => { f.add(x); setTimeout(() => x(uid)); return () => { f.delete(x); }; },
    async connecter(i, mdp) { const u = m.connecter(emailInterne(i), mdp); if (!u) throw new Error("Nom d'utilisateur ou mot de passe incorrect."); uid = u; dire(); },
    async deconnecter() { uid = null; dire(); },
    ecouter(c, egal, depuis, x) { let avant = ''; const g = () => { const l = m.collection(c).filter((d) => egal.every(([k, v]) => d[k] === v) && (!depuis || String(d.date) >= depuis)) as Doc[], t = JSON.stringify(l); if (t !== avant) { avant = t; x(l); } }; const t = setTimeout(g, 30), u = m.ecouter(g); return () => { clearTimeout(t); u(); }; },
    ecouterDoc(p, x) { const [c, i] = p.split('/'), g = () => x((m.collection(c).find((d) => d.id === i) as Doc) ?? null); const t = setTimeout(g, 10), u = m.ecouter(g); return () => { clearTimeout(t); u(); }; },
    lire: async (p) => { const [c, i] = p.split('/'); return (m.collection(c).find((d) => d.id === i) as Doc) ?? null; },
    async appeler(action, donnees, opId) { if (!navigator.onLine) throw new HorsLigne(); await new Promise((r) => setTimeout(r, 120)); return m.appeler(uid, action, donnees, opId); },
  };
}
