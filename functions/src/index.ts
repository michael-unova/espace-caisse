import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import type { Query } from 'firebase-admin/firestore';
import { logger, setGlobalOptions } from 'firebase-functions/v2';
import { defineSecret } from 'firebase-functions/params';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { executer, Refus } from '../../shared/noyau';
import type { Comptes, Tx } from '../../shared/noyau';

initializeApp();
setGlobalOptions({ region: 'europe-west1', maxInstances: 5 });
const db = getFirestore();
db.settings({ ignoreUndefinedProperties: true });
const CLE_INSTALLATION = defineSecret('CLE_INSTALLATION');

const transaction = <T>(f: (tx: Tx) => Promise<T>): Promise<T> => db.runTransaction((t) => {
  const tx = {
    lire: async (chemin: string) => { const s = await t.get(db.doc(chemin)); return s.exists ? { ...s.data(), id: s.id } : null; },
    chercher: async (coll: string, egal: [string, unknown][], max?: number) => {
      let q: Query = db.collection(coll);
      egal.forEach(([c, v]) => { q = q.where(c, '==', v); });
      if (max) q = q.limit(max);
      return (await t.get(q)).docs.map((d) => ({ ...d.data(), id: d.id }));
    },
    ecrire: (chemin: string, d: object) => { t.set(db.doc(chemin), d); },
    modifier: (chemin: string, d: object) => { t.update(db.doc(chemin), d as Record<string, unknown>); },
    supprimer: (chemin: string) => { t.delete(db.doc(chemin)); },
  } as Tx;
  return f(tx);
});
const comptes: Comptes = {
  creer: async (email, password, displayName) => {
    try { return (await getAuth().createUser({ email, password, displayName })).uid; } catch (e) {
      if ((e as { code?: string }).code === 'auth/email-already-exists') throw new Refus("Ce nom d'utilisateur existe déjà.");
      throw e;
    }
  },
  motDePasse: async (uid, password) => { await getAuth().updateUser(uid, { password }); await getAuth().revokeRefreshTokens(uid); },
  activer: async (uid, actif) => { await getAuth().updateUser(uid, { disabled: !actif }); if (!actif) await getAuth().revokeRefreshTokens(uid); },
  supprimer: (uid) => getAuth().deleteUser(uid),
};
const CODES = { invalide: 'failed-precondition', interdit: 'permission-denied', introuvable: 'not-found', connexion: 'unauthenticated' } as const;

export const api = onCall({ secrets: [CLE_INSTALLATION], cors: true, memory: '256MiB' }, async (req) => {
  const { action, donnees, opId } = (req.data ?? {}) as { action?: string; donnees?: unknown; opId?: string };
  try {
    return await executer({
      uid: req.auth?.uid ?? null, maintenant: new Date().toISOString(), id: () => db.collection('x').doc().id,
      transaction, comptes, cleInstallation: CLE_INSTALLATION.value().trim(),
    }, String(action ?? ''), donnees, opId);
  } catch (e) {
    if (e instanceof Refus) throw new HttpsError(CODES[e.code], e.message, { refus: true });
    logger.error('Erreur', action, e);
    throw new HttpsError('internal', "Une erreur est survenue. Réessayez.");
  }
});
