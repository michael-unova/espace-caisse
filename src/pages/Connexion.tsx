import { useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import type { Utilisateur } from '../../shared/types';
import type { Backend } from '../backend';
import { Case, Champ, Envoyer, Erreur, Logo, Texte, useEnvoi } from '../ui';

export const Boite = ({ children }: { children: ReactNode }) => <div className="centre"><div className="boite"><div className="marque"><Logo />Espace Caisse</div>{children}</div></div>;
export function MotDePasse({ et, v, on, nouveau, autoFocus }: { et: string; v: string; on: (v: string) => void; nouveau?: boolean; autoFocus?: boolean }) {
  const [vu, setVu] = useState(false);
  return <Champ et={et} lien={vu ? 'Masquer' : 'Afficher'} onLien={() => setVu(!vu)}><Texte type={vu ? 'text' : 'password'} v={v} on={on} required autoFocus={autoFocus} aria-label={et} autoComplete={nouveau ? 'new-password' : 'current-password'} /></Champ>;
}
export function Connexion({ b }: { b: Backend }) {
  const [id, setId] = useState(import.meta.env.VITE_DEMO && b.demo ? 'direction' : ''), [mdp, setMdp] = useState(import.meta.env.VITE_DEMO && b.demo ? 'demo1234' : ''), [rester, setRester] = useState(true);
  const { occupe, erreur, lancer } = useEnvoi();
  return <Boite><form onSubmit={(e: FormEvent) => { e.preventDefault(); void lancer(() => b.connecter(id, mdp, rester)); }}>
    <Erreur t={erreur} />{b.demo && <p className="g pt">Mode démo : données fictives, rien n'est enregistré.</p>}
    <div className="f un"><Champ et="Nom d'utilisateur"><Texte v={id} on={setId} required autoFocus aria-label="Nom d'utilisateur" autoCapitalize="none" spellCheck={false} autoComplete="username" /></Champ><MotDePasse et="Mot de passe" v={mdp} on={setMdp} /></div>
    <div style={{ margin: '12px 0 14px' }}><Case v={rester} on={setRester}>Rester connecté sur cet ordinateur</Case></div>
    <div style={{ display: 'grid' }}><Envoyer occupe={occupe}>Se connecter</Envoyer></div>
    <p className="g pt" style={{ marginBottom: 0 }}>Mot de passe oublié ? Demandez à l'administrateur.</p></form></Boite>;
}
export function NouveauMotDePasse({ b, moi, titre, apres }: { b: Backend; moi: Utilisateur; titre?: ReactNode; apres?: () => void }) {
  const [n, setN] = useState(''), [c, setC] = useState('');
  const { occupe, erreur, lancer } = useEnvoi();
  return <form onSubmit={(e) => { e.preventDefault(); void lancer(async () => {
    if (n.length < 8) throw new Error('8 caractères minimum.');
    if (n !== c) throw new Error('Les deux mots de passe ne sont pas identiques.');
    await b.appeler('changerMotDePasse', { nouveau: n });
    await b.connecter(moi.identifiant, n, true);
    apres?.();
  }); }}>{titre}<Erreur t={erreur} /><div className="f un"><MotDePasse et="Nouveau mot de passe" v={n} on={setN} nouveau autoFocus /><MotDePasse et="Confirmer le mot de passe" v={c} on={setC} nouveau /></div>
    <p className="g pt">8 caractères minimum. L'administrateur ne pourra pas le voir.</p><div style={{ display: 'grid' }}><Envoyer occupe={occupe}>Enregistrer et continuer</Envoyer></div></form>;
}
export function Installation({ b }: { b: Backend }) {
  const [d, setD] = useState({ cle: '', nom: '', identifiant: '', motDePasse: '' });
  const { occupe, erreur, lancer } = useEnvoi();
  const s = (k: keyof typeof d) => (v: string) => setD({ ...d, [k]: v });
  return <Boite><form onSubmit={(e) => { e.preventDefault(); void lancer(async () => { await b.appeler('installer', d); location.hash = ''; await b.connecter(d.identifiant, d.motDePasse, true); }); }}>
    <b>Première installation</b><p className="g pt">Crée le premier compte avec un accès complet. Possible une seule fois.</p><Erreur t={erreur} />
    <div className="f un"><MotDePasse et="Clé d'installation" v={d.cle} on={s('cle')} autoFocus /><Champ et="Votre nom"><Texte v={d.nom} on={s('nom')} required aria-label="Votre nom" /></Champ><Champ et="Nom d'utilisateur"><Texte v={d.identifiant} on={s('identifiant')} required aria-label="Nom d'utilisateur" autoCapitalize="none" /></Champ><MotDePasse et="Mot de passe" v={d.motDePasse} on={s('motDePasse')} nouveau /></div>
    <div style={{ display: 'grid', marginTop: 16 }}><Envoyer occupe={occupe}>Créer le compte</Envoyer></div></form></Boite>;
}
