import { beforeEach, describe, expect, it } from 'vitest';
import { ajouterMois, calculerDu, estJour, plageMois, tarifDuMois } from '../shared/calcul';
import { enLettres, montantEnLettres } from '../shared/lettres';
import { Memoire } from '../shared/memoire';

const COUL = { barre: '#027cd2', pied: '#002551', pastille: '#ffc017', accent: '#1565b0' };
let m: Memoire, admin: string, cav: string, hl: string, par: string, ang: string, gA: string, ses: string, cat: string;
const auj = '2026-12-22';
const doc = (c: string, id: string) => m.docs.get(`${c}/${id}`) as any;
const base = () => ({ nom: 'Rakoto', prenoms: 'Hery', formationId: par, mode: 'presentiel', classeId: gA, sessionId: ses, debut: '2026-10' });
const refus = (p: Promise<unknown>, t: RegExp) => expect(p).rejects.toThrow(t);
const solde = (e = cav, mo = 'especes') => doc('caisses', `${e}_${mo}`)?.solde ?? 0;

beforeEach(async () => {
  m = new Memoire();
  m.maintenant = () => `${auj}T08:00:00.000Z`;
  admin = (await m.appeler(null, 'installer', { cle: 'demo', identifiant: 'direction', nom: 'Direction', motDePasse: 'motdepasse1' })).id;
  const A = (a: string, d: object) => m.appeler(admin, a, d).then((r) => r.id);
  cav = await A('enregistrerEntite', { nom: 'CAV', prefixe: 'cav', couleurs: COUL });
  hl = await A('enregistrerEntite', { nom: 'Horizon Langues', prefixe: 'HL', couleurs: COUL });
  par = await A('enregistrerFormation', { entiteId: cav, nom: 'Concours Paramédical', code: 'PAR', droit: 50000, presentiel: 80000, enligne: 70000 });
  ang = await A('enregistrerFormation', { entiteId: hl, nom: 'Anglais A1', code: 'ANG', droit: 30000, presentiel: 50000, enligne: 50000 });
  gA = await A('enregistrerClasse', { formationId: par, nom: 'Groupe A', mode: 'presentiel' });
  ses = await A('enregistrerSession', { nom: 'Août 2027', fin: '2027-08' });
  cat = await A('enregistrerCategorie', { nom: 'Fournitures' });
});

describe('calculs', () => {
  it('mois', () => {
    expect(ajouterMois('2026-12', 1)).toBe('2027-01');
    expect(ajouterMois('2026-01', -1)).toBe('2025-12');
    expect(plageMois('2026-11', '2027-02')).toHaveLength(4);
    expect(estJour('2026-02-30')).toBe(false);
  });
  it('montants en lettres', () => {
    const c: [number, string][] = [[21, 'vingt et un'], [71, 'soixante et onze'], [80, 'quatre-vingts'], [81, 'quatre-vingt-un'], [91, 'quatre-vingt-onze'], [200, 'deux cents'], [201, 'deux cent un'],
      [1000, 'mille'], [80000, 'quatre-vingt mille'], [200000, 'deux cent mille'], [210000, 'deux cent dix mille'], [1835000, 'un million huit cent trente-cinq mille'], [80_000_000, 'quatre-vingts millions']];
    c.forEach(([n, t]) => expect(enLettres(n)).toBe(t));
    expect(montantEnLettres(2_000_000)).toBe("deux millions d'ariary");
    expect(montantEnLettres(50_000)).toBe('cinquante mille ariary');
  });
  it('le mois courant devient impayé à partir du 10', () => {
    const f = { tarifs: [{ depuis: '2000-01', droit: 0, presentiel: 80000, enligne: 0 }] };
    const i = { mode: 'presentiel' as const, debut: '2026-11', fin: '2027-08', droitDu: 0, droitPaye: 0, paye: { '2026-11': 80000, '2026-12': 30000 } };
    expect(calculerDu(i, f, '2026-12-09', 10).total).toBe(0);
    expect(calculerDu(i, f, '2026-12-10', 10)).toMatchObject({ total: 50000, mois: [{ mois: '2026-12', partiel: true }] });
    expect(calculerDu({ ...i, fin: '2026-11' }, f, '2027-05-20', 10).total).toBe(0);
  });
});

describe('inscription et encaissement', () => {
  it('inscrit, paie le droit et 2 mois sur un seul reçu', async () => {
    const r = await m.appeler(admin, 'inscrire', { ...base(), droit: 50000, ecolage: 160000, modeId: 'mvola', reference: ' 31 04 ', date: auj });
    expect(r).toMatchObject({ matricule: 'PAR/001', no: 'R-CAV-00001' });
    expect(doc('inscriptions', r.inscriptionId)).toMatchObject({ nom: 'RAKOTO', droitPaye: 50000, paye: { '2026-10': 80000, '2026-11': 80000 } });
    expect(doc('encaissements', r.encaissementId)).toMatchObject({ montant: 210000, reference: '3104', annule: false });
    expect(solde(cav, 'mvola')).toBe(210000);
  });
  it('un paiement partiel complète le mois le plus ancien', async () => {
    const r = await m.appeler(admin, 'inscrire', base());
    const e = (x: number) => m.appeler(admin, 'encaisser', { inscriptionId: r.inscriptionId, ecolage: x, modeId: 'especes', date: auj });
    await e(30000); const b = await e(70000);
    expect(doc('inscriptions', r.inscriptionId).paye).toEqual({ '2026-10': 80000, '2026-11': 20000 });
    expect(doc('encaissements', b.encaissementId).lignes).toEqual([{ type: 'ecolage', mois: '2026-10', montant: 50000, reste: 0 }, { type: 'ecolage', mois: '2026-11', montant: 20000, reste: 60000 }]);
    await refus(e(80000 * 11), /dépasse/);
  });
  it('refuse les montants, dates et références incorrects', async () => {
    const { inscriptionId } = await m.appeler(admin, 'inscrire', { ...base(), droit: 50000, modeId: 'mvola', reference: 'AB12', date: auj });
    const e = (x: object) => m.appeler(admin, 'encaisser', { inscriptionId, ecolage: 1000, modeId: 'especes', date: auj, ...x });
    await refus(e({ ecolage: 0 }), /supérieur/); await refus(e({ ecolage: -5 }), /invalide/); await refus(e({ ecolage: 1.5 }), /invalide/);
    await refus(e({ date: '2026-12-23' }), /futur/); await refus(e({ droit: 1 }), /reste seulement 0/);
    await refus(e({ modeId: 'mvola' }), /obligatoire/); await refus(e({ modeId: 'mvola', reference: 'ab 12' }), /déjà utilisée par le reçu R-CAV-00001/);
  });
  it('la même opération envoyée deux fois compte une seule fois', async () => {
    const { inscriptionId } = await m.appeler(admin, 'inscrire', base());
    const d = { inscriptionId, ecolage: 80000, modeId: 'especes', date: auj };
    const [a, b] = await Promise.all([m.appeler(admin, 'encaisser', d, 'op-1'), m.appeler(admin, 'encaisser', d, 'op-1')]);
    expect(a).toEqual(b); expect(solde()).toBe(80000); expect(m.collection('encaissements')).toHaveLength(1);
  });
  it('numéros uniques avec 20 inscriptions en même temps', async () => {
    const l = await Promise.all(Array.from({ length: 20 }, (_, i) => m.appeler(admin, 'inscrire', { ...base(), nom: `N${i}` })));
    expect(new Set(l.map((x) => x.matricule)).size).toBe(20);
  });
  it('annule un reçu : mois, caisse et référence libérés, reçu conservé', async () => {
    const r = await m.appeler(admin, 'inscrire', { ...base(), droit: 50000, ecolage: 80000, modeId: 'mvola', reference: 'Z9', date: auj });
    await refus(m.appeler(admin, 'annulerEncaissement', { id: r.encaissementId, motif: ' ' }), /Motif/);
    await m.appeler(admin, 'annulerEncaissement', { id: r.encaissementId, motif: 'Erreur' });
    expect(doc('inscriptions', r.inscriptionId)).toMatchObject({ droitPaye: 0, paye: {} });
    expect(doc('encaissements', r.encaissementId)).toMatchObject({ annule: true, motifAnnulation: 'Erreur' });
    expect(solde(cav, 'mvola')).toBe(0);
    await refus(m.appeler(admin, 'annulerEncaissement', { id: r.encaissementId, motif: 'x' }), /déjà annulé/);
    await m.appeler(admin, 'encaisser', { inscriptionId: r.inscriptionId, ecolage: 80000, modeId: 'mvola', reference: 'Z9', date: auj });
  });
  it('refuse d\'annuler un reçu si l\'argent est déjà dépensé', async () => {
    const r = await m.appeler(admin, 'inscrire', { ...base(), droit: 50000, modeId: 'especes', date: auj });
    await m.appeler(admin, 'decaisser', { entiteId: cav, modeId: 'especes', categorieId: cat, montant: 40000, beneficiaire: 'B', motif: 'M', date: auj });
    await refus(m.appeler(admin, 'annulerEncaissement', { id: r.encaissementId, motif: 'x' }), /négatif/);
    expect(solde()).toBe(10000);
  });
  it('deuxième inscription dans une autre entité, pas deux fois la même', async () => {
    const r = await m.appeler(admin, 'inscrire', base());
    const s = await m.appeler(admin, 'inscrire', { etudiantId: r.etudiantId, formationId: ang, mode: 'enligne', sessionId: ses, debut: '2026-12' });
    expect(s.matricule).toBe('ANG/001');
    await refus(m.appeler(admin, 'inscrire', { ...base(), etudiantId: r.etudiantId }), /déjà inscrit/);
    await m.appeler(admin, 'modifierEtudiant', { id: r.etudiantId, nom: 'Rabe', prenoms: 'Hery', tel: '034' });
    expect(doc('inscriptions', s.inscriptionId).nom).toBe('RABE');
  });
  it('matricule : recommence selon le réglage', async () => {
    const s2 = (await m.appeler(admin, 'enregistrerSession', { nom: 'Août 2028', fin: '2028-08' })).id;
    await m.appeler(admin, 'inscrire', base());
    expect((await m.appeler(admin, 'inscrire', { ...base(), sessionId: s2 })).matricule).toBe('PAR/001');
    await m.appeler(admin, 'enregistrerConfig', { jourImpaye: 5, matricule: { separateur: '-', chiffres: 4, reprise: 'jamais' } });
    expect((await m.appeler(admin, 'inscrire', base())).matricule).toBe('PAR-0001');
    expect((await m.appeler(admin, 'inscrire', { ...base(), sessionId: s2 })).matricule).toBe('PAR-0002');
  });
  it('classe : seulement la bonne formation et le bon mode', async () => {
    const r = await m.appeler(admin, 'inscrire', { ...base(), classeId: null, mode: 'enligne' });
    await refus(m.appeler(admin, 'changerClasse', { inscriptions: [r.inscriptionId], classeId: gA }), /ne correspond pas/);
    const s = await m.appeler(admin, 'inscrire', { ...base(), classeId: null });
    await m.appeler(admin, 'changerClasse', { inscriptions: [s.inscriptionId], classeId: gA });
    expect(doc('inscriptions', s.inscriptionId)).toMatchObject({ classeId: gA, matricule: s.matricule });
  });
});

describe('tarifs', () => {
  it('un nouveau tarif ne change pas les mois d\'avant', async () => {
    const t = { id: par, nom: 'Concours Paramédical', code: 'PAR', droit: 50000, presentiel: 85000, enligne: 75000 };
    await refus(m.appeler(admin, 'enregistrerFormation', { ...t, depuis: '2026-11' }), /passé/);
    await m.appeler(admin, 'enregistrerFormation', { ...t, depuis: '2027-01' });
    const f = doc('formations', par);
    expect(tarifDuMois(f, '2026-12').presentiel).toBe(80000); expect(tarifDuMois(f, '2027-01').presentiel).toBe(85000);
    const { inscriptionId } = await m.appeler(admin, 'inscrire', { ...base(), debut: '2026-12' });
    await m.appeler(admin, 'encaisser', { inscriptionId, ecolage: 165000, modeId: 'especes', date: auj });
    expect(doc('inscriptions', inscriptionId).paye).toEqual({ '2026-12': 80000, '2027-01': 85000 });
  });
  it('codes uniques, éléments utilisés seulement archivables', async () => {
    await refus(m.appeler(admin, 'enregistrerFormation', { entiteId: hl, nom: 'X', code: 'par', droit: 0, presentiel: 0, enligne: 0 }), /déjà utilisé/);
    await m.appeler(admin, 'inscrire', base());
    await refus(m.appeler(admin, 'supprimer', { collection: 'formations', id: par }), /archiver/);
    await m.appeler(admin, 'archiver', { collection: 'formations', id: par, archive: true });
    await refus(m.appeler(admin, 'inscrire', base()), /archivé/);
    await m.appeler(admin, 'supprimer', { collection: 'formations', id: ang });
    await refus(m.appeler(admin, 'supprimer', { collection: 'utilisateurs', id: admin }), /inconnu/);
  });
});

describe('caisses', () => {
  const dep = (x: object = {}) => m.appeler(admin, 'decaisser', { entiteId: cav, modeId: 'especes', categorieId: cat, montant: 60000, beneficiaire: 'Papeterie', motif: 'Craies', date: auj, ...x });
  it('solde initial, dépense, transfert et annulation', async () => {
    await refus(dep(), /Solde insuffisant/);
    await m.appeler(admin, 'soldeInitial', { entiteId: cav, modeId: 'especes', montant: 100000, date: '2026-09-01' });
    const d = await dep(); expect(d.no).toBe('D-00001'); expect(solde()).toBe(40000);
    await refus(m.appeler(admin, 'soldeInitial', { entiteId: cav, modeId: 'especes', montant: 50000, date: auj }), /négatif/);
    const t = { entiteId: cav, modeId: 'especes', entiteVersId: cav, modeVersId: 'mvola', montant: 40000, date: auj };
    await refus(m.appeler(admin, 'transferer', { ...t, montant: 40001 }), /insuffisant/);
    await refus(m.appeler(admin, 'transferer', { ...t, modeVersId: 'especes' }), /différentes/);
    await m.appeler(admin, 'transferer', t);
    expect([solde(), solde(cav, 'mvola')]).toEqual([0, 40000]);
    await m.appeler(admin, 'annulerDecaissement', { id: d.id, motif: 'Doublon' }); expect(solde()).toBe(60000);
  });
});

describe('utilisateurs et accès', () => {
  const droits = { etudiants: 2, classes: 1, badges: 2, encaissements: 2, decaissements: 0, soldes: 1, impayes: 1 };
  const creer = (x: object = {}) => m.appeler(admin, 'creerUtilisateur', { identifiant: 'Caisse2', nom: 'Voahangy', motDePasse: 'provisoire1', acces: 'partiel', droits, entites: [cav], ...x });
  it('installation une seule fois et avec la clé', async () => {
    const d = { identifiant: 'pirate', nom: 'P', motDePasse: 'motdepasse1' };
    await refus(m.appeler(null, 'installer', { ...d, cle: 'non' }), /Clé/); await refus(m.appeler(null, 'installer', { ...d, cle: 'demo' }), /déjà installé/);
    const v = new Memoire(); v.cle = ''; await refus(v.appeler(null, 'installer', { ...d, cle: '' }), /Clé/);
  });
  it('mot de passe provisoire, puis accès limité à son rôle et son entité', async () => {
    const { id } = await creer();
    await refus(creer(), /existe déjà/);
    await refus(m.appeler(id, 'inscrire', base()), /mot de passe/);
    await m.appeler(id, 'changerMotDePasse', { nouveau: 'nouveau-mdp' });
    expect(m.connecter('caisse2@espace-caisse.local', 'nouveau-mdp')).toBe(id);
    const r = await m.appeler(id, 'inscrire', { ...base(), droit: 50000, modeId: 'especes', date: auj });
    await refus(m.appeler(id, 'inscrire', { ...base(), formationId: ang, classeId: null }), /entité/);
    await refus(m.appeler(id, 'annulerEncaissement', { id: r.encaissementId, motif: 'x' }), /autorisation/);
    await refus(m.appeler(id, 'decaisser', { entiteId: cav, modeId: 'especes', categorieId: cat, montant: 1, beneficiaire: 'a', motif: 'b', date: auj }), /autorisation/);
    await refus(m.appeler(id, 'transferer', { entiteId: cav, modeId: 'especes', entiteVersId: cav, modeVersId: 'mvola', montant: 1, date: auj }), /autorisation/);
    for (const [a, d] of [['creerUtilisateur', {}], ['enregistrerEntite', {}], ['soldeInitial', {}], ['enregistrerConfig', {}], ['modifierUtilisateur', { id, acces: 'complet', nom: 'x' }], ['reinitialiserMotDePasse', { id: admin, motDePasse: 'x'.repeat(9) }]] as const)
      await refus(m.appeler(id, a, d), /accès complet/);
    await m.appeler(admin, 'activerUtilisateur', { id, actif: false });
    await refus(m.appeler(id, 'connexion'), /désactivé/); expect(m.connecter('caisse2@espace-caisse.local', 'nouveau-mdp')).toBeNull();
  });
  it('lecture seule ne modifie rien', async () => {
    const { id } = await creer({ acces: 'lecture', toutesEntites: true, annuler: true });
    await m.appeler(id, 'changerMotDePasse', { nouveau: 'nouveau-mdp' });
    await refus(m.appeler(id, 'inscrire', base()), /autorisation/); expect(doc('utilisateurs', id).annuler).toBe(false);
  });
  it('garde toujours un accès complet', async () => {
    await refus(m.appeler(admin, 'activerUtilisateur', { id: admin, actif: false }), /dernier compte/);
    await refus(m.appeler(admin, 'modifierUtilisateur', { id: admin, nom: 'D', acces: 'lecture', toutesEntites: true }), /dernier compte/);
    await creer({ identifiant: 'patron', acces: 'complet' });
    await m.appeler(admin, 'modifierUtilisateur', { id: admin, nom: 'D', acces: 'lecture', toutesEntites: true });
  });
  it('réinitialisation : le provisoire oblige à changer', async () => {
    const { id } = await creer(); await m.appeler(id, 'changerMotDePasse', { nouveau: 'nouveau-mdp' });
    await m.appeler(admin, 'reinitialiserMotDePasse', { id, motDePasse: 'provisoire2' });
    await refus(m.appeler(id, 'connexion'), /mot de passe/);
  });
  it('sans connexion ou action inconnue : refus', async () => {
    await refus(m.appeler(null, 'encaisser', {}), /Connectez/); await refus(m.appeler(admin, 'constructor', {}), /inconnue/);
  });
});
