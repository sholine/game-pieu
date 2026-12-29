/* PIEU ! - serveur du jeu (Google Apps Script)
   creerMoteur() contient toutes les règles. Il sert au serveur ET au téléphone
   (il est recopié dans la page par doGet), donc une règle ne se change qu'ici.
   Ne pas y écrire de commentaire avec deux barres obliques : Google les gère mal dans la page. */

function creerMoteur() {
  /* Positions : -1 = camp de départ, 0..(16n-1) = piste, 100..103 = camp d'arrivée.
     Codes des cartes : 4 = reculer de 4, 0 = permuter, 99 = joker, sinon la valeur. */
  var VAL = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 0];
  var COULEURS = { 4: ['jaune', 'vert', 'rouge', 'bleu'], 6: ['jaune', 'noir', 'vert', 'rouge', 'blanc', 'bleu'] };

  function valeur(id) { return id === 48 ? 99 : VAL[id >> 2]; }
  function copie(st) { return { n: st.n, pos: st.pos.map(function (a) { return a.slice(); }), pieu: st.pieu.slice() }; }
  function partenaire(n, s) { return (s + n / 2) % n; }
  function neuf(n) {
    var st = { n: n, pos: [], pieu: [] };
    for (var c = 0; c < n; c++) { st.pos.push([-1, -1, -1, -1]); st.pieu.push(-1); }
    return st;
  }
  function occupant(st, cell) {
    for (var c = 0; c < st.n; c++) for (var i = 0; i < 4; i++) if (st.pos[c][i] === cell) return [c, i];
    return null;
  }
  function bloque(st, cell) { return cell % 16 === 0 && st.pieu[cell / 16] >= 0; }
  function fini(st, c) { return st.pos[c].every(function (p) { return p >= 100; }); }

  /* Chemins possibles pour avancer de d cases : sur la piste, et/ou en entrant au camp d'arrivée. */
  function chemins(st, c, i, d) {
    var p = st.pos[c][i], T = 16 * st.n, s = 16 * c, res = [], j, q, ch;
    if (p < 0) return res;
    if (p >= 100) {
      ch = [];
      for (j = 1; j <= d; j++) { q = p + j; if (q > 103 || st.pos[c].indexOf(q) >= 0) return res; ch.push(q); }
      return [ch];
    }
    ch = [];
    for (j = 1; j <= d; j++) { q = (p + j) % T; if (bloque(st, q)) { ch = null; break; } ch.push(q); }
    if (ch) res.push(ch);
    var D = (s - p + T) % T, k = d - D - 1;
    if (k >= 0 && k <= 3 && !(D === 0 && st.pieu[c] === i)) {
      ch = [];
      for (j = 1; j <= D && ch; j++) { q = (p + j) % T; if (bloque(st, q)) ch = null; else ch.push(q); }
      for (j = 0; j <= k && ch; j++) { if (st.pos[c].indexOf(100 + j) >= 0) ch = null; else ch.push(100 + j); }
      if (ch) res.unshift(ch);
    }
    return res;
  }
  function cheminRecul(st, c, i) {
    var p = st.pos[c][i], T = 16 * st.n, ch = [];
    if (p < 0 || p >= 100) return null;
    for (var j = 1; j <= 4; j++) { var q = (p - j + T) % T; if (bloque(st, q)) return null; ch.push(q); }
    return ch;
  }
  /* Pose un pion et mange l'occupant éventuel. */
  function poser(st, c, i, to, manges) {
    if (to < 100) {
      var o = occupant(st, to);
      if (o && !(o[0] === c && o[1] === i)) { st.pos[o[0]][o[1]] = -1; if (manges) manges.push(o); }
    }
    if (st.pieu[c] === i) st.pieu[c] = -1;
    st.pos[c][i] = to;
  }

  /* Carte 7 : les 7 pas doivent pouvoir être joués en entier. */
  function jouable7(st, c, reste, memo) {
    if (reste === 0) return true;
    memo = memo || {};
    var cle = reste + JSON.stringify(st.pos) + st.pieu[c];
    if (cle in memo) return memo[cle];
    memo[cle] = false;
    for (var i = 0; i < 4; i++) {
      var chs = chemins(st, c, i, 1);
      for (var k = 0; k < chs.length; k++) {
        var t = copie(st); poser(t, c, i, chs[k][0]);
        if (jouable7(t, c, reste - 1, memo)) return (memo[cle] = true);
      }
    }
    return false;
  }
  function arrivees7(st, c, i, reste) {
    var res = [], memo = {};
    for (var d = 1; d <= reste; d++) chemins(st, c, i, d).forEach(function (ch) {
      var t = copie(st);
      ch.forEach(function (q) { poser(t, c, i, q); });
      if (jouable7(t, c, reste - d, memo)) res.push({ to: ch[ch.length - 1], d: d });
    });
    return res;
  }
  function segment7(st, c, i, to, reste) {
    for (var d = 1; d <= reste; d++) {
      var chs = chemins(st, c, i, d);
      for (var k = 0; k < chs.length; k++) if (chs[k][d - 1] === to) return chs[k];
    }
    return null;
  }

  /* Tous les coups d'une valeur de carte, pour la couleur c. */
  function coups(st, c, v) {
    var res = [], i;
    if (v === 99) { VAL.forEach(function (x) { coups(st, c, x).forEach(function (m) { m.as = x; res.push(m); }); }); return res; }
    if (v === 7) return jouable7(st, c, 7) ? [{ t: '7' }] : [];
    if (v === 0) {
      for (i = 0; i < 4; i++) {
        var p = st.pos[c][i];
        if (p < 0 || p >= 100) continue;
        for (var c2 = 0; c2 < st.n; c2++) for (var j = 0; j < 4; j++) {
          var p2 = st.pos[c2][j];
          if (p2 < 0 || p2 >= 100 || (c2 === c && j === i)) continue;
          if (c2 !== c && st.pieu[c2] === j) continue;
          res.push({ t: 'p', i: i, c2: c2, i2: j, to: p2 });
        }
      }
      return res;
    }
    if ((v === 1 || v === 10) && !bloque(st, 16 * c)) {
      i = st.pos[c].indexOf(-1);
      if (i >= 0) res.push({ t: 's', i: i, to: 16 * c });
    }
    for (i = 0; i < 4; i++) {
      if (v === 4) { var r = cheminRecul(st, c, i); if (r) res.push({ t: 'm', i: i, to: r[3] }); }
      else chemins(st, c, i, v).forEach(function (ch) { res.push({ t: 'm', i: i, to: ch[ch.length - 1] }); });
    }
    return res;
  }
  function uneJouable(st, c, main) { return main.some(function (id) { return coups(st, c, valeur(id)).length > 0; }); }

  /* Aucun pion sur la piste et aucune carte pour jouer : le joueur est hors jeu jusqu'à la prochaine distribution. */
  function horsJeu(st, c, main) {
    return !st.pos[c].some(function (p) { return p >= 0 && p < 100; }) && !uneJouable(st, c, main);
  }

  /* Applique un coup. Renvoie {manges, images} ou null si le coup est interdit. */
  function appliquer(st, c, v, m) {
    var manges = [], images = [], img = function () { images.push(copie(st)); };
    if (v === 7) {
      if (m.t !== '7' || !Array.isArray(m.q) || !m.q.length || m.q.length > 7) return null;
      var t = copie(st), reste = 7;
      for (var a = 0; a < m.q.length; a++) {
        var i = m.q[a][0];
        if (!(i >= 0 && i < 4)) return null;
        var ch = segment7(t, c, i, m.q[a][1], reste);
        if (!ch) return null;
        reste -= ch.length;
        ch.forEach(function (q) { poser(t, c, i, q, manges); images.push(copie(t)); });
      }
      if (reste !== 0) return null;
      st.pos = t.pos; st.pieu = t.pieu;
      return { manges: manges, images: images };
    }
    var ok = coups(st, c, v).filter(function (x) {
      return x.t === m.t && x.i === m.i && x.to === m.to && x.c2 === m.c2 && x.i2 === m.i2;
    })[0];
    if (!ok) return null;
    if (ok.t === 's') { poser(st, c, ok.i, ok.to, manges); st.pieu[c] = ok.i; img(); }
    else if (ok.t === 'p') {
      var p = st.pos[c][ok.i];
      if (st.pieu[c] === ok.i || (ok.c2 === c && st.pieu[c] === ok.i2)) st.pieu[c] = -1;
      st.pos[c][ok.i] = ok.to; st.pos[ok.c2][ok.i2] = p; img();
    } else {
      var route = v === 4 ? cheminRecul(st, c, ok.i)
        : chemins(st, c, ok.i, v).filter(function (h) { return h[h.length - 1] === ok.to; })[0];
      route.slice(0, -1).forEach(function (q) { var f = copie(st); f.pos[c][ok.i] = q; if (f.pieu[c] === ok.i) f.pieu[c] = -1; images.push(f); });
      poser(st, c, ok.i, ok.to, manges); img();
    }
    return { manges: manges, images: images };
  }

  /* --- Joueur ordinateur, niveau normal --- */
  function valeurPion(st, c, i) {
    var p = st.pos[c][i], T = 16 * st.n;
    if (p < 0) return 0;
    if (p >= 100) return 150 + (p - 100) * 4;
    var r = (p - 16 * c + T) % T;
    if (r === 0) return st.pieu[c] === i ? 32 : 105;
    return 25 + 75 * r / T + (T - r <= 12 ? 12 : 0);
  }
  function note(st, c) {
    var s = 0, co = partenaire(st.n, c);
    for (var d = 0; d < st.n; d++) for (var i = 0; i < 4; i++)
      s += valeurPion(st, d, i) * (d === c ? 1 : d === co ? 0.9 : -0.8 / (st.n / 2 - 1));
    return s;
  }
  function meilleur7(st, c) {
    var vus = {}, best = null;
    (function va(s, reste, q) {
      var cle = reste + JSON.stringify(s.pos);
      if (vus[cle]) return; vus[cle] = 1;
      if (!reste) { var x = note(s, c); if (!best || x > best.x) best = { x: x, m: { t: '7', q: q } }; return; }
      for (var i = 0; i < 4; i++) chemins(s, c, i, 1).forEach(function (ch) {
        var t = copie(s); poser(t, c, i, ch[0]);
        va(t, reste - 1, q.concat([[i, ch[0]]]));
      });
    })(copie(st), 7, []);
    return best;
  }
  function choisir(st, c, main) {
    var best = null;
    main.forEach(function (id) {
      var v = valeur(id), malus = v === 99 ? 45 : v === 1 || v === 10 || v === 7 ? 8 : 0;
      (v === 99 ? VAL : [v]).forEach(function (x) {
        var essai = function (r) {
          if (r && (!best || r.x - malus > best.x)) { r.m.id = id; if (v === 99) r.m.as = x; best = { x: r.x - malus, m: r.m }; }
        };
        if (x === 7) essai(meilleur7(st, c));
        else coups(st, c, x).forEach(function (m) { var t = copie(st); appliquer(t, c, x, m); essai({ x: note(t, c), m: m }); });
      });
    });
    return best ? best.m : { t: 'x', id: main[0] };
  }
  function donner(main) {
    var dep = main.filter(function (id) { var v = valeur(id); return v === 1 || v === 10 || v === 99; });
    if (dep.length > 1) return dep[0];
    var reste = main.filter(function (id) { return dep.indexOf(id) < 0; });
    reste.sort(function (a, b) { return valeur(b) - valeur(a); });
    return reste[0];
  }

  return { VAL: VAL, COULEURS: COULEURS, valeur: valeur, copie: copie, partenaire: partenaire, neuf: neuf, fini: fini,
    coups: coups, arrivees7: arrivees7, segment7: segment7, poser: poser, uneJouable: uneJouable, horsJeu: horsJeu, appliquer: appliquer,
    choisir: choisir, donner: donner, chemins: chemins, note: note, valeurPion: valeurPion };
}

var M = creerMoteur();

function doGet(e) {
  var t = HtmlService.createTemplateFromFile('index');
  t.moteur = creerMoteur.toString();
  t.depart = JSON.stringify({
    code: String((e && e.parameter && e.parameter.p) || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4),
    url: ScriptApp.getService().getUrl()
  });
  return t.evaluate().setTitle('Pieu !')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .addMetaTag('apple-mobile-web-app-capable', 'yes')
    .addMetaTag('mobile-web-app-capable', 'yes');
}

/* Point d'entrée unique appelé par les téléphones. */
function api(action, d) {
  d = d || {};
  try {
    if (action === 'etat') return vue_(lire_(d.code), d);
    var verrou = LockService.getScriptLock();
    verrou.waitLock(15000);
    try { return agir_(action, d); } finally { verrou.releaseLock(); }
  } catch (err) {
    return { err: err && err.jeu ? err.message : 'Le serveur est occupé, réessaie dans un instant.', perdu: !!(err && err.perdu) };
  }
}
function refus_(msg, perdu) { var e = new Error(msg); e.jeu = true; e.perdu = perdu; throw e; }

/* Lecture dans le cache (rapide), secours dans les propriétés (durable). */
function lire_(code) {
  code = String(code || '').toUpperCase();
  if (!/^[A-Z]{4}$/.test(code)) refus_('Le code comporte 4 lettres.', true);
  var cache = CacheService.getScriptCache(), s = cache.get('g_' + code);
  if (!s) {
    s = PropertiesService.getScriptProperties().getProperty('g_' + code);
    if (!s) refus_('Aucune partie avec le code ' + code + '.', true);
    cache.put('g_' + code, s, 21600);
  }
  return JSON.parse(s);
}
function ecrire_(g) {
  g.v++; g.date = Date.now();
  var s = JSON.stringify(g);
  PropertiesService.getScriptProperties().setProperty('g_' + g.code, s);
  CacheService.getScriptCache().put('g_' + g.code, s, 21600);
}
function menage_() {
  var props = PropertiesService.getScriptProperties(), tout = props.getProperties();
  for (var k in tout) if (k.indexOf('g_') === 0) {
    var vieux = true;
    try { vieux = Date.now() - JSON.parse(tout[k]).date > 7 * 864e5; } catch (e) {}
    if (vieux) props.deleteProperty(k);
  }
  return tout;
}

function siege_(g, jeton) {
  if (jeton) for (var i = 0; i < g.n; i++) if (g.sieges[i] && g.sieges[i].jeton === jeton) return i;
  return -1;
}
/* Ce qu'un joueur a le droit de voir : jamais les mains des autres. */
function vue_(g, d) {
  var moi = siege_(g, d.jeton);
  if (moi < 0) refus_('Tu ne fais plus partie de cette partie.', true);
  if (d.v === g.v) return { pareil: true };
  return { vue: {
    code: g.code, v: g.v, n: g.n, niveau: g.niveau || 'normal', phase: g.phase, moi: moi, hote: g.sieges[moi].jeton === g.hote, tour: g.tour, donneur: g.donneur,
    joueurs: g.sieges.map(function (s, i) { return s && { nom: s.nom, bot: !!s.bot, cartes: g.mains[i].length, donne: g.dons[i] !== null, hote: s.jeton === g.hote }; }),
    main: g.mains[moi], don: g.dons[moi], recu: g.recus[moi], couleur: g.joue[moi], st: g.st, evts: g.evts, k: g.k, manche: g.manche, hors: g.hors || vides_(g.n, false), gagnant: g.gagnant
  } };
}

function nom_(x) {
  x = String(x || '').replace(/\s+/g, ' ').trim().slice(0, 14);
  if (!x) refus_('Indique ton prénom.');
  return x;
}
function vides_(n, x) { var a = []; for (var i = 0; i < n; i++) a.push(x === undefined ? [] : x); return a; }

function agir_(action, d) {
  var g, moi, i;
  if (action === 'creer') {
    var n = d.n === 6 ? 6 : 4, nom = nom_(d.nom), pris = menage_(), code;
    do { code = ''; for (i = 0; i < 4; i++) code += 'ABCDEFGHJKLMNPRSTUVWXYZ'.charAt(Math.floor(Math.random() * 23)); } while (pris['g_' + code]);
    var jeton = Utilities.getUuid();
    g = { code: code, v: 0, n: n, phase: 'salon', niveau: 'normal', hote: jeton, sieges: vides_(n, null) };
    g.sieges[0] = { nom: nom, jeton: jeton };
    raz_(g); ecrire_(g);
    return { jeton: jeton, vue: vue_(g, { jeton: jeton }).vue };
  }
  g = lire_(d.code);
  if (action === 'rejoindre') {
    var nj = nom_(d.nom), libre = -1, jt = Utilities.getUuid();
    for (i = 0; i < g.n; i++) {
      var s = g.sieges[i];
      if (s && s.jeton && s.nom.toLowerCase() === nj.toLowerCase()) {
        /* Même prénom : le joueur revient à sa place (téléphone changé, page fermée). */
        if (g.phase === 'salon') refus_('Ce prénom est déjà pris dans la partie.');
        if (g.hote === s.jeton) g.hote = jt;
        s.jeton = jt; s.bot = false; ecrire_(g);
        return { jeton: jt, vue: vue_(g, { jeton: jt }).vue };
      }
      if (!s && libre < 0) libre = i;
    }
    if (g.phase !== 'salon') refus_('La partie a commencé. Pour reprendre ta place, entre le même prénom.');
    if (libre < 0) refus_('La partie est complète.');
    g.sieges[libre] = { nom: nj, jeton: jt }; ecrire_(g);
    return { jeton: jt, vue: vue_(g, { jeton: jt }).vue };
  }
  moi = siege_(g, d.jeton);
  if (moi < 0) refus_('Tu ne fais plus partie de cette partie.', true);
  var hote = g.sieges[moi].jeton === g.hote;

  if (action === 'place') {
    if (g.phase !== 'salon' || !(d.s >= 0 && d.s < g.n) || g.sieges[d.s]) refus_('Cette place est prise.');
    g.sieges[d.s] = g.sieges[moi]; g.sieges[moi] = null;
  } else if (action === 'niveau') {
    if (!hote || g.phase !== 'salon') refus_('Seul le créateur peut choisir le niveau.');
    g.niveau = d.x === 'difficile' ? 'difficile' : 'normal';
  } else if (action === 'lancer') {
    if (!hote || g.phase !== 'salon') refus_('Seul le créateur peut lancer la partie.');
    var noms = ['Ada', 'Gus', 'Zoé', 'Max', 'Lou'], b = 0;
    for (i = 0; i < g.n; i++) if (!g.sieges[i]) g.sieges[i] = { nom: noms[b++], bot: true };
    raz_(g); g.donneur = Math.floor(Math.random() * g.n); manche_(g);
  } else if (action === 'donner') {
    if (g.phase !== 'echange' || g.dons[moi] !== null) refus_('Ta carte est déjà donnée.');
    if (g.mains[moi].indexOf(d.id) < 0) refus_('Cette carte n\'est pas dans ta main.');
    g.dons[moi] = d.id;
  } else if (action === 'jouer') {
    if (g.phase !== 'jeu' || g.tour !== moi) refus_('Ce n\'est pas ton tour.');
    jouer_(g, moi, d.m || {});
  } else if (action === 'bot') {
    if (!hote || !g.sieges[d.s] || d.s === moi || g.phase === 'salon') refus_('Action impossible.');
    g.sieges[d.s].bot = true;
  } else if (action === 'revanche') {
    if (!hote || g.phase !== 'fin') refus_('Seul le créateur peut relancer.');
    g.phase = 'salon'; g.sieges = g.sieges.map(function (s) { return s && !s.bot ? s : null; }); raz_(g);
  } else if (action === 'quitter') {
    if (g.phase === 'salon') g.sieges[moi] = null; else g.sieges[moi].bot = true;
    if (hote) for (i = 0; i < g.n; i++) if (g.sieges[i] && !g.sieges[i].bot) { g.hote = g.sieges[i].jeton; break; }
  } else refus_('Action inconnue.');

  ordinateurs_(g);
  ecrire_(g);
  return action === 'quitter' ? { ok: true } : vue_(g, { jeton: d.jeton });
}

/* ---------- Ordinateur, niveau difficile ----------
   Il ne voit que ce que verrait un joueur : sa main, le plateau, la défausse et le nombre de cartes de chacun.
   En plus du niveau normal, il évalue le risque d'être mangé, prévoit la suite de sa main
   et choisit la carte donnée selon ce qu'elle apporte à son partenaire. */
var DUR = { danger: 0.8, suite: 0.6, pas: 0.85, sortie: 60, rentree: 25 };

/* Nombre de cartes encore inconnues de ce joueur, par valeur. */
function inconnues_(g, s) {
  var n = {}, vues = {}, total = 0;
  g.defausse.concat(g.mains[s]).forEach(function (id) { vues[id] = 1; });
  for (var id = 0; id < 49; id++) if (!vues[id]) { var v = M.valeur(id); n[v] = (n[v] || 0) + 1; total++; }
  return { n: n, total: total || 1 };
}
/* Perte moyenne à craindre : pour chaque pion de l'équipe, chance qu'un adversaire ait la carte pour le manger. */
function danger_(g, st, s, c, inc) {
  var perte = 0, co = M.partenaire(g.n, c), T = 16 * g.n;
  [c, co].forEach(function (d) {
    for (var i = 0; i < 4; i++) {
      var p = st.pos[d][i];
      if (p < 0 || p >= 100 || st.pieu[d] === i) continue;
      var sauf = 1;
      for (var a = 0; a < g.n; a++) {
        if (a === s || a === M.partenaire(g.n, s)) continue;
        var k = g.mains[a].length || 1.5, ca = g.joue[a], bon = {};
        for (var j = 0; j < 4; j++) {
          var q = st.pos[ca][j];
          if (q >= 100) continue;
          if (q < 0) { if (p === 16 * ca && st.pieu[ca] < 0) bon[1] = bon[10] = 1; continue; }
          var e = (p - q + T) % T;
          if (e === T - 4) { bon[4] = 1; continue; }
          if (e > 12) continue;
          var libre = true;
          for (var b = 0; b < g.n; b++) if (st.pieu[b] >= 0) { var f = (16 * b - q + T) % T; if (f > 0 && f <= e) libre = false; }
          if (!libre) continue;
          if (e <= 7) bon[7] = 1;
          if (e !== 4 && e !== 11 && e !== 7) bon[e] = 1;
        }
        var m = 0;
        for (var v in bon) m += inc.n[v] || 0;
        if (m) sauf *= Math.pow(1 - Math.min(0.95, (m + (inc.n[99] || 0)) / inc.total), k);
      }
      perte += (1 - sauf) * M.valeurPion(st, d, i) * (d === c ? 1 : 0.9);
    }
  });
  return perte;
}
/* Plateaux possibles après avoir joué la valeur v : les meilleurs selon juger(), au plus max. */
function issues_(st, c, v, max, juger) {
  var res = [];
  if (v === 7) {
    var vus = {};
    (function va(t, reste, q) {
      var cle = reste + ':' + t.pos[c] + ':' + t.pieu[c] + ':' + (reste ? '' : t.pos);
      if (vus[cle]) return; vus[cle] = 1;
      if (!reste) { res.push({ st: t, m: { t: '7', q: q } }); return; }
      for (var i = 0; i < 4; i++) M.chemins(t, c, i, 1).forEach(function (ch) {
        var u = M.copie(t); M.poser(u, c, i, ch[0]); va(u, reste - 1, q.concat([[i, ch[0]]]));
      });
    })(st, 7, []);
  } else M.coups(st, c, v).forEach(function (m) { var t = M.copie(st); M.appliquer(t, c, v, m); res.push({ st: t, m: m }); });
  res.forEach(function (x) { x.x = juger(x.st); });
  return res.sort(function (a, b) { return b.x - a.x; }).slice(0, max);
}
/* Ce que la suite de la main peut encore rapporter, en jouant chaque carte à son tour. */
var memoSuite = {};
function suite_(st, c, main, prof) {
  if (!main.length || !prof) return 0;
  var cle = st.pos + '|' + st.pieu + '|' + c + '|' + prof + '|' + main.map(M.valeur).sort();
  if (!(cle in memoSuite)) memoSuite[cle] = calculerSuite_(st, c, main, prof);
  return memoSuite[cle];
}
/* Les deux meilleures issues d'une carte, gardées en mémoire le temps d'une décision. */
function suites1_(st, c, v) {
  var cle = 'c' + v + '|' + st.pos + '|' + st.pieu + '|' + c;
  if (!memoSuite[cle]) memoSuite[cle] = issues_(st, c, v, 2, function (t) { return M.note(t, c); });
  return memoSuite[cle];
}
function calculerSuite_(st, c, main, prof) {
  var base = M.note(st, c), best = null, vues = {};
  main.forEach(function (id, k) {
    var v = M.valeur(id);
    if (vues[v]) return; vues[v] = 1;
    var reste = main.slice(0, k).concat(main.slice(k + 1));
    (v === 99 ? [1, 4, 7, 8, 12, 0] : [v]).forEach(function (w) {
      suites1_(st, c, w).slice(0, prof > 1 ? 2 : 1).forEach(function (o) {
        var x = o.x - base + DUR.pas * suite_(o.st, c, reste, prof - 1);
        if (best === null || x > best) best = x;
      });
    });
  });
  if (best !== null) return best;
  return M.horsJeu(st, c, main) ? 0 : DUR.pas * suite_(st, c, main.slice(1), prof - 1);
}
function choisirDur_(g, s) {
  memoSuite = {};
  var c = g.joue[s], main = g.mains[s], inc = inconnues_(g, s), best = null, vues = {};
  var juger = function (t) { return M.note(t, c) - DUR.danger * danger_(g, t, s, c, inc); };
  main.forEach(function (id, k) {
    var v = M.valeur(id), reste = main.slice(0, k).concat(main.slice(k + 1));
    if (vues[v]) return; vues[v] = 1;
    (v === 99 ? M.VAL : [v]).forEach(function (w) {
      issues_(g.st, c, w, 5, juger).forEach(function (o) {
        var x = o.x + DUR.suite * suite_(o.st, c, reste, 3);
        if (!best || x > best.x) { o.m.id = id; if (v === 99) o.m.as = w; best = { x: x, m: o.m }; }
      });
    });
  });
  if (best) return best.m;
  /* Rien de jouable : jeter la carte dont la main a le moins besoin. */
  var jet = main.map(function (id, k) {
    var v = M.valeur(id), rare = v === 99 ? 9 : v === 1 || v === 10 ? 6 : v === 7 ? 5 : v === 4 || v === 0 ? 4 : v === 12 ? 0 : 1;
    return { id: id, x: rare };
  }).sort(function (a, b) { return a.x - b.x; });
  return { t: 'x', id: jet[0].id };
}
/* Carte à donner : ce qu'elle apporte au partenaire, moins ce qu'elle coûte à ma main. */
function donnerDur_(g, s) {
  memoSuite = {};
  var c = g.joue[s], co = g.joue[M.partenaire(g.n, s)], main = g.mains[s], best = null, avant = M.note(g.st, co);
  var enPiste = g.st.pos[co].some(function (p) { return p >= 0 && p < 100; }), camp = g.st.pos[co].indexOf(-1) >= 0;
  var complet = suite_(g.st, c, main, 4);
  main.forEach(function (id, k) {
    var v = M.valeur(id), gain = 0, apres = g.st;
    (v === 99 ? M.VAL : [v]).forEach(function (w) {
      issues_(g.st, co, w, 6, function (t) { return M.note(t, co); }).forEach(function (o) {
        /* La carte fait tomber un pion du partenaire juste dans son camp d'arrivée. */
        var rentre = g.st.pos[co].filter(function (p) { return p >= 100; }).length < o.st.pos[co].filter(function (p) { return p >= 100; }).length;
        var y = o.x - avant + (rentre ? DUR.rentree : 0);
        if (y > gain) { gain = y; apres = rentre ? o.st : g.st; }
      });
    });
    if (!enPiste && camp && (v === 1 || v === 10 || v === 99)) gain += DUR.sortie;
    var x = gain - (complet - suite_(apres, c, main.slice(0, k).concat(main.slice(k + 1)), 3));
    if (!best || x > best.x) best = { x: x, id: id };
  });
  return best.id;
}

function raz_(g) {
  g.st = M.neuf(g.n); g.mains = vides_(g.n); g.dons = vides_(g.n, null); g.recus = vides_(g.n, null); g.hors = vides_(g.n, false);
  g.joue = g.sieges.map(function (s, i) { return i; });
  g.pioche = []; g.defausse = []; g.evts = []; g.k = 0; g.gagnant = null; g.tour = 0; g.donneur = 0;
  for (var i = 0; i < 49; i++) g.defausse.push(i);
}
function melanger_(a) {
  for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
  return a;
}
function manche_(g) {
  g.mains = vides_(g.n); g.dons = vides_(g.n, null); g.recus = vides_(g.n, null); g.hors = vides_(g.n, false);
  for (var r = 0; r < 4; r++) for (var i = 0; i < g.n; i++) {
    if (!g.pioche.length) { g.pioche = melanger_(g.defausse); g.defausse = []; }
    g.mains[i].push(g.pioche.pop());
  }
  /* Un joueur qui a tout rentré joue pour son partenaire à partir de cette manche. */
  for (i = 0; i < g.n; i++) g.joue[i] = M.fini(g.st, i) ? M.partenaire(g.n, i) : i;
  g.tour = (g.donneur + 1) % g.n;
  g.manche = (g.manche || 0) + 1;
  g.phase = 'echange';
}
function echanger_(g) {
  for (var i = 0; i < g.n; i++) g.mains[i].splice(g.mains[i].indexOf(g.dons[i]), 1);
  for (i = 0; i < g.n; i++) { g.recus[i] = g.dons[M.partenaire(g.n, i)]; g.mains[i].push(g.recus[i]); }
  g.phase = 'jeu';
  tour_(g, g.tour);
}
function jouer_(g, s, m) {
  var main = g.mains[s], c = g.joue[s], id = m.id, pl = main.indexOf(id);
  if (pl < 0) refus_('Cette carte n\'est pas dans ta main.');
  var v = M.valeur(id), e = { s: s, c: c, id: id };
  if (m.t === 'x') {
    if (M.uneJouable(g.st, c, main)) refus_('Tu as une carte jouable : tu dois la jouer.');
    e.m = { t: 'x' };
  } else {
    if (v === 99) { v = m.as; if (M.VAL.indexOf(v) < 0) refus_('Choisis la valeur du joker.'); e.as = v; }
    var res = M.appliquer(g.st, c, v, m);
    if (!res) refus_('Ce coup n\'est pas permis.');
    if (res.manges.length) e.mg = res.manges.map(function (o) { return o[0]; });
    e.m = { t: m.t };
    ['i', 'to', 'c2', 'i2', 'q'].forEach(function (k) { if (m[k] !== undefined) e.m[k] = m[k]; });
  }
  noter_(g, e);
  main.splice(pl, 1); g.defausse.push(id);
  if (M.fini(g.st, s) && M.fini(g.st, M.partenaire(g.n, s))) { g.phase = 'fin'; g.gagnant = s % (g.n / 2); return; }
  if (c === s && M.fini(g.st, s)) { g.defausse = g.defausse.concat(main); g.mains[s] = []; }
  tour_(g, s + 1);
}
function noter_(g, e) { e.k = ++g.k; g.evts.push(e); if (g.evts.length > 26) g.evts.shift(); }
/* Donne le tour au premier joueur qui peut jouer à partir de la place s.
   Celui qui n'a plus de pion sorti (ni de quoi en sortir un) jette toute sa main au passage. */
function tour_(g, s) {
  for (var i = 0; i < g.n; i++) {
    var t = (s + i) % g.n, main = g.mains[t];
    if (!main.length) continue;
    if (!M.horsJeu(g.st, g.joue[t], main)) { g.tour = t; return; }
    g.hors = g.hors || vides_(g.n, false); g.hors[t] = true;
    noter_(g, { s: t, c: g.joue[t], id: main[main.length - 1], m: { t: 'j', n: main.length } });
    g.defausse = g.defausse.concat(main); g.mains[t] = [];
  }
  g.donneur = (g.donneur + 1) % g.n;
  manche_(g);
}
/* Fait jouer les places tenues par l'ordinateur jusqu'au prochain humain. */
function ordinateurs_(g) {
  var dur = g.niveau === 'difficile', humain = g.sieges.some(function (s) { return s && !s.bot; });
  for (var garde = 0; humain && garde < 60; garde++) {
    if (g.phase === 'echange') {
      for (var i = 0; i < g.n; i++) if (g.sieges[i].bot && g.dons[i] === null) g.dons[i] = dur ? donnerDur_(g, i) : M.donner(g.mains[i]);
      if (g.dons.indexOf(null) >= 0) return;
      echanger_(g);
    } else if (g.phase === 'jeu' && g.sieges[g.tour].bot) {
      jouer_(g, g.tour, dur ? choisirDur_(g, g.tour) : M.choisir(g.st, g.joue[g.tour], g.mains[g.tour]));
    } else return;
  }
}
