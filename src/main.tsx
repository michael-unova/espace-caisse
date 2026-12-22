import { Component, StrictMode, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/source-sans-3/400.css';
import '@fontsource/source-sans-3/600.css';
import '@fontsource/open-sans/600.css';
import '@fontsource/open-sans/700.css';
import '@fontsource/jost/400.css';
import '@fontsource/caveat/600.css';
import './app.css';
import { moisDe } from '../shared/calcul';
import type { Partie, Utilisateur } from '../shared/types';
import { creerBackend } from './backend';
import type { Backend } from './backend';
import { Fournisseur, useEtat } from './etat';
import type { Page } from './etat';
import { Decaissements, Encaissements, Impayes, NouveauDecaissement, NouvelEncaissement, Soldes } from './pages/Argent';
import { Badges, Classes } from './pages/Classes';
import { Boite, Connexion, Installation, NouveauMotDePasse } from './pages/Connexion';
import { Etudiants, Fiche, NouvelleInscription } from './pages/Etudiants';
import { Parametres } from './pages/Parametres';
import { PremiersPas, Tableau } from './pages/Tableau';
import { Bouton, Choix, Dialogue, Logo } from './ui';
import { Ar, ar, aujourdhui, dateLongue, heureFr, jourFr, moisCourant, moisLong, somme } from './util';

const PAGES: Record<Page, { v: () => ReactNode; partie?: Partie; n?: 1 | 2; onglet?: Page }> = {
  tableau: { v: Tableau }, etudiants: { v: Etudiants, partie: 'etudiants' }, fiche: { v: Fiche, partie: 'etudiants', onglet: 'etudiants' }, inscription: { v: NouvelleInscription, partie: 'etudiants', n: 2, onglet: 'etudiants' },
  classes: { v: Classes, partie: 'classes' }, badges: { v: Badges, partie: 'badges' }, encaissements: { v: Encaissements, partie: 'encaissements' }, encaisser: { v: NouvelEncaissement, partie: 'encaissements', n: 2, onglet: 'encaissements' },
  decaissements: { v: Decaissements, partie: 'decaissements' }, decaisser: { v: NouveauDecaissement, partie: 'decaissements', n: 2, onglet: 'decaissements' }, soldes: { v: Soldes, partie: 'soldes' }, impayes: { v: Impayes, partie: 'impayes' }, parametres: { v: Parametres },
};
const ONGLETS: ([Page, string] | null)[] = [['tableau', 'Tableau de bord'], null, ['etudiants', 'Étudiants'], ['classes', 'Classes'], ['badges', 'Badges'], null, ['encaissements', 'Encaissements'], ['decaissements', 'Décaissements'], ['soldes', 'Soldes'], ['impayes', 'Impayés']];

function Coquille() {
  const s = useEtat(), { route, aller, moi, choix, attente } = s, [att, setAtt] = useState(false), [plus, setPlus] = useState(false), [sortir, setSortir] = useState(false);
  const permis = (p: Page) => { const x = PAGES[p]; return !x.partie || s.peut(x.partie, x.n ?? 1); };
  const def = PAGES[route.page] ? route.page : 'tableau', page = permis(def) ? def : 'tableau', onglet = PAGES[page].onglet ?? page;
  const visibles = ONGLETS.filter((o) => !o || permis(o[0])).filter((o, i, l) => o || (i > 0 && l[i - 1] !== null && l.slice(i).some(Boolean)));
  const total = (e?: string) => ar(somme(s.encaissements.filter((x) => !x.annule && moisDe(x.date) === moisCourant() && (!e || x.entiteId === e)), (x) => x.montant)), voitEnc = s.peut('encaissements', 1);
  const ents = s.entites.filter((e) => !e.archive || e.id === choix);
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (document.querySelector('dialog[open]')) return; const p = ({ F2: 'inscription', F3: 'encaisser', F4: 'decaisser' } as Record<string, Page>)[e.key]; if (p && !e.altKey && !e.ctrlKey && permis(p)) { e.preventDefault(); aller(p); } };
    addEventListener('keydown', f); return () => removeEventListener('keydown', f);
  });
  useEffect(() => { document.querySelector('main')?.scrollTo(0, 0); }, [page, route.id]);
  const deco = () => (attente.length ? setAtt(true) : setSortir(true));
  // Changer d'entité depuis une fiche ou un formulaire ramène à la liste.
  const choisir = (e: string) => aller(PAGES[page].onglet ?? page, page === 'parametres' ? route.id : '', e);
  const Vue = s.pret && !s.formations.length && page !== 'parametres' && page !== 'soldes' ? PremiersPas : PAGES[page].v;
  const erreurs = attente.filter((a) => a.erreur).length;
  return <div className="coq">
    <nav className="ents" aria-label="Entités">{moi.totalGroupe && <button className="e gr" aria-current={!choix} onClick={() => choisir('')}><b>Tout le groupe</b>{voitEnc && <span>{total()} encaissés</span>}</button>}{ents.map((e) => <button key={e.id} className="e" aria-current={choix === e.id} onClick={() => choisir(e.id)}><b>{e.nom}</b>{voitEnc && <span>{total(e.id)} encaissés</span>}</button>)}{voitEnc && <div className="g pt" style={{ padding: '9px 16px' }}>Montants de {moisLong(moisCourant())}</div>}<div className="bas"><button className="lien" onClick={deco}>Se déconnecter</button></div></nav>
    <div className="mob haut"><Logo t={26} />{ents.length > 0 && <Choix aria-label="Entité" v={choix} on={choisir} options={[...(moi.totalGroupe ? [['', 'Tout le groupe'] as [string, string]] : []), ...ents.map((e) => [e.id, e.nom] as [string, string])]} />}{attente.length > 0 && <Bouton s onClick={() => setAtt(true)}>{attente.length} en attente</Bouton>}</div>
    <div className="dr"><nav className="ong" aria-label="Pages">{visibles.map((o, i) => (o ? <button key={o[0]} aria-current={onglet === o[0] ? 'page' : undefined} onClick={() => aller(o[0])}>{o[1]}</button> : <i key={i} />))}<button className="fin" aria-current={onglet === 'parametres' ? 'page' : undefined} onClick={() => aller('parametres')}>Paramètres</button></nav>
      <main>{!s.pret && <div className="barre"><i /></div>}{!s.enLigne && <div className="avis att" style={{ marginTop: 12, marginBottom: 0 }}><span>Pas de connexion internet. Vous pouvez continuer à inscrire et à encaisser : tout sera envoyé au retour de la connexion.</span></div>}{erreurs > 0 && <div className="avis err" style={{ marginTop: 12, marginBottom: 0 }}><span>{erreurs} opération{erreurs > 1 ? 's' : ''} en attente à corriger.</span><button className="lien" onClick={() => setAtt(true)}>Voir</button></div>}<Vue key={`${page}${route.id && page !== 'encaisser' && page !== 'parametres' ? route.id : ''}`} /></main></div>
    <nav className="mob bas" aria-label="Pages">{([['tableau', 'Tableau'], ['etudiants', 'Étudiants'], ['encaissements', 'Encaisser']] as [Page, string][]).filter(([p]) => permis(p)).map(([p, t]) => <button key={p} aria-current={onglet === p ? 'page' : undefined} onClick={() => aller(p)}>{t}</button>)}<button onClick={() => setPlus(true)}>Plus</button></nav>
    <div className="etat"><span>{moi.nom}</span><span><i className={`pto ${s.enLigne ? '' : 'att'}`} />{s.enLigne ? 'Connecté' : 'Hors connexion'}</span>{attente.length > 0 && <span><button className="lien" onClick={() => setAtt(true)}>{attente.length} opération{attente.length > 1 ? 's' : ''} en attente</button></span>}<span>{s.pret ? `Dernière mise à jour ${heureFr(s.majLe).slice(-5)}` : 'Chargement...'}</span>{s.b.demo && <span>Mode démo</span>}<span className="der">{dateLongue(aujourdhui())}</span></div>
    {plus && <Dialogue titre="Menu" fermer={() => setPlus(false)}><div style={{ display: 'grid', gap: 8 }}>{[...ONGLETS.filter((o): o is [Page, string] => !!o && permis(o[0])), ['parametres', 'Paramètres'] as [Page, string]].map(([p, t]) => <Bouton key={p} onClick={() => { setPlus(false); aller(p); }}>{t}</Bouton>)}<Bouton onClick={() => { setPlus(false); deco(); }}>Se déconnecter</Bouton></div></Dialogue>}
    {sortir && <Dialogue titre="Se déconnecter" fermer={() => setSortir(false)} pied={<><Bouton onClick={() => setSortir(false)}>Annuler</Bouton><Bouton p onClick={() => void s.b.deconnecter()}>Se déconnecter</Bouton></>}>Les données gardées sur cet ordinateur seront effacées.</Dialogue>}
    {att && <Dialogue titre="Opérations en attente" fermer={() => setAtt(false)} pied={<><Bouton onClick={() => setAtt(false)}>Fermer</Bouton><Bouton p onClick={() => void s.reessayer(true)}>Envoyer maintenant</Bouton></>}>{!attente.length ? <p>Tout a été envoyé.</p> : <><p style={{ marginTop: 0 }}>Ces opérations sont gardées sur cet ordinateur. Ne vous déconnectez pas avant leur envoi.</p>{attente.map((a) => <div key={a.opId} style={{ borderTop: '1px solid #e6e8e9', padding: '8px 0' }}><b>{a.nom}</b>, {a.action === 'inscrire' ? 'inscription' : 'encaissement'}{a.montant > 0 && `, ${Ar(a.montant)}`}, {jourFr(a.date)}{a.erreur && <><div className="r">{a.erreur}</div>{a.erreur.toLowerCase().includes('référence') && <CorrigerRef a={a} />}<button className="lien" onClick={() => { if (confirm("Retirer cette opération ? Elle ne sera pas enregistrée. Vous devrez la saisir de nouveau.")) s.retirerAttente(a.opId); }}>Retirer et saisir de nouveau</button></>}</div>)}</>}</Dialogue>}
  </div>;
}
function CorrigerRef({ a }: { a: { opId: string; action: string; donnees: Record<string, unknown>; nom: string; entiteId: string; montant: number; date: string } }) {
  const s = useEtat(), [r, setR] = useState(String(a.donnees.reference ?? '')), [e, setE] = useState('');
  return <div className="ac" style={{ margin: '6px 0' }}><input type="text" style={{ width: 200 }} aria-label="Référence corrigée" value={r} onChange={(x) => setR(x.target.value)} /><Bouton onClick={async () => { try { await s.envoyer(a.action, { ...a.donnees, reference: r }, { nom: a.nom, entiteId: a.entiteId, montant: a.montant, date: a.date }); s.retirerAttente(a.opId); } catch (x) { setE((x as Error).message); } }}>Renvoyer</Bouton>{e && <span className="r">{e}</span>}</div>;
}

const Attendre = ({ t }: { t: string }) => <div className="centre" style={{ background: '#fff' }}><div style={{ textAlign: 'center' }}><Logo t={84} anime /><div style={{ fontSize: 26, fontWeight: 600, marginTop: 14 }}>Espace Caisse</div><div className="g" role="status">{t}</div></div></div>;
function Racine() {
  const [b, setB] = useState<Backend | null | undefined>(undefined), [uid, setUid] = useState<string | null | undefined>(undefined), [moi, setMoi] = useState<Utilisateur | null | undefined>(undefined), [hash, setHash] = useState(location.hash), [err, setErr] = useState(''), vu = useRef('');
  useEffect(() => { void creerBackend().then(setB, (e) => setErr((e as Error).message)); const f = () => setHash(location.hash); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  useEffect(() => b?.surSession((u) => { setUid(u); if (!u) setMoi(undefined); }), [b]);
  useEffect(() => { if (!b || !uid) return; setMoi(undefined); return b.ecouterDoc(`utilisateurs/${uid}`, (d) => setMoi(d as unknown as Utilisateur | null), () => setMoi(null)); }, [b, uid]);
  useEffect(() => { if (b && moi?.actif && !moi.doitChanger && vu.current !== moi.id) { vu.current = moi.id; b.appeler('connexion', {}).catch(() => undefined); } }, [b, moi]);
  if (err) return <Boite><p className="r">{err}</p><Bouton onClick={() => location.reload()}>Recharger</Bouton></Boite>;
  if (b === undefined) return <Attendre t="Démarrage..." />;
  if (b === null) return <Boite><b>Configuration manquante</b><p>Les valeurs Firebase ne sont pas renseignées. Voir le fichier .env.example.</p></Boite>;
  if (hash.startsWith('#/installation') && !uid) return <Installation b={b} />;
  if (uid === undefined) return <Attendre t="Connexion en cours..." />;
  if (uid === null) return <Connexion b={b} />;
  if (moi === undefined) return <Attendre t="Chargement des données..." />;
  if (!moi || !moi.actif) return <Boite><p>Ce compte est désactivé ou n'existe pas. Contactez l'administrateur.</p><Bouton onClick={() => void b.deconnecter()}>Se déconnecter</Bouton></Boite>;
  if (moi.doitChanger) return <Boite><NouveauMotDePasse b={b} moi={moi} titre={<><b>Bienvenue, {moi.nom}</b><p className="g" style={{ marginTop: 2 }}>Choisissez votre propre mot de passe pour continuer.</p></>} /></Boite>;
  return <Fournisseur key={uid} b={b} moi={moi}><Coquille /></Fournisseur>;
}
class Garde extends Component<{ children: ReactNode }, { e: Error | null }> {
  state = { e: null as Error | null };
  static getDerivedStateFromError(e: Error) { return { e }; }
  render() { return this.state.e ? <Boite><b>Un problème est survenu</b><p className="g">Vos données sont en sécurité. Rechargez la page.</p><p className="g pt">{this.state.e.message}</p><Bouton p onClick={() => { location.hash = ''; location.reload(); }}>Recharger</Bouton></Boite> : this.props.children; }
}
// Messages des champs en français, quelle que soit la langue du navigateur.
addEventListener('invalid', (e) => {
  const c = e.target as HTMLInputElement, v = c.validity;
  c.setCustomValidity(v.valueMissing ? 'Ce champ est obligatoire.' : v.tooShort ? `${c.minLength} caractères au minimum.` : v.typeMismatch && c.type === 'url' ? 'Le lien doit commencer par https://' : v.customError ? c.validationMessage : 'Valeur incorrecte.');
}, true);
for (const t of ['input', 'change']) addEventListener(t, (e) => (e.target as HTMLInputElement).setCustomValidity?.(''), true);

createRoot(document.getElementById('app')!).render(<StrictMode><Garde><Racine /></Garde></StrictMode>);
