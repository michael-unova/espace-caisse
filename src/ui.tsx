import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ButtonHTMLAttributes, FormEvent, ReactNode } from 'react';
import { ajouterMois } from '../shared/calcul';
import { useEtat } from './etat';
import { ar, aujourdhui, jourFr, moisCourant } from './util';

export const Logo = ({ t = 34, anime = false }: { t?: number; anime?: boolean }) => (
  <svg width={t} height={t} viewBox="0 0 32 34" aria-hidden="true"><rect x="5" y="3" width="22" height="16" rx="1.5" fill="none" stroke="#1f4e79" strokeWidth="2.6" /><path d="M10 9h12M10 13.5h7" stroke="#1f4e79" strokeWidth="2.2" />
    <g className={anime ? 'tiroir' : ''}><rect x="2" y="21" width="28" height="8" rx="1.5" fill="#1f4e79" /><path d="M13 25h6" stroke="#fff" strokeWidth="2" /></g></svg>
);
export const Bouton = ({ p, d, s, touche, className = '', children, ...r }: ButtonHTMLAttributes<HTMLButtonElement> & { p?: boolean; d?: boolean; s?: boolean; touche?: string }) => (
  <button type="button" className={`b ${p ? 'p' : ''} ${d ? 'd' : ''} ${s ? 's' : ''} ${className}`} {...r}>{children}{touche && <span className="k">{touche}</span>}</button>
);
export function Champ({ et, lien, onLien, aide, tout, children }: { et: string; lien?: string; onLien?: () => void; aide?: ReactNode; tout?: boolean; children: ReactNode }) {
  return <div className={`champ ${tout ? 'tout' : ''}`}><div className="et"><span>{et}</span>{lien && <button type="button" className="lien" onClick={onLien}>{lien}</button>}</div>{children}{aide && <div className="g pt" style={{ marginTop: 3 }}>{aide}</div>}</div>;
}
export function Texte({ v, on, type = 'text', ...r }: { v: string; on: (v: string) => void; type?: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'>) {
  return <input type={type} value={v} onChange={(e) => on(e.target.value)} autoComplete="off" {...r} />;
}
export function Montant({ v, on, ...r }: { v: number | null; on: (v: number | null) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'>) {
  return <input type="text" inputMode="numeric" value={v === null ? '' : ar(v)} placeholder="0" onFocus={(e) => e.target.select()} autoComplete="off"
    onChange={(e) => { const c = e.target.value.replace(/\D/g, '').slice(0, 10); on(c ? Number(c) : null); }} {...r} />;
}
export function Choix({ v, on, options, vide, ...r }: { v: string; on: (v: string) => void; options: [string, string][]; vide?: string } & Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'onChange' | 'value'>) {
  return <select value={v} onChange={(e) => on(e.target.value)} {...r}>{vide !== undefined && <option value="">{vide}</option>}{options.map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select>;
}
export function Segment<T extends string | number>({ v, on, options, label }: { v: T | null; on: (v: T) => void; options: [T, string][]; label: string }) {
  return <div className="seg" role="group" aria-label={label}>{options.map(([a, b]) => <button type="button" key={a} aria-pressed={v === a} onClick={() => on(a)}>{b}</button>)}</div>;
}
export const Case = ({ v, on, children, disabled }: { v: boolean; on: (v: boolean) => void; children: ReactNode; disabled?: boolean }) => (
  <label className="case"><input type="checkbox" checked={v} disabled={disabled} onChange={(e) => on(e.target.checked)} /><span>{children}</span></label>
);
export const Kv = ({ a, children, gd }: { a: string; children: ReactNode; gd?: boolean }) => <div className={`kv ${gd ? 'gd' : ''}`}><span>{a}</span><span>{children}</span></div>;
export const Erreur = ({ t }: { t: string }) => (t ? <div className="avis err" role="alert"><span>{t}</span></div> : null);

export function Tete({ titre, children }: { titre: string; children?: ReactNode }) {
  const { avis, dire } = useEtat();
  return <>
    <div className="tete"><h1>{titre}</h1><div className="ac">{children}</div></div>
    {avis && <div className={`avis ${avis.type ?? ''}`} role="status"><span>{avis.texte}</span><span className="ac nw">{avis.bouton && <button className="lien" onClick={avis.action}>{avis.bouton}</button>}<button className="lien" onClick={() => dire(null)}>Fermer</button></span></div>}
  </>;
}
export function Dialogue({ titre, fermer, children, pied, large }: { titre: string; fermer: () => void; children: ReactNode; pied?: ReactNode; large?: boolean }) {
  const r = useRef<HTMLDialogElement>(null), id = useId();
  useEffect(() => { const d = r.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return <dialog ref={r} className={large ? 'large' : ''} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); fermer(); }}>
    <div className="dt"><span id={id}>{titre}</span><button type="button" aria-label="Fermer" onClick={fermer}>✕</button></div><div className="dc">{children}</div>{pied && <div className="dp">{pied}</div>}</dialog>;
}
/** Envoi d'un formulaire : bouton bloqué pendant l'envoi, erreur affichée, pas de double clic. */
export function useEnvoi() {
  const [occupe, setOccupe] = useState(false), [erreur, setErreur] = useState(''), verrou = useRef(false), vivant = useRef(true);
  useEffect(() => { vivant.current = true; return () => { vivant.current = false; }; }, []);
  const lancer = async (f: () => Promise<void>) => {
    if (verrou.current) return;
    verrou.current = true; setOccupe(true); setErreur('');
    try { await f(); } catch (e) { if (vivant.current) setErreur((e as Error).message); } finally { verrou.current = false; if (vivant.current) setOccupe(false); }
  };
  return { occupe, erreur, setErreur, lancer };
}
export const Envoyer = ({ occupe, children, d, form, disabled, onClick }: { occupe: boolean; children: ReactNode; d?: boolean; form?: string; disabled?: boolean; onClick?: () => void }) => (
  <button type={onClick ? 'button' : 'submit'} form={form} onClick={onClick} className={`b ${d ? 'd' : 'p'}`} disabled={occupe || disabled}>{occupe ? <><i className="tourne" />Enregistrement...</> : children}</button>
);
/** Petite fenêtre avec un formulaire. */
export function DialogueForm({ titre, fermer, valider, bouton = 'Enregistrer', danger, children, large }: { titre: string; fermer: () => void; valider: () => Promise<void>; bouton?: string; danger?: boolean; children: ReactNode; large?: boolean }) {
  const { occupe, erreur, lancer } = useEnvoi(), id = useId();
  const go = (e: FormEvent) => { e.preventDefault(); void lancer(async () => { await valider(); fermer(); }); };
  return <Dialogue titre={titre} fermer={fermer} large={large} pied={<><Bouton onClick={fermer}>Annuler</Bouton><Envoyer occupe={occupe} form={id} d={danger}>{bouton}</Envoyer></>}><form id={id} onSubmit={go}><Erreur t={erreur} />{children}</form></Dialogue>;
}

export interface Colonne<T> { t: string; v: (x: T) => ReactNode; n?: boolean; /** masquée sur téléphone */ cm?: boolean }
export function Grille<T>({ cols, lignes, cle, sel, onSel, onOuvrir, classe, pied, vide = 'Rien à afficher.', effacer }: {
  cols: Colonne<T>[]; lignes: T[]; cle: (x: T) => string; sel?: string; onSel?: (x: T) => void; onOuvrir?: (x: T) => void; classe?: (x: T) => string; pied?: ReactNode; vide?: ReactNode; effacer?: () => void;
}) {
  const { pret } = useEtat();
  const [max, setMax] = useState(200);
  useEffect(() => setMax(200), [lignes.length]);
  return <div className="grille"><div className="co"><table><thead><tr>{cols.map((c) => <th key={c.t} className={`${c.n ? 'n' : ''} ${c.cm ? 'cm' : ''}`}>{c.t}</th>)}</tr></thead><tbody>
    {!pret && !lignes.length ? Array.from({ length: 12 }, (_, i) => <tr key={i}>{cols.map((c) => <td key={c.t} className={c.cm ? 'cm' : ''}><span className="sq" style={{ width: 40 + ((i * 37 + c.t.length * 11) % 70) }} /></td>)}</tr>) :
      lignes.slice(0, max).map((x) => {
        const k = cle(x);
        return <tr key={k} className={`${onSel ? 'clic' : ''} ${classe?.(x) ?? ''}`} aria-selected={sel === k} tabIndex={onSel ? 0 : undefined} onClick={() => onSel?.(x)} onDoubleClick={() => onOuvrir?.(x)}
          onKeyDown={(e) => { if (e.key === 'Enter') (onOuvrir ?? onSel)?.(x); if (e.key === ' ') { e.preventDefault(); onSel?.(x); } const v = e.key === 'ArrowDown' ? e.currentTarget.nextElementSibling : e.key === 'ArrowUp' ? e.currentTarget.previousElementSibling : null; if (v) { e.preventDefault(); (v as HTMLElement).focus(); } }}>
          {cols.map((c) => <td key={c.t} className={`${c.n ? 'n' : ''} ${c.cm ? 'cm' : ''}`}>{c.v(x)}</td>)}</tr>;
      })}
  </tbody></table>
    {pret && !lignes.length && <div className="vide"><b>{vide}</b>{effacer && <p><Bouton onClick={effacer}>Effacer les filtres</Bouton></p>}</div>}
    {lignes.length > max && <p style={{ textAlign: 'center' }}><Bouton onClick={() => setMax(max + 300)}>Afficher plus ({lignes.length - max})</Bouton></p>}
  </div>{pied && <div className="pi">{pied}</div>}</div>;
}
export const Panneau = ({ ouvert, fermer, children }: { ouvert: boolean; fermer: () => void; children: ReactNode }) => (
  <div className={`pan ${ouvert ? '' : 'vide-pan'}`}>{ouvert ? <><Bouton className="fermer" onClick={fermer}>Fermer</Bouton>{children}</> : <span className="g">Choisissez une ligne pour voir le détail.</span>}</div>
);

// --- périodes ---
export type Periode = { t: 'jour' | 'mois' | 'dernier' | 'annee' | 'dates'; de: string; a: string };
export function bornes(p: Periode): [string, string] {
  const j = aujourdhui(), m = moisCourant();
  if (p.t === 'jour') return [j, j];
  if (p.t === 'mois') return [`${m}-01`, `${m}-31`];
  if (p.t === 'dernier') { const x = ajouterMois(m, -1); return [`${x}-01`, `${x}-31`]; }
  if (p.t === 'annee') return [`${j.slice(0, 4)}-01-01`, `${j.slice(0, 4)}-12-31`];
  return [p.de || '0000-01-01', p.a || '9999-12-31'];
}
const PERIODES: [Periode['t'], string][] = [['jour', "Aujourd'hui"], ['mois', 'Ce mois'], ['dernier', 'Mois dernier'], ['annee', 'Cette année'], ['dates', 'Dates...']];
export function usePeriode() {
  const { chargerDepuis } = useEtat();
  const [p, setP] = useState<Periode>({ t: 'mois', de: '', a: '' });
  const [de, a] = useMemo(() => bornes(p), [p]);
  useEffect(() => { if (de !== '0000-01-01') chargerDepuis(de); });
  const on = (t: Periode['t']) => setP({ ...p, t, ...(t === 'dates' && !p.de ? { de: `${moisCourant()}-01`, a: aujourdhui() } : {}) });
  const dates = p.t === 'dates' && <><input type="date" aria-label="Du" value={p.de} max={p.a || undefined} onChange={(e) => setP({ ...p, de: e.target.value })} /><input type="date" aria-label="Au" value={p.a} onChange={(e) => setP({ ...p, a: e.target.value })} /></>;
  return {
    de, a, dedans: (j: string) => j >= de && j <= a,
    segment: <><Segment label="Période" v={p.t} on={on} options={PERIODES} />{dates}</>,
    liste: <><Choix aria-label="Période" v={p.t} on={(x) => on(x as Periode['t'])} options={PERIODES} />{dates}</>,
    texte: p.t === 'jour' ? jourFr(de) : p.t === 'dates' ? `${jourFr(p.de) || 'début'} au ${jourFr(p.a) || "aujourd'hui"}` : PERIODES.find((x) => x[0] === p.t)![1],
  };
}
