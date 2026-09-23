# Studio White — style guide

General talking-head style for any creator, client or offer. Drew named it on 2026-10-19. It comes from a reference reel: an IG "make your talking heads less boring, part 2" tutorial. Frames are in [`reference/`](reference/), and the reel's transcript and cut list are in `reference/ref-*.txt`. All sizes are in a **1080×1920** frame.

**The idea:** a warm, natural talking head carries the video. Bold sans type does the shouting: big words at the top during the hook, one quiet word at a time on the chest in the body. Every new section cuts to a clean **white page**, where the footage drops into a framed card under a heavy black title. Pacing is fast, with a cut about every 1.5 s, and every visual event gets its own sound.

---

## 1. Captions

There are two modes. The hook uses mode A, then the video switches to mode B for the rest.

### A. Hook words (first ~3–4 s, and again in the loop ending)
- **One word at a time**, large, **top of frame**: cap top at y≈170–200, centred, inside the 90 px safe margins.
- Font: heavy grotesk. Inter Tight 800, or SF Pro Display Bold / Helvetica Neue Bold if licensed. Size 170–200 px, tracking −0.035em, line-height 0.9.
- Colour: white `--hook`. **The 1–2 key words of the hook go neon lemon `--key` (#EEFF1F)**. In the reference those were "talking heads".
- Shadow: a soft drop only, `0 6px 24px rgba(0,0,0,.35)`. No outline, no plate (a plate is fine when the background is bright, per the caption-legibility rule).
- In: a hard cut on the word's first frame, with a 2-frame scale 1.06→1.0. Out: a hard cut to the next word. No fades.
- Each word holds until the next one starts. Two short words can share a slot ("how to", "where I").
- The hook words sit **over the head, never on the face**. If the face sits high, push the speaker down 8–12% or scale them to 92%.

### B. Body captions (everything after the hook)
- **One word, sometimes two short ones**, centred on the **chest** at y≈960–1060, chosen with face tracking to sit 120–220 px below the chin.
- Font: Inter 500 (medium), 72–84 px, tracking −0.02em, white. Same soft shadow plus a tighter `0 1px 3px rgba(0,0,0,.5)` for crisp edges.
- No karaoke dimming, no colour pops, no animation beyond a hard cut on each word. Quiet on purpose, so the hook and the white pages stand out.
- Captions stay at the same chest position over cutaway B-roll. They don't jump around.
- When a white page is up, the body caption hides. The page title carries the beat.

## 2. Text hooks and section titles

| Element | Look | When |
|---|---|---|
| **Hook words** | See 1A above | First sentence of the ad, word by word |
| **Glow headline in a card** | White bold caps (Inter Tight 800, 110–130 px) **inside** the framed card, top-left aligned, outer bloom `0 0 18px rgba(255,255,255,.85), 0 0 48px rgba(255,255,255,.45)`. Builds **one word at a time** with a blur-in (8 px→0, 6 frames), so "3" → "3 LEVELS" → "3 LEVELS OF HIGH PERFORMING". The next chapter replaces it ("Level 1") | A list or framework intro ("3 levels of…", "Level 1") |
| **White-page title** | Black `--ink` heavy grotesk (Inter Tight 800, 130–150 px, −0.045em) centred on full white. An optional italic subline (Inter 400 italic, 44 px, `--ink-soft`) **types on letter by letter**, ~18 ms per letter | Naming a new idea ("Verbal Hook", "Sound") |
| **List header + example card** | Black title at the top (y≈90–230, Inter Tight 800, 120–140 px), with an example clip in a card beneath it (§3). One page per list item, swapped with a hard cut. The title changes and the card swaps to that item's example | Lists ("Intro text / Overlays / Transitions / Visual examples") |
| **Icon pop** | App/brand icon, ~360 px rounded square, soft drop shadow `0 18px 40px rgba(0,0,0,.25)`, scale 0→1.08→1 over 8 frames, centred on white under a list header | When a tool, app or logo is named |

The title font is the same family everywhere (white on footage, black on white). Never add a second display face.

## 3. Layouts

- **Full frame (default):** the speaker fills 9:16, natural framing at chest level. Punch-ins of 1.0 → 1.12 on emphasis sentences, cut-to-cut and never animated.
- **White page + framed card:** a white `--page` background with the footage in a card that is **78–84% of frame width**, portrait 3:4 to 9:14, square corners (radius 0–6 px), no border, a very soft shadow `0 20px 60px rgba(0,0,0,.08)`. The card is centred, with its top at y≈250 when there's a list header and y≈110 when there isn't. The speaker keeps talking in the card, so this follows the "speaker stays on screen" rule.
- **"From this → to this" demo:** for before/after or boring/better beats. The boring version plays small in the framed card on white ("this"), then a hard cut takes the better version full frame ("to this").
- **Creator montage cutaways:** on a list of activities or "welcome to my series" beats, cut 3–6 full-frame clips **of the same creator** in other settings (driving, walking, with friends) at 0.5–1.2 s each. Body captions continue over them. ⚠ Drew's standing rule is no full-frame B-roll that hides the speaker. These are only OK because the speaker is in every clip. **Any other B-roll goes in the framed card or a split, never full frame.** Confirm per client.

## 4. Transitions and effects

Hard cuts are the default. Each of these is used once or twice per ad, never on every cut:
1. **Whip blur:** 4–6 frames of directional motion blur (or a real camera whip) between speaker and montage. Used twice in the reference hook.
2. **Hand-swipe wipe:** the speaker swipes a hand across the lens, then hard cut to the white page or card. Plan it at the shoot; otherwise fake it with a whip blur.
3. **Blur push:** the hook word lands while the frame pushes in 1.0→1.08 through a 6-frame defocus (blur 10 px→0). Used once, on the opening.
4. **Cut to white:** speaker → white page, 2-frame white flash (opacity 0.6→0) and the card scales 1.04→1.0 over 6 frames.
5. **Stutter:** 3 hard cuts in 3 frames (repeat, black, white) as an accent into a new section. Use it once per ad at most.
6. **Loop ending:** the last beat cuts back into the opening hook sentence, cutting off mid-word, so the reel replays seamlessly. Use it on organic/content reels. For ads with a CTA it's optional: ask, since a CTA usually ends the ad.

No colour grade beyond what the footage has (Drew's no-grade rule). The reference footage is warm tungsten interior, lifted shadows, natural skin.

## 5. Pacing

- Average shot about **1.4–1.5 s**: the reference had 27 cuts in 39 s. In the hook, a cut about **every 1.0 s**.
- Tight jump cuts: speech gaps ≤ 0.25 s, with 0.35 s allowed once or twice for breath.
- Every 5–8 s something changes layout: montage, white page, card, list page.

## 6. Sound

**Music:** an upbeat, light pop/indie bed, present but under the voice: about 12–15 dB under speech, ducked a further 3 dB under dense talking. One track, no drops.

**SFX:** the reference creator's own rule is to put sound on **intro text, overlays, transitions (if needed), and visual examples**. Do that, with a different texture on each hit (no-repeated-hits rule):

| Event | Sound (from `Video Production/reel-kit/audio/sfx` or a kit's `sfx/`) | Level |
|---|---|---|
| Hook words | Soft `tick`/`click` on the first hook word only, or alternate `click`/`pop` on 2–3 key words. Not on every word | −22 dB |
| Montage / whip cuts | `whoosh-deep` or `whoosh-cine` (low). **Never** the airy whoosh, whoosh-soft or whoosh-long | −18 dB |
| Cut to a white page / card in | `impact-low` or `boom-low` (the reference had a 59–64 Hz boom here) | −16 dB |
| White-page title | `drum-hit` or `stamp`, short | −18 dB |
| Typed subline | `typing`, trimmed to the letter-on time | −26 dB |
| Icon / logo pop | `pop` | −18 dB |
| Glow headline words | `key` or `click` on the first word, one `impact-low` on the last word | −22 / −18 dB |
| Hand-swipe wipe | `whoosh-deep` + `impact-low` on the cut | −18 / −16 dB |

Banned: chime, ding, shimmer, sparkle, riser-to-chime, airy whooshes. Final mix −14 LUFS, true peak −1.5.

## 7. Rules carried in

- No graphics over faces. Hook words go over the head; if there's no headroom, scale the speaker down.
- Caption legibility: if a bright background sits behind a white word, add a soft dark backing (70%).
- Real footage first. AI B-roll only for uncovered beats, at most one per ad, always inside a card.
- The style wins on visuals; `ad-editing-base` covers cut, B-roll sourcing and category rules.
