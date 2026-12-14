# Peghead Tuner

A phone-first tuner, metronome, chord library and ear trainer for guitar, bass, ukulele and banjo. It runs in the browser, installs to the home screen as an app (PWA) and works offline.

## Features

| | Free | Pro |
|---|---|---|
| Tuner (needle, auto / locked / chromatic, A4 415–466 Hz) | ✓ | ✓ |
| Instruments: 6, 7, 12-string guitar, 4 and 5-string bass, ukulele, banjo, with preset tunings | ✓ | ✓ |
| Headstock view, reference tones, tune from a recording, keep screen awake, vibrate | ✓ | ✓ |
| Saved guitars | 3 | Unlimited |
| Metronome with tap tempo | ✓ | ✓ |
| Metronome accents, subdivisions, sounds, speed trainer | | ✓ |
| Chord library | 12 open chords | 12 keys × 16 types, alternate shapes up the neck, 15 slash chords |
| Strobe display | | ✓ |
| Custom tunings | | ✓ |
| Ear training (strings, notes, intervals) | | ✓ |
| Tuning history and string-change reminders | | ✓ |
| Themes | Cherry burst | + Ebony, Tobacco burst, Seafoam, Arctic white |

Pro can't be bought yet: there is no free test unlock any more, and older test unlocks are cleared on load.
Payments plug into the billing hook in `js/core.js`. A store bridge (Google Play Billing in the Android app) defines
`window.PegheadBilling = { buy(productId), restore() }` and reports back with `PH.billing.grant(true | false)`.
Product id: `peghead_pro`. For development only, on localhost, run `PH.devPro(true)` in the browser console.

Locked Pro chords render as a padlock tile with no diagram.

## Layout
```
index.html             app shell
css/app.css            styles
js/pitch.js            pitch detection (pure functions, also used by tests)
js/instruments.js      instruments, tunings, default guitars
js/core.js             saved state, audio, plucked tones, Pro gate, sheets
js/tuner.js            tuner, strobe, headstock, guitars, custom tunings, history
js/metronome.js        metronome scheduler
js/chords.js           chord shapes and diagrams
js/ear.js              ear training
js/shell.js            tabs, themes, Pro screens, install
manifest.webmanifest   install metadata
sw.js                  offline cache (bump VERSION on each release)
icons/                 app icons
test/                  node test/pitch.test.js && node test/chords.test.js
```

## Run locally
The microphone needs https or localhost: `npx serve .` then open http://localhost:3000.

## Turning it into a store app later
The folder is a plain static web app, so it can be wrapped without changes:
- Android and iOS with Capacitor: `npm i @capacitor/core @capacitor/cli`, `npx cap init "Peghead Tuner" com.example.peghead --web-dir .`, then `npx cap add android` / `npx cap add ios`. Add the microphone permission (`RECORD_AUDIO` on Android, `NSMicrophoneUsageDescription` on iOS).
- Android only: Trusted Web Activity via Bubblewrap, pointing at the hosted URL.

## Releasing an update
Bump `VERSION` in `sw.js` and the `?v=` number on the CSS and JS links in `index.html` (and in `sw.js`), so phones pick up the new files.
