import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ajouterMois, calculerDu, peut, voitEntite } from '../shared/calcul';
import { CONFIG_DEFAUT } from '../shared/noyau';
import type { Caisse, Categorie, Classe, Config, Decaissement, Encaissement, Entite, Formation, Inscription, ModePaiement, Partie, Session, Transfert, Utilisateur } from '../shared/types';
import { HorsLigne } from './backend';
import type { Backend, Doc, Reponse } from './backend';
import { aujourdhui, moisCourant, nouvelId } from './util';

export interface Attente { opId: string; action: string; donnees: Record<string, unknown>; nom: string; entiteId: string; montant: number; date: string; erreur?: string }
export interface Avis { type?: 'att' | 'err'; texte: string; bouton?: string; action?: () => void }
export type Page = 'tableau' | 'etudiants' | 'fiche' | 'inscription' | 'classes' | 'badges' | 'encaissements' | 'encaisser' | 'decaissements' | 'decaisser' | 'soldes' | 'impayes' | 'parametres';
export interface Route { page: Page; id: string; entite: string }

const lireRoute = (): Route => {
  const [, page = '', id = ''] = location.hash.split('?')[0].split('/');
  return { page: (page || 'tableau') as Page, id: decodeURIComponent(id), entite: new URLSearchParams(location.hash.split('?')[1] ?? '').get('e') ?? '' };
};

interface Etat {
  b: Backend; moi: Utilisateur; pret: boolean; enLigne: boolean; majLe: string;
  config: Config; entites: Entite[]; formations: Formation[]; classes: Classe[]; sessions: Session[]; modes: ModePaiement[]; categories: Categorie[];
  inscriptions: Inscription[]; encaissements: Encaissement[]; decaissements: Decaissement[]; caisses: Caisse[]; transferts: Transfert[];
  route: Route; aller(page: Page, id?: string, entite?: string): void;
  /** Entité choisie à gauche, vide pour tout le groupe. */
  choix: string; dans(entiteId: string): boolean;
  depuis: string; chargerDepuis(j: string): void;
  peut(p: Partie, n: 1 | 2): boolean;
  du(i: Inscription): ReturnType<typeof calculerDu>;
  nom(l: { id: string; nom: string }[], id: string | null): string;
  avis: Avis | null; dire(a: Avis | null): void;
  attente: Attente[]; retirerAttente(opId: string): void; reessayer(tout?: boolean): Promise<void>;
  envoyer(action: string, donnees: Record<string, unknown>, horsLigne?: Pick<Attente, 'nom' | 'entiteId' | 'montant' | 'date'>): Promise<Reponse & { enAttente?: string }>;
}
export const Contexte = createContext<Etat>(null!);
export const useEtat = () => useContext(Contexte);

const COMMUNS = ['entites', 'formations', 'classes', 'sessions', 'modes', 'categories'];
const alpha = (a: { nom: string }, b: { nom: string }) => a.nom.localeCompare(b.nom, 'fr', { numeric: true });

export function Fournisseur({ b, moi, children }: { b: Backend; moi: Utilisateur; children: ReactNode }) {
  const [listes, setListes] = useState<Record<string, Doc[]>>({});
  const [config, setConfig] = useState<Config>(CONFIG_DEFAUT);
  const [route, setRoute] = useState(lireRoute);
  const [avis, dire] = useState<Avis | null>(null);
  const [enLigne, setEnLigne] = useState(navigator.onLine);
  const [majLe, setMajLe] = useState('');
  const [depuis, setDepuis] = useState(() => { const a = `${aujourdhui().slice(0, 4)}-01-01`, m = `${ajouterMois(moisCourant(), -4)}-01`; return a < m ? a : m; });
  const cleAttente = `ec-attente-${moi.id}`;
  const [attente, setAttente] = useState<Attente[]>(() => { try { return JSON.parse(localStorage.getItem(cleAttente) ?? '[]'); } catch { return []; } });
  const refAttente = useRef(attente);
  const majAttente = useCallback((f: (l: Attente[]) => Attente[]) => {
    refAttente.current = f(refAttente.current);
    localStorage.setItem(cleAttente, JSON.stringify(refAttente.current)); // une erreur ici doit remonter : rien ne doit être perdu en silence
    setAttente(refAttente.current);
  }, [cleAttente]);

  // --- abonnements ---
  const recevoir = useCallback((cle: string) => (l: Doc[]) => { setListes((x) => ({ ...x, [cle]: l })); setMajLe(new Date().toISOString()); }, []);
  const erreur = useCallback((cle: string) => (e: Error) => {
    console.error(cle, e);
    setListes((x) => ({ ...x, [cle]: x[cle] ?? [] }));
    dire({ type: 'err', texte: `Lecture impossible (${cle.split(':')[0]}). Rechargez la page ou contactez l'assistance.` });
  }, []);
  useEffect(() => {
    const u = COMMUNS.map((c) => b.ecouter(c, [], null, recevoir(c), erreur(c)));
    u.push(b.ecouterDoc('config/general', (d) => { if (d) setConfig(d as unknown as Config); }, erreur('config')));
    return () => u.forEach((f) => f());
  }, [b, recevoir, erreur]);

  const p = (x: Partie, n: 1 | 2 = 1) => peut(moi, x, n);
  const droitsCle = JSON.stringify([moi.acces, moi.droits, moi.entites, moi.toutesEntites]);
  const idsEntites = (listes.entites ?? []).map((e) => e.id).filter((e) => voitEntite(moi, e)).sort().join(',');
  const voit = {
    inscriptions: p('etudiants') || p('classes') || p('badges') || p('encaissements') || p('impayes'),
    encaissements: p('encaissements'), decaissements: p('decaissements'),
    caisses: p('soldes') || p('encaissements', 2) || p('decaissements', 2), transferts: p('soldes'),
  };
  const attendues = [...COMMUNS, ...idsEntites.split(',').filter(Boolean).flatMap((e) => Object.entries(voit).filter(([, v]) => v).map(([c]) => `${c}:${e}`))];
  useEffect(() => {
    const u: (() => void)[] = [];
    for (const e of idsEntites.split(',').filter(Boolean)) {
      if (voit.inscriptions) u.push(b.ecouter('inscriptions', [['entiteId', e]], null, recevoir(`inscriptions:${e}`), erreur(`inscriptions:${e}`)));
      if (voit.caisses) u.push(b.ecouter('caisses', [['entiteId', e]], null, recevoir(`caisses:${e}`), erreur(`caisses:${e}`)));
      if (voit.transferts) {
        u.push(b.ecouter('transferts', [['entiteId', e]], null, recevoir(`transferts:${e}`), erreur(`transferts:${e}`)));
        u.push(b.ecouter('transferts', [['entiteVersId', e]], null, recevoir(`transferts:vers:${e}`), erreur(`transferts:vers:${e}`)));
      }
    }
    return () => u.forEach((f) => f());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b, idsEntites, droitsCle]);
  useEffect(() => {
    const u: (() => void)[] = [];
    for (const e of idsEntites.split(',').filter(Boolean)) for (const c of ['encaissements', 'decaissements'] as const)
      if (voit[c]) u.push(b.ecouter(c, [['entiteId', e]], depuis, recevoir(`${c}:${e}`), erreur(`${c}:${e}`)));
    return () => u.forEach((f) => f());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b, idsEntites, droitsCle, depuis]);

  const d = useMemo(() => {
    const tous = <T,>(c: string) => {
      const vus = new Map<string, Doc>();
      Object.entries(listes).forEach(([k, l]) => { if (k === c || k.startsWith(`${c}:`)) l.forEach((x) => vus.set(x.id, x)); });
      return [...vus.values()] as unknown as T[];
    };
    const recent = (a: { date: string; creeLe: string }, z: { date: string; creeLe: string }) => z.date.localeCompare(a.date) || z.creeLe.localeCompare(a.creeLe);
    return {
      entites: tous<Entite>('entites').filter((e) => voitEntite(moi, e.id)).sort((a, z) => a.ordre - z.ordre),
      formations: tous<Formation>('formations').sort(alpha), classes: tous<Classe>('classes').sort(alpha),
      sessions: tous<Session>('sessions').sort((a, z) => a.fin.localeCompare(z.fin)), modes: tous<ModePaiement>('modes').sort((a, z) => a.ordre - z.ordre),
      categories: tous<Categorie>('categories').sort(alpha),
      inscriptions: tous<Inscription>('inscriptions').sort((a, z) => `${a.nom} ${a.prenoms}`.localeCompare(`${z.nom} ${z.prenoms}`, 'fr') || a.matricule.localeCompare(z.matricule)),
      encaissements: tous<Encaissement>('encaissements').sort(recent), decaissements: tous<Decaissement>('decaissements').sort(recent),
      caisses: tous<Caisse>('caisses'), transferts: tous<Transfert>('transferts').sort(recent),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listes, droitsCle]);

  // --- navigation ---
  useEffect(() => { const f = () => { setRoute(lireRoute()); dire(null); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  const actives = d.entites.filter((e) => !e.archive);
  const choix = d.entites.some((e) => e.id === route.entite) ? route.entite : moi.totalGroupe || !actives.length ? '' : actives[0].id;
  const aller = useCallback((page: Page, id = '', entite?: string) => {
    const e = entite ?? lireRoute().entite;
    location.hash = `/${page}${id ? `/${encodeURIComponent(id)}` : ''}${e ? `?e=${e}` : ''}`;
  }, []);

  // --- envoi et file d'attente ---
  const dernier = useRef<{ cle: string; opId: string } | null>(null);
  const envoyer: Etat['envoyer'] = async (action, donnees, hl) => {
    const cle = action + JSON.stringify(donnees);
    // Même formulaire renvoyé après une erreur réseau : même numéro, donc jamais deux paiements.
    const opId = dernier.current?.cle === cle ? dernier.current.opId : nouvelId();
    dernier.current = { cle, opId };
    try {
      const r = await b.appeler(action, donnees, opId);
      dernier.current = null;
      return r;
    } catch (e) {
      if (!(e instanceof HorsLigne) || !hl) throw e;
      try { majAttente((l) => [...l, { opId, action, donnees, ...hl }]); } catch { throw new Error("Pas de connexion, et cet ordinateur n'a plus de place pour garder l'opération. Notez-la sur papier."); }
      dernier.current = null;
      return { enAttente: opId } as Reponse & { enAttente: string };
    }
  };
  const enCours = useRef(false);
  const reessayer = useCallback(async (tout = false) => {
    if (enCours.current) return;
    enCours.current = true;
    let envoyes = 0;
    try {
      for (const a of refAttente.current.filter((x) => tout || !x.erreur)) {
        try { await b.appeler(a.action, a.donnees, a.opId); majAttente((l) => l.filter((x) => x.opId !== a.opId)); envoyes++; } catch (e) {
          if (e instanceof HorsLigne) break;
          majAttente((l) => l.map((x) => (x.opId === a.opId ? { ...x, erreur: (e as Error).message } : x)));
        }
      }
      if (envoyes) dire({ texte: envoyes > 1 ? `${envoyes} opérations en attente ont été envoyées.` : "L'opération en attente a été envoyée." });
    } finally { enCours.current = false; }
  }, [b, majAttente]);
  useEffect(() => {
    const on = () => { setEnLigne(true); void reessayer(); }, off = () => setEnLigne(false);
    addEventListener('online', on); addEventListener('offline', off);
    void reessayer();
    const t = setInterval(() => { if (refAttente.current.some((x) => !x.erreur)) void reessayer(); }, 30_000);
    return () => { removeEventListener('online', on); removeEventListener('offline', off); clearInterval(t); };
  }, [reessayer]);

  const parFormation = useMemo(() => new Map(d.formations.map((f) => [f.id, f])), [d.formations]);
  const v: Etat = {
    b, moi, config, ...d, route, aller, choix, dans: (e) => !choix || e === choix, depuis, chargerDepuis: (j) => setDepuis((x) => (j && j < x ? j : x)),
    peut: (x, n) => peut(moi, x, n), pret: attendues.every((k) => listes[k]), enLigne, majLe,
    du: (i) => { const f = parFormation.get(i.formationId); return f ? calculerDu(i, f, aujourdhui(), config.jourImpaye) : { droit: 0, mois: [], total: 0 }; },
    nom: (l, id) => l.find((x) => x.id === id)?.nom ?? (id ? '...' : ''),
    avis, dire, attente, retirerAttente: (o) => majAttente((l) => l.filter((x) => x.opId !== o)), reessayer, envoyer,
  };
  return <Contexte.Provider value={v}>{children}</Contexte.Provider>;
}
