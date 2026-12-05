// Offline answers to app-help questions. Questions are matched in any supported language;
// replies follow the question's language. If unclear, the selected Mela language is used.
// Nothing typed here leaves the phone.
const LANGS = ['en', 'am', 'om', 'ti'];

const URGENT_ANSWERS = {
  en: [
    'If you are in danger now:',
    '• Hold the red SOS button on Home for 3 seconds. Mela returns to the calculator, records sound for 3 minutes and sends it to the police and EWLA.',
    '• Or tap 731 on Home or in Help. The screen says 731. No one answers and you do not need to talk.',
    '• You can also call the police on 991, or the GBV line 7711 (free).',
  ],
  am: [
    'አሁን አደጋ ላይ ከሆኑ፦',
    '• በመነሻ ገጽ ያለውን ቀይ SOS ቁልፍ ለ3 ሰከንድ ይጫኑ። መላ ወደ ካልኩሌተር ይመለሳል፣ ድምፅን ለ3 ደቂቃ ይቀዳል፣ ቀረጻውንም ለፖሊስና EWLA ይልካል።',
    '• ወይም በመነሻ ገጽ ወይም በእርዳታ ገጽ ላይ 731ን ይንኩ። ስክሪኑ 731 ያሳያል። ማንም አይመልስም፤ ማውራትም አያስፈልግም።',
    '• በ991 ለፖሊስ ወይም በነፃ በ7711 ለጾታዊ ጥቃት ድጋፍ መስመር መደወል ይችላሉ።',
  ],
  om: [
    'Amma balaa keessa yoo jiraattan:',
    '• Fuula Home irratti qabduu SOS diimaa sekondii 3f qabaa. Mela gara shallagaa deebi’a, sagalee daqiiqaa 3f waraaba, waraabicha poolisii fi EWLA’tti erga.',
    '• Yookaan Home ykn Help irratti 731 tuqaa. Iskiriiniin 731 agarsiisa. Namni bilbila hin deebisu; dubbachuun isin hin barbaachisu.',
    '• Akkasumas poolisiif 991, yookaan sarara gargaarsa miidhaa saalaa 7711 (bilisaa) bilbiluu dandeessu.',
  ],
  ti: [
    'ሕጂ ኣብ ሓደጋ እንተሃሊኹም፦',
    '• ኣብ መበገሲ ገጽ ዘሎ ቀይሕ SOS ን3 ካልኢት ጸቕጡ። መላ ናብ ካልኩሌተር ይምለስ፣ ድምጺ ን3 ደቓይቕ ይቐድሕ፣ ነቲ ቅዳሕ ድማ ናብ ፖሊስን EWLAን ይልእኽ።',
    '• ወይ ኣብ Home ወይ Help 731 ጠውቑ። ስክሪን 731 የርኢ። ማንም ኣይምልስን፣ ክትዛረቡ ኣየድልን።',
    '• ንፖሊስ ብ991፣ ወይ ንመስመር ሓገዝ ጾታዊ ዓመጽ ብ7711 (ብነጻ) ክትድውሉ ትኽእሉ።',
  ],
};

const FALLBACK = {
  en: [
    "I'm Mela's offline guide. I can help with using Mela, such as opening it, saving evidence, SOS, 731, reports, Check-in, Navigate, privacy and finding help.",
    'Try asking about one of these features.',
  ],
  am: [
    'እኔ የመላ ከመስመር ውጭ መመሪያ ነኝ። መላን ስለመጠቀም፣ ስለመክፈት፣ ማስረጃ ስለማስቀመጥ፣ SOS፣ 731፣ ሪፖርቶች፣ ተመዝግቦ መግባት፣ አሰሳ፣ ግላዊነት እና እርዳታ ማግኘት ልረዳ እችላለሁ።',
    'ከእነዚህ ባህሪያት አንዱን በተመለከተ ይጠይቁ።',
  ],
  om: [
    'Ani qajeelfama Mela kan interneetii malee hojjetu dha. Mela akkamitti akka fayyadamtan—banuu, ragaa kuusuu, SOS, 731, gabaasa, Check-in, Navigate, iccitii eeguu fi gargaarsa argachuu—irratti isin gargaaruu nan danda’a.',
    'Waa’ee amaloota kana keessaa tokkoo na gaafadhaa.',
  ],
  ti: [
    'ኣነ ናይ መላ ካብ ኢንተርነት ወጻኢ ዝሰርሕ መምርሒ እየ። መላ ብኸመይ ከም እትጥቀሙ፣ ብኸመይ ከም እትኸፍትዎ፣ መርትዖ ከም እትዕቅቡ፣ SOS፣ 731፣ ጸብጻባት፣ Check-in፣ Navigate፣ ብሕታዊነትን ሓገዝ ምርካብን ክሕግዘኩም እኽእል።',
    'ብዛዕባ ሓደ ካብዞም ባህርያት ሕተቱ።',
  ],
};

const DANGER = [
  /\b(in danger|danger now|emergency now|hit|hurt|attack|kill|rape|beat|threat|scared|afraid|help me|abuse|follow)\b/i,
  /(አደጋ.*(ላይ|ነኝ|አለ|አሁን)|ጥቃት|መታ|ጎዳ|ደበደበ|ዛተ|ፈራ|እርዳኝ|አስገደደ)/,
  /(balaa.*(keessa|jir|amma)|keessa.*balaa|miidhe|na rukute|na dha'e|na doorsise|soda|na hordofa|na gargaari)/i,
  /(ሓደጋ.*(ኣብ|ኣለኹ|ሕጂ)|ኣብ.*ሓደጋ|ጥቃዕቲ|ወቒዑ|ጎዲኡ|ኣፈራሪሑ|ፈሪሐ|ሓግዙኒ|ዓመጽ)/,
];

const TOPIC_DATA = [
  {
    id: 'about',
    q: 'What can Mela help me with?',
    prompts: {
      en: 'What can Mela help me with?',
      am: 'መላ በምን ልትረዳኝ ትችላለች?',
      om: 'Mela maal irratti na gargaaruu dandeessi?',
      ti: 'መላ ብእንታይ ክትሕግዘኒ ትኽእል?',
    },
    patterns: [
      /\b(what can mela do|what is mela for|how does mela help|how can mela help|what does mela do|how do i use mela|protect women|women's rights)\b/i,
      /(መላ.*(ምን|እንዴት).*(ትረዳ|ትሰራ|ትጠቅማለች)|መተግበሪያ.*(ምን|እንዴት).*(ይረዳ|ይሰራ)|ሴቶች.*(መብት|ደህንነት)|መብት.*ሴቶች)/,
      /\b(mela.*maal.*(gargaara|gargaar\w*)|akkam.*mela|dubartoota.*mirga|mela.*fayyad\w*)\b/i,
      /(መላ.*(እንታይ|ከመይ).*(ትሕግዘኒ|ትሰርሕ)|መተግበሪያ.*(እንታይ|ከመይ)|ደቂ ኣንስትዮ.*(መሰል|ውሕስነት))/,
    ],
    a: {
      en: [
        'Mela is a private safety app disguised as a calculator. It can lock evidence on your phone, send an SOS or 731 alert, send reports to EWLA, set a Check-in, find nearby help, and plan walking routes.',
        '• Open the feature you need from Home or its tab.',
        '• Some features need internet. Reports wait on your phone until it reconnects. A Check-in is active only after the server confirms it.',
      ],
      am: [
        'መላ እንደ ካልኩሌተር የሚታይ የግል ደህንነት መተግበሪያ ነው። ማስረጃን በስልክዎ ላይ ቆልፎ ማስቀመጥ፣ SOS ወይም 731 ማንቂያ መላክ፣ ሪፖርትን ለEWLA መላክ፣ ተመዝግቦ መግባት ማቀናበር፣ በአቅራቢያ እርዳታ ማግኘትና የእግር መንገድ ማቀድ ይችላል።',
        '• ከመነሻ ገጽ ወይም ከተዛማጅ ትር የሚፈልጉትን ባህሪ ይክፈቱ።',
        '• አንዳንድ ባህሪያት ኢንተርኔት ይፈልጋሉ። ሪፖርቶች ኢንተርኔት እስኪመለስ በስልክዎ ይጠብቃሉ። የCheck-in ጉዞው በሰርቨሩ ከተረጋገጠ ብቻ ይሰራል።',
      ],
      om: [
        'Mela appii nageenya dhuunfaa kan shallagaa fakkaatu dha. Ragaa bilbila keessan irratti cufuu, akeekkachiisa SOS yookaan 731 erguu, gabaasa EWLA’tti erguu, Check-in qopheessuu, gargaarsa dhihoo argachuu fi daandii miilaa karoorfachuu dandeessa.',
        '• Home yookaan caancala isaa irraa amala barbaaddan bani.',
        '• Amaloonni tokko tokko interneetii barbaadu. Gabaasni hanga interneetiin deebi’utti bilbila keessan irratti eegama. Check-in kan hojii jalqabu serveriin erga mirkaneesse booda qofa.',
      ],
      ti: [
        'መላ ከም ካልኩሌተር እትመስል ናይ ብሕታዊ ድሕነት ኣፕ እያ። መርትዖ ኣብ ስልኪኹም ክትቆልፍ፣ SOS ወይ 731 መጠንቀቕታ ክትልእኽ፣ ጸብጻብ ናብ EWLA ክትልእኽ፣ Check-in ክትዳሉ፣ ኣብ ከባቢ ሓገዝ ክትረክብን መንገዲ ብእግሪ ክትቅይስን ትኽእል።',
        '• ካብ Home ወይ ካብ ተዛማዲ ታብ እትደልይዎ ባህሪ ክፈቱ።',
        '• ገለ ባህርያት ኢንተርነት የድልዮም። ጸብጻባት ኢንተርነት ክሳብ ዝምለስ ኣብ ስልኪኹም ይጸንሑ። Check-in ብሰርቨር ምስ ተረጋገጸ ጥራይ እዩ ዝሰርሕ።',
      ],
    },
    w: 2,
  },
  {
    id: 'offline',
    q: 'What works without internet?',
    prompts: {
      en: 'What works without internet?',
      am: 'ኢንተርኔት ሳይኖር ምን ይሰራል?',
      om: 'Interneetiin malee maaltu hojjeta?',
      ti: 'ኢንተርነት እንተዘይብሉ እንታይ ይሰርሕ?',
    },
    patterns: [
      /\b(offline|without internet|no internet|internet is off|no connection)\b/i,
      /(ከመስመር ውጭ|ኢንተርኔት.*(ሳይኖር|የለም|የሌለ|ባይኖር))/,
      /\b(interneet\w*.*malee|intarneet\w*.*malee|interneetii hin jiru|offline)\b/i,
      /(ካብ ኢንተርነት ወጻኢ|ኢንተርነት.*(እንተዘይ|ዘይብሉ))/,
    ],
    a: {
      en: [
        'Some Mela features work without internet, including this guide and saving evidence on your phone.',
        '• Reports wait on your phone and send when internet returns.',
        '• Online services such as nearby-place searches need internet. A Check-in is not protecting you until the server confirms it.',
      ],
      am: [
        'አንዳንድ የመላ ባህሪያት ኢንተርኔት ሳይኖር ይሰራሉ፤ ይህን መመሪያ መጠቀምና ማስረጃን በስልክ ላይ ማስቀመጥ ይቻላል።',
        '• ሪፖርቶች በስልክዎ ይጠብቃሉ፤ ኢንተርኔት ሲመለስ ይላካሉ።',
        '• እንደ አቅራቢያ ቦታ መፈለግ ያሉ የመስመር ላይ አገልግሎቶች ኢንተርኔት ይፈልጋሉ። ሰርቨሩ እስኪያረጋግጥ ድረስ Check-in እየጠበቀዎት አይደለም።',
      ],
      om: [
        'Amaloonni Mela tokko tokko interneetii malee hojjetu; qajeelfama kana fayyadamuu fi ragaa bilbila irratti kuusuun ni danda’ama.',
        '• Gabaasni bilbila keessan irratti eegama; interneetiin yeroo deebi’u ni ergama.',
        '• Tajaajiloonni interneetii fayyadaman, kanneen akka bakka dhihoo barbaaduu, interneetii barbaadu. Hanga serveriin mirkaneessutti Check-in isin hin eegu.',
      ],
      ti: [
        'ገለ ባህርያት መላ ኢንተርነት ከይሃለወ ይሰርሑ፤ ነዚ መምርሒ ምጥቃምን መርትዖ ኣብ ስልኪ ምዕቃብን ይከኣል።',
        '• ጸብጻባት ኣብ ስልኪኹም ይጸንሑ፤ ኢንተርነት ምስ ተመልሰ ይለኣኹ።',
        '• ከም ኣብ ከባቢ ዘሎ ቦታ ምድላይ ዝኣመሰሉ ናይ ኢንተርነት ኣገልግሎታት ኢንተርነት የድልዮም። ሰርቨር ክሳብ ዘረጋግጾ Check-in ኣይከላኸለልኩምን።',
      ],
    },
    w: 3,
  },
  {
    id: 'open',
    q: 'How do I open Mela?',
    prompts: {
      en: 'How do I open Mela?',
      am: 'መላን እንዴት እከፍታለሁ?',
      om: 'Mela akkamittan banu?',
      ti: 'መላ ብኸመይ እኽፍቶ?',
    },
    patterns: [
      /\b(open|enter|calculator|find the app|get in)\b/i,
      /(መላ.*(ክፈት|መክፈት)|ካልኩሌተር.*መላ)/,
      /\b(ban\w*|seen\w*|shallag\w*)\b/i,
      /(ክፈት|ምኽፋት|ካልኩሌተር)/,
    ],
    a: {
      en: [
        'Mela looks like a calculator.',
        '• Hold + for 1 second, or tap + three times quickly.',
        '• Type your PIN, then press =.',
        'While you use it, Mela asks for your PIN again every 3 minutes, in the middle of the screen. Type it within 30 seconds, or Mela closes.',
        "Choose a PIN you will remember. If you forget it, only your recovery code can set a new one.",
      ],
      am: [
        'መላ እንደ ካልኩሌተር ይታያል።',
        '• + ቁልፍን ለ1 ሰከንድ ይጫኑ ወይም + ን በፍጥነት ሶስት ጊዜ ይንኩ።',
        '• PIN ዎን ያስገቡ፣ ከዚያ = ይጫኑ።',
        'መላን ሲጠቀሙ በየ3 ደቂቃው በስክሪኑ መሃል PIN ዎን እንደገና ይጠይቃል። በ30 ሰከንድ ውስጥ ያስገቡ፤ ካልሆነ መላ ይዘጋል።',
        'የሚያስታውሱትን PIN ይምረጡ። ከረሱት፣ አዲስ PIN ማዘጋጀት የሚቻለው በመመለሻ ኮድዎ ብቻ ነው።',
      ],
      om: [
        'Mela akka shallagaatti mul’ata.',
        '• Qabduu + sekondii 1f qabaa, yookaan + saffisaan yeroo sadii tuqaa.',
        '• PIN keessan galchaa, achiis = dhiibaa.',
        'Yeroo Mela fayyadamtan, daqiiqaa 3 hunda gidduu iskiriinii irratti PIN keessan irra deebi’ee gaafata. Sekondii 30 keessatti galchaa; yoo hin galchine Mela ni cufama.',
        'PIN kan isin yaadattan filadhaa. Yoo dagattan, koodii deebifannaa keessan qofatu PIN haaraa kaa’uu danda’a.',
      ],
      ti: [
        'መላ ከም ካልኩሌተር ትመስል።',
        '• + ን1 ካልኢት ጸቕጥዎ፣ ወይ + ብቕልጡፍ ሰለስተ ግዜ ጠውቑ።',
        '• PIN ኣእትዉ፣ ድሕሪኡ = ጸቕጡ።',
        'መላ ክትጥቀሙ ከለኹም ኣብ ነፍሲ ወከፍ 3 ደቓይቕ ኣብ ማእከል ስክሪን PIN ክትኣትዉ ትሓትት። ኣብ ውሽጢ 30 ካልኢት ኣእትዉ፤ እንተዘይኣእቲኹም መላ ትዕጾ።',
        'እትዝክርዎ PIN ምረጹ። እንተረሲዕኩምዎ፣ ሓድሽ PIN ክትሰርሑ እትኽእሉ ብናይ ምምላስ ኮድኩም ጥራይ እዩ።',
      ],
    },
  },
  {
    id: 'close',
    q: 'How do I close Mela quickly?',
    prompts: {
      en: 'How do I close Mela quickly?',
      am: 'መላን በፍጥነት እንዴት እዘጋለሁ?',
      om: 'Mela saffisaan akkamittan cufa?',
      ti: 'መላ ብቕልጡፍ ብኸመይ እዕጽዋ?',
    },
    patterns: [
      /\b(close|exit|leave|quit|hide|someone is coming|panic)\b/i,
      /(መላ.*(ዝጋ|ዝጋት)|ብፍጥነት.*(ዝጋ|ደብቅ)|ሰው.*መጣ)/,
      /\b(cuf\w*|baqadhu|dhoks\w*|namni dhuf\w*)\b/i,
      /(ዕጸው|ምዕጻው|ደብብ|ብቕልጡፍ|ሰብ.*ይመጽእ)/,
    ],
    w: 2,
    a: {
      en: [
        'If someone comes, you can hide Mela in one second. Any of these goes straight back to the calculator and locks Mela:',
        '• Tap ✕ at the top right.',
        '• Press the Back button.',
        '• Shake the phone.',
        '• Turn the screen off.',
        'Mela also closes after 1 minute without touching it, or if you do not enter your PIN within 30 seconds when asked.',
        'Nothing is lost: everything you saved stays locked with your PIN.',
      ],
      am: [
        'ሰው ከመጣ፣ መላን በ1 ሰከንድ መደበቅ ይችላሉ። ከእነዚህ ማንኛውም ወደ ካልኩሌተር ይመልሳል እና መላን ይቆልፋል፦',
        '• ከላይ በቀኝ ያለውን ✕ ይንኩ።',
        '• የተመለስ ቁልፍን ይጫኑ።',
        '• ስልኩን ያንቀጥቅጡ።',
        '• ስክሪኑን ያጥፉ።',
        'ለ1 ደቂቃ ሳይነኩት ከቆዩ፣ ወይም PIN ሲጠይቅ በ30 ሰከንድ ውስጥ ካላስገቡ መላ በራሱ ይዘጋል።',
        'ምንም አይጠፋም፤ ያስቀመጡት ሁሉ PIN ዎ ተቆልፎ ይቆያል።',
      ],
      om: [
        'Namni yoo dhufe, sekondii 1 keessatti Mela dhoksuu dandeessu. Wantoota kana keessaa tokkoon gara shallagaatti deebitanii Mela cufuu dandeessu:',
        '• Gubbaa mirgaa jiru ✕ tuqaa.',
        '• Qabduu Back dhiibaa.',
        '• Bilbila raasaa.',
        '• Iskiriinii dhaamsaa.',
        'Daqiiqaa 1f yoo hin tuqne, yookaan yeroo PIN gaafatu sekondii 30 keessatti yoo hin galchine Mela ofumaan cufama.',
        'Homtuu hin badu: waan kuuftan hundi PIN keessaniin cufamee tura.',
      ],
      ti: [
        'ሰብ እንተመጺኡ፣ ኣብ 1 ካልኢት መላ ክትሓብኡ ትኽእሉ። ካብዞም ዝኾነ ናብ ካልኩሌተር ይመልስን መላ ይቆልፍን፦',
        '• ኣብ ላዕሊ የማን ዘሎ ✕ ጠውቑ።',
        '• ናይ Back ቁልፊ ጸቕጡ።',
        '• ስልኪ ኣናውጹ።',
        '• ስክሪን ኣጥፍኡ።',
        'ን1 ደቒቕ እንተዘይተንኪእኩምዋ፣ ወይ PIN ክትኣትዉ ምስ ሓተተት ኣብ 30 ካልኢት እንተዘይኣእቲኹም መላ ባዕላ ትዕጾ።',
        'ዝኾነ ኣይጠፍእን፤ ዘቐመጥኩምዎ ኩሉ ብPIN ተቆሊፉ ይጸንሕ።',
      ],
    },
  },
  {
    id: 'save',
    q: 'How do I save a photo or recording?',
    prompts: {
      en: 'How do I save a photo or recording?',
      am: 'ፎቶ ወይ ቀረጻ እንዴት አስቀምጣለሁ?',
      om: 'Suuraa yookaan waraabbi akkamittan kuusa?',
      ti: 'ስእሊ ወይ ቅዳሕ ብኸመይ የቐምጥ?',
    },
    patterns: [
      /\b(photo|picture\w*|camera|video|voice|record\w*|audio|evidence|save|note|gallery|capture)\b/i,
      /(ፎቶ|ስዕል|ቪዲዮ|ድምፅ|ቀረጻ|ማስረጃ|አስቀምጥ|ጋለሪ)/,
      /\b(suuraa|viidiyoo|sagalee|waraab|ragaa|kuus|yaadannoo)\b/i,
      /(ስእሊ|ቪድዮ|ድምጺ|ቅዳሕ|መርትዖ|ዕቀብ|ስእሊ)/,
    ],
    a: {
      en: [
        'On Home, under "Save evidence", tap Photo, Video, Voice or Note. It saves by itself, locked with your PIN.',
        '• To add a photo from your gallery, tap "Add from gallery". Mela keeps a locked copy; you can then delete it from your gallery.',
        '• Your files are in "My files" on Home. Tap it and type your PIN to see them.',
      ],
      am: [
        'በመነሻ ገጽ ላይ ከ"ማስረጃ አስቀምጥ" በታች ፎቶ፣ ቪዲዮ፣ ድምፅ ወይም ማስታወሻ ይንኩ። በራሱ ይቀመጣል እና PIN ዎ ይቆልፈዋል።',
        '• ከጋለሪ ፎቶ ለመጨመር "ከጋለሪ ጨምር" ይንኩ። መላ የተቆለፈ ቅጂ ያስቀምጣል፤ ከዚያ በጋለሪዎ ያለውን መሰረዝ ይችላሉ።',
        '• ፋይሎችዎ በመነሻ ገጽ ላይ "ፋይሎቼ" ውስጥ ናቸው። ለማየት ይንኩትና PIN ዎን ያስገቡ።',
      ],
      om: [
        'Home irratti, kutaa "Save evidence" jalatti Photo, Video, Voice yookaan Note tuqaa. Ofumaan kuufama; PIN keessaniin cufama.',
        '• Suuraa galarii irraa dabaluuf "Add from gallery" tuqaa. Mela koppii cufame kuusa; sana booda suuraa galarii keessaa haquu dandeessu.',
        '• Faayiloonni keessan Home irratti "My files" keessa jiru. Isaa tuqaa, ilaaluuf PIN keessan galchaa.',
      ],
      ti: [
        'ኣብ Home፣ ኣብ ትሕቲ "Save evidence" Photo፣ Video፣ Voice ወይ Note ጠውቑ። ባዕሉ ይዕቀብ፣ ብPIN እውን ይቆለፍ።',
        '• ካብ ጋለሪ ስእሊ ንምውሳኽ "Add from gallery" ጠውቑ። መላ ዝተቆልፈ ቅዳሕ ትዕቅብ፤ ድሕሪኡ ነቲ ኣብ ጋለሪ ዘሎ ስእሊ ክትድምስስዎ ትኽእሉ።',
        '• ፋይላትኩም ኣብ Home ውሽጢ "My files" ኣለዉ። ንምርኣይ ጠውቑን PIN ኣእትዉን።',
      ],
    },
  },
  {
    id: 'delete',
    q: 'How do I delete a file?',
    prompts: {
      en: 'How do I delete a file?',
      am: 'ፋይል እንዴት እሰርዛለሁ?',
      om: 'Faayili akkamittan haqa?',
      ti: 'ፋይል ብኸመይ ድምስሶ?',
    },
    patterns: [
      /\b(delete|remove|trash|erase)\b.*\b(file|photo|picture|video|recording|evidence|note)\b|\b(file|photo|picture|video|recording|evidence|note)\b.*\b(delete|remove|trash|erase)\b/i,
      /(ፋይል|ፎቶ|ስዕል|ቪዲዮ|ቀረጻ|ማስረጃ|ማስታወሻ).*(ሰርዝ|አጥፋ|አስወግድ)|(ሰርዝ|አጥፋ|አስወግድ).*(ፋይል|ፎቶ|ስዕል|ቪዲዮ|ቀረጻ|ማስረጃ|ማስታወሻ)/,
      /\b(faayil\w*|suuraa|viidiyoo|waraab\w*|ragaa|yaadannoo)\b.*\b(haq\w*|balleess\w*)\b|\b(haq\w*|balleess\w*)\b.*\b(faayil\w*|suuraa|viidiyoo|waraab\w*|ragaa|yaadannoo)\b/i,
      /(ፋይል|ስእሊ|ቪድዮ|ቅዳሕ|መርትዖ).*(ድምስ|ምድምሳስ|ኣልግስ|ሰርዝ)|(ድምስ|ምድምሳስ|ኣልግስ|ሰርዝ).*(ፋይል|ስእሊ|ቪድዮ|ቅዳሕ|መርትዖ)/,
    ],
    w: 3,
    a: {
      en: ['Open "My files", tap the small trash icon on the file, and type your PIN.', 'Deleted files cannot be brought back.'],
      am: ['"ፋይሎቼ"ን ይክፈቱ፣ በፋይሉ ላይ ያለውን ትንሽ የቆሻሻ ምልክት ይንኩና PIN ዎን ያስገቡ።', 'የተሰረዙ ፋይሎችን መመለስ አይቻልም።'],
      om: ['"My files" bani, mallattoo xurii xiqqaa faayilii irratti argamu tuqaa, PIN keessan galchaa.', 'Faayilii haqame deebisuun hin danda’amu.'],
      ti: ['"My files" ክፈቱ፣ ኣብቲ ፋይል ዘሎ ንእሽቶ ምልክት ጎሓፍ ጠውቑ፣ PIN ኣእትዉ።', 'ዝተደምሰሱ ፋይላት ክምለሱ ኣይክእሉን።'],
    },
  },
  {
    id: 'sos',
    q: 'What does SOS do?',
    prompts: {
      en: 'What does SOS do?',
      am: 'SOS ምን ያደርጋል?',
      om: 'SOS maal godha?',
      ti: 'SOS እንታይ ይገብር?',
    },
    patterns: [
      /\b(sos|alarm|alert|red button)\b/i,
      /SOS|አደጋ ምልክት|ቀይ ቁልፍ/,
      /\b(sos|akeekkachiisa|mallattoo balaa)\b/i,
      /SOS|ምልክት ሓደጋ|ቀይሕ ቁልፊ/,
    ],
    a: {
      en: [
        'Hold SOS on Home for 3 seconds.',
        '• Mela returns to the calculator so no one sees it.',
        '• It records sound for 3 minutes and sends it with your location to the police and EWLA.',
        "• To stop, open Mela and choose whether to send now, keep recording, or not send. You'll need your PIN.",
      ],
      am: [
        'በመነሻ ገጽ SOSን ለ3 ሰከንድ ይጫኑ።',
        '• ማንም እንዳያየው መላ ወደ ካልኩሌተር ይመለሳል።',
        '• ድምፅን ለ3 ደቂቃ ይቀዳል፤ ከአካባቢዎ ጋር ለፖሊስና EWLA ይልካል።',
        '• ለማቆም መላን ይክፈቱና አሁን መላክ፣ ቀረጻውን መቀጠል ወይም አለመላክ ይምረጡ። PIN ዎ ያስፈልጋል።',
      ],
      om: [
        'Home irratti SOS sekondii 3f qabaa.',
        '• Namni akka hin argineef Mela gara shallagaatti deebi’a.',
        '• Sagalee daqiiqaa 3f waraabee, bakka keessan waliin poolisii fi EWLA’tti erga.',
        '• Dhaabuuf Mela baniitii amma erguu, waraabuu itti fufuu, yookaan erguu dhiisuu filadhaa. PIN keessan barbaachisa.',
      ],
      ti: [
        'ኣብ Home SOS ን3 ካልኢት ጸቕጡ።',
        '• ማንም ከይርእያ መላ ናብ ካልኩሌተር ትምለስ።',
        '• ን3 ደቓይቕ ድምጺ ትቐድሕ፣ ምስ ኣቀማምጣኹም ናብ ፖሊስን EWLAን ትልእኽ።',
        '• ንምቁራጽ መላ ክፈቱ፣ ሕጂ ምልኣኽ፣ ቅዳሕ ምቕጻል ወይ ዘይምልኣኽ ምረጹ። PIN የድልየኩም።',
      ],
    },
  },
  {
    id: '731',
    q: 'What is 731?',
    prompts: {
      en: 'What is 731?',
      am: '731 ምንድን ነው?',
      om: '731 jechuun maal jechuudha?',
      ti: '731 እንታይ እዩ?',
    },
    patterns: [
      /\b731\b|short code|can't speak|cannot speak|silent|call code/i,
      /731|መናገር አልችልም|ዝምታ/,
      /731|dubbachuu hin danda’u|callii cal’isaa/i,
      /731|ክዛረብ ኣይክእልን|ስቕታ/,
    ],
    a: {
      en: [
        "731 is for when you can't speak. The button is on Home and in Help.",
        '• Tap it. No one answers and you do not need to talk.',
        '• Like SOS, it records sound for 3 minutes and sends it to the police and EWLA.',
      ],
      am: [
        '731 መናገር ለማይችሉበት ጊዜ ነው። ቁልፉ በመነሻ ገጽና በእርዳታ ገጽ ላይ አለ።',
        '• ይንኩት። ማንም አይመልስም፤ ማውራትም አያስፈልግም።',
        '• እንደ SOS ድምፅን ለ3 ደቂቃ ይቀዳል፤ ለፖሊስና EWLA ይልካል።',
      ],
      om: [
        '731 yeroo dubbachuu hin dandeenyeef. Qabduun isaa Home fi Help irratti argama.',
        '• Tuqaa. Namni bilbila hin deebisu; dubbachuun isin hin barbaachisu.',
        '• Akkuma SOS, sagalee daqiiqaa 3f waraabee poolisii fi EWLA’tti erga.',
      ],
      ti: [
        '731 ክትዛረቡ ኣብ ዘይትኽእሉሉ እዋን እዩ። እቲ ቁልፊ ኣብ Homeን Helpን ኣሎ።',
        '• ጠውቕዎ። ማንም ኣይምልስን፣ ክትዛረቡ ኣየድልን።',
        '• ከም SOS ድምጺ ን3 ደቓይቕ ይቐድሕ፣ ናብ ፖሊስን EWLAን ይልእኽ።',
      ],
    },
  },
  {
    id: 'report',
    q: 'Who gets my report?',
    prompts: {
      en: 'Who gets my report?',
      am: 'ሪፖርቴን ማን ያገኛል?',
      om: 'Gabaasa koo eenyutu argata?',
      ti: 'ጸብጻበይ መን ይቕበሎ?',
    },
    patterns: [
      /\b(report|ewla|lawyer|legal|court)\b/i,
      /(ሪፖር(ት|ቶች|ቴ|ቶቼ|ቱ)|ዘገባ(ዎች)?|EWLA|ጠበቃ|ሕጋዊ|ፍርድ ቤት|ለማን.*(ይደርሳል|ይሄዳል)|ማን.*(ይቀበላል|ያገኛል))/,
      /\b(gabaas\w*|ewla|abukaatoo|seeraa|mana murtii)\b/i,
      /(ጸብጻብ|ጸብጻባት|ጸብጻበይ|ሪፖርት|EWLA|ጠበቓ|ሕጋዊ|ቤት ፍርዲ)/,
    ],
    a: {
      en: [
        'Reports go only to EWLA (Ethiopian Women Lawyers Association). The police do not get your report.',
        '• EWLA gives women free legal help: advice, a lawyer and support in court.',
        '• Tap "Report to EWLA" on Home or open the Report tab, choose files to attach, write what happened if you want, and send.',
        '• After sending, you can optionally add a phone number so EWLA can call you.',
        '• EWLA: +251 11 550 8394. Head office: Bulgaria Mazoria, behind St. Michael Church, Addis Ababa.',
      ],
      am: [
        'ሪፖርቶች የሚሄዱት ወደ EWLA (የኢትዮጵያ ሴቶች ጠበቆች ማህበር) ብቻ ነው። ፖሊስ ሪፖርትዎን አያገኝም።',
        '• EWLA ለሴቶች ነፃ የሕግ እርዳታ ይሰጣል፦ ምክር፣ ጠበቃ እና በፍርድ ቤት ድጋፍ።',
        '• በመነሻ ገጽ "ለEWLA ሪፖርት" ይንኩ ወይም የሪፖርት ትርን ይክፈቱ፤ የሚያያይዙትን ፋይሎች ይምረጡ፣ ከፈለጉ የሆነውን ይጻፉ፣ ከዚያ ይላኩ።',
        '• ከላኩ በኋላ EWLA እንዲደውልልዎ የስልክ ቁጥር በፈቃድዎ ማከል ይችላሉ።',
        '• EWLA፦ +251 11 550 8394። ዋና ቢሮ፦ ቡልጋሪያ ማዞሪያ፣ ከቅዱስ ሚካኤል ቤተ ክርስቲያን ጀርባ፣ አዲስ አበባ።',
      ],
      om: [
        'Gabaasni gara EWLA (Waldaa Abukaattota Dubartoota Itoophiyaa) qofatti ergame. Poolisiin gabaasa keessan hin argatu.',
        '• EWLA dubartootaaf gargaarsa seeraa bilisaa kenna: gorsa, abukaatoo fi deeggarsa mana murtii.',
        '• Home irratti "Report to EWLA" tuqaa yookaan caancala Report bani; faayiloota maxxansitan filadhaa, yoo barbaaddan waan ta’e barreessaa, ergadhaa.',
        '• Erga ergitanii booda EWLA akka isin bilbiluf lakkoofsa bilbilaa fedhii keessaniin dabalu dandeessu.',
        '• EWLA: +251 11 550 8394. Waajjira muummee: Bulgaria Mazoria, Waldaa Qulqulluu Mikaa’el duuba, Finfinnee.',
      ],
      ti: [
        'ጸብጻባት ናብ EWLA (ማሕበር ጠበቓታት ደቂ ኣንስትዮ ኢትዮጵያ) ጥራይ እዮም ዝኸዱ። ፖሊስ ጸብጻብኩም ኣይቅበልን።',
        '• EWLA ንደቂ ኣንስትዮ ብነጻ ሕጋዊ ሓገዝ ይህብ፦ ምኽሪ፣ ጠበቓን ኣብ ቤት ፍርዲ ደገፍን።',
        '• ኣብ Home "Report to EWLA" ጠውቑ ወይ ኣብ Report ኣትዉ፤ ከተተሓሕዝዎ እትደልዩ ፋይላት ምረጹ፣ እንተደሊኹም ዝተፈጸመ ጽሓፉ፣ ስደዱ።',
        '• ምስ ሰደድኩም ንEWLA ክድውለልኩም እትደልዩ ቁጽሪ ስልኪ ብፍቓድኩም ክትውስኹ ትኽእሉ።',
        '• EWLA: +251 11 550 8394። ቀንዲ ቤት ጽሕፈት፦ ቡልጋሪያ ማዞርያ፣ ድሕሪ ቤተ ክርስቲያን ቅዱስ ሚካኤል፣ ኣዲስ ኣበባ።',
      ],
    },
  },
  {
    id: 'my-reports',
    q: 'Where are my reports?',
    prompts: {
      en: 'Where are my reports?',
      am: 'ሪፖርቶቼን የት አገኛለሁ?',
      om: 'Gabaasawwan koo eessa jiru?',
      ti: 'ጸብጻባተይ ኣበይ ኣለዉ?',
    },
    patterns: [
      /\b(my reports|withdraw|report status|status of (my )?reports?|reports? sent|saved on this phone|delete (my )?report)\b/i,
      /(ሪፖርቶቼ|ሪፖርቶች.*(ሁኔታ|ተልኳል)|ሪፖርት.*(ሁኔታ|ተልኳል|ሰርዝ)|በዚህ ስልክ.*ተቀመጠ)/,
      /\b(gabaas\w* koo|haala gabaas\w*|gabaas\w*.*(haala|ergame)|bilbila kana irratti kuufame|haq\w*.*gabaas\w*)\b/i,
      /(ጸብጻባተይ|ጸብጻባት.*(ኩነታት|ተላኢኹ)|ጸብጻብ.*(ኩነታት|ተላኢኹ|ደምስ)|ኣብዚ ስልኪ.*ዝተዓቀበ)/,
    ],
    w: 2,
    a: {
      en: [
        'On the Report tab, tap "My reports" and type your PIN.',
        '• "Saved on this phone" means it will be sent when you have internet.',
        '• To withdraw a report, tap its trash icon and type your PIN.',
      ],
      am: [
        'በሪፖርት ትር ላይ "ሪፖርቶቼ"ን ይንኩና PIN ዎን ያስገቡ።',
        '• "በዚህ ስልክ ላይ ተቀምጧል" ማለት ኢንተርኔት ሲኖር ይላካል ማለት ነው።',
        '• ሪፖርትን ለማንሳት የቆሻሻ ምልክቱን ይንኩና PIN ዎን ያስገቡ።',
      ],
      om: [
        'Caancala Report irratti "My reports" tuqaa, PIN keessan galchaa.',
        '• "Saved on this phone" jechuun interneetiin yeroo argamu ni ergama jechuudha.',
        '• Gabaasa tokko haquuf mallattoo xurii isaa tuqaa, PIN keessan galchaa.',
      ],
      ti: [
        'ኣብ Report "My reports" ጠውቑ፣ PIN ኣእትዉ።',
        '• "Saved on this phone" ማለት ኢንተርነት ምስ ረኸብኩም ክለኣኽ እዩ ማለት እዩ።',
        '• ጸብጻብ ንምስራዝ ምልክት ጎሓፉ ጠውቑ፣ PIN ኣእትዉ።',
      ],
    },
  },
  {
    id: 'check-in',
    q: 'How does Check-in work?',
    prompts: {
      en: 'How does Check-in work?',
      am: 'የተመዝግቦ መግባት እንዴት ይሰራል?',
      om: 'Check-in akkamitti hojjeta?',
      ti: 'Check-in ብኸመይ ይሰርሕ?',
    },
    patterns: [
      /\b(check.?in|timer|trip|late|arrive|safe home)\b/i,
      /(ተመዝግቦ መግባት|የጉዞ ሰዓት|እደርሳለሁ|ደህና ደረስኩ)/,
      /\b(check.?in|sa’aatii|imala|qunnamtii|ga’e|nagaan)\b/i,
      /(Check-in|ሰዓት ቆጣሪ|ጉዕዞ|ተወከልቲ|በጺሐ|ደሓን)/i,
    ],
    a: {
      en: [
        'Use Check-in when you go somewhere and want someone to know.',
        '• Add the people to tell and choose how long (30 minutes to 3 hours, or your own time).',
        "• If you don't check in before time ends, an SMS goes to your contacts and the police with your last known place.",
        '• When safe, tap "I\'m OK: check in" and type your PIN.',
      ],
      am: [
        'ወደ ሌላ ቦታ ሲሄዱ አንድ ሰው እንዲያውቅ ከፈለጉ ተመዝግቦ መግባትን ይጠቀሙ።',
        '• የሚነገራቸውን ሰዎች ይጨምሩና ጊዜ ይምረጡ (ከ30 ደቂቃ እስከ 3 ሰዓት፣ ወይም የራስዎን ጊዜ)።',
        '• ጊዜው ከማለቁ በፊት ካልገቡ፣ ለእውቂያዎችዎና ለፖሊስ የመጨረሻው የታወቀ ቦታዎ ያለበት SMS ይላካል።',
        '• ደህና ሲሆኑ "ደህና ነኝ፦ ግባ" ይንኩና PIN ዎን ያስገቡ።',
      ],
      om: [
        'Bakka tokko yeroo deemtaan namni akka beeku yoo barbaaddan Check-in fayyadamaa.',
        '• Namoota beeksiftan dabalaa; yeroo filadhaa (daqiiqaa 30 hanga sa’aatii 3, yookaan yeroo ofii keessanii).',
        '• Yeroon osoo hin dhumin check-in yoo hin goone, ergaan SMS bakka dhumaa beekame waliin quunnamtoota keessanii fi poolisiif ergama.',
        '• Yeroo nagaa taatan "I’m OK: check in" tuqaa, PIN keessan galchaa.',
      ],
      ti: [
        'ናብ ሓደ ቦታ ክትከዱ ከለኹም ሓደ ሰብ ክፈልጥ እንተደሊኹም Check-in ተጠቐሙ።',
        '• ክትሕብርዎም እትደልዩ ሰባት ወስኹ፣ ግዜ ምረጹ (ካብ 30 ደቒቕ ክሳብ 3 ሰዓት፣ ወይ ናትኩም ግዜ)።',
        '• ግዜ ቅድሚ ምውዳኡ check-in እንተዘይገርኩም፣ ናብ ኣድራሻኹምን ፖሊስን ናይ መወዳእታ ዝፍለጥ ቦታኹም ዝሕብር SMS ይለኣኽ።',
        '• ደሓን ምስ ኮንኩም "I’m OK: check in" ጠውቑ፣ PIN ኣእትዉ።',
      ],
    },
  },
  {
    id: 'navigate',
    q: 'How do I find a safe way to walk?',
    prompts: {
      en: 'How do I find a safe way to walk?',
      am: 'ለመሄድ ደህንነቱ የተጠበቀ መንገድ እንዴት አገኛለሁ?',
      om: 'Karaa miilaan deemuu nagaa ta’e akkamittan argadha?',
      ti: 'ብእግሪ ውሑስ መንገዲ ብኸመይ ይረክብ?',
    },
    patterns: [
      /\b(navigate|route|walk|way|direction|map|road|go to)\b/i,
      /(አሰሳ|መንገድ|በእግር|ካርታ|አቅጣጫ)/,
      /\b(navigate|karaa|miilaan|kaartaa|daandii|deemuu)\b/i,
      /(Navigate|መንገዲ|ብእግሪ|ካርታ|ኣንፈት)/i,
    ],
    a: {
      en: [
        'Open Navigate.',
        '• Start from your location or another place, then search where you are going.',
        '• Tap "Find walking routes", choose a route and tap Navigate. Mela shows each turn.',
      ],
      am: [
        'አሰሳን ይክፈቱ።',
        '• ከአሁኑ ቦታዎ ወይም ከሌላ ቦታ ይጀምሩ፣ ከዚያ የሚሄዱበትን ይፈልጉ።',
        '• "የእግር መንገዶችን ፈልግ" ይንኩ፣ መንገድ ይምረጡና Navigate ይንኩ። መላ እያንዳንዱን ተራ ያሳያል።',
      ],
      om: [
        'Navigate bani.',
        '• Bakka jirtan irraa yookaan bakka biraa irraa jalqabaa; achiis bakka dhaqxan barbaadaa.',
        '• "Find walking routes" tuqaa, karaa filadhaa, Navigate tuqaa. Mela qajeelfama garagalchaa tokkoon tokkoon agarsiisa.',
      ],
      ti: [
        'Navigate ክፈቱ።',
        '• ካብ ዘለኹምዎ ቦታ ወይ ካልእ ቦታ ጀምሩ፣ ድሕሪኡ እትኸድዎ ቦታ ድለዩ።',
        '• "Find walking routes" ጠውቑ፣ መንገዲ ምረጹ፣ Navigate ጠውቑ። መላ ነፍሲ ወከፍ ምቕያር ኣንፈት ተርኢ።',
      ],
    },
  },
  {
    id: 'nearby-help',
    q: 'Where can I get help near me?',
    prompts: {
      en: 'Where can I get help near me?',
      am: 'በአቅራቢያዬ እርዳታ የት አገኛለሁ?',
      om: 'Naannoo koo gargaarsa eessaa argachuu danda’a?',
      ti: 'ኣብ ከባቢይ ሓገዝ ኣበይ ይረክብ?',
    },
    patterns: [
      /\b(near|near me|where to get help|get help|find help|hospital|clinic|health|police station|pregnan|hiv|pep|medicine)\b/i,
      /(በአቅራቢያ|ሆስፒታል|ክሊኒክ|ጤና ጣቢያ|ፖሊስ ጣቢያ|መድሃኒት)/,
      /\b(naannoo|hospitaala|kilinika|buufata fayyaa|buufata poolisii|qoricha)\b/i,
      /(ኣብ ከባቢ|ሆስፒታል|ክሊኒክ|ጥዕና|ጣቢያ ፖሊስ|መድሃኒት)/,
    ],
    a: {
      en: [
        'Open Help and look at "Where to get help". It lists nearby hospitals, health centres and police stations, nearest first, with a Call button when a number is listed.',
        '• If you were hurt or attacked in the last 72 hours, go to a midwife or health centre first. Medicine taken within 72 hours can prevent HIV and pregnancy.',
      ],
      am: [
        'እርዳታን ይክፈቱና "እርዳታ የሚገኝበት ቦታ"ን ይመልከቱ። በአቅራቢያ ያሉ ሆስፒታሎችን፣ ጤና ጣቢያዎችንና የፖሊስ ጣቢያዎችን ከቅርብ ጀምሮ ያሳያል፤ ቁጥር ካለ የመደወያ ቁልፍ አለው።',
        '• ባለፉት 72 ሰዓታት ጉዳት ወይም ጥቃት ከደረሰብዎ፣ በመጀመሪያ አዋላጅ ወይም ጤና ጣቢያ ይሂዱ። በ72 ሰዓት ውስጥ የሚወሰድ መድሃኒት ኤችአይቪንና እርግዝናን ሊከላከል ይችላል።',
      ],
      om: [
        'Help baniitii "Where to get help" ilaalaa. Hospitaalota, buufata fayyaa fi buufata poolisii dhihoo jiru, isa dhihoo irraa jalqabee tarreessa; lakkoofsi yoo jiraate qabduu bilbilaa qaba.',
        '• Sa’aatii 72 darban keessatti yoo miidhamtan yookaan haleelamtaan, jalqaba gara midwife yookaan buufata fayyaa dhaqa. Qorichi sa’aatii 72 keessatti fudhatamu HIV fi ulfa ittisuu danda’a.',
      ],
      ti: [
        'Help ክፈቱ፣ "Where to get help" ርኣዩ። ኣብ ከባቢኹም ዘለዉ ሆስፒታላት፣ ጣቢያታት ጥዕናን ጣቢያታት ፖሊስን ካብ ቀረባ ጀሚሩ ይዝርዝር፤ ቁጽሪ እንተሎ መደወሊ ቁልፊ ኣሎ።',
        '• ኣብ ዝሓለፈ 72 ሰዓታት እንተተጎዲእኩም ወይ ጥቃዕቲ እንተወሪዱኩም፣ መጀመርታ ናብ ኣዋላዲት ወይ ጣቢያ ጥዕና ኪዱ። ኣብ ውሽጢ 72 ሰዓታት ዝውሰድ መድሃኒት HIVን ጥንስን ክከላኸል ይኽእል።',
      ],
    },
  },
  {
    id: 'emergency-pin',
    q: 'What is the emergency PIN?',
    prompts: {
      en: 'What is the emergency PIN?',
      am: 'የአደጋ PIN ምንድን ነው?',
      om: 'PIN balaa jechuun maal jechuudha?',
      ti: 'PIN ህጹጽ እንታይ እዩ?',
    },
    patterns: [
      /\b(emergency pin|duress|second pin|fake pin|forced to open)\b/i,
      /(የአደጋ PIN|በግድ|ሁለተኛ PIN|የሐሰት PIN)/,
      /\b(pin balaa|dirqisiis|pin lammaffaa|pin sobaa)\b/i,
      /(PIN ህጹጽ|ብግዲ|ካልኣይ PIN|ሓሶት PIN)/,
    ],
    a: {
      en: [
        'The emergency PIN is a second PIN you choose when you first set up Mela.',
        '• If someone forces you to open Mela, type it instead of your PIN.',
        '• A simple period tracker (My Cycle) opens instead of Mela, and an alert is sent silently.',
      ],
      am: [
        'የአደጋ PIN መላን ሲያዘጋጁ የሚመርጡት ሁለተኛ PIN ነው።',
        '• አንድ ሰው መላን እንዲከፍቱ ቢያስገድድዎ፣ ከPIN ዎ ይልቅ ይህን ያስገቡ።',
        '• ቀላል የወር አበባ መከታተያ (My Cycle) ይከፍታል፤ በድብቅ ማስጠንቀቂያ ይልካል።',
      ],
      om: [
        'PIN balaa PIN lammaffaa yeroo jalqaba Mela qopheessitan filattani dha.',
        '• Namni tokko Mela akka bantan yoo isin dirqisiise, PIN keessan bakka buusuun kana galchaa.',
        '• Hordoffiin laguu salphaan (My Cycle) bana; akeekkachiisni dhoksaan ergama.',
      ],
      ti: [
        'PIN ህጹጽ ኣብ መጀመርታ መላ ከተዳልዉ እንከለኹም እትመርጽዎ ካልኣይ PIN እዩ።',
        '• ሓደ ሰብ መላ ክትከፍቱ እንተገዲዱኩም፣ ኣብ ክንዲ PIN ናትኩም እዚ ኣእትዉ።',
        '• ቀሊል መከታተሊ ጽግያት (My Cycle) ይኸፍት፤ ብሕቡእ ድማ መጠንቀቕታ ይሰድድ።',
      ],
    },
  },
  {
    id: 'forgot-pin',
    q: 'I forgot my PIN',
    prompts: {
      en: 'I forgot my PIN',
      am: 'PIN ዬን ረሳሁ',
      om: 'PIN koo irraanfadhe',
      ti: 'PIN ረሲዐዮ',
    },
    patterns: [
      /\b(forgot|forget|lost (my )?pin|reset (my )?pin|change (my )?pin|recovery code|pin (forgot|lost|reset|change))\b/i,
      /(PIN.*(ረሳሁ|ረሳ)|የመመለሻ ኮድ|PIN.*ቀይር)/,
      /\b(irraanfadhe|dagadhe|koodii deebifannaa|pin jijjiir)\b/i,
      /(PIN.*(ረሲዐ|ረሲዐዮ)|ናይ ምምላስ ኮድ|PIN.*ቀይር)/,
    ],
    a: {
      en: [
        'Use your 16-digit recovery code (you saw it when you first set up Mela):',
        '• On the calculator, hold + (or tap it 3 times), type the 16-digit code, then press =.',
        '• Choose a new PIN. Your files stay.',
        'No code? Try PINs you may have used. After 5 wrong tries, wait 5 minutes. If it keeps happening, the wait gets longer (up to 1 hour).',
        'Without the PIN or code, no one can open the files on this phone, not even Mela. Reports you already sent are safe with EWLA (+251 11 550 8394).',
        'If you still know your PIN but lost the code, open Settings and make a new recovery code.',
      ],
      am: [
        'የ16 አሃዝ መመለሻ ኮድዎን ይጠቀሙ (መላን ሲያዘጋጁ ያዩትን)፦',
        '• በካልኩሌተሩ + ን ይጫኑ (ወይም 3 ጊዜ ይንኩ)፣ የ16 አሃዝ ኮዱን ያስገቡ፣ ከዚያ = ይጫኑ።',
        '• አዲስ PIN ይምረጡ። ፋይሎችዎ ይቆያሉ።',
        'ኮድ የለዎትም? የተጠቀሙባቸውን PIN ዎች ይሞክሩ። 5 ጊዜ በስህተት ካስገቡ 5 ደቂቃ ይጠብቁ። ከቀጠለ የመጠበቂያ ጊዜው እስከ 1 ሰዓት ይረዝማል።',
        'PIN ወይም ኮዱ ከሌለ በዚህ ስልክ ያሉ ፋይሎችን ማንም፣ መላም እንኳ፣ መክፈት አይችልም። አስቀድመው የላኳቸው ሪፖርቶች በEWLA ደህና ናቸው (+251 11 550 8394)።',
        'ኮዱን ካጡ ግን PIN ዎን ካወቁ፣ Settings ይክፈቱና አዲስ የመመለሻ ኮድ ያዘጋጁ።',
      ],
      om: [
        'Koodii deebifannaa lakkoofsa 16 qabu fayyadamaa (yeroo jalqaba Mela qopheessitan argitan):',
        '• Shallagaa irratti + qabaa (yookaan yeroo 3 tuqaa), koodii lakkoofsa 16 qabu galchaa, achiis = dhiibaa.',
        '• PIN haaraa filadhaa. Faayiloonni keessan ni tura.',
        'Koodii hin qabduu? PIN isin fayyadamtan yaalaa. Yeroo 5 dogoggoraan galchitan daqiiqaa 5 eeggadhaa. Yoo itti fufe, yeroo eegumsaa hanga sa’aatii 1 dheerata.',
        'PIN yookaan koodii malee faayiloota bilbila kana keessa jiran namni tokko illee, Mela dabalatee, banuu hin danda’u. Gabaasawwan duraan ergitan EWLA bira nagaan jiru (+251 11 550 8394).',
        'Koodii dhabdan garuu PIN keessan yoo beektan, Settings baniitii koodii deebifannaa haaraa qopheessaa.',
      ],
      ti: [
        'ናይ 16 ኣሃዝ ኮድ ምምላስኩም ተጠቐሙ (መላ ኣብ መጀመርታ ከተዳልዉ ከለኹም ዝረኣኹምዎ)፦',
        '• ኣብ ካልኩሌተር + ጸቕጡ (ወይ 3 ግዜ ጠውቑ)፣ እቲ 16 ኣሃዝ ኮድ ኣእትዉ፣ ድሕሪኡ = ጸቕጡ።',
        '• ሓድሽ PIN ምረጹ። ፋይላትኩም ኣይጠፍኡን።',
        'ኮድ የብልኩምን? ክትጥቀሙሉ እትኽእሉ PIN ፈትኑ። 5 ግዜ ጌጋ እንተኣእቲኹም 5 ደቒቕ ተጸበዩ። እንተቐጺሉ፣ ግዜ ምጽባይ ክሳብ 1 ሰዓት ይናዋሕ።',
        'PIN ወይ ኮድ እንተዘይብልኩም፣ ማንም፣ መላ እኳ፣ ኣብዚ ስልኪ ዘለዉ ፋይላት ክኸፍት ኣይክእልን። ድሮ ዝሰደድኩምዎም ጸብጻባት ኣብ EWLA ውሑሳት እዮም (+251 11 550 8394)።',
        'ኮድ ጠፊኡኩም ግን PIN ትፈልጡ እንተኾንኩም፣ Settings ክፈቱ፣ ሓድሽ ናይ ምምላስ ኮድ ስርሑ።',
      ],
    },
  },
  {
    id: 'privacy',
    q: 'Who can see my things?',
    prompts: {
      en: 'Who can see my things?',
      am: 'የእኔን ነገሮች ማን ማየት ይችላል?',
      om: 'Waan koo eenyutu arguu danda’a?',
      ti: 'ነገራተይ መን ክርእዮ ይኽእል?',
    },
    patterns: [
      /\b(privacy|private|safe|see|secret|who knows|server|data|spy|husband|partner)\b/i,
      /(ግላዊነት|ሚስጥር|ደህንነት|ማን ያያል|ዳታ|ሰርቨር)/,
      /\b(iccitii|dhuunfaa|eenyutu arga|dhangala’a|server|daataa|abbaa warraa)\b/i,
      /(ብሕታዊነት|ምስጢር|ውሑስ|መን ይርእዮ|ዳታ|ሰርቨር)/,
    ],
    w: 2,
    a: {
      en: [
        'Your files stay on this phone, locked with your PIN.',
        '• Nothing leaves the phone unless you send a report, use SOS, or start a Check-in.',
        '• Ask Mela reads your question on this phone. It does not send or save it.',
      ],
      am: [
        'ፋይሎችዎ በዚህ ስልክ ላይ ይቆያሉ፤ PIN ዎ ይቆልፋቸዋል።',
        '• ሪፖርት ካልላኩ፣ SOS ካልተጠቀሙ ወይም ተመዝግቦ መግባት ካልጀመሩ በስተቀር ምንም ከስልኩ አይወጣም።',
        '• መላን ይጠይቁ ጥያቄዎን በዚህ ስልክ ላይ ያነባል። አይልከውም፣ አያስቀምጠውም።',
      ],
      om: [
        'Faayiloonni keessan bilbila kana irratti tura; PIN keessaniin cufamu.',
        '• Gabaasa yoo ergitan, SOS yoo fayyadamtan, yookaan Check-in yoo jalqabdan malee homtuu bilbila keessaa hin ba’u.',
        '• Ask Mela gaaffii keessan bilbila kana irratti dubbisa. Hin ergu, hin kuusu.',
      ],
      ti: [
        'ፋይላትኩም ኣብዚ ስልኪ ይጸንሑ፣ ብPIN ይቆለፉ።',
        '• ጸብጻብ እንተዘይሰዲድኩም፣ SOS እንተዘይተጠቒምኩም ወይ Check-in እንተዘይጀሚርኩም ካብ ስልኪ ዝኾነ ኣይወጽእን።',
        '• Ask Mela ንሕቶኹም ኣብዚ ስልኪ ተንብቦ። ኣይትልእኮን፣ ኣይትዕቅቦን።',
      ],
    },
  },
  {
    id: 'language',
    q: 'How do I change the language?',
    prompts: {
      en: 'How do I change the language?',
      am: 'ቋንቋውን እንዴት እቀይራለሁ?',
      om: 'Afaan akkamittan jijjiira?',
      ti: 'ቋንቋ ብኸመይ ቀይሮ?',
    },
    patterns: [
      /\b(language|amharic|oromo|tigrinya|english)\b/i,
      /(ቋንቋ|አማርኛ|ኦሮምኛ|ትግርኛ|እንግሊዝኛ)/,
      /\b(afaan|oromoo|tigriffa|ingiliffa|jijjiir)\b/i,
      /(ቋንቋ|ትግርኛ|ኣማርኛ|ኦሮሞ|እንግሊዝኛ)/,
    ],
    a: {
      en: ['Tap the gear icon at the top (Settings) and choose your language.'],
      am: ['ከላይ ያለውን የማርሽ ምልክት (Settings) ይንኩና ቋንቋዎን ይምረጡ።'],
      om: ['Mallattoo gear gubbaa jiru (Settings) tuqaa, afaan keessan filadhaa.'],
      ti: ['ኣብ ላዕሊ ዘሎ ምልክት gear (Settings) ጠውቑ፣ ቋንቋኹም ምረጹ።'],
    },
  },
];

export const TOPICS = TOPIC_DATA.map((topic) => ({
  ...topic,
  patterns: Object.fromEntries(LANGS.map((lang, index) => [lang, topic.patterns[index]])),
  answers: topic.a,
  a: topic.a.en,
}));

export const URGENT = { q: 'I am in danger', a: URGENT_ANSWERS.en, answers: URGENT_ANSWERS };

const STARTER_IDS = ['open', 'close', 'save', 'sos', 'report', 'check-in', '731', 'privacy'];
export const STARTERS = Object.fromEntries(LANGS.map((lang) => [
  lang,
  STARTER_IDS.map((id) => TOPICS.find((topic) => topic.id === id).prompts[lang]),
]));

const localized = (entry, lang) => entry[lang] || entry.en;

const OROMO_MARKERS = /\b(akkam\w*|maal\w*|eessa\w*|eenyu\w*|yoom\w*|maaliif\w*|bala\w*|gabaas\w*|suuraa|viidiyoo|waraab\w*|ragaa|bilbil\w*|kuus\w*|haq\w*|qorich\w*|nagaa|dubbach\w*|poolis\w*|galch\w*|ban\w*|cuf\w*|deem\w*|gargaar\w*|barbaad\w*|fayyad\w*|danda\w*|ani|nuti|isaan|koo|kee|keessan|yoo|fi|irratti|keessa|malee|qab\w*|jira|jiru)\b/i;
const AMHARIC_MARKERS = /(እንዴት|ምን|የት|ማን|እኔ|አለሁ|እችላለሁ|ይችላል|ከሆነ|ይህ|የእኔ|ነው|ነኝ)/;
const TIGRINYA_MARKERS = /(ብኸመይ|ከመይ|እንታይ|ኣበይ|ኣብ|ናይ|መን|ኣነ|ኣለኒ|ክእል|ይኽእል|እቲ|ናተይ|እዩ|እየ|እንተ|ሓደጋ|ሓገዝ|ድማ|ደሓን|ኩነታት|ጸብጻብ|ህጹጽ)/;

function detectLanguage(text, fallbackLang) {
  if (OROMO_MARKERS.test(text)) return 'om';

  const amharicScore = (text.match(new RegExp(AMHARIC_MARKERS.source, 'g')) || []).length;
  const tigrinyaScore = (text.match(new RegExp(TIGRINYA_MARKERS.source, 'g')) || []).length;
  if (amharicScore > tigrinyaScore) return 'am';
  if (tigrinyaScore > amharicScore) return 'ti';

  if (/[ሀ-፿]/.test(text)) {
    return ['am', 'ti'].includes(fallbackLang) ? fallbackLang : 'am';
  }
  return fallbackLang;
}

export function answer(text, lang = 'en') {
  const t = text.trim();
  const fallbackLang = LANGS.includes(lang) ? lang : 'en';
  if (!t) return localized(FALLBACK, fallbackLang);
  const normalized = t.toLocaleLowerCase();
  const exact = TOPICS.flatMap((topic) => LANGS.map((code) => ({ topic, code })))
    .find(({ topic, code }) => topic.prompts[code].toLocaleLowerCase() === normalized);
  const responseLang = exact ? exact.code : detectLanguage(t, fallbackLang);
  if (exact) return localized(exact.topic.answers, responseLang);
  if (DANGER.some((pattern) => pattern.test(t))) return localized(URGENT_ANSWERS, responseLang);

  let best = null;
  let bestScore = 0;
  let ambiguous = false;
  for (const topic of TOPICS) {
    if (topic.patterns[responseLang]?.test(t)) {
      const score = topic.w || 1;
      if (score > bestScore) {
        best = topic;
        bestScore = score;
        ambiguous = false;
      } else if (score === bestScore) {
        ambiguous = true;
      }
    }
  }
  return best && !ambiguous ? localized(best.answers, responseLang) : localized(FALLBACK, responseLang);
}
