import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import QRCode from 'qrcode';
import type { Entite } from '../shared/types';
import reseau from './assets/reseau.svg';
import sloganMasque from './assets/slogan.png';
import { sans } from './util';

export const LARGEUR = 105, HAUTEUR = 75; // mm
const SLOGAN = 'apprendre, progresser, reussir';
const teintes = new Map<string, Promise<string>>();
/** Colore le slogan manuscrit d'origine. Une image teintée s'imprime mieux qu'un masque CSS. */
function teinter(couleur: string) {
  if (!teintes.has(couleur)) teintes.set(couleur, (async () => {
    const im = new Image(); im.src = sloganMasque; await im.decode();
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
    const x = c.getContext('2d')!; x.drawImage(im, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = couleur; x.fillRect(0, 0, c.width, c.height);
    return c.toDataURL();
  })());
  return teintes.get(couleur)!;
}
function Qr({ texte }: { texte: string }) {
  let q; try { q = QRCode.create(texte, { errorCorrectionLevel: 'M' }).modules; } catch { return null; }
  let d = '';
  for (let y = 0; y < q.size; y++) for (let x = 0; x < q.size; x++) if (q.get(y, x)) d += `M${x} ${y}h1v1h-1z`;
  return <svg viewBox={`0 0 ${q.size} ${q.size}`} shapeRendering="crispEdges"><path d={d} fill="#000" /></svg>;
}
/** Réduit le texte pour qu'il tienne dans la largeur disponible. */
function Ajuste({ max, className, style, children }: { max: number; className: string; style?: React.CSSProperties; children: ReactNode }) {
  const r = useRef<HTMLDivElement>(null);
  const ajuster = () => {
    const e = r.current; if (!e) return;
    e.style.fontSize = '';
    for (let i = 0; i < 3 && e.offsetWidth > max; i++) e.style.fontSize = `${Math.floor(parseFloat(getComputedStyle(e).fontSize) * (max / e.offsetWidth) * 10) / 10}px`;
  };
  useLayoutEffect(ajuster);
  useEffect(() => { void document.fonts.ready.then(ajuster); });
  return <div ref={r} className={className} style={style}>{children}</div>;
}
const contraste = (h: string) => { const [a, b, c] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); return a * 0.299 + b * 0.587 + c * 0.114 > 140 ? '#000' : '#fff'; };

export interface DonneesBadge { nom: string; prenoms: string; formation: string; matricule: string; session: string }
export const Badge = memo(function Badge({ e, d }: { e: Pick<Entite, 'nom' | 'couleurs' | 'slogan' | 'tel' | 'web' | 'adresse' | 'qr' | 'logo'>; d: DonneesBadge }) {
  const { barre, pied, pastille, accent } = e.couleurs, origine = sans(e.slogan).replace(/\s+/g, ' ') === SLOGAN;
  const [img, setImg] = useState('');
  useEffect(() => { let ok = true; if (origine) void teinter(accent).then((x) => ok && setImg(x)); return () => { ok = false; }; }, [origine, accent]);
  return <div className="badge">
    <img className="res" src={reseau} alt="" />
    <div className="barreg" style={{ background: barre }} />
    {e.logo ? <img className="lo" src={e.logo} alt={e.nom} /> : <Ajuste max={380} className="slot" style={{ left: 62, width: 'auto', font: '700 64px/1 "Open Sans"', color: accent }}>{e.nom}</Ajuste>}
    {origine ? img && <img className="slo" src={img} alt={e.slogan} /> : e.slogan && <Ajuste max={690} className="slot" style={{ width: 'auto', color: accent }}>{e.slogan}</Ajuste>}
    <Ajuste max={1130} className="pil" style={{ background: pastille, color: contraste(pastille) }}>{d.formation.toUpperCase()}</Ajuste>
    <div className="lab" style={{ left: 60, top: 376 }}>Nom</div><Ajuste max={850} className="no">{d.nom}</Ajuste>
    <div className="lab" style={{ left: 60, top: 519 }}>Prénom</div><Ajuste max={850} className="pr">{d.prenoms}</Ajuste>
    <div className="lab" style={{ left: 60, top: 656 }}>Matricule</div><Ajuste max={240} className="ma">{d.matricule}</Ajuste>
    <div className="lab" style={{ left: 320, top: 656 }}>Session</div><Ajuste max={560} className="se" style={{ color: accent }}>{d.session}</Ajuste>
    {e.qr && <div className="qrb"><Qr texte={e.qr} /></div>}
    <div className="pied" style={{ background: pied }}>
      {e.tel && <span><svg width="38" height="38" viewBox="0 0 24 24" fill="#fff"><path d="M6.6 10.8a15.2 15.2 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.500c.6 0 1 .4 1 1 0 1.2.2 2.4.6 3.6.1.3 0 .7-.2 1z" /></svg>{e.tel}</span>}
      {e.web && <span><svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.9"><circle cx="12" cy="12" r="9.5" /><path d="M2.5 12h19M12 2.500c5 5.5 5 13.5 0 19M12 2.500c-5 5.5-5 13.5 0 19" /></svg>{e.web}</span>}
      {e.adresse && <span className="adr"><svg width="42" height="42" viewBox="0 0 24 24" fill="#fff"><path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.500A2.5 2.5 0 1 1 12 6.500a2.5 2.5 0 0 1 0 5z" /></svg><span>{e.adresse}</span></span>}
    </div>
  </div>;
});
export const MiniBadge = ({ largeur, ...p }: { largeur: number } & React.ComponentProps<typeof Badge>) => (
  <div style={{ width: largeur, height: (largeur * 886) / 1240, overflow: 'hidden', flex: 'none' }}><div style={{ transform: `scale(${largeur / 1240})`, transformOrigin: '0 0' }}><Badge {...p} /></div></div>
);

/** 5 badges à la taille exacte par A4 : 3 horizontaux et 2 tournés. */
const PLACES: [number, number, boolean][] = [[12, 28, false], [12, 109, false], [12, 190, false], [123, 28, true], [123, 139, true]];
export const PAR_PAGE = PLACES.length;
const ECHELLE = ((LARGEUR / 25.4) * 96) / 1240;
// "zoom" et non "scale" : Chrome réduit toute la page quand le contenu non transformé dépasse la feuille.
export function PageBadges({ badges, titre, n, total, reperes }: { badges: React.ComponentProps<typeof Badge>[]; titre: string; n: number; total: number; reperes: boolean }) {
  return <div className="a4">
    <div style={{ position: 'absolute', left: '12mm', right: '12mm', top: '11mm', display: 'flex', justifyContent: 'space-between', color: '#555', fontSize: 14 }}><span>{titre}</span><span>Page {n} sur {total}</span></div>
    {badges.map((b, i) => {
      const [x, y, r] = PLACES[i], l = r ? HAUTEUR : LARGEUR, h = r ? LARGEUR : HAUTEUR;
      return <div key={i} style={{ position: 'absolute', left: `${x}mm`, top: `${y}mm`, width: `${l}mm`, height: `${h}mm` }}>
        <div style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}><div style={{ position: 'absolute', left: `${r ? (HAUTEUR - LARGEUR) / 2 : 0}mm`, top: `${r ? (LARGEUR - HAUTEUR) / 2 : 0}mm`, width: `${LARGEUR}mm`, height: `${HAUTEUR}mm`, overflow: 'hidden', transform: r ? 'rotate(90deg)' : undefined }}><div style={{ zoom: ECHELLE }}><Badge {...b} /></div></div></div>
        {reperes && [0, l].flatMap((a) => [-3.5, h + 1].map((t) => <i key={`v${a}${t}`} style={{ position: 'absolute', left: `${a - 0.05}mm`, top: `${t}mm`, width: '.1mm', height: '2.5mm', background: '#555' }} />))}
        {reperes && [0, h].flatMap((a) => [-3.5, l + 1].map((t) => <i key={`h${a}${t}`} style={{ position: 'absolute', top: `${a - 0.05}mm`, left: `${t}mm`, height: '.1mm', width: '2.5mm', background: '#555' }} />))}
      </div>;
    })}
  </div>;
}
