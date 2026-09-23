# studio-white — "Studio White"

A general talking-head style for any creator, client or offer. Drew named it on 2026-10-19. It comes from an IG creator-tutorial reel (frames, transcript and cut list in [`reference/`](reference/)).

**What it looks like:**
- **Hook:** big heavy white words at the top, one per beat, with key words in neon lemon. Cuts about every second, a whip blur, and a blur push on the first word.
- **Body:** quiet one-word white captions on the chest.
- **White pages:** each section cuts to white. The speaker sits in a framed card under a black title, a glowing caps headline builds inside the card, and an italic subline types on.
- **Lists:** one page per item, a black header with that item's example clip in a card, and icon pops.
- **Montage:** fast cutaways of the same creator in other places.
- **Sound:** an SFX on every text, overlay and page event, each with its own texture, over a light upbeat bed. The ending can loop back into the hook.

- **Look:** [`STYLE-GUIDE.md`](STYLE-GUIDE.md) · tokens [`tokens.css`](tokens.css) · spec [`style.json`](style.json)
- **Status:** master built 2026-10-19 from an agency ad ("Real Creators", ad 05). Template in [`template/`](template/) (`build.py`, `prep.py`, `pipeline.py`, `render.sh`, `ads.example.json`, fonts, SFX). Storyboard v1 is waiting for Drew's approval, and no final has been rendered yet.

## Building an ad
1. Copy `template/` into a new kit under `projects/` (see [`template/README.md`](template/README.md)). Load `ad-editing-base` as well.
2. Before building, mark these in the plan: the hook sentence and its 1–2 lemon key words, section breaks (white pages), list items (header + example card), montage spans (same-creator clips only), and whether it loops (organic) or ends on a CTA (ad).
3. Storyboard first (`scripts/storyboard.py`), then render.
