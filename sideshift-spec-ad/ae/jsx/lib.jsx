// SideShift "The Pitch Changed Hands" — After Effects helper library (ExtendScript). Included by build.jsx.
// ROOT is set by ae/run.sh (via _only.jsx) to this folder's absolute path.
var ROOT = (typeof PROJECT_ROOT != "undefined") ? PROJECT_ROOT : "/path/to/sideshift-spec-ad";
var W = 1080, H = 1920, FPS = 30, F = 1 / 30;
var LOG = new File(ROOT + "/ae/ae_log.txt");
function log(s) { LOG.open("a"); LOG.write(s + "\n"); LOG.close(); }

// ---------- colours ----------
function hex(h) { h = h.replace("#", ""); return [parseInt(h.substr(0, 2), 16) / 255, parseInt(h.substr(2, 2), 16) / 255, parseInt(h.substr(4, 2), 16) / 255]; }
function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
var WHITE = [1, 1, 1], BLACK = [0, 0, 0], PAPER = hex("#EFE6D4"), RED = hex("#D83830"), RED2 = hex("#C02117"), INK = hex("#212121");

// ---------- props / effects ----------
function findProp(group, name, _static) {   // prefers a keyframable match (some effects carry hidden static twins)
  var fallback = null;
  for (var i = 1; i <= group.numProperties; i++) {
    var p = group.property(i);
    if (p.name == name || p.matchName == name) {
      if (p.propertyType != PropertyType.PROPERTY || p.canVaryOverTime) return p;
      if (!fallback) fallback = p;
    }
    if (p.numProperties) { var r = findProp(p, name); if (r && (r.propertyType != PropertyType.PROPERTY || r.canVaryOverTime)) return r; if (r && !fallback) fallback = r; }
  }
  return fallback;
}
function setp(fx, name, v) {
  var p = findProp(fx, name);
  if (!p) { log("missing prop: " + fx.name + " / " + name); return null; }
  try { p.setValue(v); } catch (e) { log("setp fail " + name + ": " + e); }
  return p;
}
function fx(layer, matchName) { return layer.property("ADBE Effect Parade").addProperty(matchName); }
function tr(layer, name) {
  var m = { a: "ADBE Anchor Point", p: "ADBE Position", s: "ADBE Scale", r: "ADBE Rotate Z", o: "ADBE Opacity" };
  return layer.property("ADBE Transform Group").property(m[name] || name);
}

function sat(l, v) { var e = fx(l, "ADBE Color Balance (HLS)"); setp(e, "Saturation", v); return e; }

// ---------- keyframes ----------
// K(prop, [[t, v], ...], ease)  ease: "ease" | "out" | "in" | "lin" | "hold" | "snap"
function K(prop, arr, ease) {
  if (!prop) { log("K: null prop"); return null; }
  if (!prop.canVaryOverTime) { log("K: static prop " + prop.name + " (" + prop.matchName + ") in " + (prop.parentProperty ? prop.parentProperty.name : "?")); prop.setValue(arr[arr.length - 1][1]); return prop; }
  for (var i = 0; i < arr.length; i++) prop.setValueAtTime(arr[i][0], arr[i][1]);
  ease = ease || "ease";
  var t = prop.propertyValueType;
  // NB: ExtendScript evaluates a ? b : c ? d : e as (a ? b : c) ? d : e, so nested ternaries are parenthesised
  var n = (t == PropertyValueType.TwoD) ? 2 : ((t == PropertyValueType.ThreeD) ? 3 : 1);
  for (var k = 1; k <= prop.numKeys; k++) {
    if (ease == "hold") { prop.setInterpolationTypeAtKey(k, KeyframeInterpolationType.HOLD, KeyframeInterpolationType.HOLD); continue; }
    if (ease == "lin") { prop.setInterpolationTypeAtKey(k, KeyframeInterpolationType.LINEAR, KeyframeInterpolationType.LINEAR); continue; }
    var ii = 33, oo = 33;
    if (ease == "out") { ii = 92; oo = 8; }        // fast start, long settle (expo-out feel)
    if (ease == "in") { ii = 8; oo = 80; }
    if (ease == "snap") { ii = 98; oo = 2; }
    var ei = [], eo = [];
    for (var d = 0; d < n; d++) { ei.push(new KeyframeEase(0, ii)); eo.push(new KeyframeEase(0, oo)); }
    try { prop.setTemporalEaseAtKey(k, ei, eo); } catch (e) { log("ease fail " + prop.name + ": " + e); }
  }
  return prop;
}

// ---------- items ----------
var FOLD = {};
function folder(name) { if (!FOLD[name]) FOLD[name] = app.project.items.addFolder(name); return FOLD[name]; }
var _imp = {};
function imp(rel) {
  if (_imp[rel]) return _imp[rel];
  var f = new File(rel.charAt(0) == "/" ? rel : ROOT + "/" + rel);
  if (!f.exists) { log("MISSING " + rel); return null; }
  var it = app.project.importFile(new ImportOptions(f));
  it.parentFolder = folder("src");
  _imp[rel] = it; return it;
}
function mkComp(name, dur, w, h) {
  var c = app.project.items.addComp(name, w || W, h || H, 1, dur, FPS);
  c.bgColor = [0, 0, 0]; c.parentFolder = folder("comps"); c.motionBlur = true;
  c.shutterAngle = 180;
  return c;
}
function solid(c, col, name, w, h) { return c.layers.addSolid(col, name || "solid", w || c.width, h || c.height, 1, c.duration); }
function adj(c, name) { var l = solid(c, WHITE, name || "adj"); l.adjustmentLayer = true; return l; }
function timing(l, t0, dur, srcIn) {           // place layer: comp time t0..t0+dur, media starting at srcIn
  l.startTime = t0 - (srcIn || 0);
  l.inPoint = t0; l.outPoint = t0 + dur;
  return l;
}
// footage/comp layer scaled to cover a w x h box centred in the comp
function cover(c, item, w, h, extra) {
  var l = c.layers.add(item);
  var s = Math.max((w || c.width) / item.width, (h || c.height) / item.height) * 100 * (extra || 1);
  tr(l, "s").setValue([s, s]);
  return l;
}

// ---------- text ----------
// o: {font, size, color, just: "c"|"l"|"r", track, lead, pos:[x,y], shadow:true}
function text(c, str, o) {
  o = o || {};
  var l = c.layers.addText(str);
  var sp = l.property("ADBE Text Properties").property("ADBE Text Document");
  var td = sp.value;
  td.resetCharStyle(); td.resetParagraphStyle();
  td.font = o.font || "BarlowCondensed-Black";
  td.fontSize = o.size || 100;
  td.applyFill = true; td.fillColor = o.color || WHITE;
  td.applyStroke = false;
  td.tracking = o.track || 0;
  if (o.lead) { td.autoLeading = false; td.leading = o.lead; }
  td.justification = (o.just == "l") ? ParagraphJustification.LEFT_JUSTIFY : ((o.just == "r") ? ParagraphJustification.RIGHT_JUSTIFY : ParagraphJustification.CENTER_JUSTIFY);
  sp.setValue(td);
  centerAnchor(l);
  tr(l, "p").setValue(o.pos || [W / 2, H / 2]);
  if (o.shadow !== false) shadow(l, o.shOp || 55, o.shDist || 6, o.shSoft || 24);
  l.name = o.name || ("T " + str.replace(/\r/g, " ").substr(0, 24));
  return l;
}
function centerAnchor(l) {
  var r = l.sourceRectAtTime(0, false);
  tr(l, "a").setValue([r.left + r.width / 2, r.top + r.height / 2]);
}
function shadow(l, op, dist, soft, dir) {
  var d = fx(l, "ADBE Drop Shadow");
  var po = findProp(d, "Opacity"); po.setValue(po.hasMax && po.maxValue > 100 ? Math.min(255, op * 2.55) : op);
  setp(d, "Direction", dir || 160); setp(d, "Distance", dist); setp(d, "Softness", soft);
  return d;
}

// ---------- shapes ----------
function shapeRect(c, w, h, col, round, name) {
  var s = c.layers.addShape(); s.name = name || "rect";
  var g = s.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
  var v = g.property("ADBE Vectors Group");
  var r = v.addProperty("ADBE Vector Shape - Rect");
  r.property("ADBE Vector Rect Size").setValue([w, h]);
  if (round) r.property("ADBE Vector Rect Roundness").setValue(round);
  if (col) { var f = v.addProperty("ADBE Vector Graphic - Fill"); f.property("ADBE Vector Fill Color").setValue(col); }
  return s;
}
function shapeEllipse(c, d, col, name) {
  var s = c.layers.addShape(); s.name = name || "circle";
  var g = s.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
  var v = g.property("ADBE Vectors Group");
  var e = v.addProperty("ADBE Vector Shape - Ellipse");
  e.property("ADBE Vector Ellipse Size").setValue([d, d]);
  var f = v.addProperty("ADBE Vector Graphic - Fill"); f.property("ADBE Vector Fill Color").setValue(col);
  return s;
}
function shapeStrokeRect(c, w, h, col, width, round, name) {
  var s = c.layers.addShape(); s.name = name || "outline";
  var g = s.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
  var v = g.property("ADBE Vectors Group");
  var r = v.addProperty("ADBE Vector Shape - Rect");
  r.property("ADBE Vector Rect Size").setValue([w, h]);
  if (round) r.property("ADBE Vector Rect Roundness").setValue(round);
  var st = v.addProperty("ADBE Vector Graphic - Stroke");
  st.property("ADBE Vector Stroke Color").setValue(col); st.property("ADBE Vector Stroke Width").setValue(width);
  return s;
}
// open polyline path with stroke + trim paths; returns {layer, trimEnd}
function shapePath(c, pts, col, width, name) {
  var s = c.layers.addShape(); s.name = name || "path";
  var g = s.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
  var v = g.property("ADBE Vectors Group");
  var p = v.addProperty("ADBE Vector Shape - Group");
  var sh = new Shape(); sh.vertices = pts; sh.closed = false;
  p.property("ADBE Vector Shape").setValue(sh);
  var st = v.addProperty("ADBE Vector Graphic - Stroke");
  st.property("ADBE Vector Stroke Color").setValue(col); st.property("ADBE Vector Stroke Width").setValue(width);
  st.property("ADBE Vector Stroke Line Join").setValue(2);
  var tm = v.addProperty("ADBE Vector Filter - Trim");
  return { layer: s, trimEnd: tm.property("ADBE Vector Trim End") };
}
function rectMask(l, x, y, w, h, feather, inverted) {
  var m = l.property("ADBE Mask Parade").addProperty("ADBE Mask Atom");
  var sh = new Shape(); sh.vertices = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]; sh.closed = true;
  m.property("ADBE Mask Shape").setValue(sh);
  if (feather) m.property("ADBE Mask Feather").setValue([feather, feather]);
  if (inverted) m.inverted = true;
  return m;
}
function ellipseMask(l, cx, cy, rx, ry, feather, inverted) {
  var m = l.property("ADBE Mask Parade").addProperty("ADBE Mask Atom");
  var k = 0.5523;
  var sh = new Shape();
  sh.vertices = [[cx, cy - ry], [cx + rx, cy], [cx, cy + ry], [cx - rx, cy]];
  sh.inTangents = [[-rx * k, 0], [0, -ry * k], [rx * k, 0], [0, ry * k]];
  sh.outTangents = [[rx * k, 0], [0, ry * k], [-rx * k, 0], [0, -ry * k]];
  sh.closed = true;
  m.property("ADBE Mask Shape").setValue(sh);
  if (feather) m.property("ADBE Mask Feather").setValue([feather, feather]);
  if (inverted) m.inverted = true;
  return m;
}
function matte(layer, matteLayer, luma) {
  try { layer.setTrackMatte(matteLayer, luma ? TrackMatteType.LUMA : TrackMatteType.ALPHA); }
  catch (e) { matteLayer.moveBefore(layer); layer.trackMatteType = luma ? TrackMatteType.LUMA : TrackMatteType.ALPHA; }
}

// ---------- era looks ----------
function lookSepia(l, grain) {
  var bc = fx(l, "ADBE Brightness & Contrast 2"); setp(bc, "Contrast", 28); setp(bc, "Brightness", -4);
  var t = fx(l, "ADBE Tint"); setp(t, "Map Black To", [0.09, 0.06, 0.03]); setp(t, "Map White To", [1.0, 0.92, 0.76]);
  var n = fx(l, "ADBE Noise"); setp(n, "Amount of Noise", grain || 9); setp(n, "Noise Type", 0);
  var ex = fx(l, "ADBE Exposure2"); var ep = findProp(ex, "Exposure"); if (ep) ep.expression = "seedRandom(index,false); posterizeTime(15); random(-0.12,0.06)";
  return t;
}
function lookVHS(l) {
  sat(l, 18);
  var bc = fx(l, "ADBE Brightness & Contrast 2"); setp(bc, "Contrast", -8); setp(bc, "Brightness", 6);
  var pf = fx(l, "ADBE Photo Filter"); setp(pf, "Density", 22);
  var gb = fx(l, "ADBE Gaussian Blur 2"); setp(gb, "Blurriness", 3.5); setp(gb, "Blur Dimensions", 2);
  var ww = fx(l, "ADBE Wave Warp"); setp(ww, "Wave Height", 2); setp(ww, "Wave Width", 260); setp(ww, "Direction", 0); setp(ww, "Wave Speed", 1.4);
  var n = fx(l, "ADBE Noise"); setp(n, "Amount of Noise", 7);
}
function lookCable(l) {
  sat(l, -18);
  var bc = fx(l, "ADBE Brightness & Contrast 2"); setp(bc, "Contrast", 22); setp(bc, "Brightness", -3);
  var pf = fx(l, "ADBE Photo Filter"); setp(pf, "Color", [0.25, 0.55, 0.95]); setp(pf, "Density", 22);
}
function look2020(l) {
  sat(l, -72);
  var bc = fx(l, "ADBE Brightness & Contrast 2"); setp(bc, "Contrast", 6); setp(bc, "Brightness", -6);
  var t = fx(l, "ADBE Tint"); setp(t, "Map Black To", hex("#1a1426")); setp(t, "Map White To", hex("#f1eef6")); setp(t, "Amount to Tint", 18);
}
function lookNow(l) {
  sat(l, 12);
  var bc = fx(l, "ADBE Brightness & Contrast 2"); setp(bc, "Contrast", 24); setp(bc, "Brightness", -2);
  var sh = fx(l, "ADBE Sharpen"); setp(sh, "Sharpen Amount", 18);
}
// duotone halftone background plate
function duotone(l, ink, blur) {
  var gb = fx(l, "ADBE Gaussian Blur 2"); setp(gb, "Blurriness", blur === undefined ? 14 : blur); setp(gb, "Repeat Edge Pixels", 1);
  var bc = fx(l, "ADBE Brightness & Contrast 2"); setp(bc, "Contrast", 35);
  var t = fx(l, "ADBE Tint"); setp(t, "Map Black To", mix(ink, BLACK, 0.62)); setp(t, "Map White To", mix(ink, WHITE, 0.55));
}
// halftone dots + print grain over a background (call after the plate layer)
function printTexture(c, dotsOpacity) {
  var d = c.layers.add(imp("hyperframes/png/halftone_dots.png")); d.name = "halftone";
  d.blendingMode = BlendingMode.MULTIPLY; tr(d, "o").setValue(dotsOpacity || 22);
  var g = c.layers.add(imp("hyperframes/png/print_grain.png")); g.name = "print grain";
  g.blendingMode = BlendingMode.OVERLAY; tr(g, "o").setValue(55);
  tr(g, "p").expression = "seedRandom(1,false); posterizeTime(12); [540+random(-40,40), 960+random(-40,40)]";
  return d;
}
// film dirt: scratches + flicker + vignette inside a box (call on a print comp)
function filmDirt(c, strength) {
  strength = strength || 1;
  var s = solid(c, BLACK, "scratches");
  var fn = fx(s, "ADBE Fractal Noise");
  setp(fn, "Contrast", 420); setp(fn, "Brightness", -118);
  setp(fn, "Uniform Scaling", 0); setp(fn, "Scale Width", 3); setp(fn, "Scale Height", 4000);
  var ev = findProp(fn, "Evolution"); if (ev) ev.expression = "posterizeTime(18); time*2400";
  var off = findProp(fn, "Offset Turbulence"); if (off) off.expression = "seedRandom(3,false); posterizeTime(9); [random(0,thisComp.width), 0]";
  s.blendingMode = BlendingMode.SCREEN; tr(s, "o").setValue(28 * strength);
  var d = solid(c, BLACK, "dust");
  var fd = fx(d, "ADBE Fractal Noise");
  setp(fd, "Contrast", 520); setp(fd, "Brightness", -150); setp(fd, "Scale Height", 18); setp(fd, "Scale Width", 18);
  var ev2 = findProp(fd, "Evolution"); if (ev2) ev2.expression = "posterizeTime(18); time*3000";
  d.blendingMode = BlendingMode.SCREEN; tr(d, "o").setValue(30 * strength);
  var v = solid(c, BLACK, "vignette");
  ellipseMask(v, c.width / 2, c.height / 2, c.width * 0.62, c.height * 0.66, c.width * 0.32, true);
  tr(v, "o").setValue(78);
}

// ---------- animation helpers ----------
// year / phrase "stamp": 110% -> 100% over 4 frames with a print-press settle
function stamp(l, t) {
  var o = tr(l, "o"); K(o, [[t - F, 0], [t, 100]], "hold");
  K(tr(l, "s"), [[t, [112, 112]], [t + 4 * F, [100, 100]]], "out");
}
function popIn(l, t, from) {          // scale + fade in, ease out (relative to the layer's set scale)
  from = from || 88;
  var cur = tr(l, "s").value, fx_ = cur[0] / 100, fy_ = cur[1] / 100;
  K(tr(l, "o"), [[t, 0], [t + 5 * F, 100]], "out");
  K(tr(l, "s"), [[t, [from * fx_, from * fy_]], [t + 9 * F, [cur[0], cur[1]]]], "out");
}
function fadeOut(l, t, d) { var o = tr(l, "o"); K(o, [[t, 100], [t + (d || 4 * F), 0]], "in"); }
function cutOut(l, t) { l.outPoint = t; }
function wiggleWeave(l, amp) { tr(l, "p").expression = "w=wiggle(6," + (amp || 2.2) + "); [w[0], value[1] + (wiggle(9," + (amp || 2.2) * 0.6 + ")[1]-value[1])]"; }

// scratches + dust + vignette on top of a whole comp (camera-level)
function filmDirtOver(c, strength) {
  var s = solid(c, BLACK, "scratches (camera)"); s.moveToBeginning();
  var fn = fx(s, "ADBE Fractal Noise");
  setp(fn, "Contrast", 420); setp(fn, "Brightness", -118); setp(fn, "Uniform Scaling", 0); setp(fn, "Scale Width", 3); setp(fn, "Scale Height", 6000);
  var ev = findProp(fn, "Evolution"); if (ev) ev.expression = "posterizeTime(16); time*2400";
  var off = findProp(fn, "Offset Turbulence"); if (off) off.expression = "seedRandom(4,false); posterizeTime(8); [random(0,thisComp.width), 0]";
  s.blendingMode = BlendingMode.SCREEN; tr(s, "o").setValue(26 * strength);
  var dd = solid(c, BLACK, "dust (camera)"); dd.moveToBeginning();
  var fd = fx(dd, "ADBE Fractal Noise"); setp(fd, "Contrast", 560); setp(fd, "Brightness", -165); setp(fd, "Scale Height", 14); setp(fd, "Scale Width", 14);
  var ev2 = findProp(fd, "Evolution"); if (ev2) ev2.expression = "posterizeTime(16); time*3200";
  dd.blendingMode = BlendingMode.SCREEN; tr(dd, "o").setValue(34 * strength);
  var v = solid(c, BLACK, "vignette (camera)"); v.moveToBeginning();
  ellipseMask(v, c.width / 2, c.height / 2, c.width * 0.7, c.height * 0.62, c.width * 0.45, true);
  tr(v, "o").setValue(70 * strength + 10);
}
