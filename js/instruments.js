/* Instruments and tunings. Strings are listed low to high (string n first).
   pegs: [left, right] = how many tuning pegs sit on each side of the headstock. */
(function (root) {
  const INSTRUMENTS = {
    guitar6: {
      name: "6-string guitar", pegs: [3, 3],
      tunings: [
        ["Standard", "E2 A2 D3 G3 B3 E4"],
        ["Drop D", "D2 A2 D3 G3 B3 E4"],
        ["Half step down", "D#2 G#2 C#3 F#3 A#3 D#4"],
        ["Full step down", "D2 G2 C3 F3 A3 D4"],
        ["Drop C#", "C#2 G#2 C#3 F#3 A#3 D#4"],
        ["Drop C", "C2 G2 C3 F3 A3 D4"],
        ["DADGAD", "D2 A2 D3 G3 A3 D4"],
        ["Open G", "D2 G2 D3 G3 B3 D4"],
        ["Open D", "D2 A2 D3 F#3 A3 D4"],
        ["Open E", "E2 B2 E3 G#3 B3 E4"],
        ["Open C", "C2 G2 C3 G3 C4 E4"],
        ["Open A", "E2 A2 E3 A3 C#4 E4"]
      ]
    },
    guitar7: {
      name: "7-string guitar", pegs: [4, 3],
      tunings: [
        ["Standard", "B1 E2 A2 D3 G3 B3 E4"],
        ["Drop A", "A1 E2 A2 D3 G3 B3 E4"],
        ["Half step down", "A#1 D#2 G#2 C#3 F#3 A#3 D#4"]
      ]
    },
    guitar12: {
      name: "12-string guitar", pegs: [6, 6],
      tunings: [
        ["Standard", "E2 E3 A2 A3 D3 D4 G3 G4 B3 B3 E4 E4"],
        ["Half step down", "D#2 D#3 G#2 G#3 C#3 C#4 F#3 F#4 A#3 A#3 D#4 D#4"]
      ]
    },
    bass4: {
      name: "4-string bass", pegs: [2, 2],
      tunings: [
        ["Standard", "E1 A1 D2 G2"],
        ["Drop D", "D1 A1 D2 G2"],
        ["Half step down", "D#1 G#1 C#2 F#2"],
        ["Full step down", "D1 G1 C2 F2"]
      ]
    },
    bass5: {
      name: "5-string bass", pegs: [3, 2],
      tunings: [
        ["Standard", "B0 E1 A1 D2 G2"],
        ["High C", "E1 A1 D2 G2 C3"]
      ]
    },
    ukulele: {
      name: "Ukulele", pegs: [2, 2],
      tunings: [
        ["Standard (high G)", "G4 C4 E4 A4"],
        ["Low G", "G3 C4 E4 A4"],
        ["D tuning", "A4 D4 F#4 B4"],
        ["Baritone", "D3 G3 B3 E4"]
      ]
    },
    banjo: {
      name: "5-string banjo", pegs: [3, 2],
      tunings: [
        ["Open G", "G4 D3 G3 B3 D4"],
        ["Double C", "G4 C3 G3 C4 D4"],
        ["Open D", "F#4 D3 F#3 A3 D4"]
      ]
    }
  };

  const DEFAULT_PROFILES = [
    { id: "p1", name: "Acoustic", inst: "guitar6", tuning: 0 },
    { id: "p2", name: "Electric", inst: "guitar6", tuning: 0 },
    { id: "p3", name: "Bass", inst: "bass4", tuning: 0 },
    { id: "p4", name: "Ukulele", inst: "ukulele", tuning: 0 }
  ];

  const api = { INSTRUMENTS, DEFAULT_PROFILES };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Instruments = api;
})(this);
