#!/usr/bin/env python3
"""Build the Market Proof reference-reel page for one client.

usage: build_reel.py <client_dir>
reads synthesis.json, media.json, breakdowns.json (+ hook_formulas.md); writes <client_dir>/reel/index.html
(videos expected at reel/v/<ref>.mp4, posters at reel/t/<ref>.jpg)
"""
import json, sys, pathlib, html
import hook_formulas

E = html.escape


def main():
    c = pathlib.Path(sys.argv[1])
    syn = json.loads((c / "synthesis.json").read_text())
    media = {r["ref"]: r for r in json.loads((c / "media.json").read_text())}
    bd = {b["ref"]: b for b in json.loads((c / "breakdowns.json").read_text())}
    refs = sorted(bd, key=lambda r: -media[r]["days_live"])
    maxd = max(media[r]["days_live"] for r in refs)
    fmt_of = {}
    for f in syn["formats"]:
        for r in f["refs"]:
            fmt_of.setdefault(r, f["id"])

    def chip(r):
        m = media[r]
        return (f'<a class="chip" href="#{r}"><img src="t/{r}.jpg" alt="" loading="lazy">'
                f'<span><b>{E(m["page_name"])}</b><em>{m["days_live"]} days live</em></span></a>')

    def card(r):
        m, b = media[r], bd[r]
        rel = m["relation"]
        cls = {"Direct competitor": "dir", "Adjacent market": "adj"}.get(rel, "own")
        capped = ' <span class="note">first 3 min</span>' if m.get("length_s", 0) > 180 else ""
        beats = "".join(f"<li>{E(s)}</li>" for s in b["structure"])
        return f'''<article class="ad" id="{r}" data-rel="{cls}">
  <video src="v/{r}.mp4" poster="t/{r}.jpg" controls preload="none" playsinline></video>
  <div class="meta">
    <div class="row1"><span class="tag {cls}">{E(rel)}</span><span class="fmt">{E(b["format"])}</span></div>
    <h3>{E(m["page_name"])}</h3>
    <div class="days"><span class="bar" style="--w:{m["days_live"] / maxd:.3f}"></span><span class="num">{m["days_live"]}d live · {m.get("length_s", "?")}s{capped}</span></div>
    <p class="hook"><span class="lbl">Hook</span>“{E(b["hook_spoken"][:220])}”</p>
    {f'<p class="ost"><span class="lbl">On screen</span>{E(b["hook_onscreen_text"])}</p>' if b["hook_onscreen_text"] else ""}
    <details><summary>Full breakdown</summary>
      <dl>
        <dt>Execution</dt><dd>{E(b["format_detail"])} <i>{E(b["production"])}</i></dd>
        <dt>Structure</dt><dd><ol>{beats}</ol></dd>
        <dt>Pacing</dt><dd>{E(b["pacing"])}</dd>
        <dt>Captions</dt><dd>{E(b["captions"])}</dd>
        <dt>Graphics</dt><dd>{E(b["graphics"])}</dd>
        <dt>Offer</dt><dd>{E(b["offer_mechanism"])}</dd>
        <dt>Proof</dt><dd>{E(b["proof_used"])}</dd>
        <dt>CTA</dt><dd>{E(b["cta"])}</dd>
        <dt>Why it works</dt><dd>{E(b["why_it_works"])}</dd>
        <dt>Borrow for {E(syn["client"])}</dt><dd>{E(b.get("reusable_for_client"))}</dd>
      </dl>
      {f'<details class="tx"><summary>Full transcript</summary><p>{E(m["transcript"])}</p></details>' if m.get("transcript") else '<p class="note">No transcript available (long video); see frames and ad copy.</p>'}
      <a class="lib" href="{E(m["library_url"])}" target="_blank" rel="noopener">Open in Meta Ad Library ↗</a>
    </details>
  </div>
</article>'''

    formats = "".join(f'''<section class="format" id="{f["id"]}">
  <header><span class="fid">{f["id"]}</span><h3>{E(f["name"])}</h3></header>
  <p class="ev">{E(f["evidence"])}</p>
  <p>{E(f["why"])}</p>
  <div class="timing"><span class="lbl">Timing template</span>{E(f["timing"])}</div>
  <div class="chips">{"".join(chip(r) for r in f["refs"])}</div>
</section>''' for f in syn["formats"])

    picks = "".join(f'''<tr><th scope="row">{E(p["concept"])}<small>the copywriter: {E(p["writer_format"])}</small></th>
<td><b>{E(p["pick"])}</b><p>{E(p["reason"])}</p><div class="chips">{"".join(chip(r) for r in p["refs"])}</div></td></tr>''' for p in syn["picks"])

    F = {f["id"]: f for f in syn["formats"]}
    li = lambda xs: "".join(f"<li>{E(x)}</li>" for x in xs)
    HF = hook_formulas.load()

    def hook_card(h):
        hf = HF.get(h["id"], {})
        conf = h.get("confirm") or []
        conf = [conf] if isinstance(conf, str) else conf
        if not h.get("hooks"):
            return ""
        body = f'<ul class="hooklist">{"".join(f"<li>“{E(x)}”</li>" for x in h["hooks"])}</ul>'
        return f'''<section class="format hookf" id="hook-{E(h["id"])}">
  <header><span class="fid">{E(h["id"])}</span><h3>{E(hf.get("name", h.get("name", "")))}</h3></header>
  <div class="timing"><span class="lbl">Formula</span>{E(hf.get("formula", ""))}</div>
  <div><span class="lbl">Alternative for {E(syn["client"])}</span>{body}</div>
  {f'<p class="ev">Built from: {E(h["built_from"])}</p>' if h.get("built_from") else ""}
  {f'<p class="ev">Fits: {E(h["fits"])}</p>' if h.get("fits") else ""}
  {f'<div class="warn"><span class="lbl">Confirm with client</span><ul>{li(conf)}</ul></div>' if conf else ""}
</section>'''

    hooks = "".join(hook_card(h) for h in syn.get("hooks", []))

    def hook_lines(s):
        """A slot's proposed hooks as list items: 'H2 Promise: “…” (confirm …)'."""
        return "".join(f'<li><b>{E(h["id"])} {E(HF.get(h["id"], {}).get("name", ""))}:</b> “{E(h["hook"])}”'
                       + (f' <span class="note">Confirm: {E(h["confirm"])}</span>' if h.get("confirm") else "") + "</li>"
                       for h in s.get("proposed_hooks", []))

    def slot(s):
        f = F[s["format"]]
        alt = f' <span class="alt">alt: {s["alt_format"]} {E(F[s["alt_format"]]["name"])}</span>' if s.get("alt_format") else ""
        vids = "".join(f'''<figure><video src="v/{r}.mp4" poster="t/{r}.jpg" controls preload="none" playsinline></video>
<figcaption><a href="#{r}">{E(media[r]["page_name"])}</a> · {media[r]["days_live"]}d live</figcaption></figure>''' for r in s["refs"])
        return f'''<article class="slot" id="ad{s["n"]}">
  <header><span class="sn">Ad {s["n"]}</span><div><h3>{E(s["concept"])}</h3><code>{E(s["code"])}</code></div>
  <span class="fpill">{f["id"]} {E(f["name"])}</span>{alt}</header>
  <div class="sgrid">
    <div class="refs">{vids}</div>
    <div class="sbody">
      <div><span class="lbl">Angle (from the copy brief)</span><p>{E(s["angle"])}</p><p class="vh">{E(s["writer_hook"])}</p></div>
      {f'<div><span class="lbl">Alternative hooks (hook formulas, optional)</span><ul class="hooklist">{hook_lines(s)}</ul></div>' if s.get("proposed_hooks") else ""}
      <div><span class="lbl">Beat structure (the writer supplies the words)</span><p>{E(f["timing"])}</p></div>
      <div class="two"><div><span class="lbl">Shot list</span><ul>{li(s["shots"])}</ul></div>
      <div><span class="lbl">Edit goals</span><ul>{li(s["edit"])}</ul></div></div>
      <div class="warn"><span class="lbl">Watch-outs</span><ul>{li(s["watch"])}</ul></div>
    </div>
  </div>
</article>'''

    slots = "".join(slot(s) for s in syn.get("slots", []))

    # ---- Brief tab: the copywriter's copy brief, cleaned up, with each ad's references and production notes ----
    br = syn.get("brief")
    slot_by = {}
    for s in syn.get("slots", []):
        slot_by[s.get("code")] = s
        slot_by[s.get("n")] = s

    def items(xs, ordered=False):
        tag = "ol" if ordered else "ul"
        return f"<{tag}>" + "".join(f"<li>{E(x)}</li>" for x in xs) + f"</{tag}>"

    def sec(s):
        h = f'<h2>{E(s["heading"])}</h2>' if s.get("heading") else ""
        intro = f'<p>{E(s["intro"])}</p>' if s.get("intro") else ""
        body = items(s["items"], s.get("ordered")) if s.get("items") else ""
        quotes = "<ul>" + "".join(f'<li class="quote">"{E(q)}"</li>' for q in s["quotes"]) + "</ul>" if s.get("quotes") else ""
        subs = "".join(f'<h3>{E(x["heading"])}</h3>' + (f'<p>{E(x["intro"])}</p>' if x.get("intro") else "")
                       + (items(x["items"], x.get("ordered")) if x.get("items") else "") for x in s.get("subsections", []))
        return f'<section class="bsec">{h}{intro}{body}{quotes}{subs}</section>'

    def ref_links(refs):
        return ", ".join(f'<a href="#{r}">{E(media[r]["page_name"])}</a>' for r in refs if r in media)

    def ad_card(a):
        s = slot_by.get(a.get("code")) or slot_by.get(a.get("n")) or {}
        f = F.get(a.get("format") or s.get("format"), {})
        vids = "".join(f'''<figure><video src="v/{r}.mp4" poster="t/{r}.jpg" controls preload="none" playsinline></video>
<figcaption><a href="#{r}">{E(media[r]["page_name"])}</a> · {media[r]["days_live"]} days live</figcaption></figure>''' for r in s.get("refs", []) if r in media)
        ph = f'<dt>Alternative hooks</dt><dd><ul class="hooklist">{hook_lines(s)}</ul></dd>' if s.get("proposed_hooks") else ""
        fields = "".join(f"<dt>{E(k)}</dt><dd>{E(v)}</dd>" + (ph if k == "Hook direction" else "") for k, v in a.get("fields", []))
        if ph and not any(k == "Hook direction" for k, _ in a.get("fields", [])):
            fields += ph
        if f:
            fields = f'<dt>Format</dt><dd>{E(f["name"])}</dd>' + fields
        prod = ""
        if s:
            prod = f'''<details class="prod"><summary>Beat structure, shot list and edit goals</summary>
  <div class="sbody">
    <div><span class="lbl">Beat structure (the writer supplies the words)</span><p>{E(f.get("timing", ""))}</p></div>
    <div class="two"><div><span class="lbl">Shot list</span><ul>{li(s.get("shots", []))}</ul></div>
    <div><span class="lbl">Edit goals</span><ul>{li(s.get("edit", []))}</ul></div></div>
    <div class="warn"><span class="lbl">Watch-outs</span><ul>{li(s.get("watch", []))}</ul></div>
  </div></details>'''
        return f'''<article class="bad" id="ad{a["n"]}">
  <header><span class="sn">Ad {a["n"]}</span><h3>{E(a.get("name", ""))}</h3><code>{E(a.get("code", ""))}</code></header>
  <div class="sgrid"><div class="refs">{vids}</div>
  <div><dl class="bfields">{fields}</dl>{prod}</div></div>
</article>'''

    if br:
        glance = "".join(f"<tr><th>{E(k)}</th><td>{E(v)}</td></tr>" for k, v in br.get("at_a_glance", []))
        overview = "".join(f'''<tr><td><a href="#ad{a["n"]}">{a["n"]}</a></td><td>{E(a.get("name",""))}</td><td>{E(a.get("concept",""))}</td>
<td>{E(F.get(a.get("format") or (slot_by.get(a.get("code")) or {}).get("format"), {}).get("name", ""))}</td>
<td>{ref_links((slot_by.get(a.get("code")) or slot_by.get(a.get("n")) or {}).get("refs", []))}</td></tr>''' for a in br.get("ads", []))
        doc = f'<p class="footnote">Editable master: <a href="{E(br["doc_url"])}" target="_blank" rel="noopener">the copywriter\'s copy brief (Google Doc)</a>. If they differ, the Google Doc wins.</p>' if br.get("doc_url") else ""
        brief_html = (f'<p class="offer">{E(br.get("meta_line", ""))}</p>{doc}'
            + (f'<section class="bsec"><h2>At a glance</h2><div class="tablewrap"><table class="glance"><tbody>{glance}</tbody></table></div></section>' if glance else "")
            + "".join(sec(s) for s in br.get("sections", []))
            + f'<section><h2>The ads</h2><div class="tablewrap"><table class="overview"><thead><tr><th>Ad</th><th>Name</th><th>Concept</th><th>Format</th><th>Reference ads</th></tr></thead><tbody>{overview}</tbody></table></div></section>'
            + '<div class="slots">' + "".join(ad_card(a) for a in br.get("ads", [])) + "</div>"
            + "".join(sec(s) for s in br.get("after_ads", []))
            + (f'<p class="footnote">{E(br["footnote"])}</p>' if br.get("footnote") else ""))
    else:
        brief_html = ""

    ca = syn.get("client_ads")
    if ca:
        tiles = "".join(f'''<li><a href="{E(x.get("anchor") or x.get("library_url", "#"))}"{" target='_blank' rel='noopener'" if not x.get("anchor") else ""}>
  <span class="cd">{x["days_live"]}d</span><span class="ct"><b>{E(x.get("title") or "")}</b><em>{E(x.get("note") or "")}</em></span></a></li>''' for x in ca.get("longest", []))
        client_sec = f'''<section id="client-ads"><h2>Their current ads</h2>
  <p class="cstat">{E(ca.get("summary", ""))}</p>
  <div class="cols"><div><span class="lbl">Longest-running (days live)</span><ul class="cads">{tiles}</ul></div>
  <div class="warn"><span class="lbl">Ask the client</span><ol class="qs">{li(ca.get("questions", []))}</ol></div></div>
</section>'''
    else:
        client_sec = ""
    shoot = li(syn.get("global_shoot", []))
    sat = "".join(f'<li><b>{E(s["flag"])}</b><span class="who">{E(s["who"])}</span><span>{E(s["advice"])}</span></li>' for s in syn["saturation"])
    heads = "".join(f"<li>{E(h)}</li>" for h in syn["headline"])
    ws = "".join(f"<li>{E(w)}</li>" for w in syn["white_space"])
    cards = "".join(card(r) for r in refs)
    n_dir = sum(media[r]["relation"] == "Direct competitor" for r in refs)
    n_own = sum(media[r]["relation"] == "Client's own" for r in refs)

    page = (pathlib.Path(__file__).parent / "reel_template.html").read_text()
    for k, v in {"CLIENT": E(syn["client"]), "OFFER": E(syn["offer"]), "SNAPSHOT": syn["snapshot"],
                 "METHOD": E(syn["method"]), "HEADLINES": heads, "FORMATS": formats, "PICKS": picks,
                 "HOOKS": hooks, "HOOKSHIDDEN": "" if hooks else " hidden",
                 "SATURATION": sat, "WHITESPACE": ws, "SLOTS": slots, "BRIEF": brief_html, "BRIEFHIDDEN": "" if br else " hidden",
                 "STAMP": ("Brief · " if br else "Market research · ") + "updated " + syn["snapshot"], "CLIENTADS": client_sec, "SHOOT": shoot, "CARDS": cards, "N": str(len(refs)),
                 "NDIR": str(n_dir), "NOWN": str(n_own), "NADJ": str(len(refs) - n_dir - n_own),
                 "SLOTSHIDDEN": "" if syn.get("slots") else " hidden", "OWNHIDDEN": "" if n_own else " hidden"}.items():
        page = page.replace("{{" + k + "}}", v)
    (c / "reel" / "index.html").write_text(page)
    print("wrote", c / "reel" / "index.html")


if __name__ == "__main__":
    main()
