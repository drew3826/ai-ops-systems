# Daily Leads: morning runbook

Run these steps in order every morning. The output is **3–5 researched leads** in the Google Sheet plus `runs/<date>/BRIEF.md`.
Read `PROFILE.md` first. Budget: **$5/day hard cap**, about $1–2 is typical. `lib.py` stops calls once the cap is hit.

Scripts live in `scripts/`. Run each one from that folder. Set `LEADS_DATE=YYYY-MM-DD` to redo an earlier day.

## 1. Discover (~$0.30, ~2 min)
`python3 d1_discover.py` pulls LinkedIn posts (hiring and pain signals), Google Jobs (remote) and LinkedIn Jobs.
It skips anything already seen (`seen.json`) and anything in `blocklist.txt` (off-limits names), and writes `runs/<date>/hits.jsonl`.

## 2. Filter with Jev (free-ish, ~15 s)
`python3 ../../../jev-decisions/jev.py run lead_triage --jsonl ../runs/<date>/hits.jsonl --out ../runs/<date>/triage.jsonl --workers 16`
Then run `python3 d2_shortlist.py`. It drops target ≤ 0.2, job seekers and commentary, and roles clearly under the floor, then ranks the rest into `shortlist.md`.

## 3. Pick 6–8 candidates (Claude, by hand)
**What matters most to Drew is a signal that there is a real problem.** Favor items where the post or job description admits the pain itself. Examples:
- "ROAS is a fraction of its peak"
- "the founder is done carrying the operating seat"
- "growth has outpaced the operating system"
- a founder describing their own bottleneck

Skip "pain" posts written by consultants, coaches or vendors who describe a problem to sell their service. Those are ads, not signals.
Read `shortlist.md`. Pick the ones most likely to be **a real problem + a person with pull + good money**. Prefer:
- founder/exec posts in their own words over listings
- founder-led, growing companies that spend on paid ads, agencies and media companies
- posted pay ≥ $160K, equity or profit share

Skip:
- big companies with a gated process
- duplicates of earlier days (check the sheet's Company column)
- spammy multi-city listings (e.g. the same COO role posted in 6 cities)

Write `runs/<date>/candidates.json` (fields in the `d3_research.py` docstring). Give a domain when you know it, and the person and their LinkedIn URL when the post names them.
For listings, set `hm_hint` to the likely hiring manager (founder/CEO for CoS/COO; COO for an ops head; CMO/founder for growth).

## 4. Research (~$0.05–0.10 per lead, ~3 min)
`python3 d3_research.py` writes `research/<slug>.md` per lead: the person, email (verified or public), LinkedIn/X/IG, their last ~30 LinkedIn posts, X posts, podcasts, interviews and articles, Reddit, news, and live Meta ads.
**Check the person is right.** The resolver sometimes picks the wrong person or company (e.g. a sister company's founder).
If it's wrong, fix `candidates.json` (set `person` / `person_linkedin`), delete `research/.<id>.done`, and rerun with `python3 d3_research.py <id>`.

## 5. Grade the signal and write the brief (Claude)
For each lead, read its `research/*.md`. Decide:
- **Signal: Strong.** The person has publicly talked about this problem or goal in their own words: posts, a podcast, an interview or a question, before or after the job post.
- **Signal: Medium.** The company shows the pain (growth numbers, funding, hiring spree, ads running, the JD reads like a pain confession) but the person hasn't said it themselves.
- **Weak:** only a listing. **Drop it.** Don't put Weak leads in the brief or the sheet.
- **Priority:**
  - **A** = Strong signal + money (≥ $160K or real upside) + reachable person
  - **B** = one of those is soft
  - **C** = worth a slow touch or advisory only

Keep the best **3–5** (Strong first). Grade strictly: the question is whether this person is visibly trying to solve the problem, or the job is just a formality. For each, write in `BRIEF.md`:
- **Header:** person, title, company, priority, signal, lead type, comp/upside, and links (role, email, LinkedIn, X, IG).
- **What they're trying to solve:** 2–3 sentences in plain words, built from the JD *and* what they've said.
- **Evidence:** dated bullets with links, each marked *before* or *after* the job post. Quote at most a short phrase.
- **Angles (2–3), all help-first:** for each, give the "I saw / heard…" reference point, what Drew could give them, and why it matters to them.
- **Mock-up / suggestion ideas:** concrete things Drew could make, e.g. "a one-page creative-ops intake + QA flow for a 200-person UGC team" or "a show-rate scorecard for their sales calls". Say what's in it.
- **Best channel:** where they're most active, plus any watch-outs.

**Never write the email or DM.** Drew writes those himself.
Don't invent facts or numbers. Every claim about the person needs a link from the research.

## 6. Update the tracker
Add one row per kept lead to the Google Sheet **"Daily Leads Tracker"**:
- spreadsheet id `SHEET_ID_PLACEHOLDER`, tab `Leads`
- columns A–Z in header order
- Status = `New`; leave the contact, follow-up and reply columns empty
- Keep cells readable: bullets separated with " • ", links in full

Also check the sheet for rows with Status `Contacted` whose Date contacted is 4 or 10 days ago.
List them at the top of `BRIEF.md` under **Follow-ups due**, each with one fresh thing found in the research or a new post since contact. (To check for new posts, a quick `treg.linkedin.user.posts` on their URL is fine.)

## 7. Finish
End with: kept N leads (A/B/C), spend today, and the sheet link. Add anything that broke.
