// Every text the private screens show. Never write text straight into a component.
// English first; Amharic, Afaan Oromoo and Tigrinya are added in their own step.
// A missing key falls back to English.

const en = {
  langName: 'English',
  exit: 'Exit',

  // Setup
  setupTitle: 'Set up your private space',
  setupIntro: 'Only you will know this exists. Choose a PIN of 4 to 6 digits.',
  pin: 'PIN',
  pinAgain: 'Repeat PIN',
  pinMatch: 'PINs match',
  pinRemember: 'Choose a PIN you will remember. Next you get a recovery code, in case you forget it.',
  sosPin: 'Emergency PIN',
  sosPinHelp: 'If someone forces you to open this, type the emergency PIN instead. It opens an empty page and silently sends an alert.',
  sosPinOk: 'Different from your PIN',
  pinRule: 'Use 4 to 6 digits.',
  pinMismatch: 'The two PINs are not the same.',
  sosNeeded: 'Choose an emergency PIN too: 4 to 6 digits, different from your PIN.',
  sosSame: 'The emergency PIN must be different from your PIN.',
  start: 'Start',
  setupFailed: 'Setup did not work. Close and try again.',
  needHttps: 'Open this page with https:// (or on localhost). Encryption does not work on plain http://.',

  // Recovery code
  codeTitle: 'Your recovery code',
  codeText: 'If you forget your PIN, this code lets you choose a new one and keep all your files.',
  codeKeep: 'Write it on paper and keep it away from this phone, or give it to someone you trust.',
  codeOnce: 'It is shown only now.',
  codeHowTo: 'To use it: on the calculator hold +, type the 16 digits, then press =.',
  codeDone: 'I wrote it down',

  // Home (first version)
  homeTitle: 'Mela',
  homeIntro: 'Your private space is ready. Everything you keep here is locked with your PIN.',
  howToOpen: 'To open later: hold + for 1 second (or tap + three times quickly), type your PIN, then press =.',
  quickExit: 'Quick exit: tap ✕, press Back or Esc. Leaving the app also locks it.',
};

export const LANGS = { en };

export const t = (lang) => ({ ...en, ...(LANGS[lang] ?? {}) });
