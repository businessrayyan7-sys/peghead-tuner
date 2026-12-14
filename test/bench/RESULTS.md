# Pitch accuracy bench (2026-12-14)

Run from peghead-app/test/bench: `node bench.js ../..` and `node ks.js ../..`.
bench.js simulates the app (window every 50 ms, then the median-of-5 smoothing) over
guitar 6 (standard, drop C), 7-string, 4 and 5-string bass, ukulele (standard, baritone) at 48 and 44.1 kHz,
in 6 conditions: clean, phone mic low cut 200 Hz, noisy + hum, very stiff strings + 60 Hz hum,
bridge pluck, middle pluck. 12,096 frames.

| | Before (MPM only) | After (MPM + harmonic fit) |
|---|---|---|
| Median error per frame | 11.4 cents | 0.01 cents |
| 95th percentile | 20.3 cents | 0.15 cents |
| Worst frame | 32.4 cents | 1.9 cents (noisy case) |
| Shown reading within ±1 cent | 0% | 100% (worst 0.89) |
| Wrong note / octave | 0.05% | 0% |

Karplus-Strong waveguide strings (independent synth, exact loop resonance as truth): both read well
(median ~0.07 cents); after the change the worst frame is ~1.2 cents vs ~4.6 before. The frames with no reading are the
note fading under the noise gate, same before and after.

Cost: about 3.3 ms per frame on a laptop for guitar, 4.3 ms for bass (runs every 50 ms).
