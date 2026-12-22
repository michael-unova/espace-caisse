/**
 * Règles du serveur. Toute écriture passe par ici, dans une transaction.
 * Le même code tourne dans Cloud Functions, dans les tests et dans le mode démo local.
 */
import {
  AUCUN_DROIT, emailInterne, estJour, estMois, formaterMatricule, jourMadagascar, moisDe, normaliserIdentifiant,
  pad, peut, repartir, resteDroit, tarifDuMois, voitEntite,
} from './calcul';
import { PARTIES } from './types';
import type {
  Caisse, Classe, Config, Decaissement, Droits, Encaissement, Entite, Etudiant, Formation, Inscription, Ligne, ModePaiement,
  Niveau, Partie, Session, Tarif, Utilisateur,
} from './types';

export type Doc = Record<string, unknown>;
export interface Tx {
  lire<T>(chemin: string): Promise<(T & { id: string }) | null>;
  chercher<T>(collection: string, egal: [string, unknown][], max?: number): Promise<(T & { id: string })[]>;
  ecrire(chemin: string, d: object): void;
  modifier(chemin: string, d: object): void;
  supprimer(chemin: string): void;
}
export interface Comptes {
  creer(email: string, motDePasse: string, nom: string): Promise<string>;
  motDePasse(uid: string, motDePasse: string): Promise<void>;
  activer(uid: string, actif: boolean): Promise<void>;
  supprimer(uid: string): Promise<void>;
}
export interface Contexte {
  uid: string | null;
  maintenant: string;
  id(): string;
  transaction<T>(f: (tx: Tx) => Promise<T>): Promise<T>;
  comptes: Comptes;
  cleInstallation?: string;
}
export class Refus extends Error {
  code: 'invalide' | 'interdit' | 'introuvable' | 'connexion';
  constructor(message: string, code: Refus['code'] = 'invalide') { super(message); this.code = code; }
}
function refuser(m: string, c?: Refus['code']): never { throw new Refus(m, c); }

export const CONFIG_DEFAUT: Config = { jourImpaye: 10, matricule: { separateur: '/', chiffres: 3, reprise: 'session' } };

// ---------- lecture des entrées ----------
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type D = Record<string, any>;
const texte = (v: unknown, nom: string, max = 120, requis = true): string => {
  const s = typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '';
  if (requis && !s) refuser(`${nom} : champ obligatoire.`);
  if (s.length > max) refuser(`${nom} : ${max} caractères maximum.`);
  return s;
};
const idv = (v: unknown, nom: string): string =>
  typeof v === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(v) ? v : refuser(`${nom} : choix obligatoire.`);
const listeId = (v: unknown, max: number, message: string): string[] => {
  const l = Array.isArray(v) ? [...new Set(v.map((x) => idv(x, 'Élément')))] : [];
  return l.length && l.length <= max ? l : refuser(message);
};
const entier = (v: unknown, nom: string, min: number, max = 1e10): number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= max ? v : refuser(`${nom} : montant ou nombre invalide.`);
const mois = (v: unknown, nom: string) => (estMois(v) ? v : refuser(`${nom} : mois invalide.`));
const couleur = (v: unknown, nom: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : refuser(`${nom} : couleur invalide.`));
const image = (v: unknown, nom: string, max: number): string => {
  if (!v) return '';
  if (typeof v !== 'string' || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v)) return refuser(`${nom} : image invalide.`);
  return v.length <= max ? v : refuser(`${nom} : image trop lourde.`);
};
const motDePasseValide = (v: unknown): string =>
  typeof v === 'string' && v.length >= 8 && v.length <= 100 ? v : refuser('Le mot de passe doit avoir 8 caractères minimum.');
const lien = (v: unknown, nom: string) => {
  const s = texte(v, nom, 300, false);
  return !s || /^https?:\/\/\S+$/i.test(s) ? s : refuser(`${nom} : le lien doit commencer par https://`);
};
const naissance = (v: unknown, auj: string): string => (!v ? '' : estJour(v) && v < auj ? v : refuser('Date de naissance invalide.'));

interface Env { c: Contexte; tx: Tx; u: Utilisateur; d: D; auj: string }
const exigerComplet = (u: Utilisateur) => { if (u.acces !== 'complet') refuser('Réservé à un accès complet.', 'interdit'); };
const exiger = (u: Utilisateur, p: Partie, e?: string) => {
  if (!peut(u, p, 2)) refuser("Vous n'avez pas l'autorisation de faire cette opération.", 'interdit');
  if (e && !voitEntite(u, e)) refuser("Vous n'avez pas accès à cette entité.", 'interdit');
};
const trouver = async <T>(tx: Tx, chemin: string, nom: string): Promise<T & { id: string }> =>
  (await tx.lire<T>(chemin)) ?? refuser(`${nom} introuvable.`, 'introuvable');
const utilisable = async <T extends { archive: boolean }>(tx: Tx, chemin: string, nom: string) => {
  const x = await trouver<T>(tx, chemin, nom);
  if (x.archive) refuser(`${nom} : cet élément est archivé.`);
  return x;
};
const dateOperation = (e: Env): string => {
  const j = estJour(e.d.date) ? (e.d.date as string) : refuser('Date invalide.');
  if (j > e.auj) refuser('La date ne peut pas être dans le futur.');
  return j;
};
const journal = (e: { c: Contexte; tx: Tx; u: { id: string; nom: string } }, action: string, cible: string, detail = '') =>
  e.tx.ecrire(`journal/${e.c.id()}`, { action, cible, detail, par: e.u.nom, uid: e.u.id, le: e.c.maintenant });

// ---------- caisses ----------
const lireCaisse = async (e: Env, entiteId: string, modeId: string): Promise<Caisse> =>
  (await e.tx.lire<Caisse>(`caisses/${entiteId}_${modeId}`)) ??
  { id: `${entiteId}_${modeId}`, entiteId, modeId, initial: 0, initialLe: e.auj, entrees: 0, sorties: 0, transferts: 0, solde: 0 };
const ecrireCaisse = (tx: Tx, k: Caisse) => {
  const solde = k.initial + k.entrees - k.sorties + k.transferts;
  if (solde < 0) refuser('Opération refusée : le solde de cette caisse deviendrait négatif.');
  const { id, ...reste } = k;
  tx.ecrire(`caisses/${id}`, { ...reste, solde });
};
const numero = async (tx: Tx, cle: string) => ((await tx.lire<{ n: number }>(`compteurs/${cle}`))?.n ?? 0) + 1;
const cleReference = (modeId: string, ref: string) => `references/${modeId}_${ref.toUpperCase().replace(/[^A-Z0-9]/g, '-')}`;

// ---------- encaissement (utilisé aussi par l'inscription) ----------
interface Paiement { droit: number; ecolage: number; modeId: string; reference: string; note: string; date: string }
const lirePaiement = (e: Env): Paiement => ({
  droit: entier(e.d.droit ?? 0, "Droit d'inscription", 0), ecolage: entier(e.d.ecolage ?? 0, 'Écolage', 0),
  modeId: idv(e.d.modeId, 'Mode de paiement'), reference: texte(e.d.reference, 'Référence', 40, false).replace(/\s/g, ''),
  note: texte(e.d.note, 'Note', 200, false), date: dateOperation(e),
});
/** Lit et vérifie tout, puis renvoie la fonction qui écrit : Firestore impose les lectures avant les écritures. */
async function preparerPaiement(e: Env, i: Inscription, f: Formation, ent: Entite, p: Paiement) {
  const total = p.droit + p.ecolage;
  if (total <= 0) refuser('Le montant doit être supérieur à zéro.');
  if (p.droit > resteDroit(i)) refuser(`Droit d'inscription : il reste seulement ${resteDroit(i)} Ar à payer.`);
  const { lignes, surplus } = repartir(i, f, p.ecolage);
  if (surplus > 0) refuser("Le montant dépasse l'écolage restant jusqu'à la fin des cours.");
  const toutes: Ligne[] = [...(p.droit ? [{ type: 'droit' as const, mois: null, montant: p.droit, reste: resteDroit(i) - p.droit }] : []), ...lignes];
  const mode = await utilisable<ModePaiement>(e.tx, `modes/${p.modeId}`, 'Mode de paiement');
  if (mode.refObligatoire && !p.reference) refuser(`La référence ${mode.nom} est obligatoire.`);
  const refCle = p.reference ? cleReference(p.modeId, p.reference) : '';
  if (refCle) {
    const deja = await e.tx.lire<{ no: string }>(refCle);
    if (deja) refuser(`Cette référence ${mode.nom} est déjà utilisée par le reçu ${deja.no}.`);
  }
  const k = await lireCaisse(e, i.entiteId, p.modeId);
  const cle = `recu_${i.entiteId}`;
  const n = await numero(e.tx, cle);
  const no = `R-${ent.prefixe}-${pad(n, 5)}`;
  const id = e.c.id();
  const paye = { ...i.paye };
  lignes.forEach((l) => { paye[l.mois!] = (paye[l.mois!] ?? 0) + l.montant; });
  const enc: Omit<Encaissement, 'id'> = {
    no, entiteId: i.entiteId, inscriptionId: i.id, etudiantId: i.etudiantId, formationId: i.formationId, nom: `${i.nom} ${i.prenoms}`,
    matricule: i.matricule, date: p.date, lignes: toutes, montant: total, modeId: p.modeId, reference: p.reference, note: p.note,
    par: e.u.nom, creeLe: e.c.maintenant, annule: false, motifAnnulation: '', annulePar: '', annuleLe: '',
  };
  return {
    id, no, maj: { droitPaye: i.droitPaye + p.droit, paye },
    ecrire() {
      e.tx.ecrire(`encaissements/${id}`, enc);
      if (refCle) e.tx.ecrire(refCle, { no, encaissementId: id });
      e.tx.ecrire(`compteurs/${cle}`, { n });
      ecrireCaisse(e.tx, { ...k, entrees: k.entrees + total });
      journal(e, 'encaisser', id, `${no} ${total} Ar`);
    },
  };
}

// ---------- utilisateurs ----------
function lireAcces(d: D) {
  const acces: Utilisateur['acces'] = ['complet', 'partiel', 'lecture'].includes(d.acces) ? d.acces : refuser('Accès : choix obligatoire.');
  const droits: Droits = { ...AUCUN_DROIT };
  if (acces === 'partiel') PARTIES.forEach((p) => { const n = d.droits?.[p]; droits[p] = (n === 1 || n === 2 ? n : 0) as Niveau; });
  const toutesEntites = acces === 'complet' || d.toutesEntites === true;
  const entites = toutesEntites ? [] : listeId(d.entites, 50, 'Choisissez au moins une entité.');
  if (acces === 'partiel' && !Object.values(droits).some((n) => n > 0)) refuser('Choisissez au moins une partie à voir ou à modifier.');
  return {
    acces, droits, toutesEntites, entites,
    totalGroupe: acces === 'complet' || (toutesEntites && d.totalGroupe === true),
    annuler: acces === 'complet' || (acces === 'partiel' && d.annuler === true),
    exporter: acces === 'complet' || d.exporter === true,
  };
}
const identifiantValide = (v: unknown): string => {
  const s = normaliserIdentifiant(typeof v === 'string' ? v : '');
  return /^[a-z0-9][a-z0-9._-]{2,29}$/.test(s) ? s : refuser("Nom d'utilisateur : 3 à 30 lettres ou chiffres, sans espace.");
};
async function autreComplet(tx: Tx, saufId: string) {
  const l = await tx.chercher<Utilisateur>('utilisateurs', [['acces', 'complet'], ['actif', true]]);
  if (!l.some((x) => x.id !== saufId)) refuser("Impossible : c'est le dernier compte avec un accès complet.");
}

// ---------- actions ----------
type Action = (e: Env) => Promise<Doc | void>;

/** Éléments simples des paramètres : création, ou modification si un identifiant est donné. */
const enregistrer = (coll: string, droit: (e: Env) => void, lire: (e: Env, avant: D | null, id: string) => Promise<Doc>): Action => async (e) => {
  droit(e);
  const id = e.d.id ? idv(e.d.id, 'Élément') : e.c.id();
  const avant = e.d.id ? await trouver<D>(e.tx, `${coll}/${id}`, 'Élément') : null;
  const doc = await lire(e, avant, id);
  e.tx.ecrire(`${coll}/${id}`, { ...doc, archive: avant?.archive ?? false });
  journal(e, avant ? 'modifier' : 'creer', `${coll}/${id}`, String(doc.nom ?? ''));
  return { id };
};
const complet = (e: Env) => exigerComplet(e.u);
const unique = async (e: Env, coll: string, champ: string, valeur: string, id: string, message: string) => {
  if ((await e.tx.chercher(coll, [[champ, valeur]], 2)).some((x) => x.id !== id)) refuser(message);
};
const codeCourt = (v: unknown, nom: string) => {
  const s = texte(v, nom, 5).toUpperCase();
  return /^[A-Z0-9]{2,5}$/.test(s) ? s : refuser(`${nom} : 2 à 5 lettres ou chiffres.`);
};
/** Où un élément peut être utilisé : sert à refuser la suppression. */
const USAGES: Record<string, [string, string][]> = {
  entites: [['formations', 'entiteId'], ['decaissements', 'entiteId'], ['caisses', 'entiteId'], ['transferts', 'entiteVersId']],
  formations: [['inscriptions', 'formationId'], ['classes', 'formationId']],
  classes: [['inscriptions', 'classeId']],
  sessions: [['inscriptions', 'sessionId']],
  modes: [['caisses', 'modeId']],
  categories: [['decaissements', 'categorieId']],
};
const elementParametre = (d: D) => {
  const coll: string = Object.keys(USAGES).includes(d.collection) ? d.collection : refuser('Élément inconnu.');
  return { coll, id: idv(d.id, 'Élément') };
};

const ACTIONS: Record<string, Action> = {
  async connexion(e) { e.tx.modifier(`utilisateurs/${e.u.id}`, { derniereConnexion: e.c.maintenant }); },

  // --- paramètres ---
  enregistrerEntite: enregistrer('entites', complet, async (e, avant, id) => {
    const prefixe = codeCourt(e.d.prefixe, 'Code des reçus');
    await unique(e, 'entites', 'prefixe', prefixe, id, 'Ce code de reçu est déjà utilisé par une autre entité.');
    const c = e.d.couleurs ?? {};
    return {
      nom: texte(e.d.nom, 'Nom', 40), prefixe, ordre: avant?.ordre ?? Date.parse(e.c.maintenant),
      couleurs: { barre: couleur(c.barre, 'Barre'), pied: couleur(c.pied, 'Bas du badge'), pastille: couleur(c.pastille, 'Formation'), accent: couleur(c.accent, 'Slogan') },
      slogan: texte(e.d.slogan, 'Slogan', 60, false), tel: texte(e.d.tel, 'Téléphone', 30, false), web: texte(e.d.web, 'Site web', 40, false),
      adresse: texte(e.d.adresse, 'Adresse', 90, false), qr: lien(e.d.qr, 'Lien du QR code'), logo: image(e.d.logo, 'Logo', 300_000),
    };
  }),
  enregistrerFormation: enregistrer('formations', complet, async (e, avant, id) => {
    const code = codeCourt(e.d.code, 'Code');
    const entiteId = avant ? avant.entiteId : (await utilisable<Entite>(e.tx, `entites/${idv(e.d.entiteId, 'Entité')}`, 'Entité')).id;
    await unique(e, 'formations', 'code', code, id, 'Ce code est déjà utilisé par une autre formation.');
    const t: Tarif = {
      depuis: avant ? mois(e.d.depuis, 'Appliquer à partir de') : '2000-01',
      droit: entier(e.d.droit, "Droit d'inscription", 0), presentiel: entier(e.d.presentiel, 'Écolage présentiel', 0), enligne: entier(e.d.enligne, 'Écolage en ligne', 0),
    };
    let tarifs: Tarif[] = avant?.tarifs ?? [];
    const actuel = tarifs.length ? tarifDuMois({ tarifs }, t.depuis) : null;
    if (!actuel || actuel.droit !== t.droit || actuel.presentiel !== t.presentiel || actuel.enligne !== t.enligne) {
      if (avant && t.depuis < moisDe(e.auj)) refuser('Un nouveau tarif ne peut pas commencer dans un mois passé.');
      tarifs = [...tarifs.filter((x) => x.depuis < t.depuis), t];
    }
    return { nom: texte(e.d.nom, 'Nom', 80), code, entiteId, tarifs };
  }),
  enregistrerClasse: enregistrer('classes', (e) => exiger(e.u, 'classes'), async (e, avant) => {
    const f = await utilisable<Formation>(e.tx, `formations/${avant ? avant.formationId : idv(e.d.formationId, 'Formation')}`, 'Formation');
    exiger(e.u, 'classes', f.entiteId);
    const mode = avant ? avant.mode : e.d.mode;
    if (mode !== 'presentiel' && mode !== 'enligne') refuser("Mode d'apprentissage : choix obligatoire.");
    return { nom: texte(e.d.nom, 'Nom de la classe', 40), entiteId: f.entiteId, formationId: f.id, mode };
  }),
  enregistrerSession: enregistrer('sessions', (e) => exiger(e.u, 'etudiants'), async (e) => ({
    nom: texte(e.d.nom, 'Nom de la session', 30), fin: mois(e.d.fin, 'Dernier mois de cours'),
  })),
  enregistrerMode: enregistrer('modes', complet, async (e, avant) => ({
    nom: texte(e.d.nom, 'Nom', 30), refObligatoire: e.d.refObligatoire === true, ordre: avant?.ordre ?? Date.parse(e.c.maintenant),
  })),
  enregistrerCategorie: enregistrer('categories', (e) => exiger(e.u, 'decaissements'), async (e) => ({ nom: texte(e.d.nom, 'Nom', 40) })),
  async enregistrerConfig(e) {
    exigerComplet(e.u);
    const m = e.d.matricule ?? {};
    if (!['/', '-', ''].includes(m.separateur) || ![3, 4, 5].includes(m.chiffres) || !['jamais', 'session', 'annee'].includes(m.reprise)) refuser('Format de matricule invalide.');
    e.tx.ecrire('config/general', {
      jourImpaye: entier(e.d.jourImpaye, 'Jour', 1, 28), matricule: { separateur: m.separateur, chiffres: m.chiffres, reprise: m.reprise },
    });
    journal(e, 'modifier', 'config');
  },
  async archiver(e) {
    exigerComplet(e.u);
    const { coll, id } = elementParametre(e.d);
    await trouver(e.tx, `${coll}/${id}`, 'Élément');
    e.tx.modifier(`${coll}/${id}`, { archive: e.d.archive === true });
    journal(e, e.d.archive ? 'archiver' : 'restaurer', `${coll}/${id}`);
  },
  async supprimer(e) {
    exigerComplet(e.u);
    const { coll, id } = elementParametre(e.d);
    await trouver(e.tx, `${coll}/${id}`, 'Élément');
    for (const [c, champ] of USAGES[coll]) {
      if ((await e.tx.chercher(c, [[champ, id]], 1)).length) refuser("Cet élément est déjà utilisé : vous pouvez seulement l'archiver.");
    }
    e.tx.supprimer(`${coll}/${id}`);
    journal(e, 'supprimer', `${coll}/${id}`);
  },
  async soldeInitial(e) {
    exigerComplet(e.u);
    const ent = await trouver<Entite>(e.tx, `entites/${idv(e.d.entiteId, 'Entité')}`, 'Entité');
    const m = await trouver<ModePaiement>(e.tx, `modes/${idv(e.d.modeId, 'Mode de paiement')}`, 'Mode de paiement');
    const k = await lireCaisse(e, ent.id, m.id);
    const v = entier(e.d.montant, 'Solde initial', 0);
    ecrireCaisse(e.tx, { ...k, initial: v, initialLe: dateOperation(e) });
    journal(e, 'solde initial', k.id, `${k.initial} vers ${v}`);
  },

  // --- étudiants ---
  async inscrire(e) {
    const { d, tx, u } = e;
    const f = await utilisable<Formation>(tx, `formations/${idv(d.formationId, 'Formation')}`, 'Formation');
    exiger(u, 'etudiants', f.entiteId);
    const ent = await utilisable<Entite>(tx, `entites/${f.entiteId}`, 'Entité');
    const s = await utilisable<Session>(tx, `sessions/${idv(d.sessionId, 'Session')}`, 'Session');
    const mode: Inscription['mode'] = d.mode === 'presentiel' || d.mode === 'enligne' ? d.mode : refuser("Mode d'apprentissage : choix obligatoire.");
    let classeId: string | null = null;
    if (d.classeId) {
      const cl = await utilisable<Classe>(tx, `classes/${idv(d.classeId, 'Classe')}`, 'Classe');
      if (cl.formationId !== f.id || cl.mode !== mode) refuser('Cette classe ne correspond pas à la formation ou au mode choisi.');
      classeId = cl.id;
    }
    const debut = mois(d.debut, 'Début des cours');
    const fin = d.fin ? mois(d.fin, 'Fin des cours') : s.fin;
    if (fin < debut) refuser('La fin des cours est avant le début des cours.');
    let et: Omit<Etudiant, 'id'>, etudiantId: string;
    if (d.etudiantId) {
      const x = await trouver<Etudiant>(tx, `etudiants/${idv(d.etudiantId, 'Étudiant')}`, 'Étudiant');
      etudiantId = x.id; et = x;
      const deja = await tx.chercher<Inscription>('inscriptions', [['etudiantId', x.id]]);
      if (!deja.some((i) => voitEntite(u, i.entiteId))) refuser('Étudiant introuvable.', 'introuvable');
      if (deja.some((i) => i.formationId === f.id && i.sessionId === s.id)) refuser('Cet étudiant est déjà inscrit à cette formation pour cette session.');
    } else {
      etudiantId = e.c.id();
      et = {
        nom: texte(d.nom, 'Nom', 60).toUpperCase(), prenoms: texte(d.prenoms, 'Prénoms', 80), tel: texte(d.tel, 'Téléphone', 30, false),
        naissance: naissance(d.naissance, e.auj), photo: image(d.photo, 'Photo', 120_000), creeLe: e.c.maintenant,
      };
    }
    const cfg = (await tx.lire<Config>('config/general')) ?? CONFIG_DEFAUT;
    const { reprise, separateur, chiffres } = cfg.matricule;
    const cleMat = `mat_${f.id}${reprise === 'session' ? `_${s.id}` : reprise === 'annee' ? `_${debut.slice(0, 4)}` : ''}`;
    const n = await numero(tx, cleMat);
    const id = e.c.id();
    const ins: Omit<Inscription, 'id'> = {
      etudiantId, nom: et.nom, prenoms: et.prenoms, tel: et.tel, naissance: et.naissance, entiteId: f.entiteId, formationId: f.id, mode,
      classeId, sessionId: s.id, matricule: formaterMatricule(f.code, separateur, n, chiffres), debut, fin,
      droitDu: tarifDuMois(f, debut).droit, droitPaye: 0, paye: {}, badgeLe: null, creeLe: e.c.maintenant, creePar: u.nom,
    };
    const veutPayer = (d.droit ?? 0) !== 0 || (d.ecolage ?? 0) !== 0;
    if (veutPayer) exiger(u, 'encaissements', f.entiteId);
    const p = veutPayer ? await preparerPaiement(e, { ...ins, id }, f, ent, lirePaiement(e)) : null;
    if (!d.etudiantId) tx.ecrire(`etudiants/${etudiantId}`, et);
    tx.ecrire(`inscriptions/${id}`, { ...ins, ...(p?.maj ?? {}) });
    tx.ecrire(`compteurs/${cleMat}`, { n });
    p?.ecrire();
    journal(e, 'inscrire', id, `${ins.nom} ${ins.matricule}`);
    return { inscriptionId: id, etudiantId, matricule: ins.matricule, encaissementId: p?.id ?? null, no: p?.no ?? null };
  },
  async modifierEtudiant(e) {
    exiger(e.u, 'etudiants');
    const x = await trouver<Etudiant>(e.tx, `etudiants/${idv(e.d.id, 'Étudiant')}`, 'Étudiant');
    const l = await e.tx.chercher<Inscription>('inscriptions', [['etudiantId', x.id]]);
    if (!l.some((i) => voitEntite(e.u, i.entiteId))) refuser('Étudiant introuvable.', 'introuvable');
    const v = {
      nom: texte(e.d.nom, 'Nom', 60).toUpperCase(), prenoms: texte(e.d.prenoms, 'Prénoms', 80), tel: texte(e.d.tel, 'Téléphone', 30, false),
      naissance: naissance(e.d.naissance, e.auj),
    };
    e.tx.modifier(`etudiants/${x.id}`, { ...v, ...(e.d.photo === undefined ? {} : { photo: image(e.d.photo, 'Photo', 120_000) }) });
    l.forEach((i) => e.tx.modifier(`inscriptions/${i.id}`, v));
    journal(e, 'modifier', `etudiants/${x.id}`, v.nom);
  },
  /** Déplace des étudiants vers une classe (ou les retire si classeId est vide). */
  async changerClasse(e) {
    exiger(e.u, 'classes');
    const ids = listeId(e.d.inscriptions, 200, 'Choisissez entre 1 et 200 étudiants.');
    const cl = e.d.classeId ? await utilisable<Classe>(e.tx, `classes/${idv(e.d.classeId, 'Classe')}`, 'Classe') : null;
    const l: Inscription[] = [];
    for (const id of ids) l.push(await trouver<Inscription>(e.tx, `inscriptions/${id}`, 'Inscription'));
    l.forEach((i) => {
      exiger(e.u, 'classes', i.entiteId);
      if (cl && (i.formationId !== cl.formationId || i.mode !== cl.mode)) refuser(`${i.nom} : la classe ne correspond pas à sa formation ou à son mode.`);
    });
    l.forEach((i) => e.tx.modifier(`inscriptions/${i.id}`, { classeId: cl?.id ?? null }));
    journal(e, 'changer de classe', cl?.id ?? 'aucune', `${l.length} étudiants`);
  },
  /** Fixe le dernier mois de cours : aucun écolage n'est dû après. */
  async finCours(e) {
    const i = await trouver<Inscription>(e.tx, `inscriptions/${idv(e.d.id, 'Inscription')}`, 'Inscription');
    exiger(e.u, 'etudiants', i.entiteId);
    const fin = mois(e.d.fin, 'Fin des cours');
    if (fin < i.debut) refuser('La fin des cours est avant le début des cours.');
    if (Object.keys(i.paye).some((m) => i.paye[m] > 0 && m > fin)) refuser('Des mois sont déjà payés après cette date.');
    e.tx.modifier(`inscriptions/${i.id}`, { fin });
    journal(e, 'fin des cours', i.id, fin);
  },
  async badgesImprimes(e) {
    exiger(e.u, 'badges');
    const ids = listeId(e.d.inscriptions, 400, 'Choisissez entre 1 et 400 badges.');
    for (const id of ids) exiger(e.u, 'badges', (await trouver<Inscription>(e.tx, `inscriptions/${id}`, 'Inscription')).entiteId);
    ids.forEach((id) => e.tx.modifier(`inscriptions/${id}`, { badgeLe: e.c.maintenant }));
  },

  // --- argent ---
  async encaisser(e) {
    const i = await trouver<Inscription>(e.tx, `inscriptions/${idv(e.d.inscriptionId, 'Étudiant')}`, 'Inscription');
    exiger(e.u, 'encaissements', i.entiteId);
    const f = await trouver<Formation>(e.tx, `formations/${i.formationId}`, 'Formation');
    const ent = await trouver<Entite>(e.tx, `entites/${i.entiteId}`, 'Entité');
    const p = await preparerPaiement(e, i, f, ent, lirePaiement(e));
    e.tx.modifier(`inscriptions/${i.id}`, p.maj);
    p.ecrire();
    return { encaissementId: p.id, no: p.no };
  },
  async annulerEncaissement(e) {
    const x = await trouver<Encaissement>(e.tx, `encaissements/${idv(e.d.id, 'Reçu')}`, 'Reçu');
    exiger(e.u, 'encaissements', x.entiteId);
    if (!e.u.annuler) refuser("Vous n'avez pas l'autorisation d'annuler un reçu.", 'interdit');
    if (x.annule) refuser('Ce reçu est déjà annulé.');
    const motif = texte(e.d.motif, 'Motif', 200);
    const i = await trouver<Inscription>(e.tx, `inscriptions/${x.inscriptionId}`, 'Inscription');
    const k = await lireCaisse(e, x.entiteId, x.modeId);
    const paye = { ...i.paye };
    let droitPaye = i.droitPaye;
    x.lignes.forEach((l) => {
      if (l.type === 'droit') { droitPaye -= l.montant; return; }
      paye[l.mois!] = (paye[l.mois!] ?? 0) - l.montant;
      if (paye[l.mois!] <= 0) delete paye[l.mois!];
    });
    ecrireCaisse(e.tx, { ...k, entrees: k.entrees - x.montant });
    e.tx.modifier(`inscriptions/${i.id}`, { droitPaye, paye });
    e.tx.modifier(`encaissements/${x.id}`, { annule: true, motifAnnulation: motif, annulePar: e.u.nom, annuleLe: e.c.maintenant });
    if (x.reference) e.tx.supprimer(cleReference(x.modeId, x.reference));
    journal(e, 'annuler', x.id, `${x.no} ${motif}`);
  },
  async decaisser(e) {
    const ent = await utilisable<Entite>(e.tx, `entites/${idv(e.d.entiteId, 'Entité')}`, 'Entité');
    exiger(e.u, 'decaissements', ent.id);
    const m = await utilisable<ModePaiement>(e.tx, `modes/${idv(e.d.modeId, 'Mode de paiement')}`, 'Mode de paiement');
    const cat = await utilisable<{ archive: boolean }>(e.tx, `categories/${idv(e.d.categorieId, 'Catégorie')}`, 'Catégorie');
    const montant = entier(e.d.montant, 'Montant', 1);
    const k = await lireCaisse(e, ent.id, m.id);
    if (k.solde < montant) refuser(`Solde insuffisant : la caisse ${ent.nom}, ${m.nom} contient ${k.solde} Ar.`);
    const n = await numero(e.tx, 'decaissement');
    const id = e.c.id(), no = `D-${pad(n, 5)}`;
    const photo = image(e.d.justificatif, 'Justificatif', 700_000);
    const x: Omit<Decaissement, 'id'> = {
      no, entiteId: ent.id, date: dateOperation(e), categorieId: cat.id, beneficiaire: texte(e.d.beneficiaire, 'Bénéficiaire', 80),
      motif: texte(e.d.motif, 'Motif', 200), montant, modeId: m.id, justificatif: !!photo,
      par: e.u.nom, creeLe: e.c.maintenant, annule: false, motifAnnulation: '', annulePar: '', annuleLe: '',
    };
    e.tx.ecrire(`decaissements/${id}`, x);
    if (photo) e.tx.ecrire(`justificatifs/${id}`, { entiteId: ent.id, image: photo });
    e.tx.ecrire('compteurs/decaissement', { n });
    ecrireCaisse(e.tx, { ...k, sorties: k.sorties + montant });
    journal(e, 'decaisser', id, `${no} ${montant} Ar`);
    return { id, no };
  },
  async annulerDecaissement(e) {
    const x = await trouver<Decaissement>(e.tx, `decaissements/${idv(e.d.id, 'Décaissement')}`, 'Décaissement');
    exiger(e.u, 'decaissements', x.entiteId);
    if (!e.u.annuler) refuser("Vous n'avez pas l'autorisation d'annuler un décaissement.", 'interdit');
    if (x.annule) refuser('Ce décaissement est déjà annulé.');
    const motif = texte(e.d.motif, 'Motif', 200);
    const k = await lireCaisse(e, x.entiteId, x.modeId);
    ecrireCaisse(e.tx, { ...k, sorties: k.sorties - x.montant });
    e.tx.modifier(`decaissements/${x.id}`, { annule: true, motifAnnulation: motif, annulePar: e.u.nom, annuleLe: e.c.maintenant });
    journal(e, 'annuler', x.id, `${x.no} ${motif}`);
  },
  async transferer(e) {
    const de = [idv(e.d.entiteId, 'Entité'), idv(e.d.modeId, 'Caisse de départ')], vers = [idv(e.d.entiteVersId, 'Entité'), idv(e.d.modeVersId, "Caisse d'arrivée")];
    exiger(e.u, 'soldes', de[0]); exiger(e.u, 'soldes', vers[0]);
    if (de.join() === vers.join()) refuser('Choisissez deux caisses différentes.');
    for (const [a, b] of [de, vers]) { await utilisable<Entite>(e.tx, `entites/${a}`, 'Entité'); await utilisable<ModePaiement>(e.tx, `modes/${b}`, 'Mode de paiement'); }
    const montant = entier(e.d.montant, 'Montant', 1);
    const k1 = await lireCaisse(e, de[0], de[1]), k2 = await lireCaisse(e, vers[0], vers[1]);
    if (k1.solde < montant) refuser(`Solde insuffisant : la caisse de départ contient ${k1.solde} Ar.`);
    const id = e.c.id();
    e.tx.ecrire(`transferts/${id}`, {
      entiteId: de[0], modeId: de[1], entiteVersId: vers[0], modeVersId: vers[1], montant, date: dateOperation(e),
      note: texte(e.d.note, 'Note', 200, false), par: e.u.nom, creeLe: e.c.maintenant,
    });
    ecrireCaisse(e.tx, { ...k1, transferts: k1.transferts - montant });
    ecrireCaisse(e.tx, { ...k2, transferts: k2.transferts + montant });
    journal(e, 'transferer', id, `${montant} Ar`);
    return { id };
  },

  // --- utilisateurs ---
  async modifierUtilisateur(e) {
    exigerComplet(e.u);
    const x = await trouver<Utilisateur>(e.tx, `utilisateurs/${idv(e.d.id, 'Utilisateur')}`, 'Utilisateur');
    const a = lireAcces(e.d);
    if (x.acces === 'complet' && a.acces !== 'complet') await autreComplet(e.tx, x.id);
    e.tx.modifier(`utilisateurs/${x.id}`, { ...a, nom: texte(e.d.nom, 'Nom de la personne', 60) });
    journal(e, 'modifier', `utilisateurs/${x.id}`, `${x.identifiant} ${a.acces}`);
  },
};

/** Une même opération envoyée deux fois (coupure réseau, double clic) n'est enregistrée qu'une fois. */
const uneSeuleFois = (c: Contexte, opId: string | undefined, uid: string, f: (tx: Tx) => Promise<Doc | void>): Promise<Doc> =>
  c.transaction(async (tx) => {
    const cle = opId === undefined ? '' : `operations/${idv(opId, 'Opération')}`;
    if (cle) {
      const deja = await tx.lire<{ uid: string; resultat: Doc }>(cle);
      if (deja) return deja.uid === uid ? deja.resultat : refuser('Opération invalide.', 'interdit');
    }
    const resultat: Doc = (await f(tx)) ?? {};
    if (cle) tx.ecrire(cle, { uid, resultat, le: c.maintenant });
    return resultat;
  });

async function creerCompte(c: Contexte, d: D, doitChanger: boolean, verifier: (tx: Tx) => Promise<void>, par: { id: string; nom: string } | null, apres?: (tx: Tx) => void) {
  const a = lireAcces(d), identifiant = identifiantValide(d.identifiant), nom = texte(d.nom, 'Nom de la personne', 60), mdp = motDePasseValide(d.motDePasse);
  await c.transaction(async (tx) => {
    await verifier(tx);
    if ((await tx.chercher('utilisateurs', [['identifiant', identifiant]], 1)).length) refuser("Ce nom d'utilisateur existe déjà.");
  });
  const uid = await c.comptes.creer(emailInterne(identifiant), mdp, nom);
  try {
    await c.transaction(async (tx) => {
      await verifier(tx);
      const u: Omit<Utilisateur, 'id'> = { identifiant, nom, ...a, actif: true, doitChanger, creeLe: c.maintenant, derniereConnexion: null };
      tx.ecrire(`utilisateurs/${uid}`, u);
      apres?.(tx);
      journal({ c, tx, u: par ?? { id: uid, nom } }, 'creer', `utilisateurs/${uid}`, identifiant);
    });
  } catch (err) { await c.comptes.supprimer(uid); throw err; }
  return { id: uid };
}

/** Point d'entrée unique du serveur. */
export async function executer(c: Contexte, action: string, donnees: unknown, opId?: string): Promise<Doc> {
  const d = (donnees && typeof donnees === 'object' ? donnees : {}) as D;

  if (action === 'installer') {
    if (!c.cleInstallation || d.cle !== c.cleInstallation) refuser("Clé d'installation incorrecte.", 'interdit');
    return creerCompte(c, { ...d, acces: 'complet' }, false, async (tx) => {
      if (await tx.lire('config/general')) refuser('Espace Caisse est déjà installé.');
    }, null, (tx) => {
      tx.ecrire('config/general', CONFIG_DEFAUT);
      const t = Date.parse(c.maintenant);
      ([['especes', 'Espèces', false], ['mvola', 'MVola', true], ['autres', 'Autres', false]] as const)
        .forEach(([id, nom, refObligatoire], n) => tx.ecrire(`modes/${id}`, { nom, refObligatoire, ordre: t + n, archive: false }));
    });
  }

  const uid = c.uid ?? refuser('Connectez-vous.', 'connexion');
  const lireMoi = async (tx: Tx, premiere = false) => {
    const u = await tx.lire<Utilisateur>(`utilisateurs/${uid}`);
    if (!u || !u.actif) return refuser('Ce compte est désactivé.', 'connexion');
    if (u.doitChanger && !premiere) refuser("Choisissez d'abord votre mot de passe.", 'connexion');
    return u;
  };

  if (action === 'changerMotDePasse') {
    const mdp = motDePasseValide(d.nouveau);
    await c.transaction((tx) => lireMoi(tx, true));
    await c.comptes.motDePasse(uid, mdp);
    await c.transaction(async (tx) => {
      const u = await lireMoi(tx, true);
      tx.modifier(`utilisateurs/${uid}`, { doitChanger: false });
      journal({ c, tx, u }, 'mot de passe', uid);
    });
    return {};
  }
  if (['creerUtilisateur', 'reinitialiserMotDePasse', 'activerUtilisateur'].includes(action)) {
    const moi = await c.transaction((tx) => lireMoi(tx));
    exigerComplet(moi);
    if (action === 'creerUtilisateur') return creerCompte(c, d, true, async (tx) => exigerComplet(await lireMoi(tx)), moi);
    const id = idv(d.id, 'Utilisateur');
    if (action === 'reinitialiserMotDePasse') {
      const mdp = motDePasseValide(d.motDePasse);
      if (id === uid) refuser('Pour votre propre compte, utilisez « Changer mon mot de passe ».');
      // Le blocage est écrit avant le nouveau mot de passe : le provisoire ne donne jamais un accès direct.
      await c.transaction(async (tx) => {
        await trouver(tx, `utilisateurs/${id}`, 'Utilisateur');
        tx.modifier(`utilisateurs/${id}`, { doitChanger: true });
        journal({ c, tx, u: moi }, 'réinitialiser', id);
      });
      await c.comptes.motDePasse(id, mdp);
      return {};
    }
    const actif = d.actif === true;
    await c.transaction(async (tx) => {
      const x = await trouver<Utilisateur>(tx, `utilisateurs/${id}`, 'Utilisateur');
      if (!actif && x.acces === 'complet') await autreComplet(tx, id);
      tx.modifier(`utilisateurs/${id}`, { actif });
      journal({ c, tx, u: moi }, actif ? 'activer' : 'désactiver', id);
    });
    await c.comptes.activer(id, actif);
    return {};
  }

  const f: Action = Object.prototype.hasOwnProperty.call(ACTIONS, action) ? ACTIONS[action] : refuser('Action inconnue.');
  return uneSeuleFois(c, opId, uid, async (tx) => f({ c, tx, u: await lireMoi(tx), d, auj: jourMadagascar(c.maintenant) }));
}
