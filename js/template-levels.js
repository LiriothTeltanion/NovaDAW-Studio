// Fader positions measured offline so that every template opens already balanced (LUFS per track).
export const TEMPLATE_LEVELS = {
  altrock: { kick: 0.55, snare: 0.67, hat: 0.85, openhat: 0.37, crash: 0.32, tom: 0.41, bass: 0.21, gtrL: 0.47, gtrR: 0.49, clean: 0.4, solo: 0.6, organ: 0.26 },
  trap: { kick: 0.54, snare: 0.71, clap: 0.35, hat: 0.55, openhat: 0.36, rim: 0.34, bass: 1.05, bells: 0.42, flute: 0.4, pad: 0.22 },
  reggaeton: { kick: 0.66, snare: 0.64, clap: 0.5, hat: 0.8, perc: 0.5, rim: 0.37, bass: 0.81, pailas: 0.36, keys: 0.33, gtr: 0.35, lead: 0.45 },
  poprock: { kick: 0.79, snare: 0.53, clap: 0.44, hat: 0.8, openhat: 0.37, crash: 0.32, tambourine: 0.45, bass: 0.73, ac: 0.15, piano: 0.24, gtr: 0.55, strings: 0.27, lead: 0.38 },
  pop: { kick: 0.8, snare: 0.67, clap: 0.44, hat: 0.57, openhat: 0.36, snap: 0.3, bass: 0.82, keys: 0.36, ep: 0.24, pluck: 0.22, lead: 0.39, pad: 0.22 },
  house: { kick: 0.6, clap: 0.4, hat: 0.45, openhat: 0.28, perc: 0.42, conga: 0.6, ride: 0.38, bass: 1.0, organ: 0.29, stab: 0.23, pad: 0.19 },
  dnb: { kick: 0.57, snare: 0.59, hat: 0.52, ride: 0.35, crash: 0.32, ghost: 0.3, bass: 0.59, sub: 0.73, ep: 0.25, pad: 0.22, lead: 0.42 },
  lofi: { kick: 0.94, snare: 0.63, hat: 0.75, rim: 0.37, bass: 1.0, ep: 0.38, vibes: 0.36, gtr: 0.36, pad: 0.16 },
  ambient: { tom: 0.61, crash: 0.4, perc: 0.5, bass: 0.75, air: 0.18, strings: 0.31, glass: 0.18, bells: 0.4, piano: 0.41 },
  electronicore: { kick: 0.42, snare: 0.6, hat: 0.5, lead: 0.5 },
};
