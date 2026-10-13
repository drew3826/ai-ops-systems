// "The Pitch Changed Hands": era frames, era cameras, gesture placement. Included by build.jsx after lib.jsx.
var FC = [540, 960];            // frame centre on the 9:16 canvas
var TGT = [652, 1046];          // gesture match point: centre-right third, chest height (canvas px)
var YEAR_Y = 478;

function _rnd(i) { var x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
function FONT(k) { return CFG.fonts[k]; }
function AT(id) { var g = CFG.cuts.hero.segs; for (var i = 0; i < g.length; i++) if (g[i].shot == id) return g[i].at; return 0; }
function DUR(id) { var g = CFG.cuts.hero.segs; for (var i = 0; i < g.length; i++) if (g[i].shot == id) return g[i].dur; return 4; }
// SideShift lockup under the era frames (inside the era comp, so the era camera ages it too)
function brandBug(c) {
  var it = imp("ui/png/end_logo_white.png"); if (!it) return null;
  var l = c.layers.add(it); var s = 230 / it.width * 100; tr(l, "s").setValue([s, s]); tr(l, "p").setValue([W / 2, 1400]); tr(l, "o").setValue(88);
  l.name = "SideShift bug"; return l;
}

// rounded-rect mask (bezier corners) on a layer, in layer space
function roundMask(l, x, y, w, h, r, feather, inverted) {
  var m = l.property("ADBE Mask Parade").addProperty("ADBE Mask Atom");
  var k = 0.5523 * r, sh = new Shape();
  sh.vertices = [[x + r, y], [x + w - r, y], [x + w, y + r], [x + w, y + h - r], [x + w - r, y + h], [x + r, y + h], [x, y + h - r], [x, y + r]];
  sh.inTangents = [[-k, 0], [0, 0], [0, -k], [0, 0], [k, 0], [0, 0], [0, k], [0, 0]];
  sh.outTangents = [[0, 0], [k, 0], [0, 0], [0, k], [0, 0], [-k, 0], [0, 0], [0, -k]];
  sh.closed = true;
  m.property("ADBE Mask Shape").setValue(sh);
  if (feather) m.property("ADBE Mask Feather").setValue([feather, feather]);
  if (inverted) m.inverted = true;
  return m;
}

// ---------- gesture placement ----------
// put a footage layer in a content comp so source point `obj` lands on content point `tc`, at scale s (% of source),
// clamped so the source always covers the comp. flip mirrors the clip (unbranded footage only).
function placeAt(cc, l, item, obj, tc, s, flip) {
  var w = item.width, h = item.height, sc = s / 100;
  var ox = flip ? (w - obj[0]) : obj[0];
  var px = tc[0] - (ox - w / 2) * sc, py = tc[1] - (obj[1] - h / 2) * sc;
  var mx = (w * sc - cc.width) / 2, my = (h * sc - cc.height) / 2;
  px = Math.max(cc.width / 2 - mx, Math.min(cc.width / 2 + mx, px));
  py = Math.max(cc.height / 2 - my, Math.min(cc.height / 2 + my, py));
  return [px, py];
}
// clip into a content comp. o: {src, t0, dur, in, obj0, obj1 (source px at start/end), s0, s1 (% over cover), flip, look}
function gestureClip(cc, o) {
  var it = imp(o.src), l;
  if (!it) { l = solid(cc, [0.3, 0.3, 0.3], "MISSING " + o.src); timing(l, o.t0, o.dur, 0); return l; }
  l = cc.layers.add(it); timing(l, o.t0, o.dur, o["in"] || 0);
  if (o.stretch) { l.stretch = o.stretch; l.inPoint = o.t0; l.outPoint = o.t0 + o.dur; }       // slow motion (percent)
  var cover = Math.max(cc.width / it.width, cc.height / it.height) * 100;
  var s0 = cover * (o.s0 || 1.0), s1 = cover * (o.s1 || o.s0 * 1.05 || 1.05);
  var tc = [TGT[0] - (FC[0] - cc.width / 2), TGT[1] - (FC[1] - cc.height / 2)];
  var c0 = [it.width / 2, it.height / 2];
  var p0 = placeAt(cc, l, it, o.obj0 || c0, tc, s0, o.flip), p1 = placeAt(cc, l, it, o.obj1 || o.obj0 || c0, tc, s1, o.flip);
  var fx_ = o.flip ? -1 : 1;
  K(tr(l, "s"), [[o.t0, [s0 * fx_, s0]], [o.t0 + o.dur, [s1 * fx_, s1]]], "lin");
  K(tr(l, "p"), [[o.t0, p0], [o.t0 + o.dur, p1]], "lin");
  if (o.look) o.look(l);
  return l;
}

// ---------- era shell: black surround, framed content, year card, era camera over everything ----------
// o: {frame: [w,h], round, shape:"rect"|"circle", year, yearAt, era, deco(c, frameLayer)}
function eraShell(name, dur, content, o) {
  var c = mkComp(name, dur);
  solid(c, BLACK, "surround");
  var fl = c.layers.add(content); fl.name = "frame";
  tr(fl, "p").setValue(FC);
  if (o.shape == "circle") ellipseMask(fl, content.width / 2, content.height / 2, content.width / 2, content.height / 2, 2);
  else roundMask(fl, 0, 0, content.width, content.height, o.round || 0, 1.5);
  if (o.deco) o.deco(c, fl);
  if (o.year) {
    var y = text(c, o.year, { font: FONT("year"), size: o.yearSize || 270, pos: [W / 2, o.yearY || YEAR_Y], track: 10, shOp: 60, shDist: 8, shSoft: 30, name: "YEAR " + o.year });
    stamp(y, o.yearAt || 6 * F);
  }
  brandBug(c);
  if (o.era) cameraEra(c, o.era);
  return { comp: c, frame: fl };
}

// ---------- era cameras (whole frame: footage, frame and type) ----------
function cam(c, name) { var a = adj(c, name); a.moveToBeginning(); return a; }
function cameraEra(c, era) {
  if (era == "1898" || era == "1932") {
    var fps = era == "1898" ? 16 : 18, weave = era == "1898" ? 5 : 3.5;
    var tone = cam(c, "film tone " + era), t = fx(tone, "ADBE Tint");
    if (era == "1898") { setp(t, "Map Black To", hex("#1c1209")); setp(t, "Map White To", hex("#f3dfb8")); setp(t, "Amount to Tint", 92); }
    else { setp(t, "Map Black To", hex("#0c0d0f")); setp(t, "Map White To", hex("#eef0ee")); setp(t, "Amount to Tint", 100); }
    var bct = fx(tone, "ADBE Brightness & Contrast 2"); setp(bct, "Contrast", era == "1932" ? 8 : 18); if (era == "1932") setp(bct, "Brightness", -14);
    var soft = cam(c, "lens softness + halation");
    var gb = fx(soft, "ADBE Gaussian Blur 2"); setp(gb, "Blurriness", 1.6); setp(gb, "Repeat Edge Pixels", 1);
    var hal = fx(soft, "ADBE Glo2"); setp(hal, "Glow Threshold", 86); setp(hal, "Glow Radius", 30); setp(hal, "Glow Intensity", era == "1932" ? 0.22 : 0.3);
    var fl = cam(c, "flicker + grain");
    var ex = fx(fl, "ADBE Exposure2"), ep = findProp(ex, "Exposure");
    if (ep) ep.expression = "seedRandom(7,false); posterizeTime(" + fps + "); random(-0.2,0.08)";
    var nz = fx(fl, "ADBE Noise"); setp(nz, "Amount of Noise", era == "1898" ? 16 : 12); setp(nz, "Noise Type", 0);
    filmDirtOver(c, era == "1898" ? 1.25 : 0.8);
    var gate = cam(c, "gate weave + cadence"), g = fx(gate, "ADBE Geometry2");
    setp(g, "Uniform Scale", 1); setp(g, "Scale Height", 104); setp(g, "Scale Width", 104);
    var gp = findProp(g, "Position");
    if (gp) gp.expression = "seedRandom(11,false); posterizeTime(" + fps + "); j = (random() < 0.04) ? random(-16,16) : 0; " +
      "[value[0] + random(-" + weave + "," + weave + ")*0.6, value[1] + random(-" + weave + "," + weave + ") + j]";
    setp(fx(gate, "ADBE Posterize Time"), "Frame Rate", fps);
  } else if (era == "1955") {          // live TV through a CRT: B&W, scan lines, glow, slight roll
    var tv = cam(c, "B&W TV");
    sat(tv, -100);
    // v7 (Drew: "over saturated, light blown out"): highlights pulled down, gentler contrast, faint glow only
    var lv5 = fx(tv, "ADBE Easy Levels2"); setp(lv5, "Input White", 255 / 255); setp(lv5, "Output White", 226 / 255); setp(lv5, "Output Black", 12 / 255); setp(lv5, "Gamma", 0.96);
    setp(fx(tv, "ADBE Brightness & Contrast 2"), "Contrast", 2);
    var gl = fx(tv, "ADBE Glo2"); setp(gl, "Glow Threshold", 88); setp(gl, "Glow Radius", 14); setp(gl, "Glow Intensity", 0.15);
    var nz2 = fx(tv, "ADBE Noise"); setp(nz2, "Amount of Noise", 7);
    var sl = solid(c, BLACK, "scan lines"); sl.moveToBeginning(); var vb = fx(sl, "ADBE Venetian Blinds");
    setp(vb, "Transition Completion", 42); setp(vb, "Direction", 90); setp(vb, "Width", 5); tr(sl, "o").setValue(22);
    var fk = cam(c, "TV flicker"), e2 = findProp(fx(fk, "ADBE Exposure2"), "Exposure");
    if (e2) e2.expression = "seedRandom(3,false); posterizeTime(30); random(-0.06,0.04)";
  } else if (era == "1966") {          // faded Kodachrome
    var k = cam(c, "kodachrome");
    sat(k, -10);
    var lv = fx(k, "ADBE Easy Levels2"); setp(lv, "Output Black", 18 / 255); setp(lv, "Output White", 242 / 255);
    var pf = fx(k, "ADBE Photo Filter"); setp(pf, "Density", 30);
    var nz3 = fx(k, "ADBE Noise"); setp(nz3, "Amount of Noise", 6); setp(nz3, "Noise Type", 0);
    var gb3 = fx(k, "ADBE Gaussian Blur 2"); setp(gb3, "Blurriness", 0.8); setp(gb3, "Repeat Edge Pixels", 1);
    var gk = cam(c, "35mm weave"), g3 = fx(gk, "ADBE Geometry2"); setp(g3, "Uniform Scale", 1); setp(g3, "Scale Height", 102); setp(g3, "Scale Width", 102);
    var g3p = findProp(g3, "Position"); if (g3p) g3p.expression = "seedRandom(5,false); posterizeTime(24); [value[0]+random(-1.2,1.2), value[1]+random(-1.6,1.6)]";
  } else if (era == "1978") {          // soft-focus diffusion, warm bloom
    var d = cam(c, "diffusion + bloom");
    var gl2 = fx(d, "ADBE Glo2"); setp(gl2, "Glow Threshold", 70); setp(gl2, "Glow Radius", 60); setp(gl2, "Glow Intensity", 0.45);
    var pf2 = fx(d, "ADBE Photo Filter"); setp(pf2, "Density", 24);
    var lv2 = fx(d, "ADBE Easy Levels2"); setp(lv2, "Output Black", 22 / 255);
    var nz4 = fx(d, "ADBE Noise"); setp(nz4, "Amount of Noise", 5); setp(nz4, "Noise Type", 0);
    var vg = solid(c, BLACK, "soft vignette"); vg.moveToBeginning(); ellipseMask(vg, W / 2, FC[1], 560, 470, 260, true); tr(vg, "o").setValue(60);
  } else if (era == "1994") {          // VHS: chroma bleed, wobble, tracking, timestamp
    var vh = cam(c, "VHS");
    sat(vh, 22);
    var gbh = fx(vh, "ADBE Gaussian Blur 2"); setp(gbh, "Blurriness", 3); setp(gbh, "Blur Dimensions", 2);
    var nzv = fx(vh, "ADBE Noise"); setp(nzv, "Amount of Noise", 6);
    var ww = fx(vh, "ADBE Wave Warp"); setp(ww, "Wave Height", 2); setp(ww, "Wave Width", 300); setp(ww, "Direction", 0); setp(ww, "Wave Speed", 1.2);
    var cb = cam(c, "chroma bleed"); var sh = fx(cb, "ADBE Channel Blur"); setp(sh, "Red Blurriness", 6); setp(sh, "Blue Blurriness", 10); setp(sh, "Blur Dimensions", 2);
    var sl2 = solid(c, BLACK, "scan lines"); sl2.moveToBeginning(); var vb2 = fx(sl2, "ADBE Venetian Blinds");
    setp(vb2, "Transition Completion", 50); setp(vb2, "Direction", 90); setp(vb2, "Width", 4); tr(sl2, "o").setValue(16);
    var band = solid(c, WHITE, "tracking noise", W, 70); band.moveToBeginning(); band.blendingMode = BlendingMode.SCREEN; tr(band, "o").setValue(18);
    var bf = fx(band, "ADBE Fractal Noise"); setp(bf, "Contrast", 320); setp(bf, "Uniform Scaling", 0); setp(bf, "Scale Width", 700); setp(bf, "Scale Height", 5);
    var ev = findProp(bf, "Evolution"); if (ev) ev.expression = "time*900";
    tr(band, "p").expression = "[540, 1300 + (time*420) % 120]";
    var rec = text(c, "PLAY ▶", { font: "VT323-Regular", size: 64, just: "l", pos: [120, 660], shOp: 70, shDist: 3, shSoft: 2, name: "VHS PLAY" }); rec.moveToBeginning();
    var dt = text(c, "JUL 12 1994  AM 2:17", { font: "VT323-Regular", size: 56, just: "r", pos: [960, 1290], shOp: 70, shDist: 3, shSoft: 2, name: "VHS date" }); dt.moveToBeginning();
  } else if (era == "2003") {          // low-res CRT desktop
    var cr = cam(c, "CRT");
    var gb4 = fx(cr, "ADBE Gaussian Blur 2"); setp(gb4, "Blurriness", 0.7);
    var sl3 = solid(c, BLACK, "scan lines"); sl3.moveToBeginning(); var vb3 = fx(sl3, "ADBE Venetian Blinds");
    setp(vb3, "Transition Completion", 40); setp(vb3, "Direction", 90); setp(vb3, "Width", 3); tr(sl3, "o").setValue(10);
  } else if (era == "2012") {          // heavy vintage photo filter
    var vf = cam(c, "vintage filter"); roundMask(vf, 75, 495, 930, 930, 8);   // filter the photo only, keep the black surround
    var lv3 = fx(vf, "ADBE Easy Levels2"); setp(lv3, "Output Black", 46 / 255); setp(lv3, "Output White", 238 / 255);
    var t3 = fx(vf, "ADBE Tint"); setp(t3, "Map Black To", hex("#2a3a44")); setp(t3, "Map White To", hex("#fff1d6")); setp(t3, "Amount to Tint", 28);
    sat(vf, -18);
  } else if (era == "2016") {          // glossy, saturated
    var gs = cam(c, "gloss");
    sat(gs, 22); setp(fx(gs, "ADBE Brightness & Contrast 2"), "Contrast", 8);
    var gl3 = fx(gs, "ADBE Glo2"); setp(gl3, "Glow Threshold", 90); setp(gl3, "Glow Radius", 24); setp(gl3, "Glow Intensity", 0.18);
    setp(fx(gs, "ADBE Sharpen"), "Sharpen Amount", 12);
  }
}
