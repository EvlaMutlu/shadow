// Firebase web yapılandırması. Bu değerler gizli değildir; verileri firestore.rules ve storage.rules korur.
export const firebaseConfig = {
  apiKey: "AIzaSyBDCAjbaoyTqonwtj10EjIZVbnU0K4eJ0c",
  authDomain: "shadow-aa4d1.firebaseapp.com",
  projectId: "shadow-aa4d1",
  storageBucket: "shadow-aa4d1.firebasestorage.app",
  messagingSenderId: "1094426028673",
  appId: "1:1094426028673:web:fae77394874b0599173b80"
};
// Değiştirirseniz firestore.rules ve storage.rules içindeki isAdmin() de değişmeli.
export const ADMIN_EMAILS = ['evla.mutlu@antalya.edu.tr'];
