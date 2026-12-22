/** Base en mémoire : tests et mode démo local. Impose les mêmes contraintes que Firestore (lectures avant écritures). */
import { executer, Refus } from './noyau';
import type { Comptes, Contexte, Tx } from './noyau';

export class Memoire {
  docs = new Map<string, Record<string, unknown>>();
  comptes = new Map<string, { email: string; mdp: string; actif: boolean }>();
  maintenant: () => string = () => new Date().toISOString();
  cle = 'demo';
  private ecouteurs = new Set<() => void>();
  private file: Promise<unknown> = Promise.resolve();
  private n = 0;
  id = () => `x${(++this.n).toString(36).padStart(6, '0')}${Math.random().toString(36).slice(2, 8)}`;

  ecouter(f: () => void) { this.ecouteurs.add(f); return () => { this.ecouteurs.delete(f); }; }
  collection(nom: string) {
    return [...this.docs].filter(([k]) => k.startsWith(`${nom}/`)).map(([k, v]) => ({ ...structuredClone(v), id: k.slice(nom.length + 1) }) as Record<string, unknown> & { id: string });
  }
  transaction<T>(f: (tx: Tx) => Promise<T>): Promise<T> {
    const lancer = async () => {
      const ops: (() => void)[] = [];
      const lecture = () => { if (ops.length) throw new Error('Firestore : lecture après écriture'); };
      const propre = (d: object) => JSON.parse(JSON.stringify(d));
      const tx = {
        lire: async (chemin: string) => {
          lecture();
          const d = this.docs.get(chemin);
          return d ? { ...structuredClone(d), id: chemin.split('/')[1] } : null;
        },
        chercher: async (coll: string, egal: [string, unknown][], max = Infinity) => {
          lecture();
          return this.collection(coll).filter((d) => egal.every(([c, v]) => d[c] === v)).slice(0, max);
        },
        ecrire: (chemin: string, d: object) => { const v = propre(d); ops.push(() => this.docs.set(chemin, v)); },
        modifier: (chemin: string, d: object) => {
          const v = propre(d);
          ops.push(() => { const a = this.docs.get(chemin); if (!a) throw new Error(`absent ${chemin}`); this.docs.set(chemin, { ...a, ...v }); });
        },
        supprimer: (chemin: string) => { ops.push(() => this.docs.delete(chemin)); },
      } as Tx;
      const r = await f(tx);
      ops.forEach((o) => o());
      if (ops.length) this.ecouteurs.forEach((e) => e());
      return r;
    };
    const p = this.file.then(lancer, lancer);
    this.file = p.catch(() => undefined);
    return p;
  }
  private gestion: Comptes = {
    creer: async (email, mdp) => {
      if ([...this.comptes.values()].some((c) => c.email === email)) throw new Refus("Ce nom d'utilisateur existe déjà.");
      const uid = this.id(); this.comptes.set(uid, { email, mdp, actif: true }); return uid;
    },
    motDePasse: async (uid, mdp) => { this.comptes.get(uid)!.mdp = mdp; },
    activer: async (uid, actif) => { this.comptes.get(uid)!.actif = actif; },
    supprimer: async (uid) => { this.comptes.delete(uid); },
  };
  connecter(email: string, mdp: string): string | null {
    for (const [uid, c] of this.comptes) if (c.email === email && c.mdp === mdp && c.actif) return uid;
    return null;
  }
  appeler(uid: string | null, action: string, donnees: unknown = {}, opId?: string) {
    const c: Contexte = {
      uid, maintenant: this.maintenant(), id: this.id, transaction: (f) => this.transaction(f), comptes: this.gestion, cleInstallation: this.cle,
    };
    return executer(c, action, donnees, opId) as Promise<Record<string, string>>;
  }
}
