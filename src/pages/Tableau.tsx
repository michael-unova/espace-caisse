import type { ReactNode } from 'react';
import { ajouterMois, moisDe } from '../../shared/calcul';
import { useEtat } from '../etat';
import { Bouton, Tete, usePeriode } from '../ui';
import { ar, jourCourt, moisCourant, moisCourt, somme } from '../util';

function Bloc({ t, voir, children }: { t: string; voir?: () => void; children: ReactNode }) {
  return <section className="bloc"><div><h2>{t}</h2>{voir && <button className="lien pt" onClick={voir}>Tout voir</button>}</div><div className="cadre">{children}</div></section>;
}
function Graphique({ v }: { v: { m: string; enc: number; dec: number }[] }) {
  const L = 480, H = 200, max = Math.max(1, ...v.flatMap((x) => [x.enc, x.dec])), pas = L / v.length;
  const milliers = max >= 10_000, f = (n: number) => ar(milliers ? n / 1000 : n);
  return <div style={{ padding: '8px 10px 0' }}>
    <div className="pt"><i style={{ display: 'inline-block', width: 10, height: 10, background: '#1f4e79', marginRight: 6 }} />Encaissé<i style={{ display: 'inline-block', width: 10, height: 10, background: '#7f8a93', margin: '0 6px 0 16px' }} />Décaissé<span className="g" style={{ marginLeft: 16 }}>en {milliers ? "milliers d'ariary" : 'ariary'}</span></div>
    <svg viewBox={`0 0 ${L} ${H}`} style={{ width: '100%', display: 'block' }} role="img" aria-label={v.map((x) => `${moisCourt(x.m)} : encaissé ${ar(x.enc)}, décaissé ${ar(x.dec)}`).join(' ; ')}>
      {v.map((x, i) => { const c = i * pas + pas / 2; return <g key={x.m}>{([[-37, x.enc, '#1f4e79', 'Encaissé'], [1, x.dec, '#7f8a93', 'Décaissé']] as const).map(([dx, n, co, t]) => { const h = (n / max) * (H - 50); return <g key={t}><title>{`${t}, ${moisCourt(x.m, true)} : ${ar(n)} Ar`}</title>{n > 0 && <rect x={c + dx} y={H - 26 - h} width="36" height={h} rx="2" fill={co} />}<text x={c + dx + 18} y={H - 31 - h} textAnchor="middle" fontSize="12.5" fill="#1b1e21">{f(n)}</text></g>; })}<text x={c} y={H - 8} textAnchor="middle" fontSize="13.5" fill="#4a5055">{moisCourt(x.m)}</text></g>; })}
      <line x1="0" x2={L} y1={H - 26} y2={H - 26} stroke="#8b9196" /></svg></div>;
}
export function Tableau() {
  const s = useEtat(), p = usePeriode();
  const { choix, dans, aller, peut, nom } = s;
  const ent = s.entites.find((e) => e.id === choix);
  const enc = s.encaissements.filter((x) => !x.annule && dans(x.entiteId)), dec = s.decaissements.filter((x) => !x.annule && dans(x.entiteId));
  const E = enc.filter((x) => p.dedans(x.date)), D = dec.filter((x) => p.dedans(x.date));
  const te = somme(E, (x) => x.montant), td = somme(D, (x) => x.montant), prec = ajouterMois(moisCourant(), -1);
  const pm = (l: { date: string; montant: number }[], m: string) => somme(l.filter((x) => moisDe(x.date) === m), (x) => x.montant);
  const caisses = s.caisses.filter((k) => dans(k.entiteId)), solde = somme(caisses, (k) => k.solde);
  const vE = peut('encaissements', 1), vD = peut('decaissements', 1), vS = s.caisses.length > 0 || peut('soldes', 1);
  const imp = s.inscriptions.filter((i) => dans(i.entiteId)).map((i) => ({ i, d: s.du(i).total })).filter((x) => x.d > 0).sort((a, b) => b.d - a.d);
  const ops = [...E.map((x) => ({ x, n: x.nom, o: [x.lignes.some((l) => l.type === 'droit') && 'Droit', x.lignes.some((l) => l.type === 'ecolage') && 'Écolage'].filter(Boolean).join(' et ').replace(' et É', ' et é').replace(/^Droit$/, "Droit d'inscription"), s: 1 })), ...D.map((x) => ({ x, n: x.beneficiaire, o: nom(s.categories, x.categorieId), s: -1 }))]
    .sort((a, b) => b.x.date.localeCompare(a.x.date) || b.x.creeLe.localeCompare(a.x.creeLe)).slice(0, 8);
  const mois = Array.from({ length: 4 }, (_, i) => ajouterMois(moisCourant(), i - 3));
  const comparer = (n: number) => (p.de.slice(0, 7) === moisCourant() && p.de !== p.a ? `${moisCourt(prec)} : ${ar(n)}` : p.texte);
  const lig = (l: typeof E, t: string) => somme(l.flatMap((x) => x.lignes).filter((y) => y.type === t), (y) => y.montant);
  return <>
    <Tete titre={ent ? `Tableau de bord de ${ent.nom}` : 'Tableau de bord'}>
      {peut('decaissements', 2) && <Bouton touche="F4" onClick={() => aller('decaisser')}>Nouveau décaissement</Bouton>}{peut('encaissements', 2) && <Bouton touche="F3" onClick={() => aller('encaisser')}>Nouvel encaissement</Bouton>}{peut('etudiants', 2) && <Bouton p touche="F2" onClick={() => aller('inscription')}>Nouvelle inscription</Bouton>}
    </Tete>
    <div className="filtres">{p.segment}<span className="g sm">Montants en ariary</span></div>
    <div className="chiffres">
      {vE && <div><span>Total encaissé</span><b>{ar(te)}</b><small>{comparer(pm(enc, prec))}</small></div>}
      {vD && <div><span>Total décaissé</span><b>{ar(td)}</b><small>{comparer(pm(dec, prec))}</small></div>}
      {vE && vD && <div><span>Résultat net</span><b>{ar(te - td)}</b><small>{comparer(pm(enc, prec) - pm(dec, prec))}</small></div>}
      {vS && <div><span>Solde disponible</span><b>{ar(solde)}</b><small>{ent ? s.modes.map((m) => [m.nom, somme(caisses.filter((k) => k.modeId === m.id), (k) => k.solde)] as const).filter((x) => x[1]).map(([a, b]) => `${a} ${ar(b)}`).join(', ') || "Aujourd'hui" : "Toutes les caisses, aujourd'hui"}</small></div>}
    </div>
    <div className="tdb">
      {vE && (ent ? <Bloc t="Par formation"><table><thead><tr><th>Formation</th><th className="n">Étudiants</th><th className="n cm">Droits d'inscription</th><th className="n cm">Écolage</th><th className="n">Encaissé</th></tr></thead><tbody>
        {s.formations.filter((f) => f.entiteId === ent.id && (!f.archive || E.some((x) => x.formationId === f.id))).map((f) => { const l = E.filter((x) => x.formationId === f.id); return <tr key={f.id}><td><b>{f.nom}</b></td><td className="n">{s.inscriptions.filter((i) => i.formationId === f.id).length}</td><td className="n cm">{ar(lig(l, 'droit'))}</td><td className="n cm">{ar(lig(l, 'ecolage'))}</td><td className="n">{ar(somme(l, (x) => x.montant))}</td></tr>; })}
        <tr className="tot"><td>Total {ent.nom}</td><td className="n">{s.inscriptions.filter((i) => i.entiteId === ent.id).length}</td><td className="n cm">{ar(lig(E, 'droit'))}</td><td className="n cm">{ar(lig(E, 'ecolage'))}</td><td className="n">{ar(te)}</td></tr></tbody></table></Bloc>
        : <Bloc t="Par entité"><table><thead><tr><th>Entité</th><th className="n">Encaissé</th><th className="n cm">Part</th>{vD && <><th className="n">Décaissé</th><th className="n cm">Net</th></>}{vS && <th className="n cm">Solde</th>}</tr></thead><tbody>
          {s.entites.map((e) => { const a = somme(E.filter((x) => x.entiteId === e.id), (x) => x.montant), d = somme(D.filter((x) => x.entiteId === e.id), (x) => x.montant), k = somme(s.caisses.filter((x) => x.entiteId === e.id), (x) => x.solde); return e.archive && !a && !d && !k ? null : <tr key={e.id} className="clic" onClick={() => aller('tableau', '', e.id)}><td><button className="lien" style={{ color: 'inherit', fontWeight: 600 }}>{e.nom}</button></td><td className="n">{ar(a)}</td><td className="n cm">{te ? Math.round((a / te) * 100) : 0} %</td>{vD && <><td className="n">{ar(d)}</td><td className="n cm">{ar(a - d)}</td></>}{vS && <td className="n cm">{ar(k)}</td>}</tr>; })}
          <tr className="tot"><td>Total du groupe</td><td className="n">{ar(te)}</td><td className="n cm">{te ? 100 : 0} %</td>{vD && <><td className="n">{ar(td)}</td><td className="n cm">{ar(te - td)}</td></>}{vS && <td className="n cm">{ar(solde)}</td>}</tr></tbody></table></Bloc>)}
      {vE && <Bloc t="Évolution"><Graphique v={mois.map((m) => ({ m, enc: pm(enc, m), dec: pm(dec, m) }))} /></Bloc>}
      {(vE || vD) && <Bloc t="Dernières opérations" voir={() => aller(vE ? 'encaissements' : 'decaissements')}><table><thead><tr><th>Date</th><th>Nom</th>{!ent && <th className="cm">Entité</th>}<th className="cm">Objet</th><th className="n">Montant</th></tr></thead><tbody>
        {ops.map(({ x, n, o, s: g }) => <tr key={x.id}><td>{jourCourt(x.date)}</td><td>{n}</td>{!ent && <td className="cm">{nom(s.entites, x.entiteId)}</td>}<td className="cm">{o}</td><td className="n">{g > 0 ? '+ ' : '- '}{ar(x.montant)}</td></tr>)}{!ops.length && <tr><td colSpan={5} className="g">Aucune opération sur cette période.</td></tr>}</tbody></table></Bloc>}
      {peut('impayes', 1) && <Bloc t="Impayés à ce jour" voir={() => aller('impayes')}><table><thead><tr><th>Étudiant</th><th className="cm">{ent ? 'Formation' : 'Entité'}</th><th className="n">Dû</th></tr></thead><tbody>
        {imp.slice(0, 6).map(({ i, d }) => <tr key={i.id} className="clic" onClick={() => aller('fiche', i.etudiantId)}><td><button className="lien" style={{ color: 'inherit' }}>{i.nom} {i.prenoms}</button></td><td className="cm">{ent ? nom(s.formations, i.formationId) : nom(s.entites, i.entiteId)}</td><td className="n">{ar(d)}</td></tr>)}
        <tr className="tot"><td>Total</td><td className="cm">{imp.length} inscription{imp.length > 1 ? 's' : ''}</td><td className={`n ${imp.length ? 'r' : ''}`}>{ar(somme(imp, (x) => x.d))}</td></tr></tbody></table></Bloc>}
    </div></>;
}
export function PremiersPas() {
  const { entites, formations, classes, caisses, moi, aller } = useEtat();
  const et = [['Entités', 'Nom, logo, couleurs et informations du badge', entites.length, 'entites'], ['Formations et tarifs', "Code, droit d'inscription et écolage par mois", formations.length, 'entites'], ['Classes', 'Les groupes de chaque formation, en présentiel ou en ligne', classes.length, 'classes'],
    ['Soldes initiaux', "L'argent présent dans chaque caisse au démarrage", caisses.length, 'soldes'], ['Utilisateurs', 'Un compte pour chaque personne, avec son accès', 0, 'utilisateurs']] as const;
  const ici = et.findIndex((x) => !x[2]);
  return <><Tete titre="Préparer Espace Caisse" />
    {moi.acces !== 'complet' ? <p>Espace Caisse n'est pas encore prêt. Une personne avec un accès complet doit créer les entités et les formations.</p> : <><p style={{ marginTop: 0 }}>Cinq étapes avant la première inscription. Tout reste modifiable ensuite dans Paramètres.</p>
      <div className="cadre">{et.map(([t, d, n, o], i) => <div key={t} className={`etape ${i === ici ? 'ici' : ''}`}><b className="g" style={{ fontSize: 19 }}>{i + 1}</b><div><b>{t}</b><div className="g">{d}</div></div><div className="ac" style={{ alignItems: 'center' }}>{n > 0 && <span className="g">{n} créé{n > 1 ? 's' : ''}</span>}<Bouton p={i === ici} onClick={() => (o === 'soldes' ? aller('soldes') : aller('parametres', o))}>{n ? 'Modifier' : 'Commencer'}</Bouton></div></div>)}</div>
      <p className="g">Nouvelle inscription sera disponible après l'étape 2.</p></>}</>;
}
