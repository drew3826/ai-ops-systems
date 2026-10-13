// Acts 3–5: hundreds of faces → the hard part → SideShift → proof → CTA (51.0–90.0)
var BLUE = hex("#3C83F9"), BLUE_D = hex("#0052B4"), SKY = hex("#CDE9FC"), OCEAN = hex("#7AB5DD"), INKS = hex("#202020"), GRAY = hex("#707070"), OK = hex("#10C13D");

// faces in grid order (the lead creator first = the centre tile); unique people only
// grid faces: the finished-ad centre pick first, then the finished-ad grid picks (built at run time from CFG.finals)
var FACES = (function () { var f = CFG.finals || {}, out = [f.center ? f.center.id : "m_talk"], g = f.grid || [];
  for (var i = 0; i < g.length; i++) out.push(g[i].id);
  var fill = ["travel_3", "finance_1", "tech_5", "tech_2", "education_3", "health_2", "tech_3", "social_3"];
  for (var j = 0; out.length < 17 && j < fill.length; j++) out.push(fill[j]);
  return out; })();
function finalIds(key, n) { var g = (CFG.finals || {})[key] || [], o = []; for (var i = 0; i < g.length && i < n; i++) o.push(g[i].id); return o; }

function wt(vid, word, nth) {          // hero time of the nth occurrence of a word in a VO line (case/punct-insensitive)
  var ws = CFG.vo[vid].words, n = 0;
  for (var i = 0; i < ws.length; i++) if (ws[i][0].toLowerCase().replace(/[^a-z0-9']/g, "") == word) { if (n == (nth || 0)) return ws[i][1]; n++; }
  log("wt miss " + vid + " " + word); return CFG.vo[vid].at;
}

// overlay line for Acts 3–5 (TWK Lausanne, white, soft shadow), max 5 words
function overlay(c, str, t, o) {
  o = o || {};
  var l = text(c, str, { font: FONT("disp"), size: o.size || 92, pos: o.pos || [W / 2, 410], color: o.color || WHITE, track: -10,
    shOp: o.color ? 0 : 60, shDist: 4, shSoft: 26, shadow: !o.color, name: "OV " + str });
  if (o.acc) {                                   // accent word in Instrument Serif italic, Sky Blue (SideShift)
    try { var sp = l.property("ADBE Text Properties").property("ADBE Text Document"), td = sp.value, a0 = str.indexOf(o.acc);
      var cr = td.characterRange(a0, a0 + o.acc.length); cr.font = FONT("acc"); cr.fontSize = (o.size || 92) * 1.14; cr.fillColor = o.accCol || SKY; sp.setValue(td); centerAnchor(l); tr(l, "p").setValue(o.pos || [W / 2, 410]);
    } catch (e) { log("overlay accent " + e.toString()); }
  }
  popIn(l, t, 92); if (o.out) fadeOut(l, o.out, 6 * F);
  return l;
}
function topScrim(c, t0, op) {
  var s = solid(c, BLACK, "top scrim"); var gr = fx(s, "ADBE Ramp");
  setp(gr, "Start of Ramp", [540, 120]); setp(gr, "End of Ramp", [540, 620]); setp(gr, "Start Color", [0, 0, 0]); setp(gr, "End Color", [1, 1, 1]);
  s.blendingMode = BlendingMode.MULTIPLY; K(tr(s, "o"), [[t0, 0], [t0 + 0.3, op || 70]], "lin");
  return s;
}

// grid cell centres for an n x n wall (9:16 cells filling the frame); cells ordered nearest-centre first
function gridCells(n) {
  var cw = W / n, ch = H / n, cells = [];
  for (var r = 0; r < n; r++) for (var cl = 0; cl < n; cl++) cells.push({ x: cw * (cl + 0.5), y: ch * (r + 0.5), s: 100 / n, r: r, c: cl });
  var cx = W / 2, cy = H / 2;
  cells.sort(function (a, b) { return (Math.abs(a.x - cx) / W + Math.abs(a.y - cy) / H) - (Math.abs(b.x - cx) / W + Math.abs(b.y - cy) / H); });
  return cells;
}
function tileLayer(c, comp, inset) {
  var l = c.layers.add(comp); rectMask(l, W * inset, H * inset, W * (1 - 2 * inset), H * (1 - 2 * inset), 0); return l;
}

// ---------------- S13 one face → hundreds ----------------
function S13() {
  var d = 6.0, t0 = AT("S13"), c = mkComp("S13 grid", d); solid(c, BLACK, "bg");
  // split on "one face", then accelerate through "Now it needs hundreds"
  var tOne = wt("VO_08", "one") - t0, tNow = wt("VO_08", "now") - t0 + 0.02, tH = wt("VO_08", "hundreds") - t0;
  var tFace = wt("VO_08", "face") - t0 + 0.3;
  var stages = [[1, 0], [2, tFace], [3, tNow], [4, tNow + 0.45 * (tH - tNow)], [6, tH]];
  var grid = c.layers.addNull(); grid.name = "grid push"; tr(grid, "p").setValue([W / 2, H / 2]);
  var tiles = [];
  for (var k = 0; k < 16; k++) {
    var L = tileLayer(c, creatorComp(pickById(FACES[k]), d, { faceY: 820, faceH: 520 }), 0.012);
    L.parent = grid; tiles.push(L);
  }
  // stage 2 = two 9:16 tiles side by side; then n x n
  function place(L, k, si, t) {
    var n = stages[si][0], x, y, s;
    if (n == 1) { x = W / 2; y = H / 2; s = 100; }
    else if (n == 2) { x = k == 0 ? W * 0.25 : W * 0.75; y = H / 2; s = 50; }
    else { var cell = gridCells(n)[k]; x = cell.x; y = cell.y; s = cell.s; }
    return [[x - W / 2, y - H / 2], [s, s]];
  }
  for (k = 0; k < tiles.length; k++) {
    var first = 0; while (first < stages.length - 1 && (stages[first][0] == 2 ? 2 : stages[first][0] * stages[first][0]) <= k) first++;
    var pk = [], sk = [];
    for (var si = first; si < stages.length; si++) {
      var ts = stages[si][1], p = place(tiles[k], k, si, ts);
      if (si == first) { pk.push([ts, p[0]]); sk.push([ts, [p[1][0] * 0.8, p[1][1] * 0.8]]); sk.push([ts + 6 * F, p[1]]); }
      else { pk.push([ts, pk[pk.length - 1][1]]); pk.push([ts + 7 * F, p[0]]); sk.push([ts, sk[sk.length - 1][1]]); sk.push([ts + 7 * F, p[1]]); }
    }
    K(tr(tiles[k], "p"), pk, "ease"); K(tr(tiles[k], "s"), sk, "out");
    tiles[k].inPoint = stages[first][1];
  }
  // 6 x 6: the outer ring is abstract colour blocks (no fake faces)
  var cols = neutralBlocks();
  var t6 = stages[4][1], cells6 = gridCells(6);
  for (var b = 16; b < 36; b++) {
    var cell = cells6[b], blk = shapeRect(c, W / 6 - 8, H / 6 - 8, cols[b % cols.length], 6, "block " + b);
    blk.parent = grid; tr(blk, "p").setValue([cell.x - W / 2, cell.y - H / 2]); blk.inPoint = t6 + (b - 16) * 0.012;
    K(tr(blk, "s"), [[blk.inPoint, [60, 60]], [blk.inPoint + 6 * F, [100, 100]]], "out");
  }
  K(tr(grid, "s"), [[0, [100, 100]], [d, [106, 106]]], "lin");
  topScrim(c, wt("VO_08", "one") - t0 - 0.1, 75);
  overlay(c, "One face", wt("VO_08", "one") - t0, { out: wt("VO_08", "hundreds") - t0 - 0.15 });
  overlay(c, "→ Hundreds.", wt("VO_08", "hundreds") - t0, { size: 110, acc: "Hundreds." });
  return c;
}

// ---------------- S14 every buyer trusts someone different: 3 phones, 3 different thumb-stops ----------------
function phoneScreen(name, list, stopAt, d, sw, shh) {
  var c = mkComp(name, d, sw, shh); solid(c, BLACK, "bg");
  var strip = c.layers.addNull(); tr(strip, "p").setValue([0, 0]);
  var s = Math.max(sw / W, shh / H) * 100;
  for (var i = 0; i < list.length; i++) {
    var L = c.layers.add(creatorComp(pickById(list[i]), d, { faceY: 820, faceH: 520 })); L.parent = strip;
    tr(L, "s").setValue([s, s]); tr(L, "p").setValue([sw / 2, shh / 2 + i * shh]);
  }
  var k = [[0, [0, 0]]], n = list.length - 1;
  for (var j = 0; j < n; j++) { var t = stopAt - (n - j) * 0.42; k.push([t, [0, -j * shh]]); k.push([t + (j == n - 1 ? 0.4 : 0.22), [0, -(j + 1) * shh]]); }
  K(tr(strip, "p"), k, "out");
  return c;
}
function S14() {
  var d = 7.0, t0 = AT("S14"), c = mkComp("S14 trust", d); solid(c, hex("#121212"), "bg");
  var man = CFG.ui["phone_white.png"] || {}, an = man.anchors || {}, hole = an.screen || { x: 0, y: 0, w: 400, h: 820 };
  var pw = man.w || 440, ph = man.h || 900;
  var phIds = finalIds("phones", 3);
  var sets = [[FACES[5], FACES[9], phIds[0]], [FACES[7], FACES[11], phIds[1]], [FACES[13], FACES[3], phIds[2]]];
  var stops = [1.15, 1.75, 2.35], xs = [185, 540, 895], ys = [1010, 950, 1010];
  for (var i = 0; i < 3; i++) {
    var scr = phoneScreen("S14 phone " + (i + 1), sets[i], stops[i], d, hole.w, hole.h);
    var rig = c.layers.addNull(); rig.name = "phone " + (i + 1);
    var sl = c.layers.add(scr); sl.parent = rig; tr(sl, "p").setValue([hole.x + hole.w / 2 - pw / 2, hole.y + hole.h / 2 - ph / 2]);
    roundMask(sl, 0, 0, hole.w, hole.h, an.radius || 92);
    var fr = imp("ui/png/phone_white.png"); if (fr) { var fl = c.layers.add(fr); fl.parent = rig; tr(fl, "p").setValue([0, 0]); }
    var sc = 344 / pw * 100; tr(rig, "s").setValue([sc, sc]);
    K(tr(rig, "p"), [[0.1 + i * 0.12, [xs[i], ys[i] + 900]], [0.6 + i * 0.12, [xs[i], ys[i]]]], "out");
    var tch = imp("ui/png/touch.png"); if (tch) {
      var T = c.layers.add(tch); T.parent = rig; var t = stops[i] - 0.5; T.inPoint = t; T.outPoint = stops[i] + 0.1;
      K(tr(T, "p"), [[t, [0, 300]], [stops[i], [0, -150]]], "out"); tr(T, "s").setValue([140, 140]);
    }
  }
  topScrim(c, 3.0, 55);
  overlay(c, "People trust people.", wt("VO_09", "trusts") - t0 + 0.1, { size: 88, acc: "trust" });
  return c;
}

// ---------------- S15 the hard part: the grid shatters into spreadsheet / DM / email / contract chaos ----------------
function S15() {
  var d = 5.0, t0 = AT("S15"), c = mkComp("S15 chaos", d); solid(c, hex("#E9E9E6"), "desk");
  var shake = c.layers.addNull(); shake.name = "shake"; tr(shake, "p").setValue([W / 2, H / 2]);
  tr(shake, "p").expression = "a = linear(time, 0, " + d + ", 2, 26); wiggle(14, a)";
  function add(file, pos, sc, rot) { var it = imp("ui/png/" + file); if (!it) return null; var l = c.layers.add(it); l.parent = shake;
    tr(l, "p").setValue([pos[0] - W / 2, pos[1] - H / 2]); if (sc) tr(l, "s").setValue([sc, sc]); if (rot) tr(l, "r").setValue(rot); shadow(l, 30, 10, 30); return l; }
  var sh = add("sheet_creators.png", [W / 2, 0], 100 * 1180 / ((CFG.ui["sheet_creators.png"] || {}).w || 1400), -3);
  if (sh) { var shH = ((CFG.ui["sheet_creators.png"] || {}).h || 12000) * 1180 / ((CFG.ui["sheet_creators.png"] || {}).w || 1400);
    K(tr(sh, "p"), [[0, [0, shH / 2 - 400 - H / 2]], [d, [0, -shH / 2 + 2400 - H / 2]]], "in"); }
  // pile-up, accelerating: the gap between arrivals shrinks
  var piles = [], t = 0.35, gap = 0.34;
  var files = ["dm_01.png", "email_01.png", "dm_02.png", "pdf_01.png", "dm_03.png", "email_02.png", "dm_04.png", "pdf_02.png", "email_03.png", "dm_05.png",
               "dm_06.png", "email_04.png", "pdf_03.png", "dm_07.png", "email_05.png", "dm_08.png", "pdf_04.png", "dm_09.png", "email_06.png", "dm_10.png"];
  for (var i = 0; i < files.length && t < d - 0.2; i++) {
    var x = 140 + _rnd(i * 3 + 1) * 800, y = 420 + _rnd(i * 5 + 2) * 1100, r = (_rnd(i * 7) - 0.5) * 14;
    var L = add(files[i], [x, y], files[i].indexOf("pdf") == 0 ? 70 : 92, r);
    if (L) { L.inPoint = t; K(tr(L, "s"), [[t, [130, 130]], [t + 4 * F, [files[i].indexOf("pdf") == 0 ? 70 : 92, files[i].indexOf("pdf") == 0 ? 70 : 92]]], "out"); }
    t += gap; gap = Math.max(0.07, gap * 0.84);
  }
  // unread badge counts up
  var bd = shapeEllipse(c, 150, hex("#FF2B3A"), "badge"); tr(bd, "p").setValue([900, 260]);
  var bt = text(c, "1", { font: FONT("disp"), size: 64, pos: [900, 262], shadow: false, name: "badge n" });
  var src = bt.property("ADBE Text Properties").property("ADBE Text Document");
  src.expression = "n = Math.round(linear(Math.pow(time/" + d + ",2), 0, 1, 3, 140)); n > 99 ? '99+' : String(n)";
  bd.inPoint = 0.3; bt.inPoint = 0.3;
  var blk = shapeRect(c, 640, 150, INKS, 18, "hard part block"); tr(blk, "p").setValue([W / 2, 960]);
  var tl = text(c, "The hard part.", { font: FONT("disp"), size: 88, pos: [W / 2, 962], shadow: false, name: "OV hard part" });
  var tIn = 0.55;
  blk.inPoint = tIn; tl.inPoint = tIn; popIn(blk, tIn, 90); popIn(tl, tIn, 90);
  var bl = adj(c, "overload blur"); bl.moveToBeginning(); K(findProp(fx(bl, "ADBE Gaussian Blur 2"), "Blurriness"), [[d - 0.35, 0], [d, 40]], "in");
  return c;
}

// ---------------- S16 SideShift: Post → Apply → Track → Paid ----------------
function S16() {
  var d = 10.0, t0 = AT("S16"), c = mkComp("S16 sideshift", d);
  var bg = imp("ui/png/end_bg.png"); if (bg) cover(c, bg); else solid(c, SKY, "sky");
  var tPost = wt("VO_11", "post") - t0, tApply = wt("VO_11", "apply") - t0, tTrack = wt("VO_11", "they") - t0, tPerf = wt("VO_11", "see") - t0, tPaid = wt("VO_11", "payment's") - t0;
  if (tPaid <= tTrack) tPaid = d - 2.2;
  // step line: Post → Apply → Track → Paid (current step in Primary Blue)
  var steps = [["Post", tPost], ["→", tApply - 0.05], ["Apply", tApply], ["→", tTrack - 0.05], ["Track", tTrack], ["→", tPaid - 0.05], ["Paid", tPaid]];
  var xs = [150, 290, 410, 560, 685, 830, 950];
  for (var i = 0; i < steps.length; i++) {
    var arrow = steps[i][0] == "→";
    var l = text(c, steps[i][0], { font: FONT("disp"), size: arrow ? 56 : 66, color: arrow ? GRAY : INKS, pos: [xs[i], 392], shadow: false, name: "step " + steps[i][0] + i });
    l.inPoint = steps[i][1]; popIn(l, steps[i][1], 80);
    if (!arrow) { var hl = text(c, steps[i][0], { font: FONT("disp"), size: 66, color: BLUE, pos: [xs[i], 392], shadow: false, name: "step blue " + steps[i][0] });
      var nx = (i + 2 < steps.length) ? steps[i + 2][1] : d + 1; hl.inPoint = steps[i][1]; popIn(hl, steps[i][1], 80);
      K(tr(hl, "o"), [[nx, 100], [nx + 5 * F, 0]], "lin"); }
  }
  // A) brief card + Post campaign tap
  var br = uiLayer(c, "ss_brief.png", [W / 2, 860], 88); if (br) { br.inPoint = 0.25; popIn(br, 0.25, 90); K(tr(br, "p"), [[tApply - 0.35, [W / 2, 860]], [tApply, [W / 2, -500]]], "in"); }
  var pb = uiLayer(c, "ss_post_button.png", [W / 2, 1290]), pd = uiLayer(c, "ss_post_button_down.png", [W / 2, 1290]);
  if (pb) { pb.inPoint = 0.45; popIn(pb, 0.45, 90); pb.outPoint = tPost + 0.45; }
  if (pd) { pd.inPoint = tPost + 0.45; pd.outPoint = tApply; K(tr(pd, "s"), [[tPost + 0.45, [94, 94]], [tPost + 0.6, [100, 100]]], "out"); }
  // B) applicants: the panel (x2 asset, shown at 960 wide); creator faces fly into its avatar holes; three get approved
  var am = CFG.ui["ss_applicants_frame.png"] || { w: 1120, h: 1432, anchors: {} }, an = am.anchors || {};
  var k = 960 / am.w, PC = [W / 2, 1010];
  function inPanel(x, y) { return [PC[0] + (x - am.w / 2) * k, PC[1] + (y - am.h / 2) * k]; }
  var ap = uiLayer(c, "ss_applicants_frame.png", PC, k * 100);
  var out = function (L, p0) { K(tr(L, "p"), [[tTrack - 0.3, p0], [tTrack + 0.05, [p0[0] - 1240, p0[1]]]], "out"); };
  if (ap) { ap.inPoint = tApply - 0.1; K(tr(ap, "p"), [[tApply - 0.1, [PC[0], 2500]], [tApply + 0.35, PC], [tTrack - 0.3, PC], [tTrack + 0.05, [PC[0] - 1240, PC[1]]]], "out"); }
  var who = ["travel_3", "finance_1", "brunette-d", "tech_5", "tech_2", "natale-b", "education_3", "health_2"];
  for (var a = 0; a < 8; a++) {
    var slot = an["avatar_" + (a + 1)]; if (!slot) continue;
    var tgt = inPanel(slot.x + slot.w / 2, slot.y + slot.h / 2), dia = slot.w * k;
    var av = c.layers.add(creatorComp(pickById(who[a]), d, { faceY: 960, faceH: 760 }));
    ellipseMask(av, W / 2, 960, 470, 470, 0);
    var sc = dia / 940 * 100, ta = tApply + 0.3 + a * 0.08;
    av.inPoint = ta;
    K(tr(av, "s"), [[ta, [sc * 4, sc * 4]], [ta + 0.34, [sc, sc]]], "out");
    K(tr(av, "p"), [[ta, [a % 2 ? 1250 : -170, 260 + a * 190]], [ta + 0.34, tgt], [tTrack - 0.3, tgt], [tTrack + 0.05, [tgt[0] - 1240, tgt[1]]]], "out");
    var sl2 = an["approve_" + (a + 1)];
    if (sl2 && a < 3) {
      var pp = inPanel(sl2.x + sl2.w / 2, sl2.y + sl2.h / 2), tt = tApply + 1.1 + a * 0.25;
      var apr = uiLayer(c, "ss_approve.png", pp, k * 100), okL = uiLayer(c, "ss_approved.png", pp, k * 100);
      if (apr) { apr.inPoint = tApply + 0.5; apr.outPoint = tt; }
      if (okL) { okL.inPoint = tt; okL.outPoint = tTrack + 0.05; K(tr(okL, "s"), [[tt, [k * 70, k * 70]], [tt + 5 * F, [k * 100, k * 100]]], "out"); }
    }
  }
  // C) tracked: three live posts with their tags, then the performance panel
  var posts = finalIds("posts", 3), tags = ["ss_tracked_1.png", "ss_tracked_2.png", "ss_tracked_3.png"];
  for (var p = 0; p < 3; p++) {
    var pc = c.layers.add(creatorComp(pickById(posts[p]), d, { faceY: 820, faceH: 520 })); roundMask(pc, 0, 0, W, H, 70);
    var x = 200 + p * 340, tp = tTrack + p * 0.1; pc.inPoint = tp; pc.outPoint = tPaid + 0.2;
    tr(pc, "s").setValue([22, 22]); K(tr(pc, "p"), [[tp, [x + 1200, 662]], [tp + 0.35, [x, 662]], [tPaid - 0.1, [x, 662]], [tPaid + 0.2, [x, -400]]], "out");
    var tg = uiLayer(c, tags[p], [x, 912]); if (tg) { tg.inPoint = tp + 0.35; tg.outPoint = tPaid + 0.2; var ts = Math.min(100, 320 / ((CFG.ui[tags[p]] || {}).w || 320) * 100); tr(tg, "s").setValue([ts, ts]); popIn(tg, tp + 0.35, 80); }
  }
  var pf = uiLayer(c, "ss_perf.png", [W / 2, 1398], 72); if (pf) { rectMask(pf, 0, 0, 1200, 640, 0); pf.inPoint = tPerf - 0.1; pf.outPoint = tPaid + 0.2;   // top creators table hidden: its numbers are illustrative
    K(tr(pf, "p"), [[tPerf - 0.1, [W / 2, 2300]], [tPerf + 0.3, [W / 2, 1398]], [tPaid - 0.1, [W / 2, 1398]], [tPaid + 0.2, [W / 2, 2400]]], "out"); }
  // D) paid: six payout rows cascade in
  for (var r = 1; r <= 6; r++) {
    var row = uiLayer(c, "ss_paid_row_" + r + ".png", [W / 2, 600 + (r - 1) * 150]); if (!row) continue;
    var tr0 = tPaid + 0.1 + (r - 1) * 0.12; row.inPoint = tr0;
    K(tr(row, "p"), [[tr0, [W / 2, 600 + (r - 1) * 150 + 60]], [tr0 + 0.25, [W / 2, 600 + (r - 1) * 150]]], "out");
    K(tr(row, "o"), [[tr0, 0], [tr0 + 0.15, 100]], "lin");
  }
  return c;
}

// ---------------- S17 every creator here is real: the wall returns with labels; stat card ----------------
function S17() {
  var d = 5.5, t0 = AT("S17"), c = mkComp("S17 proof", d); solid(c, BLACK, "bg");
  var grid = c.layers.addNull(); tr(grid, "p").setValue([W / 2, H / 2]);
  var cells = gridCells(4);
  for (var k = 0; k < 16; k++) {
    var pk = pickById(FACES[k]), L = tileLayer(c, creatorComp(pk, d, { faceY: 820, faceH: 520 }), 0.012);
    L.parent = grid; tr(L, "p").setValue([cells[k].x - W / 2, cells[k].y - H / 2]); tr(L, "s").setValue([25, 25]);
}

  K(tr(grid, "s"), [[0, [116, 116]], [d, [100, 100]]], "out");
  topScrim(c, 0.2, 70);
  overlay(c, "Every creator here is real.", wt("VO_12", "real") - t0 - 0.25, { size: 76, out: 2.9, acc: "real" });
  var dim = solid(c, BLACK, "dim"); K(tr(dim, "o"), [[2.9, 0], [3.3, 62]], "lin");
  var st = uiLayer(c, "stat_card.png", [W / 2, 960]); if (st) { st.inPoint = 3.0; var ss = Math.min(100, 940 / ((CFG.ui["stat_card.png"] || {}).w || 940) * 100); tr(st, "s").setValue([ss, ss]); popIn(st, 3.0, 88); }
  return c;
}

// ---------------- S18 CTA: the lead creator raises it to the lens; it fills the frame and becomes SideShift ----------------
function S18() {
  var d = 5.5, t0 = AT("S18"), c = mkComp("S18 CTA", d); solid(c, BLACK, "bg");
  var pk = pickById("cta_raise"), mc = creatorComp(pk, 2.0, { keepFrame: true });
  var L = c.layers.add(mc); L.outPoint = 1.55;
  // push into the mic (its point in the framed comp ≈ where the pick says it sits beside the chin)
  var mic = (pk && pk.obj) ? pk.obj : [720, 1230];
  tr(L, "a").setValue(mic); tr(L, "p").setValue(mic);
  K(tr(L, "s"), [[0, [100, 100]], [0.95, [104, 104]], [1.5, [760, 760]]], "in");
  var bk = solid(c, BLACK, "into black"); K(tr(bk, "o"), [[1.25, 0], [1.5, 100]], "lin");
  // iris of Sky Blue with the lockup
  var tLogo = 1.5;
  var endc = mkComp("S18 end card", d - tLogo);
  var bg = imp("ui/png/end_bg.png"); if (bg) cover(endc, bg); else solid(endc, SKY, "sky");
  var lg = imp("ui/png/end_logo.png"), LG = lg ? endc.layers.add(lg) : text(endc, "SideShift", { font: FONT("disp"), size: 130, color: INKS, shadow: false });
  var ls = lg ? Math.min(100, 640 / lg.width * 100) : 100; tr(LG, "p").setValue([W / 2, 860]);
  K(tr(LG, "s"), [[0, [ls * 1.08, ls * 1.08]], [0.6, [ls, ls]]], "out"); K(tr(LG, "o"), [[0, 0], [0.18, 100]], "lin");
  var bt = imp("ui/png/end_button.png"); if (bt) { var B = endc.layers.add(bt); tr(B, "p").setValue([W / 2, 1120]); var bs = Math.min(100, 760 / bt.width * 100); B.inPoint = 0.55;
    K(tr(B, "s"), [[0.55, [bs * 0.9, bs * 0.9]], [0.85, [bs, bs]], [2.4, [bs, bs]], [2.7, [bs * 1.04, bs * 1.04]], [3.0, [bs, bs]]], "out"); K(tr(B, "o"), [[0.55, 0], [0.7, 100]], "lin"); }
  else { var bb = shapeRect(endc, 760, 130, BLUE, 65, "button"); tr(bb, "p").setValue([W / 2, 1120]); text(endc, "Launch your first campaign", { font: FONT("dispM"), size: 50, pos: [W / 2, 1122], shadow: false }); }
  var sb = imp("ui/png/end_sub.png"); if (sb) { var S = endc.layers.add(sb); tr(S, "p").setValue([W / 2, 1250]); S.inPoint = 0.95; K(tr(S, "o"), [[0.95, 0], [1.15, 100]], "lin"); }
  var E = c.layers.add(endc); E.startTime = tLogo;
  var iris = shapeEllipse(c, 2400, WHITE, "iris matte"); tr(iris, "p").setValue([W / 2, 960]); iris.startTime = tLogo;
  K(tr(iris, "s"), [[tLogo, [2, 2]], [tLogo + 0.36, [100, 100]]], "out");
  iris.moveBefore(E); matte(E, iris, false);
  return c;
}

// ---------- SideShift captions (their approved look): Geist SemiBold 64 white, soft shadow, sentence case;
// spoken words full, upcoming words dimmed; one accent word in Instrument Serif italic (Sky Blue on dark, Primary Blue on light);
// ink type on SideShift's light pages.
var CAP_Y = 1530;
function accentRange(td, str, wi) {          // [start, end) character range of word wi
  var parts = str.split(" "), a = 0;
  for (var i = 0; i < wi; i++) a += parts[i].length + 1;
  return [a, a + parts[wi].replace(/[.,?!]+$/, "").length];
}
function captionsComp(name, dur, cues) {
  var c = mkComp(name, dur);
  for (var i = 0; i < cues.length; i++) {
    var q = cues[i], light = !!q.light, str = q.text, per = q.style == "period";
    var tl = text(c, str, { font: per ? FONT("acc") : FONT("ui"), size: per ? 58 : 64, color: light ? INKS : WHITE, shadow: !light, shOp: 70, shDist: 3, shSoft: 22, pos: [W / 2, CAP_Y], name: "cap " + str.substr(0, 24) });
    var sp = tl.property("ADBE Text Properties").property("ADBE Text Document"), td = sp.value;
    var r = tl.sourceRectAtTime(0, false);
    if (per) { var spP = tl.property("ADBE Text Properties").property("ADBE Text Document"), tdP = spP.value; tdP.fillColor = hex("#E9E4D8"); spP.setValue(tdP); }
    if (r.width > 900) {                     // wrap at the space nearest the middle (same length, so char offsets hold)
      var mid = Math.floor(str.length / 2), best = -1;
      for (var k = 0; k < str.length; k++) if (str.charAt(k) == " " && (best < 0 || Math.abs(k - mid) < Math.abs(best - mid))) best = k;
      if (best > 0) { str = str.substr(0, best) + "\r" + str.substr(best + 1); td.text = str; td.autoLeading = false; td.leading = 74; sp.setValue(td); td = sp.value; }
    }
    if (q.acc >= 0) {
      try {
        var ar = accentRange(td, q.text, q.acc), cr = td.characterRange(ar[0], ar[1]);
        cr.font = FONT("acc"); cr.fontSize = 74; cr.fillColor = light ? BLUE : SKY;
        sp.setValue(td);
      } catch (ea) { log("accent fallback: " + ea.toString()); }
    }
    centerAnchor(tl); tr(tl, "p").setValue([W / 2, CAP_Y]);
    // karaoke: words not yet spoken sit at 38%
    var an = tl.property("ADBE Text Properties").property("ADBE Text Animators").addProperty("ADBE Text Animator");
    an.property("ADBE Text Animator Properties").addProperty("ADBE Text Opacity").setValue(60);   // v17: upcoming words 60% (was 38)
    var ex = an.property("ADBE Text Selectors").addProperty("ADBE Text Expressible Selector");
    try { ex.property("ADBE Text Range Type2").setValue(3); } catch (eb) {}          // based on: words
    var w = q.w || [q.t0], arr = "[" + w.join(",") + "]";
    ex.property("ADBE Text Expressible Amount").expression = "var w=" + arr + "; var n=0; for (var i=0;i<w.length;i++) if (time>=w[i]-0.03) n=i+1; textIndex<=n ? 0 : 100";
    tl.inPoint = q.t0; tl.outPoint = q.t1;
    // v17 legibility: a backing plate under every caption (period quotes on the black era surround excepted)
    if (!per) {
      var rr = tl.sourceRectAtTime(q.t0, false), pwid = rr.width + 64, phgt = rr.height + 38;
      var plate = shapeRect(c, pwid, phgt, light ? hex("#F6F5F2") : BLACK, 26, "plate " + i);
      tr(plate, "p").setValue([W / 2, CAP_Y + (rr.top + rr.height / 2) - (rr.top + rr.height / 2) ]);
      tr(plate, "p").setValue([W / 2 + (rr.left + rr.width / 2) - tr(tl, "a").value[0], CAP_Y + (rr.top + rr.height / 2) - tr(tl, "a").value[1]]);
      if (light) { tr(plate, "o").setValue(92); shadow(plate, 22, 6, 24); }
      else { tr(plate, "o").setValue(70); var gb = fx(plate, "ADBE Gaussian Blur 2"); setp(gb, "Blurriness", 10); }
      plate.moveAfter(tl); plate.inPoint = q.t0; plate.outPoint = q.t1;
      K(tr(plate, "o"), [[q.t0, 0], [q.t0 + 3 * F, light ? 92 : 70]], "lin");
    }
    K(tr(tl, "o"), [[q.t0, 0], [q.t0 + 2 * F, 100]], "lin");
  }
  return c;
}
