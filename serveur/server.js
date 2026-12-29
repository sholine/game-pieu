/* PIEU ! - serveur autonome (Node.js, sans dépendance).
   Il exécute le même Code.gs que Google Apps Script : les services de Google
   (propriétés, cache, verrou) sont remplacés ici par un fichier et la mémoire. */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');

const RACINE = path.join(__dirname, '..');
const PORT = +process.env.PORT || 3000;
const FICHIER = path.join(process.env.DONNEES || path.join(RACINE, 'donnees'), 'parties.json');
const ATTENTE = +process.env.ATTENTE_MS || 25000;   // durée maximale d'une demande « du nouveau ? »
const MAX_PARTIES = 1000;

/* ---------- Parties : en mémoire, copiées sur disque ---------- */
let parties = {};
fs.mkdirSync(path.dirname(FICHIER), { recursive: true });
try { parties = JSON.parse(fs.readFileSync(FICHIER, 'utf8')); }
catch (e) {
  if (e.code !== 'ENOENT') {
    fs.renameSync(FICHIER, FICHIER + '.abime-' + Date.now());
    console.error('Fichier des parties illisible, mis de côté :', e.message);
  }
}
let minuterie = null;
function sauver() {
  clearTimeout(minuterie); minuterie = null;
  try {
    fs.writeFileSync(FICHIER + '.tmp', JSON.stringify(parties));
    fs.renameSync(FICHIER + '.tmp', FICHIER);
  } catch (e) { console.error('Sauvegarde impossible :', e.message); }
}

/* ---------- Exécution de Code.gs ---------- */
const attentes = new Map();   // code de partie -> fonctions à réveiller quand elle change
const props = {
  getProperty: k => Object.hasOwn(parties, k) ? parties[k] : null,
  getProperties: () => ({ ...parties }),
  deleteProperty: k => { delete parties[k]; },
  setProperty: (k, v) => {
    parties[k] = v;
    if (!minuterie) minuterie = setTimeout(sauver, 1000);
    const liste = attentes.get(k.slice(2));
    if (liste) { attentes.delete(k.slice(2)); setImmediate(() => liste.forEach(f => f())); }
  }
};
const jeu = vm.createContext({
  console,
  PropertiesService: { getScriptProperties: () => props },
  CacheService: { getScriptCache: () => ({ get: () => null, put() {} }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  Utilities: { getUuid: () => crypto.randomUUID() }
});
vm.runInContext(fs.readFileSync(path.join(RACINE, 'Code.gs'), 'utf8'), jeu, { filename: 'Code.gs' });

/* ---------- Page ---------- */
const modele = fs.readFileSync(path.join(RACINE, 'index.html'), 'utf8').replace('<?!= moteur ?>', () => jeu.creerMoteur.toString());
const page = code => modele.replace('<?!= depart ?>', () => JSON.stringify({ code, url: '', serveur: true }));

/* ---------- Limites par adresse, contre les abus ---------- */
const LIMITES = { creer: [30, 3600e3], rejoindre: [40, 60e3], autre: [600, 60e3] };
let compteurs = new Map();
setInterval(() => { const t = Date.now(); for (const [k, c] of compteurs) if (c.fin < t) compteurs.delete(k); }, 60e3).unref();
function tropDeDemandes(ip, action) {
  const type = Object.hasOwn(LIMITES, action) ? action : 'autre', cle = type + ' ' + ip, t = Date.now();
  let c = compteurs.get(cle);
  if (!c || c.fin < t) compteurs.set(cle, c = { n: 0, fin: t + LIMITES[type][1] });
  return ++c.n > LIMITES[type][0];
}
/* Le reverse proxy ajoute l'adresse réelle du visiteur à la fin de cet en-tête. */
const adresse = req => String(req.headers['x-forwarded-for'] || '').split(',').pop().trim() || req.socket.remoteAddress;

const SECURITE = {
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
};
function repondre(res, statut, type, corps) {
  if (res.writableEnded || res.destroyed) return;
  res.writeHead(statut, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store', ...SECURITE });
  res.end(corps);
}
const json = (res, o, statut) => repondre(res, statut || 200, 'application/json', JSON.stringify(o));

function traiter(req, res, corps) {
  let action, d;
  try { [action, d] = JSON.parse(corps); } catch (e) { return json(res, { err: 'Demande illisible.' }, 400); }
  if (typeof action !== 'string' || !d || typeof d !== 'object') return json(res, { err: 'Demande illisible.' }, 400);
  if (tropDeDemandes(adresse(req), action)) return json(res, { err: 'Trop de demandes, patiente un peu.' });
  if (action === 'creer' && Object.keys(parties).length >= MAX_PARTIES) {
    jeu.menage_();
    if (Object.keys(parties).length >= MAX_PARTIES) return json(res, { err: 'Trop de parties en cours, réessaie plus tard.' });
  }
  const r = jeu.api(action, d);
  if (action !== 'etat' || !r.pareil) return json(res, r);
  /* Rien de neuf : la réponse attend le prochain changement, ce qui évite d'interroger sans cesse. */
  const code = String(d.code).toUpperCase();
  let fini = false;
  const finir = () => {
    if (fini) return;
    fini = true; clearTimeout(limite);
    const l = attentes.get(code);
    if (l) { l.delete(finir); if (!l.size) attentes.delete(code); }
    if (!res.destroyed) json(res, jeu.api('etat', d));
  };
  const limite = setTimeout(finir, ATTENTE);
  if (!attentes.has(code)) attentes.set(code, new Set());
  attentes.get(code).add(finir);
  res.on('close', finir);
}

const serveur = http.createServer((req, res) => {
  const chemin = req.url.split('?')[0];
  if (req.method === 'POST' && chemin === '/api') {
    let corps = '', taille = 0;
    req.setEncoding('utf8');
    req.on('data', m => { taille += m.length; if (taille > 5000) { json(res, { err: 'Demande trop longue.' }, 413); req.destroy(); } else corps += m; });
    req.on('end', () => {
      try { traiter(req, res, corps); }
      catch (e) { console.error(e); json(res, { err: 'Erreur du serveur.' }, 500); }
    });
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return repondre(res, 405, 'text/plain', 'Méthode refusée');
  if (chemin === '/sante') return repondre(res, 200, 'text/plain', 'ok');
  if (chemin === '/robots.txt') return repondre(res, 200, 'text/plain', 'User-agent: *\nDisallow: /');
  /* / , /?p=ABCD ou /ABCD */
  const m = chemin.match(/^\/([A-Za-z]{4})?\/?$/);
  if (!m) return repondre(res, 404, 'text/plain', 'Page introuvable');
  const p = new URLSearchParams(req.url.split('?')[1] || '').get('p') || '';
  repondre(res, 200, 'text/html', page((m[1] || p).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4)));
});
serveur.requestTimeout = 30000;
serveur.listen(PORT, () => console.log('Pieu ! écoute sur le port ' + PORT + ', ' + Object.keys(parties).length + ' partie(s) reprise(s)'));

for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { sauver(); process.exit(0); });
