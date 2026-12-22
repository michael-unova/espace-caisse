import { emailInterne } from '../shared/calcul';

export type Doc = Record<string, unknown> & { id: string };
export type Reponse = Record<string, string>;
export interface Backend {
  demo: boolean;
  surSession(f: (uid: string | null) => void): () => void;
  connecter(identifiant: string, motDePasse: string, rester: boolean): Promise<void>;
  deconnecter(): Promise<void>;
  ecouter(coll: string, egal: [string, unknown][], depuis: string | null, f: (l: Doc[]) => void, err: (e: Error) => void): () => void;
  ecouterDoc(chemin: string, f: (d: Doc | null) => void, err: (e: Error) => void): () => void;
  lire(chemin: string): Promise<Doc | null>;
  appeler(action: string, donnees: unknown, opId?: string): Promise<Reponse>;
}
/** Le serveur n'a pas pu être joint : l'opération peut être mise en attente. */
export class HorsLigne extends Error { constructor() { super('Pas de connexion internet. Réessayez quand la connexion est revenue.'); } }

export async function creerBackend(): Promise<Backend | null> {
  if (import.meta.env.VITE_DEMO) return (await import('./demo')).creerDemo();
  const env = import.meta.env;
  if (!env.VITE_FIREBASE_API_KEY || !env.VITE_FIREBASE_APP_ID) return null;
  const [{ initializeApp }, A, F, { getFunctions, httpsCallable }] = await Promise.all([
    import('firebase/app'), import('firebase/auth'), import('firebase/firestore'), import('firebase/functions')]);
  const app = initializeApp({
    apiKey: env.VITE_FIREBASE_API_KEY, authDomain: env.VITE_FIREBASE_AUTH_DOMAIN, projectId: env.VITE_FIREBASE_PROJECT_ID,
    appId: env.VITE_FIREBASE_APP_ID, messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  });
  const auth = A.getAuth(app);
  const db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
  const api = httpsCallable<unknown, Reponse>(getFunctions(app, 'europe-west1'), 'api', { timeout: 30_000 });
  return {
    demo: false,
    surSession: (f) => A.onAuthStateChanged(auth, (u) => f(u?.uid ?? null)),
    async connecter(identifiant, mdp, rester) {
      await A.setPersistence(auth, rester ? A.browserLocalPersistence : A.browserSessionPersistence);
      try { await A.signInWithEmailAndPassword(auth, emailInterne(identifiant), mdp); } catch (e) {
        const c = (e as { code?: string }).code ?? '';
        if (c === 'auth/network-request-failed') throw new HorsLigne();
        if (c === 'auth/too-many-requests') throw new Error('Trop d\'essais. Attendez quelques minutes.');
        if (c === 'auth/user-disabled') throw new Error('Ce compte est désactivé.');
        throw new Error("Nom d'utilisateur ou mot de passe incorrect.");
      }
    },
    async deconnecter() {
      await A.signOut(auth);
      // Efface les données gardées sur cet ordinateur.
      try { await F.terminate(db); await F.clearIndexedDbPersistence(db); } catch { /* un autre onglet est ouvert */ }
      location.hash = ''; location.reload();
    },
    ecouter(coll, egal, depuis, f, err) {
      const q = F.query(F.collection(db, coll), ...egal.map(([c, v]) => F.where(c, '==', v)), ...(depuis ? [F.where('date', '>=', depuis)] : []));
      return F.onSnapshot(q, (s) => f(s.docs.map((d) => ({ ...d.data(), id: d.id }))), err);
    },
    ecouterDoc: (chemin, f, err) => F.onSnapshot(F.doc(db, chemin), (s) => f(s.exists() ? { ...s.data(), id: s.id } : null), err),
    async lire(chemin) { const s = await F.getDoc(F.doc(db, chemin)); return s.exists() ? { ...s.data(), id: s.id } : null; },
    async appeler(action, donnees, opId) {
      if (!navigator.onLine) throw new HorsLigne();
      try { return (await api({ action, donnees, opId })).data; } catch (e) {
        const x = e as { code?: string; message: string; details?: { refus?: boolean } };
        if (x.details?.refus) throw new Error(x.message);
        if (['functions/unavailable', 'functions/deadline-exceeded'].includes(x.code ?? '') || (x.code === 'functions/internal' && x.message === 'internal')) throw new HorsLigne();
        throw new Error(x.message || 'Une erreur est survenue. Réessayez.');
      }
    },
  };
}
