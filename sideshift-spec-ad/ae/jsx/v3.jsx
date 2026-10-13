// v3 overrides (Drew, 2026-10-13): no blue — white / off-white / ink, modern big-tech, 3D motion graphics.
// Loaded after act345.jsx: these function declarations replace the v2 ones.
var CREAM = hex("#F6F5F2"), INK3 = hex("#111111"), GRAY3 = hex("#6E6E73");
SKY = CREAM;            // accent words on dark: warm off-white (the italic serif carries the accent)
BLUE = INK3;            // accent / highlight on light pages: ink
OCEAN = hex("#3A3A3C"); BLUE_D = hex("#1C1C1E");

// ---------- 3D helpers ----------
var ZC = 2400;                                         // camera zoom = distance -> z=0 renders 1:1
function cam3(c, name) {
  var cam = c.layers.addCamera(name || "cam", [W / 2, H / 2]);
  cam.property("ADBE Camera Options Group").property("ADBE Camera Zoom").setValue(ZC);
  cam.property("ADBE Transform Group").property("ADBE Anchor Point").setValue([W / 2, H / 2, 0]);     // point of interest
  cam.property("ADBE Transform Group").property("ADBE Position").setValue([W / 2, H / 2, -ZC]);
  return cam;
}
function camKeys(cam, keys, ease) {                   // keys: [[t, [x, y, z(distance)], [poiX, poiY, poiZ]]]
  var p = [], a = [];
  for (var i = 0; i < keys.length; i++) { p.push([keys[i][0], keys[i][1]]); a.push([keys[i][0], keys[i][2]]); }
  K(cam.property("ADBE Transform Group").property("ADBE Position"), p, ease || "ease");
  K(cam.property("ADBE Transform Group").property("ADBE Anchor Point"), a, ease || "ease");
}
function rot(l, ax) { return l.property("ADBE Transform Group").property(ax == "x" ? "ADBE Rotate X" : (ax == "y" ? "ADBE Rotate Y" : "ADBE Rotate Z")); }
function l3(l, p3, sc) { l.threeDLayer = true; tr(l, "p").setValue(p3); if (sc) tr(l, "s").setValue([sc, sc, sc]); return l; }
function cardInfo(file) { var m = CFG.ui[file] || {}; var a = (m.anchors || {}).card; return a ? a : { x: 0, y: 0, w: m.w || 100, h: m.h || 100 }; }
// add a UI card as a 3D layer, anchored on its card centre (not the shadow padding), scaled so the card is `wantW` px wide
function card3(c, file, p3, wantW) {
  var it = imp("ui/png/" + file); if (!it) return null;
  var l = c.layers.add(it), ci = cardInfo(file);
  tr(l, "a").setValue([ci.x + ci.w / 2, ci.y + ci.h / 2]);
  l3(l, p3, wantW / ci.w * 100); l.name = file;
  return l;
}
function rise3(l, t, dz, dy) {                         // settle in from closer to camera + below, with fade
  var p = tr(l, "p").value; dz = dz || -500; dy = dy || 120;
  K(tr(l, "p"), [[t, [p[0], p[1] + dy, p[2] + dz]], [t + 0.55, p]], "out");
  K(tr(l, "o"), [[t, 0], [t + 0.2, 100]], "lin");
  l.inPoint = t;
}

// grid outer ring: neutral tones instead of blue
function neutralBlocks() { return [hex("#1C1C1E"), hex("#2C2C2E"), hex("#3A3A3C"), hex("#48484A"), hex("#D8D6D0"), hex("#EDEBE6")]; }

// ---------------- S14 v3: three white phones in 3D, fanned, slow camera push ----------------
function S14() {
  var d = 7.0, t0 = AT("S14"), c = mkComp("S14 trust", d); solid(c, hex("#0E0E0F"), "bg");
  var glow = solid(c, hex("#2A2A2D"), "soft light"); ellipseMask(glow, W / 2, 1000, 700, 520, 420); tr(glow, "o").setValue(70);
  var man = CFG.ui["phone_white.png"] || {}, an = man.anchors || {}, hole = an.screen || { x: 56, y: 56, w: 800, h: 1640 };
  var pw = man.w || 912, ph = man.h || 1752;
  var phIds = finalIds("phones", 3);
  var sets = [[FACES[5], FACES[9], phIds[0]], [FACES[7], FACES[11], phIds[1]], [FACES[13], FACES[3], phIds[2]]];
  var stops = [1.15, 1.75, 2.35], xs = [205, 540, 875], zs = [60, -90, 60], ry = [22, 0, -22];
  var cam = cam3(c);
  camKeys(cam, [[0, [W / 2, 900, -ZC - 500], [W / 2, 1000, 0]], [d, [W / 2 + 40, 960, -ZC + 150], [W / 2, 1000, 0]]], "out");
  for (var i = 0; i < 3; i++) {
    var scr = phoneScreen("S14 phone " + (i + 1), sets[i], stops[i], d, hole.w, hole.h);
    var rig = c.layers.addNull(); rig.name = "phone " + (i + 1); rig.threeDLayer = true; tr(rig, "a").setValue([0, 0, 0]);
    var sc = 330 / pw * 100;
    tr(rig, "s").setValue([sc, sc, sc]); tr(rig, "p").setValue([xs[i], 1000, zs[i]]); rot(rig, "y").setValue(ry[i]);
    var sl = c.layers.add(scr); sl.threeDLayer = true; sl.setParentWithJump(rig); tr(sl, "p").setValue([hole.x + hole.w / 2 - pw / 2, hole.y + hole.h / 2 - ph / 2, 0]);
    roundMask(sl, 0, 0, hole.w, hole.h, an.radius || 92);
    var fr = imp("ui/png/phone_white.png"); if (fr) { var fl = c.layers.add(fr); fl.threeDLayer = true; fl.setParentWithJump(rig); tr(fl, "p").setValue([0, 0, -2]); }
    K(tr(rig, "p"), [[0.1 + i * 0.12, [xs[i], 2600, zs[i] - 400]], [0.75 + i * 0.12, [xs[i], 1000, zs[i]]]], "out");
    K(rot(rig, "x"), [[0.1 + i * 0.12, 35], [0.75 + i * 0.12, 0]], "out");
    var tch = imp("ui/png/touch.png"); if (tch) {
      var T = c.layers.add(tch); T.threeDLayer = true; T.setParentWithJump(rig); var t = stops[i] - 0.5; T.inPoint = t; T.outPoint = stops[i] + 0.1;
      K(tr(T, "p"), [[t, [0, 300, -10]], [stops[i], [0, -150, -10]]], "out"); tr(T, "s").setValue([140, 140, 140]);
    }
  }
  topScrim(c, 3.0, 55);
  overlay(c, "People trust people.", wt("VO_09", "trusts") - t0 + 0.1, { size: 88, acc: "trust" });
  return c;
}

// ---------------- S16 v3: SideShift in 3D — a camera glides between floating cards on warm off-white ----------------
function S16() {
  var d = 10.0, t0 = AT("S16"), c = mkComp("S16 sideshift", d);
  var bg = imp("ui/png/bg_offwhite.png"); if (bg) cover(c, bg); else solid(c, CREAM, "off-white");
  var tPost = wt("VO_11", "post") - t0, tApply = wt("VO_11", "apply") - t0, tTrack = wt("VO_11", "they") - t0,
      tPerf = wt("VO_11", "see") - t0, tPaid = wt("VO_11", "payment's") - t0;
  if (tPaid <= tPerf) tPaid = d - 2.2;
  var GAP = 1500, SX = [W / 2, W / 2 + GAP, W / 2 + 2 * GAP, W / 2 + 3 * GAP];
  var cam = cam3(c);
  // camera: settle on A, then glide A→B→C→D on each beat (pull back mid-move for parallax), slow push while holding
  function st(i, z) { return [[SX[i], 960, -ZC + (z || 0)], [SX[i], 960, 0]]; }
  var ck = [[0, [SX[0] - 120, 1060, -ZC - 600], [SX[0], 960, 0]], [tApply - 0.45, st(0, 330)[0], st(0)[1]]];
  var beats = [[tApply, 1], [tTrack, 2], [tPaid, 3]];
  for (var b = 0; b < beats.length; b++) {
    var tb = beats[b][0], i = beats[b][1];
    ck.push([tb - 0.1, [(SX[i - 1] + SX[i]) / 2, 960, -ZC - 450], [(SX[i - 1] + SX[i]) / 2, 960, 0]]);
    ck.push([tb + 0.35, st(i, 120)[0], st(i)[1]]);
    var tn = (b + 1 < beats.length) ? beats[b + 1][0] - 0.45 : d;
    ck.push([tn, st(i, 330)[0], st(i)[1]]);
  }
  ck.sort(function (a, b2) { return a[0] - b2[0]; });
  camKeys(cam, ck, "ease");

  // A) brief + Post campaign
  var br = card3(c, "ss_brief.png", [SX[0], 860, 0], 940); if (br) { rot(br, "y").setValue(-9); rot(br, "x").setValue(4); rise3(br, 0.2); }
  var pb = card3(c, "ss_post_button.png", [SX[0], 1330, -60], 440), pd = card3(c, "ss_post_button_down.png", [SX[0], 1330, -60], 440);
  if (pb) { rot(pb, "y").setValue(-9); rise3(pb, 0.4, -300, 60); pb.outPoint = tPost + 0.45; }
  if (pd) { rot(pd, "y").setValue(-9); pd.inPoint = tPost + 0.45; K(tr(pd, "s"), [[tPost + 0.45, tr(pd, "s").value * 0.94], [tPost + 0.62, tr(pd, "s").value]], "out"); }

  // B) applicants: faces fly into the avatar holes along z; three get approved
  var am = CFG.ui["ss_applicants_frame.png"] || { anchors: {} }, an = am.anchors || {};
  var ap = card3(c, "ss_applicants_frame.png", [SX[1], 990, 0], 900);
  if (ap) { rot(ap, "y").setValue(8); rot(ap, "x").setValue(3); rise3(ap, tApply - 0.25, -400, 200); }
  var who = ["travel_3", "finance_1", "tech_5", "tech_2", "education_3", "health_2", "tech_3", "social_3"];
  for (var a = 0; a < 8 && ap; a++) {
    var slot = an["avatar_" + (a + 1)]; if (!slot) continue;
    var av = c.layers.add(creatorComp(pickById(who[a]), d, { faceY: 960, faceH: 760 }));
    ellipseMask(av, W / 2, 960, 470, 470, 0);
    av.threeDLayer = true; av.setParentWithJump(ap);
    var tgt = [slot.x + slot.w / 2, slot.y + slot.h / 2, -1], sc = slot.w / 940 * 100, ta = tApply + 0.25 + a * 0.07;
    tr(av, "s").setValue([sc, sc, sc]); av.inPoint = ta;
    K(tr(av, "p"), [[ta, [tgt[0] + (a % 2 ? 500 : -500), tgt[1] - 200, -1400]], [ta + 0.45, tgt]], "out");
    K(tr(av, "o"), [[ta, 0], [ta + 0.12, 100]], "lin");
    var sl2 = an["approve_" + (a + 1)];
    if (sl2 && a < 3) {
      var pp = [sl2.x + sl2.w / 2, sl2.y + sl2.h / 2, -1], tt = tApply + 1.0 + a * 0.22;
      var ai = imp("ui/png/ss_approve.png"), oi = imp("ui/png/ss_approved.png");
      if (ai) { var A1 = c.layers.add(ai); A1.threeDLayer = true; A1.setParentWithJump(ap); tr(A1, "p").setValue(pp); A1.inPoint = tApply + 0.5; A1.outPoint = tt; }
      if (oi) { var A2 = c.layers.add(oi); A2.threeDLayer = true; A2.setParentWithJump(ap); tr(A2, "p").setValue(pp); A2.inPoint = tt; K(tr(A2, "s"), [[tt, [80, 80, 80]], [tt + 5 * F, [100, 100, 100]]], "out"); }
    }
  }

  // C) live posts (finished ads) fanned in 3D with Tracked tags; performance card rises under them
  var posts = finalIds("posts", 3), tags = ["ss_tracked_1.png", "ss_tracked_2.png", "ss_tracked_3.png"];
  var px = [-345, 0, 345], prY = [16, 0, -16], pz = [40, -60, 40];
  for (var p = 0; p < 3; p++) {
    var pc = c.layers.add(creatorComp(pickById(posts[p]), d, { faceY: 820, faceH: 520 })); roundMask(pc, 0, 0, W, H, 60);
    l3(pc, [SX[2] + px[p], 770, pz[p]], 28); rot(pc, "y").setValue(prY[p]);
    rise3(pc, tTrack + 0.1 + p * 0.1, -700, 200);
    var tg = card3(c, tags[p], [SX[2] + px[p], 1075, pz[p] - 10], 300); if (tg) { rot(tg, "y").setValue(prY[p]); rise3(tg, tTrack + 0.4 + p * 0.1, -300, 60); }
  }
  var pf = card3(c, "ss_perf.png", [SX[2], 1400, -80], 940); if (pf) { rot(pf, "x").setValue(-8); rise3(pf, tPerf - 0.05, -500, 300); }

  // D) paid: six rows cascade out of depth
  for (var r = 1; r <= 6; r++) {
    var row = card3(c, "ss_paid_row_" + r + ".png", [SX[3], 560 + (r - 1) * 150, 0], 880); if (!row) continue;
    rot(row, "y").setValue(-6); rise3(row, tPaid + 0.15 + (r - 1) * 0.11, -600, 80);
  }

  // step line (2D, on top): gray words; the current step in ink
  var steps = [["Post", tPost], ["→", tApply - 0.05], ["Apply", tApply], ["→", tTrack - 0.05], ["Track", tTrack], ["→", tPaid - 0.05], ["Paid", tPaid]];
  var xs = [150, 290, 410, 560, 685, 830, 950];
  for (var s = 0; s < steps.length; s++) {
    var arrow = steps[s][0] == "→";
    var l = text(c, steps[s][0], { font: FONT("disp"), size: arrow ? 56 : 66, color: arrow ? hex("#B8B6B0") : hex("#A9A7A1"), pos: [xs[s], 392], shadow: false, name: "step " + steps[s][0] + s });
    l.inPoint = steps[s][1]; popIn(l, steps[s][1], 80);
    if (!arrow) { var hl = text(c, steps[s][0], { font: FONT("disp"), size: 66, color: INK3, pos: [xs[s], 392], shadow: false, name: "step ink " + steps[s][0] });
      var nx = (s + 2 < steps.length) ? steps[s + 2][1] : d + 1; hl.inPoint = steps[s][1]; popIn(hl, steps[s][1], 80);
      K(tr(hl, "o"), [[nx, 100], [nx + 5 * F, 0]], "lin"); }
  }
  return c;
}

// ---------------- S17 v3: the wall returns in 3D perspective and straightens; stat card swings forward ----------------
function S17() {
  var d = 5.5, t0 = AT("S17"), c = mkComp("S17 proof", d); solid(c, hex("#0E0E0F"), "bg");
  var wall = mkComp("S17 wall", d); solid(wall, BLACK, "bg");
  var cells = gridCells(4);
  for (var k = 0; k < 16; k++) {
    var L = tileLayer(wall, creatorComp(pickById(FACES[k]), d, { faceY: 820, faceH: 520 }), 0.012);
    tr(L, "p").setValue([cells[k].x, cells[k].y]); tr(L, "s").setValue([25, 25]);
  }
  var cam = cam3(c);
  camKeys(cam, [[0, [W / 2 - 260, 760, -ZC - 900], [W / 2, 960, 0]], [3.0, [W / 2, 960, -ZC - 80], [W / 2, 960, 0]], [d, [W / 2, 960, -ZC + 60], [W / 2, 960, 0]]], "out");
  var WL = c.layers.add(wall); l3(WL, [W / 2, 960, 0]);
  K(rot(WL, "x"), [[0, 24], [3.0, 0]], "out"); K(rot(WL, "y"), [[0, -18], [3.0, 0]], "out");
  topScrim(c, 0.2, 70);
  overlay(c, "Every creator here is real.", wt("VO_12", "real") - t0 - 0.25, { size: 76, out: 2.9, acc: "real" });
  var dim = solid(c, BLACK, "dim"); K(tr(dim, "o"), [[2.9, 0], [3.3, 62]], "lin");
  var stc = card3(c, "stat_card.png", [W / 2, 960, -200], 900);
  if (stc) { stc.inPoint = 3.0; K(rot(stc, "x"), [[3.0, 70], [3.6, 0]], "out"); K(tr(stc, "o"), [[3.0, 0], [3.15, 100]], "lin"); }
  return c;
}

// ---------------- S18 v5: straight from the proof wall to the end card (no clip): off-white iris, the lockup and button arrive in 3D ----------------
function S18() {
  var d = DUR("S18"), c = mkComp("S18 CTA", d); solid(c, hex("#0E0E0F"), "bg");
  var endc = mkComp("S18 end card", d);
  var bg = imp("ui/png/end_bg.png"); if (bg) cover(endc, bg); else solid(endc, CREAM, "off-white");
  var cam = cam3(endc);
  camKeys(cam, [[0, [W / 2, 960, -ZC - 700], [W / 2, 960, 0]], [1.4, [W / 2, 960, -ZC], [W / 2, 960, 0]], [d, [W / 2, 960, -ZC + 120], [W / 2, 960, 0]]], "out");
  var lg = imp("ui/png/end_logo.png");
  if (lg) { var LG = endc.layers.add(lg); l3(LG, [W / 2, 860, 0], 640 / lg.width * 100);
    K(rot(LG, "x"), [[0.15, -30], [1.05, 0]], "out"); K(tr(LG, "o"), [[0.15, 0], [0.4, 100]], "lin"); }
  var btn = card3(endc, "end_button.png", [W / 2, 1110, 0], 700);
  if (btn) { btn.inPoint = 0.7; K(rot(btn, "x"), [[0.7, 80], [1.2, 0]], "out"); K(tr(btn, "o"), [[0.7, 0], [0.85, 100]], "lin"); }
  var sb = imp("ui/png/end_sub.png"); if (sb) { var S = endc.layers.add(sb); tr(S, "p").setValue([W / 2, 1240]); S.inPoint = 1.1; K(tr(S, "o"), [[1.1, 0], [1.35, 100]], "lin"); }
  var E = c.layers.add(endc);
  var iris = shapeEllipse(c, 2400, WHITE, "iris matte"); tr(iris, "p").setValue([W / 2, 960]);
  K(tr(iris, "s"), [[0, [3, 3]], [0.42, [100, 100]]], "out");
  iris.moveBefore(E); matte(E, iris, false);
  return c;
}

// ---------------- S12 v7: dark -> lock screen lights -> SideShift notification (sound) -> tap (click) -> the app opens (drop) ----------------
function S12() {
  var d = DUR("S12"), c = mkComp("S12 Now", d); solid(c, hex("#070708"), "bg");
  var man = CFG.ui["phone_white.png"] || {}, an = man.anchors || {}, hole = an.screen || { x: 56, y: 56, w: 800, h: 1640 };
  var pw = man.w || 912, ph = man.h || 1752;
  var TON = 0.55, TNOTIF = 0.8, TTAP = 1.5, TOPEN = 1.6, TDROP = 2.0;
  var glow = solid(c, hex("#2E2E33"), "screen light on the room"); ellipseMask(glow, W / 2, 1150, 700, 780, 480);
  K(tr(glow, "o"), [[0, 0], [TON, 0], [TON + 0.25, 85], [d, 80]], "out");
  var scr = mkComp("S12 phone screen", d, hole.w, hole.h); solid(scr, BLACK, "bg");
  // the app (opens from the notification) with real creators in its photo slots
  var app = mkComp("S12 app", d, hole.w, hole.h); solid(app, CREAM, "bg");
  var am = (CFG.ui["ss_app_screen.png"] || {}).anchors || {};
  var who = [FACES[1], FACES[2], FACES[3], FACES[4], FACES[5], FACES[6]];
  for (var k = 0; k < 6; k++) {
    var hb = am["photo_" + (k + 1)]; if (!hb) continue;
    var cl = app.layers.add(creatorComp(pickById(who[k]), d, { faceY: 820, faceH: 560 }));
    var sc = Math.max(hb.w / W, hb.h / H) * 100 * 1.05; tr(cl, "s").setValue([sc, sc]); tr(cl, "p").setValue([hb.x + hb.w / 2, hb.y + hb.h / 2]);
  }
  var asi = imp("ui/png/ss_app_screen.png"); if (asi) { var AS = app.layers.add(asi); tr(AS, "p").setValue([hole.w / 2, hole.h / 2]); }
  var A = scr.layers.add(app); A.inPoint = TOPEN;
  // iOS-style open: the app grows out of the notification card
  var lm = (CFG.ui["lock_screen.png"] || {}).anchors || {}, slot = lm.notif_slot || { x: 30, y: 560, w: 740, h: 168 };
  var sx0 = slot.w / hole.w * 100, cy0 = slot.y + slot.h / 2;
  K(tr(A, "s"), [[TOPEN, [sx0, sx0]], [TDROP - 0.05, [100, 100]]], "out");
  K(tr(A, "p"), [[TOPEN, [hole.w / 2, cy0]], [TDROP - 0.05, [hole.w / 2, hole.h / 2]]], "out");
  K(tr(A, "o"), [[TOPEN, 0], [TOPEN + 0.08, 100]], "lin");
  roundMask(A, 0, 0, hole.w, hole.h, 60);
  // lock screen + notification
  var lk = imp("ui/png/lock_screen.png"), LK = null;
  if (lk) { LK = scr.layers.add(lk); tr(LK, "p").setValue([hole.w / 2, hole.h / 2]); tr(LK, "s").setValue([hole.w / lk.width * 100, hole.w / lk.width * 100]); }
  else { LK = solid(scr, hex("#1A1918"), "lock (placeholder)"); }
  LK.moveAfter(A); LK.outPoint = TDROP;
  K(tr(LK, "o"), [[TOPEN + 0.1, 100], [TDROP, 0]], "lin");
  var nt = imp("ui/png/ss_lock_notif.png"), NT = null;
  if (nt) {
    var nm = (CFG.ui["ss_lock_notif.png"] || {}).anchors || {}, card = nm.card || { x: 68, y: 40, w: 740, h: 168 };
    NT = scr.layers.add(nt); var ns = slot.w / card.w * 100; tr(NT, "s").setValue([ns, ns]);
    tr(NT, "a").setValue([card.x + card.w / 2, card.y + card.h / 2]);
    NT.inPoint = TNOTIF; NT.outPoint = TOPEN + 0.08; NT.moveAfter(A);
    K(tr(NT, "p"), [[TNOTIF, [slot.x + slot.w / 2, cy0 - 140]], [TNOTIF + 0.3, [slot.x + slot.w / 2, cy0]]], "out");
    K(tr(NT, "o"), [[TNOTIF, 0], [TNOTIF + 0.12, 100]], "lin");
    K(tr(NT, "s"), [[TTAP - 0.06, [ns, ns]], [TTAP, [ns * 0.95, ns * 0.95]], [TOPEN, [ns, ns]]], "ease");
  }
  // the finger's touch on the notification
  var th = imp("ui/png/touch.png"); if (th) { var T = scr.layers.add(th); T.inPoint = TTAP - 0.25; T.outPoint = TOPEN + 0.1;
    tr(T, "p").setValue([slot.x + slot.w * 0.62, cy0 + 10]); K(tr(T, "s"), [[TTAP - 0.25, [150, 150]], [TTAP, [100, 100]]], "out");
    K(tr(T, "o"), [[TTAP - 0.25, 0], [TTAP - 0.1, 90], [TOPEN + 0.1, 0]], "lin"); }
  var off = solid(scr, BLACK, "screen off"); off.moveToBeginning();
  K(tr(off, "o"), [[TON, 100], [TON + 0.22, 0]], "out");
  var bl = adj(scr, "wake bloom"); bl.moveToBeginning(); var ex = findProp(fx(bl, "ADBE Exposure2"), "Exposure");
  K(ex, [[TON, 0], [TON + 0.08, 1.2], [TON + 0.6, 0]], "out");
  // phone + camera: still in the dark, then on the drop the camera pushes into the app's creators (hands off to the grid)
  var cam = cam3(c);
  camKeys(cam, [[0, [W / 2, 1150, -ZC - 120], [W / 2, 1150, 0]], [TDROP, [W / 2, 1150, -ZC + 40], [W / 2, 1150, 0]],
                [d, [W / 2, 1180, -ZC + 1350], [W / 2, 1180, 0]]], "in");
  var rig = c.layers.addNull(); rig.name = "phone"; rig.threeDLayer = true; tr(rig, "a").setValue([0, 0, 0]); tr(rig, "p").setValue([W / 2, 1150, 0]);
  var s1 = 640 / pw * 100; tr(rig, "s").setValue([s1, s1, s1]);
  var sl = c.layers.add(scr); sl.threeDLayer = true; sl.setParentWithJump(rig);
  tr(sl, "p").setValue([hole.x + hole.w / 2 - pw / 2, hole.y + hole.h / 2 - ph / 2, 0]); roundMask(sl, 0, 0, hole.w, hole.h, an.radius || 92);
  var fr = imp("ui/png/phone_white.png"); if (fr) { var fl = c.layers.add(fr); fl.threeDLayer = true; fl.setParentWithJump(rig); tr(fl, "p").setValue([0, 0, -2]);
    K(tr(fl, "o"), [[0, 0], [TON, 25], [TON + 0.2, 100]], "lin"); }
  K(rot(rig, "y"), [[0, -8], [TDROP, 0]], "ease"); K(rot(rig, "x"), [[0, 6], [1.4, 0]], "out");
  var y = text(c, "Now.", { font: FONT("acc"), size: 200, pos: [W / 2, 400], track: 10, shOp: 55, shDist: 8, shSoft: 30, name: "NOW" });
  y.inPoint = TDROP; popIn(y, TDROP, 85); fadeOut(y, TDROP + 0.9, 8 * F);
  return c;
}
