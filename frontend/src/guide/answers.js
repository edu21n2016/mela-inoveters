// Mela guide (PROTOTYPE): answers "how do I use Mela?" questions.
// It runs only on this phone: it matches words in her question to the answers below.
// Nothing she types is sent or saved.
// TODO(team): answers in Amharic, Afaan Oromo and Tigrinya; later maybe a real AI model
// through Mela's server (never sending her files or reports to it).

// Words that mean she may be in danger now: answer with what to do first.
const DANGER = /danger|hit|hurt|attack|kill|rape|beat|threat|scared|afraid|help me|emergency|abuse|follow/i;

export const URGENT = {
  q: 'I am in danger',
  a: [
    'If you are in danger now:',
    '• Hold the red SOS button on Home for 3 seconds. Mela goes back to the calculator, records sound for 3 minutes and sends it to the police and EWLA.',
    "• Coming soon: 731, a number to call from any phone when you can't open the app. Not working yet.",
    '• You can also call the police on 991, or the GBV line 7711 (free).',
  ],
};

export const TOPICS = [
  {
    q: 'How do I open Mela?',
    k: /open|enter|calculator|find (the )?app|get in|start/i,
    a: [
      'Mela looks like a calculator.',
      '• Hold + for 1 second, or tap + three times quickly.',
      '• Type your PIN, then press =.',
      'While you use it, Mela asks for your PIN again every 3 minutes, in the middle of the screen. This keeps you safe if someone takes the phone. Type it within 30 seconds, or Mela closes.',
      "Don't forget your PIN. Choose one you will remember. If you do forget it, only your recovery code can set a new one.",
    ],
  },
  {
    q: 'How do I close Mela quickly?',
    k: /close|exit|leave|quit|quick|fast|hide|someone (is )?coming|see(s|ing)? my (phone|screen)|panic/i,
    w: 2,
    a: [
      'If someone comes, you can hide Mela in one second. Any of these goes straight back to the calculator and locks Mela:',
      '• Tap ✕ at the top right.',
      '• Press the Back button.',
      '• Shake the phone.',
      '• Turn the screen off.',
      'Mela also closes by itself: after 1 minute without touching it, and when it asks for your PIN in the middle and no one types it within 30 seconds.',
      'Nothing is lost: everything you saved stays locked with your PIN.',
    ],
  },
  {
    q: 'How do I save a photo or recording?',
    k: /photo|picture|camera|video|voice|record|audio|evidence|save|note|gallery|capture/i,
    a: [
      'On Home, under "Save evidence", tap Photo, Video, Voice or Note. It saves by itself, locked with your PIN.',
      '• Already have a photo in your gallery? Tap "Add from gallery". Mela keeps a locked copy; you can then delete it from your gallery.',
      '• Your files are in "My files" on Home. Tap it and type your PIN to see them.',
    ],
  },
  {
    q: 'How do I delete a file?',
    k: /delete|remove|trash|erase/i,
    w: 3, // "delete a photo" is about deleting, not saving
    a: [
      'Open "My files", then tap the small trash icon on the file and type your PIN.',
      'Deleted files cannot be brought back.',
    ],
  },
  {
    q: 'What does SOS do?',
    k: /sos|alarm|alert|red button|record.*police/i,
    a: [
      'Hold SOS on Home for 3 seconds.',
      '• Mela goes back to the calculator so no one sees it.',
      '• It records sound for 3 minutes and sends it with your location to the police and EWLA.',
      '• To stop, open Mela and choose: send now, keep recording, or don\'t send (needs your PIN).',
    ],
  },
  {
    q: 'What is 731?',
    k: /731|short code|can'?t speak|cannot speak|silent|call code/i,
    a: [
      "731 is coming soon. It does not work yet. When it does, it is for when you can't open the app or can't speak.",
      '• You will call 731 from any phone. No one answers and you do not need to talk.',
      '• Like SOS, it will record sound for 3 minutes and send it to the police and EWLA.',
    ],
  },
  {
    q: 'Who gets my report?',
    k: /report|ewla|lawyer|legal|court|send|case/i,
    a: [
      'Reports go only to EWLA (Ethiopian Women Lawyers Association). The police do not get your report.',
      '• EWLA gives women free legal help: advice, a lawyer and support in court.',
      '• Tap "Report to EWLA" on Home or open the Report tab, choose the files to attach, write what happened if you want, and send.',
      '• After sending you can add a phone number if you want EWLA to call you. This is optional.',
      '• EWLA: +251 11 550 8394. Head office: Bulgaria Mazoria, behind St. Michael Church, Addis Ababa.',
    ],
  },
  {
    q: 'Where are my reports?',
    k: /my reports|withdraw|status|sent|offline|saved on this phone/i,
    a: [
      'On the Report tab, tap "My reports" and type your PIN.',
      '• "Saved on this phone" means it will be sent when you have internet.',
      '• To take a report back, tap the trash icon and type your PIN.',
    ],
  },
  {
    q: 'How does Check-in work?',
    k: /check.?in|timer|trip|contact|late|arrive|safe home/i,
    a: [
      'Use Check-in when you go somewhere and want someone to know.',
      '• Add the people to tell, and choose how long (30 min to 3 hours, or your own time).',
      "• If you don't check in before the time ends, an SMS goes to your contacts and the police with your last known place.",
      '• When you are safe, tap "I\'m OK: check in" and type your PIN.',
    ],
  },
  {
    q: 'How do I find a safe way to walk?',
    k: /navigate|route|walk|way|direction|map|road|go to/i,
    a: [
      'Open Navigate.',
      '• Start from your location or another place, then search where you are going.',
      '• Tap "Find walking routes", pick one and tap Navigate. Mela shows each turn.',
    ],
  },
  {
    q: 'Where can I get help near me?',
    k: /near|hospital|clinic|health|police station|place|72|pregnan|hiv|pep|medicine/i,
    a: [
      'Open Help and look at "Where to get help". It shows real hospitals, health centres and police stations near you, nearest first, with a Call button when a number is listed.',
      '• Hurt or attacked in the last 72 hours? Go to a midwife or health centre first. Medicine taken within 72 hours can prevent HIV and pregnancy.',
    ],
  },
  {
    q: 'What is the emergency PIN?',
    k: /emergency pin|duress|force|second pin|fake pin/i,
    a: [
      'The emergency PIN is a second PIN you choose when you first set up Mela.',
      '• If someone forces you to open Mela, type it instead of your PIN.',
      '• Mela opens an empty page and silently sends an alert.',
    ],
  },
  {
    q: 'I forgot my PIN',
    k: /forgot|forget|lost.*pin|reset|change.*pin|recovery|pin/i,
    a: [
      'Use your 16-digit recovery code (you saw it when you first set up Mela):',
      '• On the calculator, hold + (or tap it 3 times), type the 16-digit code, then press =.',
      '• Choose a new PIN. All your files stay.',
      'No code? Try the PINs you might have used. After 5 wrong tries, wait 5 minutes. If it keeps happening, the wait gets longer (up to 1 hour).',
      'Without the PIN or the code, no one can open the files on this phone, not even Mela. Reports you already sent are safe with EWLA (+251 11 550 8394).',
      'Lost your code but still know your PIN? Open Settings and make a new recovery code.',
    ],
  },
  {
    q: 'Who can see my things?',
    k: /privacy|private|safe|see|secret|who knows|server|data|spy|husband|partner/i,
    a: [
      'Your files stay on this phone, locked with your PIN.',
      '• Nothing leaves the phone unless you send a report, use SOS, or start a Check-in.',
      '• This guide only reads your question here on the phone. It does not send or keep it.',
    ],
  },
  {
    q: 'How do I change the language?',
    k: /language|amharic|oromo|tigrinya|english|አማርኛ/i,
    a: ['Tap the gear icon at the top (Settings) and choose your language.'],
  },
];

export const STARTERS = [0, 1, 2, 4, 6, 8, 5, 12].map((i) => TOPICS[i].q);

const FALLBACK = [
  "I'm a guide for using Mela. I can explain how to open it, save evidence, SOS, 731, reports to EWLA, Check-in, Navigate and where to get help.",
  'Try one of the questions below.',
];

const COMMON = new Set(['what', 'does', 'where', 'when', 'which', 'with', 'this', 'that', 'have', 'there', 'your', 'about', 'mela', 'want', 'should', 'could', 'would']);

// Her words → the best answer (lines of text).
export function answer(text) {
  const t = text.trim();
  if (!t) return FALLBACK;
  const exact = TOPICS.find((x) => x.q.toLowerCase() === t.toLowerCase());
  if (exact) return exact.a;
  if (DANGER.test(t)) return URGENT.a;
  const words = t.toLowerCase().split(/\W+/).filter((w) => w.length > 3 && !COMMON.has(w));
  let best = null;
  let bestScore = 0;
  for (const x of TOPICS) {
    const hits = (t.match(new RegExp(x.k.source, 'gi')) || []).length * 2 * (x.w || 1);
    const score = hits + words.filter((w) => x.q.toLowerCase().includes(w)).length;
    if (score > bestScore) { best = x; bestScore = score; }
  }
  return best ? best.a : FALLBACK;
}
