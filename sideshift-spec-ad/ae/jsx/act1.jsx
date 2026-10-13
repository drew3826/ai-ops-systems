// Act 1: one face. S01 1898 .. S10 2016 (0.0–40.0). Each era = its own comp, cut on bar lines (120 bpm, 1 bar = 2 s).
var HG = "footage/heygen/";

function contentComp(name, dur, w, h) { var c = mkComp(name, dur, w, h); solid(c, [0.06, 0.06, 0.06], "under"); return c; }

// archival list from CFG.arch[key].clips (falls back to a labelled placeholder)
function archClips(cc, key, look) {
  var a = CFG.arch[key], t = 0;
  if (!a || !a.clips) { var p = solid(cc, [0.3, 0.27, 0.22], "PLACEHOLDER " + key); text(cc, "archival " + key, { size: 60, pos: [cc.width / 2, cc.height / 2] }); return; }
  for (var i = 0; i < a.clips.length; i++) {
    var k = a.clips[i];
    gestureClip(cc, { src: k.src, t0: t, dur: k.dur, "in": k["in"], obj0: k.obj0, obj1: k.obj1, s0: k.s0 || 1.0, s1: k.s1 || 1.06, flip: k.flip, look: look });
    t += k.dur;
  }
}

// ---------------- S01 1898: street pitchman, 4:3 rounded print, heavy vignette ----------------
function S01() {
  var d = 6.0, cc = contentComp("S01 content", d, 1000, 750);
  archClips(cc, "s01");
  var sh = eraShell("S01 1898", d, cc, { frame: [1000, 750], round: 46, year: "1898", yearAt: 0.2, era: "1898",
    deco: function (c, fl) { var v = solid(c, BLACK, "print vignette"); ellipseMask(v, FC[0], FC[1], 470, 360, 210, true); tr(v, "o").setValue(85); roundMask(v, 40, 585, 1000, 750, 46).maskMode = MaskMode.INTERSECT; } });
  return sh.comp;
}

// ---------------- S02 1932: radio grille iris-opens onto the announcer, then the family at the radio ----------------
function S02() {
  var d = 4.0, D = 860, cc = contentComp("S02 content", d, D, D);
  archClips(cc, "s02");
  var sh = eraShell("S02 1932", d, cc, { shape: "circle", year: "1932", yearAt: 0.25, era: "1932",
    deco: function (c, fl) {
      // iris: the circular mask grows from a pinhole
      var m = fl.property("ADBE Mask Parade").property(1).property("ADBE Mask Offset");
      K(m, [[0, -D / 2], [0.38, 0]], "out");
      // walnut cabinet ring + cloth grille slats that part as it opens
      var ring = c.layers.addShape(); ring.name = "cabinet ring";
      var g = ring.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group").property("ADBE Vectors Group");
      g.addProperty("ADBE Vector Shape - Ellipse").property("ADBE Vector Ellipse Size").setValue([D + 70, D + 70]);
      var st = g.addProperty("ADBE Vector Graphic - Stroke"); st.property("ADBE Vector Stroke Color").setValue(hex("#3b2414")); st.property("ADBE Vector Stroke Width").setValue(58);
      tr(ring, "p").setValue(FC);
      var bev = fx(ring, "ADBE Bevel Alpha"); setp(bev, "Edge Thickness", 14);
      var slats = solid(c, hex("#2a1a0e"), "grille slats"); tr(slats, "p").setValue(FC);
      var vb = fx(slats, "ADBE Venetian Blinds"); setp(vb, "Direction", 0); setp(vb, "Width", 34);
      K(findProp(vb, "Transition Completion"), [[0, 0], [0.15, 0], [0.5, 100]], "out");
      ellipseMask(slats, W / 2, H / 2, D / 2 + 4, D / 2 + 4, 0);
    } });
  return sh.comp;
}

// ---------------- S03 1955: live TV commercial on a CRT set, then the family watching ----------------
function S03() {
  var d = 4.0, cc = contentComp("S03 content", d, 940, 705);
  archClips(cc, "s03");
  var sh = eraShell("S03 1955", d, cc, { frame: [940, 705], round: 110, year: "1955", yearAt: 0.25, era: "1955",
    deco: function (c, fl) {
      var oc = fx(fl, "ADBE Optics Compensation"); setp(oc, "Field Of View (FOV)", 28); setp(oc, "Reverse Lens Distortion", 1);
      // set turns on: a white line blooms into the picture
      var on = solid(c, WHITE, "TV on line", 940, 705); tr(on, "p").setValue(FC); roundMask(on, 0, 0, 940, 705, 110);
      K(tr(on, "s"), [[0, [100, 1]], [0.12, [100, 2]], [0.28, [100, 100]]], "out");
      K(tr(on, "o"), [[0, 100], [0.2, 90], [0.36, 0]], "lin");
      // walnut cabinet around the glass
      var cab = shapeStrokeRect(c, 1010, 775, hex("#2b1b10"), 70, 130, "cabinet"); tr(cab, "p").setValue(FC);
      setp(fx(cab, "ADBE Bevel Alpha"), "Edge Thickness", 10);
    } });
  return sh.comp;
}

// HeyGen era shot in a 4:3 frame
function heyEra(name, era, d, o) {
  var cc = contentComp(name + " content", d, o.fw || 1000, o.fh || 750);
  gestureClip(cc, { src: HG + o.src, t0: 0, dur: d, "in": o["in"], obj0: o.obj0, obj1: o.obj1, s0: o.s0 || 1.0, s1: o.s1 || 1.06, flip: o.flip });
  return eraShell(name, d, cc, { frame: [cc.width, cc.height], round: o.round || 16, year: o.year, yearAt: o.yearAt || 6 * F, era: era, deco: o.deco });
}

// ---------------- S04 1966: exec raises the layout board ----------------
function S04() { return heyEra("S04 1966", "1966", DUR("S04"), { src: "66-exec-b.mov", "in": 0.0, obj0: [1180, 640], obj1: [1250, 470], s0: 1.12, s1: 1.2, year: "1966" }).comp; }
// ---------------- S05 1978: jar to her cheek (mirrored so it sits frame-right) ----------------
function S05() { return heyEra("S05 1978", "1978", 4.0, { src: "78-glam-a.mov", "in": 0.7, obj0: [300, 820], obj1: [270, 640], s0: 1.05, s1: 1.14, flip: true, year: "1978" }).comp; }
// ---------------- S06 1994: infomercial host thrusts it at the lens; CALL NOW; push through the lens ----------------
function S06() {
  var d = 4.0;
  var sh = heyEra("S06 1994", "1994", d, { src: "94-info-a.mov", "in": 0.0, obj0: [640, 430], obj1: [660, 420], s0: 1.04, s1: 1.1, flip: true, year: "1994",
    deco: function (c, fl) {
      var cn = imp("ui/png/call_now.png"), cf = imp("ui/png/call_now_flash.png");
      if (cn) {
        var a = c.layers.add(cn); tr(a, "p").setValue([W / 2, 1250]); var s = 780 / cn.width * 100; tr(a, "s").setValue([s, s]);
        a.inPoint = 0.55; popIn(a, 0.55, 70);
        if (cf) { var b = c.layers.add(cf); tr(b, "p").setValue([W / 2, 1250]); tr(b, "s").setValue([s, s]); b.inPoint = 0.75;
          tr(b, "o").expression = "Math.floor(time*5)%2 ? 100 : 0";
          tr(a, "o").expression = "time < 0.75 ? value : (Math.floor(time*5)%2 ? 0 : 100)"; }
      }
    } });
  // push through the lens (M6): the whole frame rushes the camera in the last 0.4 s
  var c = sh.comp, push = c.layers.addNull(); push.name = "lens push"; tr(push, "p").setValue(TGT);
  for (var i = 2; i <= c.numLayers; i++) { var L = c.layer(i); if (L != push && !L.adjustmentLayer && !L.parent && L.name.indexOf("VHS") < 0) L.parent = push; }
  K(tr(push, "s"), [[d - 0.42, [100, 100]], [d, [520, 520]]], "in");
  var fl = solid(c, WHITE, "lens flash"); fl.moveToBeginning(); K(tr(fl, "o"), [[d - 0.12, 0], [d - F, 85]], "lin");
  return c;
}

// ---------------- S07 2003: into the CRT desktop; pop-ups explode; cursor closes them, drags the last item off ----------------
function S07() {
  var d = 4.0, DS = DUR("S07"), sw = 1024, shh = 768;   // choreography authored at 4 s, then stretched to DS
  var scr = mkComp("S07 screen", d, sw, shh);
  var dk = imp("ui/png/desktop_xp.png"); if (dk) cover(scr, dk); else solid(scr, hex("#3a6ea5"), "desktop");
  // pop-ups: 12 spawn over 1.5 s at scattered spots, then the cursor closes them in reverse
  var spots = [[300, 210], [690, 170], [520, 380], [240, 470], [780, 430], [420, 230], [640, 560], [330, 610], [860, 260], [180, 300], [560, 120], [720, 640]];
  var pops = [], tSpawn = 0.55, tClose = 2.05, step = 0.11;
  for (var i = 0; i < 12; i++) {
    var n = (i < 9 ? "0" : "") + (i + 1), it = imp("ui/png/popup_" + n + ".png"), L;
    if (it) { L = scr.layers.add(it); var s = Math.min(100, 470 / it.width * 100); tr(L, "s").setValue([s, s]); }
    else { L = shapeRect(scr, 380, 220, hex("#d4d0c8"), 4, "popup " + n); }
    tr(L, "p").setValue(spots[i]);
    var t0 = tSpawn + i * 0.12; L.inPoint = t0; L.outPoint = tClose + (11 - i) * step;
    K(tr(L, "o"), [[t0, 0], [t0 + F, 100]], "hold");
    pops.push(L);
  }
  // the product pop-up lands last, centre, and stays until the drag
  var pp = imp("ui/png/popup_product.png"), P;
  if (pp) { P = scr.layers.add(pp); var ps = Math.min(100, 520 / pp.width * 100); tr(P, "s").setValue([ps, ps]); } else P = shapeRect(scr, 420, 300, hex("#d4d0c8"), 4, "popup product");
  tr(P, "p").setValue([512, 384]); P.inPoint = 1.9; P.outPoint = d;
  var prod = productShape(scr, "bottle"); tr(prod, "p").setValue([512, 343]); prod.inPoint = 1.9;
  P.moveAfter(prod);
  // cursor: darts to each close box, then grabs the product and drags it off frame-right
  var cu = imp("ui/png/cursor_arrow.png"), C = cu ? scr.layers.add(cu) : shapeRect(scr, 18, 26, WHITE, 0, "cursor");
  C.moveToBeginning();
  var ck = [[0, [900, 700]], [tClose - 0.1, [700, 600]]];
  for (var j = 11; j >= 0; j--) { var tt = tClose + (11 - j) * step; ck.push([tt - 0.03, [spots[j][0] + 150, spots[j][1] - 80]]); }
  ck.push([3.32, [530, 360]]); ck.push([3.95, [1220, 320]]);
  K(tr(C, "p"), ck, "ease");
  K(tr(prod, "p"), [[3.38, [512, 343]], [3.95, [1200, 303]]], "in");
  // CRT bezel around the screen; the camera starts inside the glass (pushed through from 1994) and pulls out
  var c = mkComp("S07 2003", DS); solid(c, BLACK, "surround");
  var bz = imp("ui/png/crt_bezel.png");
  var rig = c.layers.addNull(); rig.name = "monitor rig"; tr(rig, "p").setValue(FC);
  // bezel 2000x1720 with its screen hole at (200,148) 1600x1200 -> shown at 1060 wide
  var bk = 1060 / 2000, sl = c.layers.add(scr); sl.stretch = DS / d * 100; sl.outPoint = DS; sl.parent = rig; tr(sl, "p").setValue([0, (148 + 600 - 860) * bk]);
  var ss = 1600 * bk / sw * 100; tr(sl, "s").setValue([ss, ss]); roundMask(sl, 0, 0, sw, shh, 22);
  var gs = imp("ui/png/crt_glass.png");
  if (gs) { var gl = c.layers.add(gs); gl.parent = rig; tr(gl, "p").setValue([0, 0]); var gk = 1060 / gs.width * 100; tr(gl, "s").setValue([gk, gk]); }
  if (bz) { var bl = c.layers.add(bz); bl.parent = rig; tr(bl, "p").setValue([0, 0]); tr(bl, "s").setValue([bk * 100, bk * 100]); }
  K(tr(rig, "s"), [[0, [330, 330]], [0.5, [100, 100]]], "out");
  var y = text(c, "2003", { font: FONT("year"), size: 270, pos: [W / 2, YEAR_Y - 40], track: 10, shOp: 60, shDist: 8, shSoft: 30, name: "YEAR 2003" }); stamp(y, 0.42);
  brandBug(c); cameraEra(c, "2003");
  return c;
}
// generic unbranded product drawn in AE (no labels): "bottle" | "jar"
function productShape(c, kind) {
  var s = c.layers.addShape(); s.name = "product " + kind;
  var root = s.property("ADBE Root Vectors Group");
  function part(sz, pos, col, round) {
    var g = root.addProperty("ADBE Vector Group"), v = g.property("ADBE Vectors Group");
    var r = v.addProperty("ADBE Vector Shape - Rect"); r.property("ADBE Vector Rect Size").setValue(sz); r.property("ADBE Vector Rect Position").setValue(pos);
    if (round) r.property("ADBE Vector Rect Roundness").setValue(round);
    v.addProperty("ADBE Vector Graphic - Fill").property("ADBE Vector Fill Color").setValue(col);
  }
  part([92, 170], [0, 20], hex("#f4f4f0"), 26); part([46, 40], [0, -82], hex("#d9d9d4"), 8); part([18, 120], [-26, 20], hex("#ffffff"), 9);
  setp(fx(s, "ADBE Bevel Alpha"), "Edge Thickness", 6);
  shadow(s, 40, 6, 14);
  return s;
}

// ---------------- S08 2007: tiny web player, webcam crunch ----------------
function S08() {
  var d = DUR("S08");
  var vid = mkComp("S08 320x240", d, 320, 240);
  gestureClip(vid, { src: HG + "07-webcam-b.mov", t0: 0, dur: d, "in": 0.25, obj0: [1500, 700], obj1: [1420, 380], s0: 1.05, s1: 1.08 });
  var crunch = adj(vid, "webcam crunch"); setp(fx(crunch, "ADBE Posterize"), "Level", 22);
  setp(fx(crunch, "ADBE Brightness & Contrast 2"), "Contrast", 22); setp(fx(crunch, "ADBE Noise"), "Amount of Noise", 5);
  var pl = mkComp("S08 player", d, 360, 300); solid(pl, hex("#e9e9e9"), "page");
  var pv = pl.layers.add(vid); tr(pv, "p").setValue([180, 136]); pv.quality = LayerQuality.DRAFT;
  var pi = imp("ui/png/player_2007.png"); if (pi) { var pli = pl.layers.add(pi); tr(pli, "s").setValue([100 * 360 / pi.width, 100 * 360 / pi.width]); tr(pli, "p").setValue([180, 150]); }
  var c = mkComp("S08 2007", d); solid(c, BLACK, "surround");
  var L = c.layers.add(pl); tr(L, "p").setValue(FC); L.quality = LayerQuality.DRAFT;   // nearest-neighbour upscale = real low-res
  K(tr(L, "s"), [[0, [250, 250]], [d, [262, 262]]], "lin");
  var y = text(c, "2007", { font: FONT("year"), size: 270, pos: [W / 2, YEAR_Y - 30], track: 10, shOp: 60, shDist: 8, shSoft: 30, name: "YEAR 2007" }); stamp(y, 6 * F);
  brandBug(c);
  return c;
}

// ---------------- S09 2012: square flat lay, vintage filter, shutter flash ----------------
function S09() {
  var d = 2.0, cc = contentComp("S09 content", d, 900, 900);
  gestureClip(cc, { src: HG + "12-flatlay-b.mov", t0: 0, dur: d, "in": 2.6, obj0: [1000, 620], obj1: [990, 560], s0: 1.0, s1: 1.06 });
  var sh = eraShell("S09 2012", d, cc, { frame: [900, 900], round: 6, year: "2012", yearAt: 4 * F, era: "2012", yearY: 425, yearSize: 230,
    deco: function (c, fl) {
      var fr = shapeStrokeRect(c, 930, 930, hex("#f6f2ea"), 30, 8, "photo border"); tr(fr, "p").setValue(FC);
      var vg = solid(c, BLACK, "filter vignette"); ellipseMask(vg, FC[0], FC[1], 470, 470, 230, true); tr(vg, "o").setValue(55); rectMask(vg, 90, 510, 900, 900, 0).maskMode = MaskMode.INTERSECT;
      var fl2 = solid(c, WHITE, "shutter flash"); K(tr(fl2, "o"), [[0, 90], [5 * F, 0]], "out");
    } });
  return sh.comp;
}

// ---------------- S10 2016: glossy ring-light read in 16:9; the frame turns like a phone going vertical ----------------
function S10() {
  var d = DUR("S10"), cc = contentComp("S10 content", d, 1040, 585);
  gestureClip(cc, { src: HG + "16-ring-a.mov", t0: 0, dur: d, "in": 0.0, stretch: 170, obj0: [1300, 600], obj1: [1270, 420], s0: 1.0, s1: 1.04 });
  var sh = eraShell("S10 2016", d, cc, { frame: [1040, 585], round: 18, year: "2016", yearAt: 6 * F, era: "2016" });
  var c = sh.comp, fl = sh.frame;
  // v14: seamless zoom. A full-canvas copy of the same clip, matted to the frame and aligned pixel-for-pixel with it, grows to full screen
  // and lands exactly on the S11 feed post's framing (same source time: 170% slow-mo -> S11 continues at src 3.03).
  var it = imp(HG + "16-ring-a.mov");
  if (it) {
    var fw = 1040, fh = 585, ccd = { width: fw, height: fh }, cover = Math.max(fw / it.width, fh / it.height) * 100;
    var tc = [TGT[0] - (FC[0] - fw / 2), TGT[1] - (FC[1] - fh / 2)], s0 = cover * 1.0, s1 = cover * 1.04;
    var p0 = placeAt(ccd, null, it, [1300, 600], tc, s0, false), p1 = placeAt(ccd, null, it, [1270, 420], tc, s1, false);
    var off = [FC[0] - fw / 2, FC[1] - fh / 2], TZ = d - 0.7, u = TZ / d;
    var sZ = s0 + (s1 - s0) * u, pZ = [p0[0] + (p1[0] - p0[0]) * u + off[0], p0[1] + (p1[1] - p0[1]) * u + off[1]];
    var sF = Math.max(W / it.width, H / it.height) * 100 * 1.02, mxF = (it.width * sF / 100 - W) / 2;
    var pxF = Math.max(W / 2 - mxF, Math.min(W / 2 + mxF, W / 2 - (1100 - it.width / 2) * sF / 100)), pF = [pxF, H / 2];
    var L = c.layers.add(it); L.name = "zoom copy"; L.startTime = 0; L.stretch = 170; L.inPoint = TZ; L.outPoint = d; L.audioEnabled = false;
    L.moveBefore(fl);
    K(tr(L, "s"), [[TZ, [sZ, sZ]], [d, [sF, sF]]], "ease"); K(tr(L, "p"), [[TZ, pZ], [d, pF]], "ease");
    var M = shapeRect(c, fw, fh, WHITE, 18, "zoom matte"); tr(M, "p").setValue([0, 0]);
    var rc = M.property("ADBE Root Vectors Group").property(1).property("ADBE Vectors Group").property(1);
    K(rc.property("ADBE Vector Rect Size"), [[TZ, [fw, fh]], [d, [W + 60, H + 60]]], "ease");
    K(rc.property("ADBE Vector Rect Position"), [[TZ, FC], [d, [W / 2, H / 2]]], "ease");
    K(rc.property("ADBE Vector Rect Roundness"), [[TZ, 18], [d, 0]], "ease");
    M.inPoint = TZ; M.moveBefore(L); matte(L, M, false);
    var gl = c.layer("gloss"); if (gl) K(tr(gl, "o"), [[TZ, 100], [d, 0]], "ease");          // the 2016 grade falls away so the cut matches the feed
  }
  var yl = c.layer("YEAR 2016"); if (yl) fadeOut(yl, d - 0.9, 8 * F);
  var bug = c.layer("SideShift bug"); if (bug) fadeOut(bug, d - 0.9, 8 * F);
  return c;
}
