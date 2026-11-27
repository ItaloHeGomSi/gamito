// ══════════════════════════════════
// CONEXÃO COM O FIREBASE (Realtime Database)
// Só este arquivo conhece a configuração do projeto.
// ══════════════════════════════════
firebase.initializeApp({
  apiKey:"AIzaSyC8A2E829-0TfMRBnrOdI3tkU_jFiyS2yw",
  authDomain:"ito-cooperativo.firebaseapp.com",
  databaseURL:"https://ito-cooperativo-default-rtdb.firebaseio.com",
  projectId:"ito-cooperativo",
  storageBucket:"ito-cooperativo.firebasestorage.app",
  messagingSenderId:"455040516136",
  appId:"1:455040516136:web:c5f35dbdfcb5bac6a1351d"
});
const db = firebase.database();
