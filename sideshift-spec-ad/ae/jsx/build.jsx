// SideShift "The Pitch Changed Hands": builds the 90 s hero in After Effects.
// Run via ae/run.sh [S01,S02,...] (AE open). Saves ae/pitch_hero.aep. Log: ae/ae_log.txt
#include "lib.jsx"
#include "config.jsx"
#include "looks.jsx"
#include "act1.jsx"
#include "act2.jsx"
#include "act345.jsx"
#include "v3.jsx"

// [id, hero start, builder]
var FN = { S01: S01, S02: S02, S03: S03, S04: S04, S05: S05, S06: S06, S07: S07, S08: S08, S09: S09, S10: S10,
           S11: S11, S12: S12, S13: S13, S14: S14, S15: S15, S16: S16, S17: S17, S18: S18 };
var PLAN = [];                                   // starts come from timeline.py (cuts.json hero segs)
for (var pi = 0; pi < CFG.cuts.hero.segs.length; pi++) { var sg0 = CFG.cuts.hero.segs[pi]; PLAN.push([sg0.shot, sg0.at, FN[sg0.shot]]); }
var HERO_DUR = CFG.cuts.hero.total;

app.beginSuppressDialogs();
var prevProject = null;
try {
  LOG.open("w"); LOG.close();
  if (app.project && app.project.file && app.project.file.fsName.indexOf("sideshift-pitch") < 0) {
    prevProject = app.project.file; app.project.save(); log("parked " + String(prevProject.fsName));
  }
  app.project.close(CloseOptions.DO_NOT_SAVE_CHANGES);
  app.newProject();
  app.project.bitsPerChannel = 8;
  var ONLY = (typeof BUILD_ONLY != "undefined" && BUILD_ONLY) ? BUILD_ONLY : null;
  var hero = mkComp("HERO", HERO_DUR); hero.parentFolder = app.project.rootFolder;
  var SHOTC = {};
  for (var i = 0; i < PLAN.length; i++) {
    if (ONLY && ONLY.indexOf(PLAN[i][0]) < 0) continue;
    try {
      var cc = PLAN[i][2](); SHOTC[PLAN[i][0]] = cc; var l = hero.layers.add(cc); l.startTime = PLAN[i][1];
      cc.parentFolder = app.project.rootFolder; log("built " + PLAN[i][0]);
    } catch (e1) { log("ERR " + PLAN[i][0] + " line " + String(e1.line) + ": " + e1.toString()); }
  }
  if (!ONLY) {
    var cap = hero.layers.add(captionsComp("CAPTIONS hero", HERO_DUR, CFG.cuts.hero.captions)); cap.moveToBeginning(); log("built captions");
    // cutdowns: windows of the same shot comps, their own captions
    var outs = [["HERO", hero]];
    var cuts = [["CUT50", "cut50"], ["CUT15", "cut15"]];
    for (var q = 0; q < cuts.length; q++) {
      var sp = CFG.cuts[cuts[q][1]], cc2 = mkComp(cuts[q][0], sp.total); cc2.parentFolder = app.project.rootFolder;
      for (var g = 0; g < sp.segs.length; g++) {
        var sg = sp.segs[g], L2 = cc2.layers.add(SHOTC[sg.shot]);
        L2.startTime = sg.at - sg.lin; L2.inPoint = sg.at; L2.outPoint = sg.at + sg.dur;
      }
      var c2 = cc2.layers.add(captionsComp("CAPTIONS " + cuts[q][1], sp.total, sp.captions)); c2.moveToBeginning();
      outs.push([cuts[q][0], cc2]); log("built " + cuts[q][0] + " " + sp.total);
    }
    // 4:5 reframes: centre crop y 285..1635 (all text sits inside it)
    for (var r = 0; r < outs.length; r++) {
      var c45 = mkComp(outs[r][0] + " 4x5", outs[r][1].duration, 1080, 1350); c45.parentFolder = app.project.rootFolder;
      var L45 = c45.layers.add(outs[r][1]); tr(L45, "p").setValue([540, 960 - 285]);
    }
    log("built 4x5");
  }
  app.project.save(new File(ROOT + "/ae/pitch_hero.aep"));
  log("OK");
} catch (e) { log("ERR line " + String(e.line) + ": " + e.toString()); }
try { if (prevProject) { app.open(prevProject); log("reopened " + String(prevProject.fsName)); } } catch (e2) { log("reopen " + e2.toString()); }
app.endSuppressDialogs(false);
