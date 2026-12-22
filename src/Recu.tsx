import { montantEnLettres } from '../shared/lettres';
import type { Encaissement, Entite, Inscription } from '../shared/types';
import { imprimer } from './imprimer';
import { useEtat } from './etat';
import { Bouton, Dialogue } from './ui';
import { Ar, ar, jourFr, moisLong, somme } from './util';

interface P { x: Encaissement; e: Entite; formation: string; session: string; mode: string }
export function Recu({ x, e, formation, session, mode, copie }: P & { copie: string }) {
  return <div className="recu">
    <div className="ent">{e.logo ? <img src={e.logo} alt={e.nom} /> : <b style={{ fontSize: 24 }}>{e.nom}</b>}
      <div style={{ textAlign: 'right', fontSize: 13, maxWidth: '70mm' }}>{e.adresse}{e.tel && <><br />Tél. {e.tel}</>}{e.web && <><br />{e.web}</>}</div></div>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', margin: '6mm 0 4mm' }}><div><div style={{ fontSize: 23, fontWeight: 600, lineHeight: 1.1 }}>Reçu de paiement</div><div className="g">{copie}</div></div><div style={{ textAlign: 'right' }}><b style={{ fontSize: 17 }}>{x.no}</b><br />{jourFr(x.date)}</div></div>
    {([['Étudiant', x.nom], ['Matricule', `${x.matricule}, session ${session}`], ['Formation', formation], ['Mode de paiement', `${mode}${x.reference ? `, réf. ${x.reference}` : ''}`]] as const).map(([a, b]) => <div className="kv" key={a}><span>{a}</span><span>{b}</span></div>)}
    <table><thead><tr><th>Objet</th><th className="n">Montant</th></tr></thead><tbody>
      {x.lignes.map((l, i) => <tr key={i}><td>{l.type === 'droit' ? "Droit d'inscription" : `Écolage ${moisLong(l.mois!)}`}{l.reste > 0 && ' (partiel)'}</td><td className="n">{ar(l.montant)}</td></tr>)}
      <tr className="tot"><td>Total reçu</td><td className="n">{Ar(x.montant)}</td></tr></tbody></table>
    <p>Arrêté le présent reçu à la somme de <b>{montantEnLettres(x.montant)}</b>.</p>
    <div className="kv"><span>Reste à payer</span><span>{Ar(somme(x.lignes, (l) => l.reste))}</span></div>
    {x.note && <div className="kv"><span>Note</span><span>{x.note}</span></div>}
    {x.annule && <div className="annu">ANNULÉ</div>}
    <div className="sig"><span>L'étudiant ou le parent</span><span>La caisse, signature et cachet</span></div>
    <div className="bas">Reçu enregistré par {x.par}. À conserver : il est demandé en cas de réclamation.</div>
  </div>;
}
export const DeuxRecus = (p: P) => <div className="deux"><Recu {...p} copie="Exemplaire de l'étudiant" /><Recu {...p} copie="Exemplaire de la caisse" /></div>;

export function useRecu() {
  const { entites, formations, sessions, modes, inscriptions, nom } = useEtat();
  const props = (x: Encaissement, ins?: Inscription): P | null => {
    const e = entites.find((y) => y.id === x.entiteId), i = ins ?? inscriptions.find((y) => y.id === x.inscriptionId);
    return e ? { x, e, formation: nom(formations, x.formationId), session: nom(sessions, i?.sessionId ?? null).toLowerCase(), mode: nom(modes, x.modeId) } : null;
  };
  return { props, imprimer: async (x: Encaissement) => { const p = props(x); if (p) await imprimer(<DeuxRecus {...p} />, 'landscape'); } };
}
export function DialogueRecu({ x, fermer }: { x: Encaissement; fermer: () => void }) {
  const r = useRecu(), p = r.props(x);
  return <Dialogue titre={`Reçu ${x.no}`} fermer={fermer} pied={<><Bouton onClick={fermer}>Fermer</Bouton><Bouton p autoFocus onClick={() => void r.imprimer(x)}>Imprimer le reçu</Bouton></>}>
    <div className="apercu" style={{ justifyContent: 'center' }}>{p && <div style={{ zoom: 0.85 }}><Recu {...p} copie="Exemplaire de l'étudiant" /></div>}</div></Dialogue>;
}
