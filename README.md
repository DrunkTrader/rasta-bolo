# Rasta Bolo · रास्ता बोलो

**Say the way to your home once; send a checked, step-by-step card.**

For India Runs on Voice (Scaler x Wispr Flow), Round 2. Theme: **Everyday access for all**. Instead of typing an address and repeating directions on calls, the resident speaks them once. For residents whose homes are found by landmarks, and the people trying to reach them.

**Live:** https://drunktrader.github.io/rasta-bolo/

## Screenshots

| Start | Asks, never guesses | Reads it back |
|---|---|---|
| <img src="docs/screenshots/1-home.png" width="250" alt="Home screen with the prompt to speak the route and three examples"> | <img src="docs/screenshots/2-asks-left-or-right.png" width="250" alt="The app asking whether to turn left or right"> | <img src="docs/screenshots/3-read-back.png" width="250" alt="Numbered steps shown for the speaker to confirm"> |

| Share the confirmed card | Visitor: hands-free and map |
|---|---|
| <img src="docs/screenshots/4-share.png" width="250" alt="WhatsApp, copy link and optional location buttons"> | <img src="docs/screenshots/5-visitor.png" width="250" alt="Visitor view with Google Maps button, hands-free button and steps"> |

Captured from the running app with sample sentences. The map location is an example in central Delhi, not a real home.

## Judging quick start

```bash
docker compose up --build     # or: npm install && npm run build && npm start
```

Open http://localhost:3000 in **Chrome**. No keys, no account. Tap one of the three examples (no microphone needed), then try the mic.

## The problem

A written address often does not say which turn to take. The visitor calls from the nearby landmark and the resident explains again. (Our assumption from everyday experience; not yet measured with users.)

## Voice flow

1. Tap the mic, speak the route in Hindi, English or a mix.
   Or tap **Ask me one question at a time**: start, each turn, then the house.
2. The app asks, aloud, only for what is missing: the start, a turn's side, or how to know the house.
3. It reads numbered steps back. "हाँ" confirms. "नहीं" then "step do" then the new words changes one step. "फिर से" repeats; "नया" starts over after a yes.
4. Send the card on WhatsApp or copy the link. Optionally add your location first, which gives the visitor a Google Maps link.
5. **Hands-free for the visitor:** tap once, then say "agla", "pichla", "phir se", "pahunch gaya" or "ruko". A rider need not touch the phone again. (Not yet tested on a real road.)

## When things go wrong

| Case | What happens |
|---|---|
| Silent for 6 seconds, or noise | Says so and waits for another try |
| "left nahin right" | Takes the last choice, then reads it back |
| "mudo" with no side | Asks left or right; never guesses |
| Two failed tries on a turn | Large Left / Straight / Right buttons |
| Mic denied or unsupported | Typing and buttons |
| Place names | Kept as heard, highlighted to check |
| App is speaking | Mic disabled |
| Damaged or edited link | Refused with a message |

## How it works

```
speech (browser) → extract.ts (rules) → dialog.ts (state machine) → app.ts (screens)
                                                    ↓ confirmed only
                                          share.ts: card inside the link after "#"
```

Plain TypeScript, one build dependency, no AI service, no database. The server only sends static files.

## Privacy

- The card travels after `#`, which browsers do not send to the server.
- Location is read only if the resident taps the button; it then sits in the link for anyone who has it. Opening the Google Maps link sends it to Google.
- Anyone with the link can read it, and a sent link cannot be withdrawn.
- Speech recognition is the browser's. Chrome may send audio to Google to recognise it.
- In hands-free mode the microphone keeps listening for the whole ride until "ruko" or "arrived", so Chrome may send that street audio to Google.
- The latest card is kept on the device and can be deleted.

## Tests

`npm test` builds and runs the unit tests for extraction, every dialog path and link decoding. Accuracy on sentences the rules were not written against is reported in [PROGRESS.md](PROGRESS.md).

## Submission material

[Demo script](docs/DEMO_SCRIPT.md) · [Deck](docs/deck.html) · [Progress](PROGRESS.md) · [Changelog](CHANGELOG.md) · [Spec](SPEC.md) · [Rules](hack.md)

## What does not work yet

- **Not tested with a real voice on a real phone, or with real visitors.**
- **Speech is often split wrongly.** Latest scores on sentences written by independent evaluators: 11 of 20 and 8 of 30 free sentences fully correct on the main fields, many with an extra note step; one-question conversations 1 of 8. Every card is read back and steps can be fixed.
- Hands-free voice commands, real location and a real phone are not tested.
- Hindi and English only. The map link only gets a visitor near; its accuracy depends on the phone.
- Needs a browser with speech recognition (Chrome) and usually internet. Voice quality depends on the device.
- Docker is not installed on the build machine; `docker compose up` passes in the GitHub check.

## Not new

Some delivery apps let customers record voice directions (Zomato since 2020). What differs here: ordered readable steps, read-back and correction before sharing, and a link that works outside any one app.

## How this was built

The code was written by an AI coding agent (Claude) directed by Neeraj Kumar on 29 November 2026. It does not reuse an earlier project.
