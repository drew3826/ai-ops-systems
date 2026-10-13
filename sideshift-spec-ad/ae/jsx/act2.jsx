// Act 2: the feed broke it. S11 scroll (40–46) + S12 Now (46–51). Shared creator helpers live here too.

// ---------- creators ----------
function finalsAll() {                 // every pick object in CFG.finals (finished ads), flattened
  var out = [], f = CFG.finals || {};
  for (var k in f) { var v = f[k]; if (v instanceof Array) { for (var i = 0; i < v.length; i++) out.push(v[i]); } else if (v && v.src) out.push(v); }
  return out;
}
function pickById(id) {
  var g = CFG.creators, all = [].concat(finalsAll(), g.lead || [], g.sc || [], g.sideshift || []);
  for (var i = 0; i < all.length; i++) if ((all[i].id || all[i].name) == id) return all[i];
  return null;
}
// a creator clip as a 9:16 comp, face framed at (540, faceY) with face height ~faceH px; pingpongs inside the pick window
var _cc = {};
function creatorComp(pk, dur, o) {
  o = o || {};
  var key = (pk ? (pk.id || pk.name) : "none") + "_" + dur + "_" + (o.faceH || 0) + "_" + (o.lead || 0) + "_" + (o.faceY || 0) + (o.keepFrame ? "_n" : "");
  if (_cc[key]) return _cc[key];
  var c = mkComp("CR " + key, dur); _cc[key] = c;
  if (!pk) { solid(c, hex("#7AB5DD"), "creator placeholder"); return c; }
  var it = imp(pk.mov || pk.src);
  if (!it) { solid(c, hex("#7AB5DD"), "MISSING " + (pk.id || pk.name)); return c; }
  var l = c.layers.add(it);
  var face = pk.face || [it.width / 2, it.height * 0.4], fh = pk.faceH || it.height * 0.25;
  var cover = Math.max(W / it.width, H / it.height);
  var s = Math.max(cover, (o.faceH || 0) ? o.faceH / fh : cover) * 100 * (o.zoom || 1);
  tr(l, "s").setValue([s, s]);
  if (o.keepFrame) s = cover * 100;          // finished ads full screen: their own framing, untouched
  var fy = o.faceY || 820, px = W / 2 - (face[0] - it.width / 2) * s / 100, py = fy - (face[1] - it.height / 2) * s / 100;
  if (o.keepFrame) { px = W / 2; py = H / 2; }
  var mx = (it.width * s / 100 - W) / 2, my = (it.height * s / 100 - H) / 2;
  tr(l, "p").setValue([Math.max(W / 2 - mx, Math.min(W / 2 + mx, px)), Math.max(H / 2 - my, Math.min(H / 2 + my, py))]);
  var pin = pk.mov ? (pk.movIn || 0) : (pk["in"] || 0), pd = pk.dur || 3;
  l.timeRemapEnabled = true;
  var trm = l.property("ADBE Time Remapping");
  // lead: hold/ride in from before the window (the mov has 0.5 s of pad), so a word can land on an exact comp time
  var lead = o.lead || 0;
  trm.expression = "var a=" + pin + ", d=" + pd + ", t=time-" + lead + "; if (t < 0) Math.max(0, a + t); else { var k=Math.floor(t/d); var u=t-k*d; a + ((k%2)?(d-u):u); }";
  l.inPoint = 0; l.outPoint = dur;
  if (o.mute !== false && it.hasAudio) l.audioEnabled = false;
  return c;
}

// full-screen vertical post from a 16:9 HeyGen clip, with its era camera
function postComp(name, src, srcIn, obj, flip, era, dur) {
  var c = mkComp(name, dur); solid(c, BLACK, "bg");
  var it = imp(src);
  if (it) {
    var l = c.layers.add(it); l.startTime = 0; l.inPoint = 0; l.outPoint = dur;
    l.timeRemapEnabled = true; l.property("ADBE Time Remapping").expression = "Math.min(time + " + srcIn + ", " + (it.duration - 0.05) + ")";   // holds the last frame
    var s = Math.max(W / it.width, H / it.height) * 100 * 1.02;
    var ox = flip ? it.width - obj[0] : obj[0];
    var px = W / 2 - (ox - it.width / 2) * s / 100, mx = (it.width * s / 100 - W) / 2;
    tr(l, "s").setValue([flip ? -s : s, s]); tr(l, "p").setValue([Math.max(W / 2 - mx, Math.min(W / 2 + mx, px)), H / 2]);
    l.audioEnabled = false;
  }
  if (era) cameraEra(c, era);
  return c;
}

function uiLayer(c, file, pos, scale) {
  var it = imp("ui/png/" + file); if (!it) return null;
  var l = c.layers.add(it); if (pos) tr(l, "p").setValue(pos); if (scale) tr(l, "s").setValue([scale, scale]); return l;
}

// ---------------- S11 the scroll: the turned frame lands as a feed post; thumb flicks polished ads away; stops on the lead creator ----------------
function S11() {
  var d = 6.0, c = mkComp("S11 scroll", d); solid(c, BLACK, "bg");
  var posts = [
    { comp: postComp("post 2016", HG + "16-ring-a.mov", 3.03, [1100, 500], false, null, d), user: "feed_user_glowupdaily.png" },   // continues S10 (slow-mo 170%)
    { comp: postComp("post 1978", HG + "78-glam-b.mov", 1.6, [1360, 520], false, null, d), user: "feed_user_velvet_hour.png" },
    { comp: postComp("post 1994", HG + "94-info-b.mov", 0.4, [820, 500], false, "1994", d), user: "feed_user_superslicer_tv.png" },
    { comp: postComp("post now", HG + "now-creator-a.mov", 0.6, [540, 960], false, null, d), user: null, lead: true }   // v13: a real-feeling creator (HeyGen), matches the posts above
  ];
  var strip = c.layers.addNull(); strip.name = "feed strip"; tr(strip, "p").setValue([0, 0]);
  for (var i = 0; i < posts.length; i++) {
    var L = c.layers.add(posts[i].comp); L.parent = strip; tr(L, "p").setValue([W / 2, H / 2 + i * H]);
    if (posts[i].lead) { L.startTime = 3.75; L.inPoint = 3.75; }   // her clip starts as she slides in
    if (posts[i].user) { var u = uiLayer(c, posts[i].user, [450, 1735 + i * H]); if (u) u.parent = strip; }
  }
  // swipes: real feed physics (fast flick, soft settle); the last one decelerates onto the lead creator
  var sw = [2.4, 3.3, 4.1];
  var k = [[0, [0, 0]]];
  for (var j = 0; j < sw.length; j++) { k.push([sw[j], [0, -j * H]]); k.push([sw[j] + (j == 2 ? 0.42 : 0.26), [0, -(j + 1) * H]]); }
  K(tr(strip, "p"), k, "out");
  var scrim = uiLayer(c, "feed_scrim.png", [W / 2, 1610]); if (scrim) scrim.moveAfter(strip); var ov = uiLayer(c, "feed_overlay.png", [W / 2, H / 2]); var sb = uiLayer(c, "feed_statusbar.png", [W / 2, 60]);
  var uiIn = [scrim, ov, sb]; for (var ui = 0; ui < uiIn.length; ui++) if (uiIn[ui]) K(tr(uiIn[ui], "o"), [[0.15, 0], [0.5, 100]], "lin");   // the feed chrome fades in as the zoom lands
  // touch indicator rides each flick
  var th = imp("ui/png/touch.png");
  if (th) for (var q = 0; q < sw.length; q++) {
    var T = c.layers.add(th); T.inPoint = sw[q] - 0.12; T.outPoint = sw[q] + 0.3;
    K(tr(T, "p"), [[sw[q] - 0.12, [610, 1500]], [sw[q] + 0.22, [600, 900]]], "out");
    K(tr(T, "o"), [[sw[q] - 0.12, 0], [sw[q] - 0.06, 85], [sw[q] + 0.18, 85], [sw[q] + 0.3, 0]], "lin");
  }
  // landing from S10's turned frame: a quick auto-rotate settle
  var all = c.layers.addNull(); all.name = "landing"; tr(all, "p").setValue([W / 2, H / 2]);   // pivot at frame centre, set BEFORE parenting
  for (var n = 2; n <= c.numLayers; n++) { var Ln = c.layer(n); if (Ln != all && !Ln.parent) Ln.parent = all; }
  // v14: no settle move here — S10's zoom lands exactly on this frame
  // v11: the screen locks to black (sets up the light-up at "Now.")
  var lock = solid(c, BLACK, "screen lock"); lock.moveToBeginning(); K(tr(lock, "o"), [[5.3, 0], [5.7, 100]], "in");
  return c;
}

// ---------------- S12 Now: snap full-screen, the lead creator for real ----------------
function S12() {
  var d = 5.0, c = mkComp("S12 Now", d); solid(c, BLACK, "bg");
  var seq = [["hook_cont", 0, 1.8], ["now_2", 1.8, 1.6], ["now_3", 3.4, 1.6]];   // the feed-stop creator finishes her line full screen
  for (var i = 0; i < seq.length; i++) {
    var L = c.layers.add(creatorComp(pickById(seq[i][0]), seq[i][2] + 0.5, { keepFrame: true })); timing(L, seq[i][1], seq[i][2], 0);
  }
  var fl = solid(c, WHITE, "snap flash"); K(tr(fl, "o"), [[0, 70], [3 * F, 0]], "out");
  var y = text(c, "Now.", { font: FONT("acc"), size: 330, pos: [W / 2, YEAR_Y], track: 10, shOp: 55, shDist: 8, shSoft: 30, name: "NOW" });
  stamp(y, 3 * F); fadeOut(y, 1.7, 8 * F);
  return c;
}
