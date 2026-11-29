# Changelog

## 0.1.0 (29 November 2026)

### Added
- Extraction rules for Hindi, Roman Hinglish and English directions, without needing punctuation.
- Voice dialog: follow-up questions, read-back, step correction, confirm, restart.
- Browser speech in and out, with silence, noise, permission and network handling.
- Share link, WhatsApp message, visitor view, saved last card.
- Milestone-and-road visual design.
- Static server, Dockerfile, compose file, unit tests.

- Round 2 theme and rules recorded.
- GitHub workflows: tests plus Docker check, and a Pages live link.

- Guided mode: one question at a time (start, each turn, house).

- Hands-free visitor mode and an optional location pin with a Google Maps link.

- Screenshots in the README.

### Fixed after evaluation 2 (failed at 6.05/10)
- House descriptions lost words; guided "more turns?" could trap the speaker; natural "yes" replies were rejected.
- "left, no right" without a pause kept both turns; a floor can now be added at review.

### Fixed after evaluation 1 (failed at 5.45/10)
- A card the speaker rejected ("not correct") could be confirmed.
- Rejected sides ("left mat lena") became turns.
- Replies like "haan" or "pata nahi" became house or place names.
- A corrected floor kept the old value; over-long cards failed only after confirmation.
- Stale microphone callbacks, lost keyboard focus, hidden error messages, step choice by voice, language switching, visitor language.

### Fixed during the build
- "left, no right" lost the correction when punctuation split it.
- The road line was drawn over the milestones.
- The step animation replayed on every redraw.
