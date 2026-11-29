# Rasta Bolo: spec

Say the way to your door; send a checked, step-by-step card.

## Flow
1. Resident taps the mic and speaks the route (Hindi, English, Hinglish).
2. Rules extract: start landmark, ordered turns, house description, floor, extra note. Nothing invented.
3. Missing start / movement / house: one spoken question at a time.
4. Numbered read-back. "haan" confirms; "nahin" then "step do" then new words; "phir se"; "naya" (asks first).
5. Confirmed card: share on WhatsApp or copy link. Card lives after # in the link; no backend.
6. Visitor: large steps, listen, next, repeat.

## Errors
6 s silence; empty result; two failures show buttons and typing; mixed script; unknown names kept as heard; self-correction takes the last choice; turn with no side is asked; mic denied or unsupported gives typing. Never listen while speaking. Nothing shared unconfirmed.

## Design direction
Indian roadside milestone: yellow cap, white body, ink text, sign-green for confirmed. The route is drawn as a road with numbered milestones. One thumb-sized mic. No web fonts, no stock gradients.

## Rubric for the evaluator (1-10, pass 7, none below 6)
Functionality 0.35, Design 0.25, Craft 0.25, Originality 0.15.

## Out of scope
GPS, maps, accounts, server storage, other languages.
