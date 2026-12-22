import { useEffect, useMemo, useRef, useState } from 'react';
import { montantPourMois, plageMois, repartir, resteDuMois, tarifDuMois } from '../../shared/calcul';
import type { Encaissement, Etudiant, Inscription } from '../../shared/types';
import { useEtat } from '../etat';
import { DialogueRecu } from '../Recu';
import { Bouton, Champ, Choix, DialogueForm, Envoyer, Erreur, Grille, Kv, Montant, Panneau, Segment, Tete, Texte, useEnvoi } from '../ui';
import { Ar, ar, aujourdhui, correspond, exporter, jourFr, moisCourant, moisCourt, moisLong, optionsMois, reduireImage, somme } from '../util';
import { MiniBadge } from '../Badge';
import type { Colonne } from '../ui';

export const APP = { presentiel: 'Présentiel', enligne: 'En ligne' } as const;
export const objet = (x: Encaissement) => x.lignes.map((l) => (l.type === 'droit' ? "Droit d'inscription" : `${moisCourt(l.mois!)}${l.reste > 0 ? ' (partiel)' : ''}`)).reduce((s, t, i) => { const e = x.lignes[i].type === 'ecolage', premier = e && !x.lignes.slice(0, i).some((l) => l.type === 'ecolage'); return s + (i ? ', ' : '') + (premier ? 'Écolage ' : '') + t; }, '');
export const Paiement = ({ i }: { i: Inscription }) => { const d = useEtat().du(i).total; return d ? <span className="r">Doit {ar(d)}</span> : <>À jour</>; };

export function Etudiants() {
  const s = useEtat(), { dans, nom, aller, peut } = s;
  const [q, setQ] = useState(''), [f, setF] = useState(''), [c, setC] = useState(''), [e, setE] = useState(''), [sel, setSel] = useState('');
  const l = useMemo(() => s.inscriptions.filter((i) => dans(i.entiteId) && (!f || i.formationId === f) && (!c || (c === '-' ? !i.classeId : i.classeId === c)) && (!e || (e === 'du') === s.du(i).total > 0) && (!q || correspond(q, i.nom, i.prenoms, i.tel, i.matricule))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [s.inscriptions, s.formations, s.choix, s.config, q, f, c, e]);
  const x = l.find((i) => i.id === sel), siennes = x ? s.inscriptions.filter((i) => i.etudiantId === x.etudiantId) : [];
  return <><Tete titre="Étudiants">{s.moi.exporter && <Bouton onClick={() => exporter('Etudiants', [['Nom', 'Prénoms', 'Matricule', 'Entité', 'Formation', 'Classe', 'Mode', 'Session', 'Téléphone', 'Début', 'Reste à payer'], ...l.map((i) => [i.nom, i.prenoms, i.matricule, nom(s.entites, i.entiteId), nom(s.formations, i.formationId), nom(s.classes, i.classeId), APP[i.mode], nom(s.sessions, i.sessionId), i.tel, moisLong(i.debut), s.du(i).total])])}>Exporter vers Excel</Bouton>}{peut('etudiants', 2) && <Bouton p touche="F2" onClick={() => aller('inscription')}>Nouvelle inscription</Bouton>}</Tete>
    <div className="filtres"><Texte type="search" v={q} on={setQ} placeholder="Nom, téléphone ou matricule" aria-label="Rechercher" />
      <Choix aria-label="Formation" v={f} on={(v) => { setF(v); setC(''); }} vide="Toutes les formations" options={s.formations.filter((y) => dans(y.entiteId)).map((y) => [y.id, y.nom])} />
      <Choix aria-label="Classe" v={c} on={setC} vide="Toutes les classes" options={[['-', 'Sans classe'], ...s.classes.filter((y) => dans(y.entiteId) && (!f || y.formationId === f)).map((y) => [y.id, `${y.nom}, ${nom(s.formations, y.formationId)}`] as [string, string])]} />
      <Choix aria-label="Paiement" v={e} on={setE} vide="Tous les paiements" options={[['ok', 'À jour'], ['du', 'Impayés']]} /></div>
    <div className="duo"><Grille lignes={l} cle={(i) => i.id} sel={sel} onSel={(i) => setSel(i.id)} onOuvrir={(i) => aller('fiche', i.etudiantId)} vide={q ? `Aucun étudiant ne correspond à "${q}"` : 'Aucun étudiant.'} effacer={q || f || c || e ? () => { setQ(''); setF(''); setC(''); setE(''); } : undefined}
      cols={([{ t: 'Nom et prénoms', v: (i) => <b>{i.nom} {i.prenoms}</b> }, { t: 'Matricule', v: (i) => i.matricule }, { t: 'Entité', v: (i) => nom(s.entites, i.entiteId), cm: true }, { t: 'Formation', v: (i) => nom(s.formations, i.formationId), cm: true }, { t: 'Classe', v: (i) => nom(s.classes, i.classeId) || <span className="g">Sans classe</span>, cm: true }, { t: 'Paiement', n: true, v: (i) => <Paiement i={i} /> }] as Colonne<Inscription>[]).filter((k) => !s.choix || k.t !== 'Entité')}
      pied={<><span>{new Set(l.map((i) => i.etudiantId)).size} étudiants</span><span>{l.length} inscriptions</span><span className="tt">À recevoir <b>{Ar(somme(l, (i) => s.du(i).total))}</b></span></>} />
      <Panneau ouvert={!!x} fermer={() => setSel('')}>{x && <><h3>{x.nom} {x.prenoms}</h3><div className="g pt">{x.tel ? `Tél. ${x.tel}` : 'Pas de téléphone'}</div>
        {siennes.map((i) => { const d = s.du(i), payes = Object.keys(i.paye).filter((m) => { const fo = s.formations.find((y) => y.id === i.formationId); return fo && resteDuMois(i, fo, m) === 0; }).sort(); return <div key={i.id}><h4>{nom(s.entites, i.entiteId)}</h4><Kv a="Formation">{nom(s.formations, i.formationId)}</Kv><Kv a="Classe">{nom(s.classes, i.classeId) || 'Sans classe'}, {APP[i.mode]}</Kv><Kv a="Matricule">{i.matricule}</Kv><Kv a="Session">{nom(s.sessions, i.sessionId)}</Kv><Kv a="Payé jusqu'à">{payes.length ? moisCourt(payes[payes.length - 1], true) : '-'}</Kv><Kv a="Reste à payer"><span className={d.total ? 'r' : ''}>{Ar(d.total)}</span></Kv></div>; })}
        <div className="fo">{peut('encaissements', 2) && <Bouton p onClick={() => aller('encaisser', x.id)}>Encaisser</Bouton>}{peut('etudiants', 1) && <Bouton onClick={() => aller('fiche', x.etudiantId)}>Ouvrir la fiche</Bouton>}</div></>}</Panneau></div></>;
}

export function Fiche() {
  const s = useEtat(), { nom, aller, peut, b } = s, id = s.route.id;
  const siennes = s.inscriptions.filter((i) => i.etudiantId === id), a = siennes[0];
  const [et, setEt] = useState<Etudiant | null>(null), [paies, setPaies] = useState<Encaissement[]>([]), [recu, setRecu] = useState<Encaissement | null>(null), [dlg, setDlg] = useState<{ t: 'modifier' | 'classe' | 'fin' | 'badge'; i?: Inscription } | null>(null);
  const cle = siennes.map((i) => i.id).join(), sig = `${a?.nom}${a?.prenoms}${a?.tel}`;
  useEffect(() => { let ok = true; b.lire(`etudiants/${id}`).then((d) => ok && setEt(d as unknown as Etudiant)).catch(() => undefined); return () => { ok = false; }; }, [b, id, sig, dlg]);
  const voitEnc = peut('encaissements', 1);
  useEffect(() => {
    if (!voitEnc) return;
    const m: Record<string, Encaissement[]> = {};
    const u = siennes.map((i) => b.ecouter('encaissements', [['entiteId', i.entiteId], ['inscriptionId', i.id]], null, (l) => { m[i.id] = l as unknown as Encaissement[]; setPaies(Object.values(m).flat().sort((x, y) => y.date.localeCompare(x.date) || y.creeLe.localeCompare(x.creeLe))); }, console.error));
    return () => u.forEach((f) => f());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b, cle, voitEnc]);
  if (!a) return <><Tete titre="Étudiant" /><p className="g">{s.pret ? 'Étudiant introuvable.' : 'Chargement...'}</p></>;
  return <><Tete titre={`${a.nom} ${a.prenoms}`}>{peut('etudiants', 2) && <><Bouton onClick={() => setDlg({ t: 'modifier' })} disabled={!et}>Modifier</Bouton><Bouton p onClick={() => aller('inscription', id)}>Ajouter une inscription</Bouton></>}</Tete>
    <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>{et?.photo && <img src={et.photo} alt="" style={{ width: 60, height: 72, objectFit: 'cover', border: '1px solid #c4c8cb' }} />}<div className="g">{[a.tel && `Tél. ${a.tel}`, a.naissance && `né(e) le ${jourFr(a.naissance)}`, `${siennes.length} inscription${siennes.length > 1 ? 's' : ''}`].filter(Boolean).join(', ')}</div></div>
    {siennes.map((i) => {
      const f = s.formations.find((x) => x.id === i.formationId), du = s.du(i), dus = new Set(du.mois.map((m) => m.mois)), l = paies.filter((x) => x.inscriptionId === i.id);
      return <section key={i.id}><div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginTop: 18 }}><h2 style={{ margin: 0 }}>{nom(s.entites, i.entiteId)}, {nom(s.formations, i.formationId)}</h2><div className="ac">
        {peut('classes', 2) && <Bouton onClick={() => setDlg({ t: 'classe', i })}>Changer de classe</Bouton>}{peut('etudiants', 2) && <Bouton onClick={() => setDlg({ t: 'fin', i })}>Fin des cours</Bouton>}{peut('badges', 1) && <Bouton onClick={() => setDlg({ t: 'badge', i })}>Badge</Bouton>}{peut('encaissements', 2) && <Bouton onClick={() => aller('encaisser', i.id)}>Encaisser</Bouton>}</div></div>
        <div className="g">{i.matricule}, {nom(s.classes, i.classeId) || 'sans classe'}, {APP[i.mode]}, session {nom(s.sessions, i.sessionId)}, cours jusqu'à {moisLong(i.fin)}. Droit d'inscription : {i.droitPaye >= i.droitDu ? 'payé' : <span className="r">reste {Ar(i.droitDu - i.droitPaye)}</span>}. <Paiement i={i} /></div>
        {f && <div className="mois">{plageMois(i.debut, i.fin).slice(0, 60).map((m) => { const r = resteDuMois(i, f, m), p = i.paye[m] ?? 0; return <span key={m} className={r === 0 ? 'paye' : dus.has(m) ? 'du' : 'venir'} title={moisLong(m)}>{moisCourt(m)}<small>{r === 0 ? 'payé' : p ? `reste ${ar(r)}` : dus.has(m) ? 'dû' : 'à venir'}</small></span>; })}</div>}
        {voitEnc && <div className="cadre"><table><thead><tr><th>Date</th><th>Reçu</th><th className="cm">Objet</th><th className="cm">Mode</th><th className="n">Montant</th></tr></thead><tbody>{l.map((x) => <tr key={x.id} className={x.annule ? 'ann' : ''}><td>{jourFr(x.date)}</td><td><button className="lien" onClick={() => setRecu(x)}>{x.no}</button></td><td className="cm">{objet(x)}</td><td className="cm">{nom(s.modes, x.modeId)}</td><td className="n">{ar(x.montant)}</td></tr>)}{!l.length && <tr><td colSpan={5} className="g">Aucun paiement.</td></tr>}</tbody></table></div>}
      </section>;
    })}
    {recu && <DialogueRecu x={recu} fermer={() => setRecu(null)} />}
    {dlg?.t === 'modifier' && et && <Modifier et={et} fermer={() => setDlg(null)} />}
    {dlg?.t === 'classe' && <ChangerClasse i={dlg.i!} fermer={() => setDlg(null)} />}
    {dlg?.t === 'fin' && <Fin i={dlg.i!} fermer={() => setDlg(null)} />}
    {dlg?.t === 'badge' && <VoirBadge i={dlg.i!} fermer={() => setDlg(null)} />}</>;
}
function Photo({ v, on }: { v: string; on: (v: string) => void }) {
  const r = useRef<HTMLInputElement>(null), [err, setErr] = useState('');
  return <div><label className="photo">{v ? <img src={v} alt="Photo de l'étudiant" /> : <span>Photo<br />(facultatif)</span>}<input ref={r} type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { setErr(''); on(await reduireImage(f, 420, 'image/jpeg', 110_000)); } catch (x) { setErr((x as Error).message); } if (r.current) r.current.value = ''; }} /></label>{v && <button type="button" className="lien pt" onClick={() => on('')}>Retirer</button>}{err && <div className="r pt" style={{ width: 92 }}>{err}</div>}</div>;
}
function Modifier({ et, fermer }: { et: Etudiant; fermer: () => void }) {
  const { envoyer } = useEtat(), [d, setD] = useState({ nom: et.nom, prenoms: et.prenoms, tel: et.tel, naissance: et.naissance, photo: et.photo ?? '' });
  return <DialogueForm titre="Modifier l'étudiant" fermer={fermer} valider={async () => { await envoyer('modifierEtudiant', { id: et.id, ...d }); }}><div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 18 }}><div className="f">
    <Champ et="Nom"><Texte v={d.nom} on={(nom) => setD({ ...d, nom })} required aria-label="Nom" /></Champ><Champ et="Prénoms"><Texte v={d.prenoms} on={(prenoms) => setD({ ...d, prenoms })} required aria-label="Prénoms" /></Champ><Champ et="Téléphone"><Texte type="tel" v={d.tel} on={(tel) => setD({ ...d, tel })} aria-label="Téléphone" /></Champ><Champ et="Date de naissance"><Texte type="date" v={d.naissance} on={(naissance) => setD({ ...d, naissance })} aria-label="Date de naissance" /></Champ></div><Photo v={d.photo} on={(photo) => setD({ ...d, photo })} /></div></DialogueForm>;
}
function ChangerClasse({ i, fermer }: { i: Inscription; fermer: () => void }) {
  const s = useEtat(), [c, setC] = useState(i.classeId ?? '');
  return <DialogueForm titre="Changer de classe" fermer={fermer} valider={async () => { await s.envoyer('changerClasse', { inscriptions: [i.id], classeId: c || null }); }}><Champ et={`Classe, ${s.nom(s.formations, i.formationId)}, ${APP[i.mode]}`} aide="Le matricule et les paiements ne changent pas."><Choix aria-label="Classe" v={c} on={setC} vide="Sans classe" options={s.classes.filter((x) => x.formationId === i.formationId && x.mode === i.mode && (!x.archive || x.id === i.classeId)).map((x) => [x.id, x.nom])} /></Champ></DialogueForm>;
}
function Fin({ i, fermer }: { i: Inscription; fermer: () => void }) {
  const { envoyer } = useEtat(), [m, setM] = useState(i.fin);
  return <DialogueForm titre="Fin des cours" fermer={fermer} valider={async () => { await envoyer('finCours', { id: i.id, fin: m }); }}><Champ et="Dernier mois de cours" aide="Aucun écolage n'est demandé après ce mois. À utiliser aussi quand un étudiant arrête."><Choix aria-label="Dernier mois de cours" v={m} on={setM} options={[...new Set([...plageMois(i.debut, i.fin), ...optionsMois(0, 24)])].filter((x) => x >= i.debut).sort().map((x) => [x, moisLong(x)])} /></Champ></DialogueForm>;
}
function VoirBadge({ i, fermer }: { i: Inscription; fermer: () => void }) {
  const s = useEtat(), e = s.entites.find((x) => x.id === i.entiteId);
  return <DialogueForm titre={`Badge ${i.matricule}`} fermer={fermer} bouton="Aller à l'impression" valider={async () => s.aller('badges', i.id)}>{e && <div style={{ display: 'grid', placeItems: 'center' }}><MiniBadge largeur={Math.min(520, innerWidth - 70)} e={e} d={{ nom: i.nom, prenoms: i.prenoms, matricule: i.matricule, formation: s.nom(s.formations, i.formationId), session: s.nom(s.sessions, i.sessionId) }} /></div>}</DialogueForm>;
}
export function NouvelleSession({ fermer, cree }: { fermer: () => void; cree?: (id: string) => void }) {
  const { envoyer } = useEtat(), [fin, setFin] = useState(''), [nom, setNom] = useState('');
  return <DialogueForm titre="Nouvelle session" fermer={fermer} valider={async () => { const r = await envoyer('enregistrerSession', { nom, fin }); cree?.(r.id); }}><div className="f"><Champ et="Dernier mois de cours" aide="Aucun écolage n'est demandé après."><Choix aria-label="Dernier mois de cours" v={fin} on={(v) => { setFin(v); const t = moisLong(v); setNom(t[0].toUpperCase() + t.slice(1)); }} vide="Choisir" required options={optionsMois(0, 36).map((m) => [m, moisLong(m)])} /></Champ><Champ et="Nom de la session"><Texte v={nom} on={setNom} required aria-label="Nom de la session" /></Champ></div></DialogueForm>;
}

export function NouvelleInscription() {
  const s = useEtat(), { nom, peut, aller, envoyer, dire } = s;
  const existant = s.route.id ? s.inscriptions.find((i) => i.etudiantId === s.route.id) : undefined;
  const ents = s.entites.filter((e) => !e.archive && s.formations.some((f) => f.entiteId === e.id && !f.archive));
  const actives = s.sessions.filter((x) => !x.archive && x.fin >= moisCourant());
  const [d, setD] = useState({ nom: '', prenoms: '', tel: '', naissance: '', photo: '' });
  const [entite, setEntite] = useState(''), [formation, setFormation] = useState(''), [mode, setMode] = useState<Inscription['mode']>('presentiel'), [classe, setClasse] = useState(''), [debut, setDebut] = useState(moisCourant()), [session, setSession] = useState('');
  const [payeDroit, setPayeDroit] = useState(true), [droit, setDroit] = useState<number | null>(null), [nb, setNb] = useState<number | null>(1), [ecolage, setEcolage] = useState<number | null>(null), [modeP, setModeP] = useState(''), [ref, setRef] = useState(''), [date, setDate] = useState(aujourdhui());
  const [dlg, setDlg] = useState(false), [recuId, setRecuId] = useState('');
  const { occupe, erreur, lancer } = useEnvoi();
  const ent = entite || s.choix || (ents.length === 1 ? ents[0].id : ''), fo = s.formations.find((f) => f.id === formation && f.entiteId === ent);
  const ses = actives.find((x) => x.id === session) ?? (session ? undefined : actives[0]), modes = s.modes.filter((m) => !m.archive), mp = modes.find((m) => m.id === modeP) ?? modes[0];
  const droitDu = fo ? tarifDuMois(fo, debut).droit : 0, encaisse = peut('encaissements', 2);
  const vi = { mode, debut, fin: ses?.fin ?? debut, droitDu, droitPaye: 0, paye: {} };
  const vDroit = !encaisse || !payeDroit ? 0 : droit ?? droitDu, vEcolage = !encaisse || !fo ? 0 : ecolage ?? montantPourMois(vi, fo, nb ?? 0), total = vDroit + vEcolage;
  const rep = fo ? repartir(vi, fo, vEcolage) : { lignes: [], surplus: 0 };
  const recu = s.encaissements.find((x) => x.id === recuId);
  const go = () => lancer(async () => {
    if (!fo || !ses) throw new Error('Choisissez une formation et une session.');
    const id = existant ? { etudiantId: existant.etudiantId } : d;
    const r = await envoyer('inscrire', { ...id, formationId: fo.id, mode, classeId: classe || null, debut, sessionId: ses.id, droit: vDroit, ecolage: vEcolage, ...(total ? { modeId: mp?.id, reference: ref, date } : {}) },
      { nom: existant ? `${existant.nom} ${existant.prenoms}` : `${d.nom.toUpperCase()} ${d.prenoms}`, entiteId: fo.entiteId, montant: total, date });
    if (r.enAttente) { aller(encaisse ? 'encaissements' : 'etudiants'); setTimeout(() => dire({ type: 'att', texte: "Pas de connexion : l'inscription est en attente. Le matricule et le reçu seront créés au retour d'internet." }), 60); return; }
    if (r.encaissementId) { setRecuId(r.encaissementId); dire({ texte: `Étudiant inscrit, matricule ${r.matricule}, reçu ${r.no}.` }); } else { aller('fiche', r.etudiantId); setTimeout(() => dire({ texte: `Étudiant inscrit, matricule ${r.matricule}.` }), 60); }
    setD({ nom: '', prenoms: '', tel: '', naissance: '', photo: '' }); setRef(''); setDroit(null); setEcolage(null); setNb(1);
  });
  return <><Tete titre={existant ? `Nouvelle inscription de ${existant.nom} ${existant.prenoms}` : 'Nouvelle inscription'} />
    <form className="form2" onSubmit={(e) => { e.preventDefault(); void go(); }}><div>
      {!existant && <fieldset><legend>Étudiant</legend><div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto', gap: 20 }}><div className="f"><Champ et="Nom"><Texte v={d.nom} on={(v) => setD({ ...d, nom: v })} required autoFocus aria-label="Nom" /></Champ><Champ et="Prénoms"><Texte v={d.prenoms} on={(v) => setD({ ...d, prenoms: v })} required aria-label="Prénoms" /></Champ><Champ et="Téléphone (facultatif)"><Texte type="tel" v={d.tel} on={(v) => setD({ ...d, tel: v })} aria-label="Téléphone" /></Champ><Champ et="Date de naissance (facultatif)"><Texte type="date" max={aujourdhui()} v={d.naissance} on={(v) => setD({ ...d, naissance: v })} aria-label="Date de naissance" /></Champ></div><Photo v={d.photo} on={(photo) => setD({ ...d, photo })} /></div></fieldset>}
      <fieldset><legend>Formation</legend><div className="f">
        <Champ et="Entité" lien={s.moi.acces === 'complet' ? 'Ajouter' : undefined} onLien={() => aller('parametres', 'entites')}><Choix aria-label="Entité" v={ent} on={(v) => { setEntite(v); setFormation(''); setClasse(''); }} vide="Choisir" required options={ents.map((e) => [e.id, e.nom])} /></Champ>
        <Champ et="Formation" lien={s.moi.acces === 'complet' ? 'Ajouter' : undefined} onLien={() => aller('parametres', 'entites')}><Choix aria-label="Formation" v={fo?.id ?? ''} on={(v) => { setFormation(v); setClasse(''); setDroit(null); setEcolage(null); }} vide="Choisir" required options={s.formations.filter((f) => f.entiteId === ent && !f.archive).map((f) => [f.id, f.nom])} /></Champ>
        <Champ et="Mode d'apprentissage"><Segment label="Mode d'apprentissage" v={mode} on={(v) => { setMode(v); setClasse(''); setEcolage(null); }} options={[['presentiel', 'Présentiel'], ['enligne', 'En ligne']]} /></Champ>
        <Champ et="Classe"><Choix aria-label="Classe" v={classe} on={setClasse} vide="Sans classe pour le moment" options={s.classes.filter((c) => c.formationId === fo?.id && c.mode === mode && !c.archive).map((c) => [c.id, c.nom])} /></Champ>
        <Champ et="Début des cours"><Choix aria-label="Début des cours" v={debut} on={(v) => { setDebut(v); setEcolage(null); setDroit(null); }} options={optionsMois(12, 6).map((m) => [m, moisLong(m)])} /></Champ>
        <Champ et="Session" lien="Ajouter" onLien={() => setDlg(true)} aide={ses && `Cours jusqu'à ${moisLong(ses.fin)}`}><Choix aria-label="Session" v={ses?.id ?? ''} on={(v) => { setSession(v); setEcolage(null); }} vide="Choisir" required options={actives.map((x) => [x.id, x.nom])} /></Champ></div></fieldset>
      {encaisse && <fieldset><legend>Paiement</legend><div className="f">
        <Champ et="Droit d'inscription payé ?"><Segment label="Droit d'inscription payé" v={payeDroit ? 'oui' : 'non'} on={(v) => { setPayeDroit(v === 'oui'); setDroit(null); }} options={[['oui', 'Oui'], ['non', 'Non']]} /></Champ>
        <Champ et="Montant payé" aide={fo && `Tarif : ${Ar(droitDu)}. Reste à payer : ${Ar(Math.max(0, droitDu - vDroit))}.`}><Montant aria-label="Droit d'inscription payé, montant" v={payeDroit ? vDroit : null} disabled={!payeDroit || !fo} on={(v) => setDroit(v ?? 0)} /></Champ>
        <Champ et="Écolage : nombre de mois payés"><div className="ac"><Segment label="Nombre de mois" v={ecolage === null ? nb : null} on={(v) => { setNb(v); setEcolage(null); }} options={[0, 1, 2, 3, 4, 10].map((n) => [n, String(n)])} /><input type="text" inputMode="numeric" aria-label="Autre nombre de mois" placeholder="Autre" style={{ width: 74 }} value={nb !== null && ![0, 1, 2, 3, 4, 10].includes(nb) && ecolage === null ? nb : ''} onChange={(e) => { setNb(Math.min(60, Number(e.target.value.replace(/\D/g, '')) || 0)); setEcolage(null); }} /></div></Champ>
        <Champ et="Montant d'écolage" aide={rep.surplus > 0 ? <span className="r">Le montant dépasse la fin des cours.</span> : rep.lignes.length ? `Couvre ${rep.lignes.map((l) => moisCourt(l.mois!, true) + (l.reste ? ` (reste ${ar(l.reste)})` : '')).join(', ')}` : 'Modifiable si une partie seulement est payée.'}><Montant aria-label="Montant d'écolage" v={vEcolage || null} disabled={!fo} on={(v) => setEcolage(v ?? 0)} /></Champ>
        {total > 0 && <><Champ et="Mode de paiement"><Segment label="Mode de paiement" v={mp?.id ?? null} on={setModeP} options={modes.map((m) => [m.id, m.nom])} /></Champ>
          <Champ et={`Référence ${mp?.refObligatoire ? mp.nom : '(facultatif)'}`}><Texte v={ref} on={setRef} required={mp?.refObligatoire} aria-label="Référence" /></Champ>
          <Champ et="Date du paiement"><Texte type="date" max={aujourdhui()} v={date} on={setDate} required aria-label="Date du paiement" /></Champ></>}</div></fieldset>}
    </div><div className="recap"><b>Récapitulatif</b><Kv a="Matricule">Automatique</Kv>{encaisse && <><Kv a="Droit d'inscription">{ar(vDroit)}</Kv><Kv a={`Écolage, ${rep.lignes.length} mois`}>{ar(vEcolage)}</Kv><Kv a="Caisse">{ent && total ? `${nom(s.entites, ent)}, ${mp?.nom ?? ''}` : '-'}</Kv><Kv a="Total à payer" gd>{Ar(total)}</Kv></>}<div style={{ display: 'grid', gap: 8, marginTop: 14 }}><Erreur t={erreur} /><Envoyer occupe={occupe} disabled={!fo || !ses || rep.surplus > 0}>{total ? 'Enregistrer et voir le reçu' : 'Enregistrer'}</Envoyer><Bouton onClick={() => history.back()}>Annuler</Bouton></div></div></form>
    {dlg && <NouvelleSession fermer={() => setDlg(false)} cree={setSession} />}{recu && <DialogueRecu x={recu} fermer={() => { setRecuId(''); aller('fiche', recu.etudiantId); }} />}</>;
}
