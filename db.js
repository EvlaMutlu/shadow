// Firebase bağlantısı: uygulamanın geri kalanı yalnızca buradaki işlevleri kullanır.
import { firebaseConfig } from './firebase-config.js';
import { initializeApp, deleteApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, createUserWithEmailAndPassword, sendPasswordResetEmail }
  from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import { getFirestore, collection, doc, getDoc, getDocs, query, where, writeBatch, serverTimestamp, Timestamp }
  from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import { getStorage, ref, uploadBytes, getDownloadURL, deleteObject } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-storage.js';

const app = initializeApp(firebaseConfig), auth = getAuth(app), fs = getFirestore(app), st = getStorage(app);

// Kodla giriş: koddan e-posta gerektirmeyen bir hesap adı türetilir
const codeEmail = (c, door) => c.toLowerCase() + (door ? '.' + door : '') + '@kod.shadow.local';
const codePass = c => c.toUpperCase() + '#gyp';

export const onUser = cb => onAuthStateChanged(auth, u => cb(u ? { uid: u.uid, email: u.email } : null));
export const login = (email, pw) => signInWithEmailAndPassword(auth, email, pw);
export async function loginCode(c, door) {
  try { return await signInWithEmailAndPassword(auth, codeEmail(c), codePass(c)); }
  catch (e) {   // deneme kişileri: aynı kod, giriş türüne göre ayrı hesap
    if (!/invalid-credential|user-not-found|wrong-password/.test(e.code || '')) throw e;
    return signInWithEmailAndPassword(auth, codeEmail(c, door), codePass(c));
  }
}
export const logout = () => signOut(auth);
export const resetPw = email => sendPasswordResetEmail(auth, email);
export async function createAccount(code, door) {
  // Admin oturumu kapanmasın diye hesap ayrı bir bağlantıda açılır
  const sec = initializeApp(firebaseConfig, 'sec' + Date.now()), a = getAuth(sec);
  try { const c = await createUserWithEmailAndPassword(a, codeEmail(code, door), codePass(code)); await signOut(a); return c.user.uid; }
  finally { deleteApp(sec).catch(() => {}); }
}
export async function get(path) { const s = await getDoc(doc(fs, path)); return s.exists() ? { id: s.id, ...s.data() } : null; }
export async function list(path, field, value) {
  const c = collection(fs, path), s = await getDocs(field ? query(c, where(field, '==', value)) : c);
  return s.docs.map(d => ({ id: d.id, ...d.data() }));
}
// ops: [['set', yol, veri] | ['merge', yol, veri] | ['del', yol]]
export async function write(ops) {
  for (let i = 0; i < ops.length; i += 400) {
    const b = writeBatch(fs);
    for (const [op, p, data] of ops.slice(i, i + 400)) {
      const r = doc(fs, p);
      if (op === 'del') b.delete(r); else if (op === 'merge') b.set(r, data, { merge: true }); else b.set(r, data);
    }
    await b.commit();
  }
}
export const now = () => serverTimestamp();
export const stamp = ms => Timestamp.fromMillis(ms);
export const upload = (path, blob, type) => uploadBytes(ref(st, path), blob, { contentType: type });
export const fileUrl = path => getDownloadURL(ref(st, path));
export const removeFile = path => deleteObject(ref(st, path));
