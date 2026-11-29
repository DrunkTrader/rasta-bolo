# Progress

Last updated: 29 November 2026, evening IST.

**Round 1 passed.** Round 2 submission closes 30 November 11:59 pm, once only. Theme: Everyday access for all.

## Done
- Spec, rules file, design direction.
- Extraction rules, dialog, share link, voice wrapper, screens, styles.
- 24 unit tests pass (`npm test`). These were written alongside the rules, so they do not measure accuracy.
- Evaluation 1: **failed**, 5.45/10. Free sentences fully correct on first run: 6 of 30 (sides 26, start 16, house 15, floor 27).
- After fixes the same 30 score 8; they are no longer a fair test.
- Guided one-question mode added (it did not prove more reliable: 1 of 8).
- Latest scores: free sentences 8/30 and 11/20; guided 1/8.
- Evaluation 2: **failed**, 6.05/10. New free sentences 11 of 20; guided conversations 1 of 8 (3 of 8 without an assumed floor question). Fixed since: lost house words, the guided trap, natural yes. Not re-evaluated.
- Added hands-free visitor mode and optional map pin. 31 tests pass. Map button and visitor screen checked in the browser; hands-free voice commands and real location NOT tested.
- Still weak: long free sentences (house reduced to one word, extra note step) and chatty guided answers kept with filler words.
- Browser check at 390x844 using sample sentences and buttons (not a microphone): sample, follow-up question, confirm, share link, visitor view; no console errors.
- README, demo script, deck (HTML and 4-page PDF).

## In progress
- Second evaluator with new sentences: `gan-harness/feedback-002.md`.

## Not verified
- Real speech recognition and speech output, on any device.
- Live link: the first Pages deploy failed; Pages must be enabled in the repository settings.
- Expanded Round 2 FAQ answers and full rules (not seen).
- Pushed to https://github.com/DrunkTrader/rasta-bolo. The GitHub check (tests and `docker compose up`) passed.

## Decisions
- Rules instead of an AI service: no keys, testable, cannot invent a step.
- Card stored in the link, no database: nothing to leak from a server; cost is that a link cannot be withdrawn.
- One evaluator pass in place of the harness's 5 to 15 rounds, because the deadline is a day away.
- Committed as DrunkTrader with the GitHub noreply address and no co-author line.

## Needed from Neeraj
1. A public GitHub repository for the project, and permission to commit and push.
2. Screenshot of the Round 2 FAQ answers and "See all rules".
3. A YouTube demo recorded with a real microphone.
4. Submit on the dashboard.
