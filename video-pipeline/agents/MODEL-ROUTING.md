# Model routing for video work

A summary of the cost policy in the original system map (section 8), kept to the routing rules. The idea: the expensive model does the work that needs taste, and cheaper models (or a non-LLM classifier) do everything else.

> **Status (2026-11-10):** the speed revert switched off the PreToolUse hook that blocked video commands in the main chat, and the chat-note router. The scripts were kept, the hooks are not wired in. Edits now run in one chat, start to finish. The agents below are optional help for parallel renders and long QA, not a required hand-off. Everything below describes the policy and the roles; it is not currently enforced by code.

## Tiers

| Tier | Model | Used for | Agent file |
|---|---|---|---|
| Creative | Opus | Creative direction, the master-ad plan, hook and story structure, style decisions, reading vague feedback, and building graphics (compositions, motion, overlays, caption design, transitions) | main session + `video-builder.md` |
| Fix / review | Sonnet | Targeted fixes from QA or client notes, caption review against the transcript, frame and contact-sheet review, writing VERIFY.md | `video-fixer.md`, `video-qa.md` |
| Mechanical | Haiku | ffprobe, HLG to SDR, ffmpeg encode and concat, running transcription and cut scripts, lint, validators, file operations | `video-ops.md` |
| Decide | Jev (TypeSafe, a calibrated decision model, not an LLM) | Yes/no and pick-one calls on text with a confidence score: first-pass take selection and filler cuts, routing client notes and gate failures, claim flags. Unsure items go back to the main session | `jev_steps.py` in `../scripts` |

## Rules

1. Graphics quality is Opus's job. Never move a new graphics build to Sonnet to save money.
2. After the build, fixes go to Sonnet. Escalate back to Opus only when a fix needs new graphics or a design change.
3. Opus and Sonnet do not transcribe, encode, lint, move files or re-run validators.
4. QA routes each failure: mechanical to `video-ops`, fix or caption to `video-fixer`, graphics or design to `video-builder`.
5. Record the model used per stage in VERIFY.md.
6. Jev goes first on take choice. Opus then reads only the plan's `review` items. On 12 past ads, Jev's take plan agreed with Opus's hand cuts on 97% of words (a figure from the original notes; it was measured on that set, not a held-out one).
7. Enforcement (2026-11-06 to 2026-11-10): a PreToolUse hook blocked ffmpeg, render, transcribe and validator commands in the main chat and pointed them to `video-ops`. It was removed on 2026-11-10 because it slowed edits down. An audit of one month had shown the main Opus chat was 76% of usage, only 41 of 97 video chats used a video agent, and about half of Opus's video spend was it running these commands itself. That cost problem was real; the fix was judged not worth the friction.
8. Jev is advisory everywhere. `prep_check` writes a take plan and a claim list; every gate calls `route_failure`. A Jev outage never blocks a cut or a gate. Jev is not used for B-roll choice (it scored 54% and 41% on the two B-roll tasks), which stays with Opus.

## Why this design

Cost came mostly from the biggest model doing mechanical work in a long conversation that it re-reads on every message. Routing moves that work to cheap seats and keeps the main chat for planning and writing. The honest result: the policy is sound, but a hard block in the tool layer made the work slower, so it is now guidance rather than a wall.
