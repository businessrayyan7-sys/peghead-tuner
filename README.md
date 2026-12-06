# Peghead Tuner

A phone-first tuner for guitar, bass, ukulele and banjo. It runs in the browser, installs to the home screen as an app (PWA) and works offline.

## Features
- Live microphone pitch detection (McLeod pitch method), needle meter from −50 to +50 cents, in-tune lamp at ±5 cents
- Headstock view: tap a peg to lock onto that string; strings you have tuned get a tick
- Instruments: 6, 7 and 12-string guitar, 4 and 5-string bass, ukulele, 5-string banjo, each with its own tunings
- My guitars: name each of your guitars and it remembers its instrument and tuning
- Auto, locked and chromatic modes, A4 calibration (415 to 466 Hz)
- Plucked reference tones, tune from a recorded clip, keep-screen-awake, vibrate when in tune

## Layout
```
index.html             app shell
css/app.css            styles
js/pitch.js            pitch detection (pure functions, also used by tests)
js/instruments.js      instruments, tunings, default guitars
js/app.js              UI, microphone, tones, saved guitars
manifest.webmanifest   install metadata
sw.js                  offline cache (bump VERSION on each release)
icons/                 app icons
test/pitch.test.js     node test/pitch.test.js
```

## Run locally
The microphone needs https or localhost: `npx serve .` then open http://localhost:3000.

## Turning it into a store app later
The folder is a plain static web app, so it can be wrapped without changes:
- Android and iOS with Capacitor: `npm i @capacitor/core @capacitor/cli`, `npx cap init "Peghead Tuner" com.example.peghead --web-dir .`, then `npx cap add android` / `npx cap add ios`. Add the microphone permission (`RECORD_AUDIO` on Android, `NSMicrophoneUsageDescription` on iOS).
- Android only: Trusted Web Activity via Bubblewrap, pointing at the hosted URL.
