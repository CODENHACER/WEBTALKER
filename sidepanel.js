// WEBTALKER · sidepanel.js — interfaz multiidioma, traducción integrada (Translator API) y motor de locución (chrome.tts)
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

// Idiomas de salida de audio ("auto" = sin traducir: se lee en el idioma original de la página)
const LANGS = {
  auto: { tts: 'es-ES' },
  es: { tts: 'es-ES' },
  en: { tts: 'en-US' },
  fr: { tts: 'fr-FR' },
  de: { tts: 'de-DE' },
  it: { tts: 'it-IT' },
  pt: { tts: 'pt-PT' },
  zh: { tts: 'zh-CN' },
  ja: { tts: 'ja-JP' },
};

// Idiomas que admite el traductor integrado de Chrome. El idioma de ORIGEN puede ser
// cualquiera de ellos (p. ej. rumano), aunque la interfaz solo ofrezca 7 de salida.
const TRANSLATOR_LANGS = new Set([
  'ar', 'bg', 'bn', 'cs', 'da', 'de', 'el', 'en', 'es', 'fi', 'fr', 'he', 'hi', 'hr',
  'hu', 'id', 'it', 'ja', 'kn', 'ko', 'lt', 'mr', 'nl', 'no', 'pl', 'pt', 'ro', 'ru',
  'sk', 'sl', 'sv', 'ta', 'te', 'th', 'tr', 'uk', 'vi', 'zh', 'zh-hant',
]);

// Locales para la síntesis de voz cuando el idioma de origen no está en LANGS.
// Si hay una voz instalada, se usa su propio lang; esto es solo el respaldo.
const TTS_LOCALES = {
  ar: 'ar-SA', bg: 'bg-BG', bn: 'bn-BD', cs: 'cs-CZ', da: 'da-DK', de: 'de-DE',
  el: 'el-GR', en: 'en-US', es: 'es-ES', fi: 'fi-FI', fr: 'fr-FR', he: 'he-IL',
  hi: 'hi-IN', hr: 'hr-HR', hu: 'hu-HU', id: 'id-ID', it: 'it-IT', ja: 'ja-JP',
  kn: 'kn-IN', ko: 'ko-KR', lt: 'lt-LT', mr: 'mr-IN', nl: 'nl-NL', no: 'no-NO',
  pl: 'pl-PL', pt: 'pt-PT', ro: 'ro-RO', ru: 'ru-RU', sk: 'sk-SK', sl: 'sl-SI',
  sv: 'sv-SE', ta: 'ta-IN', te: 'te-IN', th: 'th-TH', tr: 'tr-TR', uk: 'uk-UA',
  vi: 'vi-VN', zh: 'zh-CN', 'zh-hant': 'zh-TW', ca: 'ca-ES', gl: 'gl-ES',
  eu: 'eu-ES', cy: 'cy-GB', is: 'is-IS', mt: 'mt-MT', ga: 'ga-IE',
};

// Códigos antiguos o variantes que conviene unificar antes de llamar al traductor
const LANG_ALIASES = {
  iw: 'he', in: 'id', ji: 'yi', nb: 'no', nn: 'no', cmn: 'zh', zho: 'zh',
  chi: 'zh', ger: 'de', fre: 'fr', spa: 'es', rum: 'ro', ron: 'ro', alb: 'sq',
};

// Idiomas disponibles para la interfaz (cabecera)
const UI_LANGS = [
  { code: 'es', short: 'ES', native: 'Español' },
  { code: 'en', short: 'EN', native: 'English' },
  { code: 'fr', short: 'FR', native: 'Français' },
  { code: 'de', short: 'DE', native: 'Deutsch' },
  { code: 'it', short: 'IT', native: 'Italiano' },
  { code: 'pt', short: 'PT', native: 'Português' },
  { code: 'zh', short: 'ZH', native: '中文' },
  { code: 'ro', short: 'RO', native: 'Română' },
  { code: 'ja', short: 'JA', native: '日本語' },
];

const RATES = [0.5, 0.75, 1, 1.25];
const CPS_LATIN = 14;  // caracteres/segundo de partida (luego se calibra con la voz real)
const CPS_CJK = 5.5;   // los idiomas sin espacios leen menos caracteres por segundo
const TICK_MS = 200;   // refresco continuo de la barra y de la cuenta atrás
const SEG_MAX = 280;   // fragmentos equilibrados: prosodia fluida sin saturar voces en la nube
const TR_MAX = 600;    // tamaño de cada envío al traductor

const defaultCps = (code) => (['zh', 'ja'].includes(normalizeLang(code).split('-')[0]) ? CPS_CJK : CPS_LATIN);

// Chrome no informa del género de las voces: lo deducimos del nombre
const FEMALE = /female|mujer|femenin|denise|francisca|katja|huihui|yaoyao|xiaoxiao|xiaoyi|helena|laura|sabina|mónica|monica|elvira|paulina|lucía|lucia|zira|hortense|julie|amélie|amelie|alice|anna|elsa|francesca|joana|luciana|heidi|sara|natasha|jenny|aria|marta|montserrat|núria|nuria|clara|eva|sofía|sofia|valentina|hazel|susan|hedda|maria|vivienne|brigitte|claire|chloe|nanami|ayumi|haruka|kyoko|sayaka|mayu/i;
const MALE = /male|hombre|masculin|pablo|paul|conrad|duarte|kangkang|yunxi|yunjian|yunyang|jorge|raúl|raul|álvaro|alvaro|enrique|david|mark|pierre|thomas|daniel|hans|diego|stefano|luca|antonio|ricardo|jordi|guy|george|james|ryan|richard|henri|paolo|tomás|tomas|sergio|carlos|miguel|stefan|cosimo|remy|keita|otoya/i;

// Voces naturales vs motores locales clásicos (que suelen sonar robóticos)
const NATURAL_RE = /natural|neural|online|wavenet|studio|enhanced|premium|siri/i;
const GOOGLE_RE = /google/i;
const ROBOTIC_RE = /espeak|festival|pico|flite|mbrola|compact|desktop/i;
const LEGACY_SAPI_RE = /\b(helena|laura|sabina|pablo|raul|raúl|david|zira|mark|george|hazel|susan|hortense|julie|paul|katja|hedda|stefan|elsa|cosimo|maria|daniel|huihui|yaoyao|kangkang)\b/i;

// ---------- banderas SVG (Windows no muestra las banderas emoji) ----------
let svgUid = 0;

function star(cx, cy, R) {
  const r = R * 0.382;
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 ? r : R;
    pts.push(`${(cx + rad * Math.cos(a)).toFixed(2)},${(cy + rad * Math.sin(a)).toFixed(2)}`);
  }
  return `<polygon points="${pts.join(' ')}" fill="#FFDE00"/>`;
}

function flagSvg(code) {
  if (code === 'en') {
    const idS = `wt-s-${++svgUid}`;
    const idT = `wt-t-${++svgUid}`;
    return `<svg viewBox="0 -5 60 40"><clipPath id="${idS}"><path d="M0,0 v30 h60 v-30 z"/></clipPath><clipPath id="${idT}"><path d="M30,15 h30 v15 z v15 h-30 z h-30 v-15 z v-15 h30 z"/></clipPath><g clip-path="url(#${idS})"><path d="M0,0 v30 h60 v-30 z" fill="#012169"/><path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" stroke-width="6"/><path d="M0,0 L60,30 M60,0 L0,30" clip-path="url(#${idT})" stroke="#C8102E" stroke-width="4"/><path d="M30,0 v30 M0,15 h60" stroke="#fff" stroke-width="10"/><path d="M30,0 v30 M0,15 h60" stroke="#C8102E" stroke-width="6"/></g></svg>`;
  }
  const map = {
    auto: '<svg viewBox="0 0 30 20" fill="none" stroke="currentColor" stroke-width="1.3"><circle cx="15" cy="10" r="7.5"/><ellipse cx="15" cy="10" rx="3.2" ry="7.5"/><path d="M7.5 10h15M8.5 6.5h13M8.5 13.5h13"/></svg>',
    es: '<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#AA151B"/><rect y="5" width="30" height="10" fill="#F1BF00"/></svg>',
    fr: '<svg viewBox="0 0 30 20"><rect width="10" height="20" fill="#002395"/><rect x="10" width="10" height="20" fill="#FFFFFF"/><rect x="20" width="10" height="20" fill="#ED2939"/></svg>',
    de: '<svg viewBox="0 0 30 20"><rect width="30" height="6.67" fill="#000000"/><rect y="6.67" width="30" height="6.67" fill="#DD0000"/><rect y="13.33" width="30" height="6.67" fill="#FFCE00"/></svg>',
    it: '<svg viewBox="0 0 30 20"><rect width="10" height="20" fill="#009246"/><rect x="10" width="10" height="20" fill="#FFFFFF"/><rect x="20" width="10" height="20" fill="#CE2B37"/></svg>',
    pt: '<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#FF0000"/><rect width="12" height="20" fill="#006600"/><circle cx="12" cy="10" r="3.6" fill="#FFE000" stroke="#B00000" stroke-width="0.6"/></svg>',
    zh: `<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#DE2910"/>${star(5, 5, 3.2)}${star(10.5, 2, 1.1)}${star(12, 4.2, 1.1)}${star(12, 7, 1.1)}${star(10.5, 8.8, 1.1)}</svg>`,
    ro: '<svg viewBox="0 0 30 20"><rect width="10" height="20" fill="#002B7F"/><rect x="10" width="10" height="20" fill="#FCD116"/><rect x="20" width="10" height="20" fill="#CE1126"/></svg>',
    ja: '<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#FFFFFF"/><circle cx="15" cy="10" r="6" fill="#BC002D"/></svg>',
  };
  return map[code] || map.auto;
}

// ---------- diccionario i18n de la interfaz ----------
const I18N = {
  es: {
    subtitle: 'Lector de voz',
    uiLangTitle: 'Idioma de la interfaz',
    themeDark: 'Modo noche',
    themeLight: 'Modo día',
    introTitle: 'Guía rápida',
    introShow: 'Mostrar guía',
    introHide: 'Ocultar guía',
    introWhatLabel: '¿Para qué sirve?',
    introWhatText: 'WEBTALKER lee en voz alta lo que estás viendo en una web: la página completa, un texto que hayas seleccionado o un bloque concreto que elijas con el ratón. Además, puede traducirlo al idioma que elijas.',
    introHowLabel: 'Cómo empezar:',
    introStep1: 'Concede el permiso de lectura (solo la primera vez).',
    introStep2: 'Abre la web que quieras escuchar.',
    introStep3: 'Elige el idioma de salida.',
    introStep4: 'Pulsa Página, Selección o Zona y después ▶.',
    accessStrong: 'Falta un permiso.',
    accessText: 'WEBTALKER necesita leer el texto de las webs que visitas. Se pide una sola vez.',
    grantBtn: 'Permitir lectura',
    modeTitle: 'Modo de lectura',
    modePage: 'Página',
    modeSel: 'Selección',
    modeZone: 'Zona',
    statusIdle: 'Listo',
    statusPlaying: 'Leyendo…',
    statusPaused: 'En pausa',
    statusPreparing: 'Preparando…',
    statusEmpty: 'Sin contenido',
    previewEmpty: 'Elige una opción para empezar.',
    previewDone: 'Lectura terminada.',
    counter: (cur, tot) => `${cur} / ${tot} párrafos`,
    rewTitle: 'Párrafo anterior',
    playTitle: 'Reproducir',
    pauseTitle: 'Pausa',
    ffTitle: 'Párrafo siguiente',
    stopTitle: 'Detener',
    outputLangTitle: 'Selecciona el idioma de salida del audio',
    langs: { auto: 'Original', es: 'Español', en: 'Inglés', fr: 'Francés', de: 'Alemán', it: 'Italiano', pt: 'Portugués', zh: 'Chino', ja: 'Japonés' },
    langTitles: { auto: 'Sin traducir: se lee en el idioma de la página', zh: 'Chino (mandarín)' },
    voiceTitle: 'Voz',
    genderFemale: 'Femenina',
    genderMale: 'Masculina',
    voiceAuto: 'Automática (mejor voz natural)',
    voiceSelectLabel: 'Voz preferida',
    voiceSelected: (n) => `Voz: ${n}`,
    voicePending: 'La voz se elegirá al reproducir',
    voiceDefault: 'predeterminada',
    voiceWarn: '⚠️ Algunas voces masculinas/femeninas pueden no estar disponibles en todos los idiomas. Si tu equipo no tiene una voz masculina/femenina para el idioma elegido, se usará la que haya instalada.',
    settingsTitle: 'Ajustes',
    muteTitle: 'Silenciar',
    unmuteTitle: 'Activar sonido',
    volLabel: 'Volumen',
    rateLabel: 'Velocidad',
    exportBtn: 'Exportar texto (.txt)',
    exporting: 'Traduciendo y exportando…',
    exported: 'Texto exportado.',
    downloadingTranslator: (p) => `Descargando traductor… ${p}%`,
    translating: (k, n) => `Traduciendo… ${k} / ${n}`,
    errNoTab: 'No hay pestaña activa.',
    errNeedGrant: 'Primero concede el permiso de lectura (tarjeta de arriba).',
    errUnsupportedPage: 'Esta página no admite lectura (páginas internas de Chrome o Chrome Web Store).',
    errAccessTab: 'No puedo acceder a esta pestaña. Recarga la página e inténtalo de nuevo.',
    errNoText: 'No encontré texto legible en esta página.',
    errNoSelection: 'Primero selecciona un texto en la página.',
    errNoTranslator: 'Este Chrome no incluye traducción integrada (necesitas Chrome 138 o superior).',
    errPairUnavailable: (s, t) => `Chrome no puede traducir de ${s} a ${t} en este equipo.`,
    errTranslateFailed: 'La traducción no está disponible ahora mismo. Inténtalo de nuevo o elige otro idioma.',
    msgPickerStart: 'Pasa el ratón sobre un bloque y haz clic. ESC para salir.',
    msgGrantOk: 'Permiso concedido. Ya puedes leer.',
    msgGrantDenied: 'Sin este permiso no puedo leer las webs.',
    msgLoadFirst: 'Carga un texto: Página, Selección o Zona.',
    msgVoiceMismatch: (g, l) => `Algunas voces ${g} pueden no estar disponibles en ${l}. Uso la mejor voz instalada.`,
    genderAdjFemale: 'femeninas',
    genderAdjMale: 'masculinas',
    msgNoVoice: (l) => `No hay voces instaladas para ${l}.`,
    msgPlaybackFail: 'No se pudo reproducir el audio con las voces de este equipo.',
    msgFailover: 'Esa voz no responde. Cambio a otra disponible…',
    tipIdle: 'Pasa el ratón sobre un bloque · ESC cancela',
    tipWords: '{n} palabras · clic para leer',
  },
  en: {
    subtitle: 'Voice reader',
    uiLangTitle: 'Interface language',
    themeDark: 'Dark mode',
    themeLight: 'Light mode',
    introTitle: 'Quick guide',
    introShow: 'Show guide',
    introHide: 'Hide guide',
    introWhatLabel: 'What is it for?',
    introWhatText: 'WEBTALKER reads aloud what you see on a webpage: the full page, selected text, or a specific block you pick with the mouse. It can also translate it into your chosen language.',
    introHowLabel: 'How to start:',
    introStep1: 'Grant reading permission (only the first time).',
    introStep2: 'Open the webpage you want to listen to.',
    introStep3: 'Choose the output language.',
    introStep4: 'Click Page, Selection, or Zone, then ▶.',
    accessStrong: 'Permission needed.',
    accessText: 'WEBTALKER needs to read text from the websites you visit. Requested only once.',
    grantBtn: 'Allow reading',
    modeTitle: 'Reading mode',
    modePage: 'Page',
    modeSel: 'Selection',
    modeZone: 'Zone',
    statusIdle: 'Ready',
    statusPlaying: 'Reading…',
    statusPaused: 'Paused',
    statusPreparing: 'Preparing…',
    statusEmpty: 'No content',
    previewEmpty: 'Choose an option to start.',
    previewDone: 'Reading finished.',
    counter: (cur, tot) => `${cur} / ${tot} paragraphs`,
    rewTitle: 'Previous paragraph',
    playTitle: 'Play',
    pauseTitle: 'Pause',
    ffTitle: 'Next paragraph',
    stopTitle: 'Stop',
    outputLangTitle: 'Select audio output language',
    langs: { auto: 'Original', es: 'Spanish', en: 'English', fr: 'French', de: 'German', it: 'Italian', pt: 'Portuguese', zh: 'Chinese', ja: 'Japanese' },
    langTitles: { auto: 'Untranslated: reads in the page language', zh: 'Chinese (Mandarin)' },
    voiceTitle: 'Voice',
    genderFemale: 'Female',
    genderMale: 'Male',
    voiceAuto: 'Automatic (best natural voice)',
    voiceSelectLabel: 'Preferred voice',
    voiceSelected: (n) => `Voice: ${n}`,
    voicePending: 'Voice will be chosen on play',
    voiceDefault: 'default',
    voiceWarn: '⚠️ Some male/female voices may not be available in all languages. If your device lacks a male/female voice for the chosen language, the available installed voice will be used.',
    settingsTitle: 'Settings',
    muteTitle: 'Mute',
    unmuteTitle: 'Unmute',
    volLabel: 'Volume',
    rateLabel: 'Speed',
    exportBtn: 'Export text (.txt)',
    exporting: 'Translating and exporting…',
    exported: 'Text exported.',
    downloadingTranslator: (p) => `Downloading translator… ${p}%`,
    translating: (k, n) => `Translating… ${k} / ${n}`,
    errNoTab: 'No active tab.',
    errNeedGrant: 'Please grant reading permission first (card above).',
    errUnsupportedPage: 'This page cannot be read (internal Chrome pages or Chrome Web Store).',
    errAccessTab: 'Cannot access this tab. Reload the page and try again.',
    errNoText: 'No readable text found on this page.',
    errNoSelection: 'Select some text on the page first.',
    errNoTranslator: 'This Chrome version does not include built-in translation (Chrome 138 or higher required).',
    errPairUnavailable: (s, t) => `Chrome cannot translate from ${s} to ${t} on this device.`,
    errTranslateFailed: 'Translation is not available right now. Try again or choose another language.',
    msgPickerStart: 'Hover over a block and click. Press ESC to cancel.',
    msgGrantOk: 'Permission granted. Ready to read.',
    msgGrantDenied: 'Cannot read webpages without this permission.',
    msgLoadFirst: 'Load text first: Page, Selection, or Zone.',
    msgVoiceMismatch: (g, l) => `Some ${g} voices may be unavailable in ${l}. Using best installed voice.`,
    genderAdjFemale: 'female',
    genderAdjMale: 'male',
    msgNoVoice: (l) => `No voices installed for ${l}.`,
    msgPlaybackFail: 'Could not play audio with this device’s voices.',
    msgFailover: 'Voice unresponsive. Switching to another available voice…',
    tipIdle: 'Hover over a block · ESC cancels',
    tipWords: '{n} words · click to read',
  },
  fr: {
    subtitle: 'Lecteur vocal',
    uiLangTitle: "Langue de l'interface",
    themeDark: 'Mode nuit',
    themeLight: 'Mode jour',
    introTitle: 'Guide rapide',
    introShow: 'Afficher le guide',
    introHide: 'Masquer le guide',
    introWhatLabel: 'À quoi ça sert ?',
    introWhatText: 'WEBTALKER lit à voix haute ce que vous consultez sur le web : la page entière, un texte sélectionné ou un bloc choisi à la souris. Il peut aussi le traduire dans la langue de votre choix.',
    introHowLabel: 'Pour commencer :',
    introStep1: "Accordez l'autorisation de lecture (une seule fois).",
    introStep2: 'Ouvrez la page web à écouter.',
    introStep3: 'Choisissez la langue de sortie.',
    introStep4: 'Cliquez sur Page, Sélection ou Zone puis sur ▶.',
    accessStrong: 'Autorisation requise.',
    accessText: 'WEBTALKER doit lire le texte des sites visités. Demandé une seule fois.',
    grantBtn: 'Autoriser la lecture',
    modeTitle: 'Mode de lecture',
    modePage: 'Page',
    modeSel: 'Sélection',
    modeZone: 'Zone',
    statusIdle: 'Prêt',
    statusPlaying: 'Lecture…',
    statusPaused: 'En pause',
    statusPreparing: 'Préparation…',
    statusEmpty: 'Aucun contenu',
    previewEmpty: 'Choisissez une option pour commencer.',
    previewDone: 'Lecture terminée.',
    counter: (cur, tot) => `${cur} / ${tot} paragraphes`,
    rewTitle: 'Paragraphe précédent',
    playTitle: 'Lire',
    pauseTitle: 'Pause',
    ffTitle: 'Paragraphe suivant',
    stopTitle: 'Arrêter',
    outputLangTitle: 'Choisissez la langue audio de sortie',
    langs: { auto: 'Original', es: 'Espagnol', en: 'Anglais', fr: 'Français', de: 'Allemand', it: 'Italien', pt: 'Portugais', zh: 'Chinois', ja: 'Japonais' },
    langTitles: { auto: 'Sans traduction : langue originale de la page', zh: 'Chinois (mandarin)' },
    voiceTitle: 'Voix',
    genderFemale: 'Féminine',
    genderMale: 'Masculine',
    voiceAuto: 'Automatique (meilleure voix naturelle)',
    voiceSelectLabel: 'Voix préférée',
    voiceSelected: (n) => `Voix : ${n}`,
    voicePending: 'La voix sera choisie à la lecture',
    voiceDefault: 'par défaut',
    voiceWarn: '⚠️ Certaines voix masculines/féminines peuvent ne pas être disponibles dans toutes les langues. Si votre appareil n’en dispose pas pour la langue choisie, la voix installée sera utilisée.',
    settingsTitle: 'Paramètres',
    muteTitle: 'Couper le son',
    unmuteTitle: 'Rétablir le son',
    volLabel: 'Volume',
    rateLabel: 'Vitesse',
    exportBtn: 'Exporter le texte (.txt)',
    exporting: 'Traduction et exportation…',
    exported: 'Texte exporté.',
    downloadingTranslator: (p) => `Téléchargement du traducteur… ${p}%`,
    translating: (k, n) => `Traduction… ${k} / ${n}`,
    errNoTab: 'Aucun onglet actif.',
    errNeedGrant: "Accordez d'abord l'autorisation de lecture ci-dessus.",
    errUnsupportedPage: 'Cette page ne peut pas être lue (pages internes Chrome ou Chrome Web Store).',
    errAccessTab: "Impossible d'accéder à cet onglet. Rechargez la page et réessayez.",
    errNoText: 'Aucun texte lisible trouvé sur cette page.',
    errNoSelection: "Sélectionnez d'abord du texte sur la page.",
    errNoTranslator: 'Ce Chrome ne dispose pas de la traduction intégrée (Chrome 138+ requis).',
    errPairUnavailable: (s, t) => `Chrome ne peut pas traduire de ${s} vers ${t} sur cet appareil.`,
    errTranslateFailed: "La traduction n'est pas disponible pour le moment. Réessayez ou choisissez une autre langue.",
    msgPickerStart: 'Survolez un bloc et cliquez. ÉCHAP pour annuler.',
    msgGrantOk: 'Autorisation accordée. Lecture prête.',
    msgGrantDenied: 'Impossible de lire les sites sans cette autorisation.',
    msgLoadFirst: 'Chargez un texte : Page, Sélection ou Zone.',
    msgVoiceMismatch: (g, l) => `Certaines voix ${g} sont indisponibles en ${l}. Utilisation de la meilleure voix installée.`,
    genderAdjFemale: 'féminines',
    genderAdjMale: 'masculines',
    msgNoVoice: (l) => `Aucune voix installée pour ${l}.`,
    msgPlaybackFail: "Impossible de lire l'audio avec les voix de cet appareil.",
    msgFailover: 'Cette voix ne répond pas. Changement vers une autre voix…',
    tipIdle: 'Survolez un bloc · ÉCHAP annule',
    tipWords: '{n} mots · cliquer pour lire',
  },
  de: {
    subtitle: 'Sprachleser',
    uiLangTitle: 'Oberflächensprache',
    themeDark: 'Nachtmodus',
    themeLight: 'Tagmodus',
    introTitle: 'Kurzanleitung',
    introShow: 'Anleitung zeigen',
    introHide: 'Anleitung ausblenden',
    introWhatLabel: 'Wofür ist das?',
    introWhatText: 'WEBTALKER liest laut vor, was Sie auf einer Webseite sehen: die gesamte Seite, markierten Text oder einen per Maus gewählten Bereich. Zudem kann es den Text in Ihre Wunschsprache übersetzen.',
    introHowLabel: 'So starten Sie:',
    introStep1: 'Leseberechtigung erteilen (nur beim ersten Mal).',
    introStep2: 'Gewünschte Webseite öffnen.',
    introStep3: 'Wählen Sie die Ausgabesprache.',
    introStep4: 'Klicken Sie auf Seite, Auswahl oder Bereich und dann auf ▶.',
    accessStrong: 'Berechtigung fehlt.',
    accessText: 'WEBTALKER muss den Text der besuchten Webseiten lesen dürfen. Wird nur einmal abgefragt.',
    grantBtn: 'Lesen erlauben',
    modeTitle: 'Lesemodus',
    modePage: 'Seite',
    modeSel: 'Auswahl',
    modeZone: 'Bereich',
    statusIdle: 'Bereit',
    statusPlaying: 'Liest vor…',
    statusPaused: 'Pausiert',
    statusPreparing: 'Vorbereitung…',
    statusEmpty: 'Kein Inhalt',
    previewEmpty: 'Wählen Sie eine Option zum Starten.',
    previewDone: 'Vorlesen beendet.',
    counter: (cur, tot) => `${cur} / ${tot} Absätze`,
    rewTitle: 'Vorheriger Absatz',
    playTitle: 'Abspielen',
    pauseTitle: 'Pause',
    ffTitle: 'Nächster Absatz',
    stopTitle: 'Stopp',
    outputLangTitle: 'Ausgabesprache für Audio wählen',
    langs: { auto: 'Original', es: 'Spanisch', en: 'Englisch', fr: 'Französisch', de: 'Deutsch', it: 'Italienisch', pt: 'Portugiesisch', zh: 'Chinesisch', ja: 'Japanisch' },
    langTitles: { auto: 'Unübersetzt: Originalsprache der Seite', zh: 'Chinesisch (Mandarin)' },
    voiceTitle: 'Stimme',
    genderFemale: 'Weiblich',
    genderMale: 'Männlich',
    voiceAuto: 'Automatisch (beste natürliche Stimme)',
    voiceSelectLabel: 'Bevorzugte Stimme',
    voiceSelected: (n) => `Stimme: ${n}`,
    voicePending: 'Stimme wird beim Abspielen gewählt',
    voiceDefault: 'Standard',
    voiceWarn: '⚠️ Einige männliche/weibliche Stimmen sind möglicherweise nicht in allen Sprachen verfügbar. Wenn auf Ihrem Gerät keine passende Stimme vorhanden ist, wird die verfügbare installierte Stimme verwendet.',
    settingsTitle: 'Einstellungen',
    muteTitle: 'Stummschalten',
    unmuteTitle: 'Ton aktivieren',
    volLabel: 'Lautstärke',
    rateLabel: 'Geschwindigkeit',
    exportBtn: 'Text exportieren (.txt)',
    exporting: 'Übersetzen und exportieren…',
    exported: 'Text exportiert.',
    downloadingTranslator: (p) => `Übersetzer wird geladen… ${p}%`,
    translating: (k, n) => `Übersetze… ${k} / ${n}`,
    errNoTab: 'Kein aktiver Tab.',
    errNeedGrant: 'Bitte zuerst oben die Leseberechtigung erteilen.',
    errUnsupportedPage: 'Diese Seite wird nicht unterstützt (interne Chrome-Seiten oder Chrome Web Store).',
    errAccessTab: 'Kein Zugriff auf diesen Tab. Seite neu laden und erneut versuchen.',
    errNoText: 'Kein lesbarer Text auf dieser Seite gefunden.',
    errNoSelection: 'Bitte zuerst Text auf der Seite markieren.',
    errNoTranslator: 'Dieses Chrome unterstützt keine integrierte Übersetzung (Chrome 138+ erforderlich).',
    errPairUnavailable: (s, t) => `Chrome kann auf diesem Gerät nicht von ${s} nach ${t} übersetzen.`,
    errTranslateFailed: 'Die Übersetzung ist gerade nicht verfügbar. Versuche es erneut oder wähle eine andere Sprache.',
    msgPickerStart: 'Maus über einen Block bewegen und klicken. ESC zum Abbrechen.',
    msgGrantOk: 'Berechtigung erteilt. Jetzt vorlesebereit.',
    msgGrantDenied: 'Ohne diese Berechtigung können Webseiten nicht gelesen werden.',
    msgLoadFirst: 'Bitte Text laden: Seite, Auswahl oder Bereich.',
    msgVoiceMismatch: (g, l) => `Einige ${g} Stimmen sind für ${l} nicht verfügbar. Beste installierte Stimme wird genutzt.`,
    genderAdjFemale: 'weibliche',
    genderAdjMale: 'männliche',
    msgNoVoice: (l) => `Keine Stimmen für ${l} installiert.`,
    msgPlaybackFail: 'Audio konnte mit den Stimmen dieses Geräts nicht wiedergegeben werden.',
    msgFailover: 'Stimme reagiert nicht. Wechsle zur nächsten verfügbaren…',
    tipIdle: 'Block mit Maus wählen · ESC bricht ab',
    tipWords: '{n} Wörter · zum Lesen klicken',
  },
  it: {
    subtitle: 'Lettore vocale',
    uiLangTitle: "Lingua dell'interfaccia",
    themeDark: 'Modalità notte',
    themeLight: 'Modalità giorno',
    introTitle: 'Guida rapida',
    introShow: 'Mostra guida',
    introHide: 'Nascondi guida',
    introWhatLabel: 'A cosa serve?',
    introWhatText: 'WEBTALKER legge ad alta voce ciò che vedi su una pagina web: l’intera pagina, un testo selezionato o un blocco scelto con il mouse. Può anche tradurlo nella lingua desiderata.',
    introHowLabel: 'Come iniziare:',
    introStep1: 'Concedi il permesso di lettura (solo la prima volta).',
    introStep2: 'Apri la pagina web che vuoi ascoltare.',
    introStep3: 'Scegli la lingua di uscita.',
    introStep4: 'Premi Pagina, Selezione o Zona e poi ▶.',
    accessStrong: 'Permesso mancante.',
    accessText: 'WEBTALKER deve poter leggere il testo dei siti che visiti. Viene chiesto una sola volta.',
    grantBtn: 'Consenti lettura',
    modeTitle: 'Modalità di lettura',
    modePage: 'Pagina',
    modeSel: 'Selezione',
    modeZone: 'Zona',
    statusIdle: 'Pronto',
    statusPlaying: 'Lettura…',
    statusPaused: 'In pausa',
    statusPreparing: 'Preparazione…',
    statusEmpty: 'Nessun contenuto',
    previewEmpty: "Scegli un'opzione per iniziare.",
    previewDone: 'Lettura terminata.',
    counter: (cur, tot) => `${cur} / ${tot} paragrafi`,
    rewTitle: 'Paragrafo precedente',
    playTitle: 'Riproduci',
    pauseTitle: 'Pausa',
    ffTitle: 'Paragrafo successivo',
    stopTitle: 'Ferma',
    outputLangTitle: "Seleziona la lingua di uscita dell'audio",
    langs: { auto: 'Originale', es: 'Spagnolo', en: 'Inglese', fr: 'Francese', de: 'Tedesco', it: 'Italiano', pt: 'Portoghese', zh: 'Cinese', ja: 'Giapponese' },
    langTitles: { auto: 'Senza traduzione: lingua originale della pagina', zh: 'Cinese (mandarino)' },
    voiceTitle: 'Voce',
    genderFemale: 'Femminile',
    genderMale: 'Maschile',
    voiceAuto: 'Automatica (miglior voce naturale)',
    voiceSelectLabel: 'Voce preferita',
    voiceSelected: (n) => `Voce: ${n}`,
    voicePending: 'La voce verrà scelta alla riproduzione',
    voiceDefault: 'predefinita',
    voiceWarn: '⚠️ Alcune voci maschili/femminili potrebbero non essere disponibili in tutte le lingue. Se il dispositivo non dispone di una voce maschile/femminile per la lingua scelta, verrà usata quella installata.',
    settingsTitle: 'Impostazioni',
    muteTitle: 'Silenzia',
    unmuteTitle: 'Riattiva audio',
    volLabel: 'Volume',
    rateLabel: 'Velocità',
    exportBtn: 'Esporta testo (.txt)',
    exporting: 'Traduzione ed esportazione…',
    exported: 'Testo esportato.',
    downloadingTranslator: (p) => `Download traduttore… ${p}%`,
    translating: (k, n) => `Traduzione… ${k} / ${n}`,
    errNoTab: 'Nessuna scheda attiva.',
    errNeedGrant: 'Concedi prima il permesso di lettura (riquadro sopra).',
    errUnsupportedPage: 'Questa pagina non supporta la lettura (pagine interne di Chrome o Chrome Web Store).',
    errAccessTab: 'Impossibile accedere a questa scheda. Ricarica la pagina e riprova.',
    errNoText: 'Nessun testo leggibile trovato in questa pagina.',
    errNoSelection: 'Seleziona prima un testo nella pagina.',
    errNoTranslator: 'Questo Chrome non include la traduzione integrata (serve Chrome 138 o superiore).',
    errPairUnavailable: (s, t) => `Chrome non può tradurre da ${s} a ${t} su questo dispositivo.`,
    errTranslateFailed: 'La traduzione non è disponibile in questo momento. Riprova o scegli un’altra lingua.',
    msgPickerStart: 'Passa il mouse su un blocco e clicca. ESC per uscire.',
    msgGrantOk: 'Permesso concesso. Puoi iniziare la lettura.',
    msgGrantDenied: 'Senza questo permesso non è possibile leggere le pagine.',
    msgLoadFirst: 'Carica prima un testo: Pagina, Selezione o Zona.',
    msgVoiceMismatch: (g, l) => `Alcune voci ${g} potrebbero non essere disponibili in ${l}. Uso la migliore disponibile.`,
    genderAdjFemale: 'femminili',
    genderAdjMale: 'maschili',
    msgNoVoice: (l) => `Nessuna voce installata per ${l}.`,
    msgPlaybackFail: 'Impossibile riprodurre audio con le voci del dispositivo.',
    msgFailover: 'La voce non risponde. Passo a un’altra disponibile…',
    tipIdle: 'Passa su un blocco · ESC annulla',
    tipWords: '{n} parole · clicca per leggere',
  },
  pt: {
    subtitle: 'Leitor de voz',
    uiLangTitle: 'Idioma da interface',
    themeDark: 'Modo noturno',
    themeLight: 'Modo claro',
    introTitle: 'Guia rápido',
    introShow: 'Mostrar guia',
    introHide: 'Ocultar guia',
    introWhatLabel: 'Para que serve?',
    introWhatText: 'O WEBTALKER lê em voz alta o que você está vendo em uma página: a página completa, um texto selecionado ou um bloco escolhido com o mouse. Também pode traduzi-lo para o idioma desejado.',
    introHowLabel: 'Como começar:',
    introStep1: 'Conceda a permissão de leitura (apenas na primeira vez).',
    introStep2: 'Abra a página que deseja ouvir.',
    introStep3: 'Escolha o idioma de saída.',
    introStep4: 'Clique em Página, Seleção ou Zona e depois em ▶.',
    accessStrong: 'Falta uma permissão.',
    accessText: 'O WEBTALKER precisa ler o texto dos sites que você visita. Solicitado apenas uma vez.',
    grantBtn: 'Permitir leitura',
    modeTitle: 'Modo de leitura',
    modePage: 'Página',
    modeSel: 'Seleção',
    modeZone: 'Zona',
    statusIdle: 'Pronto',
    statusPlaying: 'Lendo…',
    statusPaused: 'Em pausa',
    statusPreparing: 'Preparando…',
    statusEmpty: 'Sem conteúdo',
    previewEmpty: 'Escolha uma opção para começar.',
    previewDone: 'Leitura concluída.',
    counter: (cur, tot) => `${cur} / ${tot} parágrafos`,
    rewTitle: 'Parágrafo anterior',
    playTitle: 'Reproduzir',
    pauseTitle: 'Pausar',
    ffTitle: 'Próximo parágrafo',
    stopTitle: 'Parar',
    outputLangTitle: 'Selecione o idioma de saída do áudio',
    langs: { auto: 'Original', es: 'Espanhol', en: 'Inglês', fr: 'Francês', de: 'Alemão', it: 'Italiano', pt: 'Português', zh: 'Chinês', ja: 'Japonês' },
    langTitles: { auto: 'Sem tradução: lê no idioma da página', zh: 'Chinês (mandarim)' },
    voiceTitle: 'Voz',
    genderFemale: 'Feminina',
    genderMale: 'Masculina',
    voiceAuto: 'Automática (melhor voz natural)',
    voiceSelectLabel: 'Voz preferida',
    voiceSelected: (n) => `Voz: ${n}`,
    voicePending: 'A voz será escolhida ao reproduzir',
    voiceDefault: 'padrão',
    voiceWarn: '⚠️ Algumas vozes masculinas/femininas podem não estar disponíveis em todos os idiomas. Se o seu dispositivo não tiver uma voz masculina/feminina para o idioma escolhido, será usada a que estiver instalada.',
    settingsTitle: 'Ajustes',
    muteTitle: 'Silenciar',
    unmuteTitle: 'Ativar som',
    volLabel: 'Volume',
    rateLabel: 'Velocidade',
    exportBtn: 'Exportar texto (.txt)',
    exporting: 'Traduzindo e exportando…',
    exported: 'Texto exportado.',
    downloadingTranslator: (p) => `Baixando tradutor… ${p}%`,
    translating: (k, n) => `Traduzindo… ${k} / ${n}`,
    errNoTab: 'Nenhuma aba ativa.',
    errNeedGrant: 'Conceda primeiro a permissão de leitura (cartão acima).',
    errUnsupportedPage: 'Esta página não permite leitura (páginas internas do Chrome ou Chrome Web Store).',
    errAccessTab: 'Não foi possível acessar esta aba. Recarregue a página e tente novamente.',
    errNoText: 'Nenhum texto legível encontrado nesta página.',
    errNoSelection: 'Selecione primeiro um texto na página.',
    errNoTranslator: 'Este Chrome não inclui tradução integrada (necessário Chrome 138 ou superior).',
    errPairUnavailable: (s, t) => `O Chrome não pode traduzir de ${s} para ${t} neste dispositivo.`,
    errTranslateFailed: 'A tradução não está disponível agora. Tente novamente ou escolha outro idioma.',
    msgPickerStart: 'Passe o mouse sobre um bloco e clique. ESC para sair.',
    msgGrantOk: 'Permissão concedida. Já pode ouvir.',
    msgGrantDenied: 'Sem esta permissão não é possível ler as páginas.',
    msgLoadFirst: 'Carregue um texto: Página, Seleção ou Zona.',
    msgVoiceMismatch: (g, l) => `Algumas vozes ${g} podem não estar disponíveis em ${l}. Usando a melhor voz instalada.`,
    genderAdjFemale: 'femininas',
    genderAdjMale: 'masculinas',
    msgNoVoice: (l) => `Não há vozes instaladas para ${l}.`,
    msgPlaybackFail: 'Não foi possível reproduzir o áudio com as vozes deste dispositivo.',
    msgFailover: 'Essa voz não responde. Trocando para outra disponível…',
    tipIdle: 'Passe o mouse sobre um bloco · ESC cancela',
    tipWords: '{n} palavras · clique para ler',
  },
  zh: {
    subtitle: '语音朗读器',
    uiLangTitle: '界面语言',
    themeDark: '夜间模式',
    themeLight: '日间模式',
    introTitle: '快速指南',
    introShow: '显示指南',
    introHide: '收起指南',
    introWhatLabel: '功能简介：',
    introWhatText: 'WEBTALKER 可朗读当前网页内容：完整页面、选中文本或鼠标点击的区域块，并支持翻译为您选择的语言。',
    introHowLabel: '开始使用：',
    introStep1: '授予网页读取权限（仅首次需要）。',
    introStep2: '打开想要收听的网页。',
    introStep3: '选择音频输出语言。',
    introStep4: '点击“页面”、“选区”或“区域”，然后按 ▶。',
    accessStrong: '缺少权限。',
    accessText: 'WEBTALKER 需要读取您访问的网页文本，仅需授权一次。',
    grantBtn: '允许读取',
    modeTitle: '朗读模式',
    modePage: '页面',
    modeSel: '选区',
    modeZone: '区域',
    statusIdle: '就绪',
    statusPlaying: '正在朗读…',
    statusPaused: '已暂停',
    statusPreparing: '准备中…',
    statusEmpty: '无内容',
    previewEmpty: '请选择一种方式开始。',
    previewDone: '朗读完成。',
    counter: (cur, tot) => `${cur} / ${tot} 段`,
    rewTitle: '上一段',
    playTitle: '播放',
    pauseTitle: '暂停',
    ffTitle: '下一段',
    stopTitle: '停止',
    outputLangTitle: '选择音频输出语言',
    langs: { auto: '原文', es: '西班牙语', en: '英语', fr: '法语', de: '德语', it: '意大利语', pt: '葡萄牙语', zh: '中文', ja: '日语' },
    langTitles: { auto: '不翻译：按网页原语言朗读', zh: '中文（普通话）' },
    voiceTitle: '语音',
    genderFemale: '女声',
    genderMale: '男声',
    voiceAuto: '自动（最佳自然语音）',
    voiceSelectLabel: '首选语音',
    voiceSelected: (n) => `语音：${n}`,
    voicePending: '播放时自动选择语音',
    voiceDefault: '系统默认',
    voiceWarn: '⚠️ 部分男声/女声可能并非在所有语言中都可用。如果您的设备没有所选语言的男声/女声，将使用已安装的可用语音。',
    settingsTitle: '设置',
    muteTitle: '静音',
    unmuteTitle: '取消静音',
    volLabel: '音量',
    rateLabel: '语速',
    exportBtn: '导出文本 (.txt)',
    exporting: '正在翻译并导出…',
    exported: '文本已导出。',
    downloadingTranslator: (p) => `正在下载翻译模型… ${p}%`,
    translating: (k, n) => `正在翻译… ${k} / ${n}`,
    errNoTab: '没有活动的标签页。',
    errNeedGrant: '请先在上方授予读取权限。',
    errUnsupportedPage: '此页面不支持朗读（Chrome 内部页面或应用商店）。',
    errAccessTab: '无法访问此标签页，请刷新页面后重试。',
    errNoText: '在此页面未找到可朗读的文本。',
    errNoSelection: '请先在网页中选中一段文本。',
    errNoTranslator: '当前 Chrome 不支持内置翻译（需要 Chrome 138 或更高版本）。',
    errPairUnavailable: (s, t) => `当前设备无法将 ${s} 翻译为 ${t}。`,
    errTranslateFailed: '翻译暂时不可用。请重试或选择其他语言。',
    msgPickerStart: '将鼠标悬停在区块上并点击，按 ESC 取消。',
    msgGrantOk: '已授权，可以开始朗读。',
    msgGrantDenied: '没有此权限将无法读取网页内容。',
    msgLoadFirst: '请先加载文本：页面、选区或区域。',
    msgVoiceMismatch: (g, l) => `${l} 的部分${g}可能不可用，将使用最佳已安装语音。`,
    genderAdjFemale: '女声',
    genderAdjMale: '男声',
    msgNoVoice: (l) => `未安装 ${l} 语音。`,
    msgPlaybackFail: '无法使用当前设备的语音播放音频。',
    msgFailover: '该语音无响应，正在切换至其他可用语音…',
    tipIdle: '将鼠标悬停在区块上 · 按 ESC 取消',
    tipWords: '{n} 词 · 点击朗读',
  },
  ja: {
    subtitle: '音声リーダー',
    uiLangTitle: 'インターフェースの言語',
    themeDark: 'ナイトモード',
    themeLight: 'デイモード',
    introTitle: 'クイックガイド',
    introShow: 'ガイドを表示',
    introHide: 'ガイドを隠す',
    introWhatLabel: '用途',
    introWhatText: 'WEBTALKERは、Webページで表示されている内容を音声で読み上げます。ページ全体、選択したテキスト、マウスで選んだブロックを読み上げできます。さらに、選んだ言語に翻訳して読み上げることもできます。',
    introHowLabel: '使い方：',
    introStep1: '読み取りの許可を与えます（初回のみ）。',
    introStep2: '聞きたいWebページを開きます。',
    introStep3: '出力言語を選びます。',
    introStep4: '「ページ」「選択」「ゾーン」のいずれかを押し、次に ▶ を押します。',
    accessStrong: '許可が必要です。',
    accessText: 'WEBTALKERは、訪問するWebサイトのテキストを読み取る必要があります。許可は一度だけ求められます。',
    grantBtn: '読み取りを許可',
    modeTitle: '読み取りモード',
    modePage: 'ページ',
    modeSel: '選択',
    modeZone: 'ゾーン',
    statusIdle: '準備完了',
    statusPlaying: '読み上げ中…',
    statusPaused: '一時停止中',
    statusPreparing: '準備中…',
    statusEmpty: 'コンテンツなし',
    previewEmpty: '開始するには方法を選んでください。',
    previewDone: '読み上げが終了しました。',
    counter: (cur, tot) => `${cur} / ${tot} 段落`,
    rewTitle: '前の段落',
    playTitle: '再生',
    pauseTitle: '一時停止',
    ffTitle: '次の段落',
    stopTitle: '停止',
    outputLangTitle: '音声の出力言語を選択',
    langs: { auto: '原文', es: 'スペイン語', en: '英語', fr: 'フランス語', de: 'ドイツ語', it: 'イタリア語', pt: 'ポルトガル語', zh: '中国語', ja: '日本語' },
    langTitles: { auto: '翻訳なし：ページの言語で読み上げます', zh: '中国語（標準中国語）' },
    voiceTitle: '音声',
    genderFemale: '女性',
    genderMale: '男性',
    voiceAuto: '自動（最適な自然な音声）',
    voiceSelectLabel: '優先する音声',
    voiceSelected: (n) => `音声：${n}`,
    voicePending: '再生時に音声を選択します',
    voiceDefault: '既定',
    voiceWarn: '⚠️ 一部の男性/女性の音声は、すべての言語では利用できない場合があります。端末に選んだ言語の男性/女性の音声がない場合は、インストール済みの音声を使用します。',
    settingsTitle: '設定',
    muteTitle: 'ミュート',
    unmuteTitle: 'ミュート解除',
    volLabel: '音量',
    rateLabel: '速度',
    exportBtn: 'テキストを書き出す (.txt)',
    exporting: '翻訳して書き出しています…',
    exported: 'テキストを書き出しました。',
    downloadingTranslator: (p) => `翻訳モデルをダウンロード中… ${p}%`,
    translating: (k, n) => `翻訳中… ${k} / ${n}`,
    errNoTab: 'アクティブなタブがありません。',
    errNeedGrant: '先に読み取りの許可を与えてください（上のカード）。',
    errUnsupportedPage: 'このページは読み上げに対応していません（Chromeの内部ページまたはChromeウェブストア）。',
    errAccessTab: 'このタブにアクセスできません。ページを再読み込みしてから、もう一度お試しください。',
    errNoText: 'このページで読み上げ可能なテキストが見つかりませんでした。',
    errNoSelection: '先にページ上でテキストを選択してください。',
    errNoTranslator: 'このChromeには内蔵翻訳機能が含まれていません（Chrome 138以降が必要です）。',
    errPairUnavailable: (s, t) => `このデバイスでは ${s} から ${t} への翻訳はできません。`,
    errTranslateFailed: '現在、翻訳を利用できません。もう一度お試しいただくか、別の言語を選んでください。',
    msgPickerStart: 'ブロックにマウスを重ねてクリックしてください。ESCで終了します。',
    msgGrantOk: '許可されました。読み上げを開始できます。',
    msgGrantDenied: 'この許可がないと、Webサイトを読み取ることができません。',
    msgLoadFirst: '先にテキストを読み込んでください：ページ、選択、またはゾーン。',
    msgVoiceMismatch: (g, l) => `${l}では一部の${g}音声が利用できない場合があります。インストール済みの最適な音声を使用します。`,
    genderAdjFemale: '女性の',
    genderAdjMale: '男性の',
    msgNoVoice: (l) => `${l}用の音声がインストールされていません。`,
    msgPlaybackFail: 'この端末の音声では再生できませんでした。',
    msgFailover: 'その音声は応答しません。利用可能な別の音声に切り替えます…',
    tipIdle: 'ブロックにマウスを重ねてください · ESCでキャンセル',
    tipWords: '{n} 語 · クリックで読み上げ',
  },
  ro: {
    subtitle: 'Cititor vocal',
    uiLangTitle: 'Limba interfeței',
    themeDark: 'Mod întunecat',
    themeLight: 'Mod luminos',
    introTitle: 'Ghid rapid',
    introShow: 'Afișează ghidul',
    introHide: 'Ascunde ghidul',
    introWhatLabel: 'La ce folosește?',
    introWhatText: 'WEBTALKER citește cu voce tare ceea ce vezi pe un site: întreaga pagină, textul selectat sau un bloc anume ales cu mouse-ul. De asemenea, îl poate traduce în limba dorită.',
    introHowLabel: 'Cum începi:',
    introStep1: 'Acordă permisiunea de citire (doar prima dată).',
    introStep2: 'Deschide pagina web pe care vrei să o asculți.',
    introStep3: 'Alege limba de ieșire.',
    introStep4: 'Apasă Pagină, Selecție sau Zonă, apoi ▶.',
    accessStrong: 'Lipsește o permisiune.',
    accessText: 'WEBTALKER trebuie să citească textul site-urilor pe care le vizitezi. Se solicită o singură dată.',
    grantBtn: 'Permite citirea',
    modeTitle: 'Mod de citire',
    modePage: 'Pagină',
    modeSel: 'Selecție',
    modeZone: 'Zonă',
    statusIdle: 'Pregătit',
    statusPlaying: 'Se citește…',
    statusPaused: 'În pauză',
    statusPreparing: 'Se pregătește…',
    statusEmpty: 'Fără conținut',
    previewEmpty: 'Alege o opțiune pentru a începe.',
    previewDone: 'Citirea s-a terminat.',
    counter: (cur, tot) => `${cur} / ${tot} paragrafe`,
    rewTitle: 'Paragraful anterior',
    playTitle: 'Redă',
    pauseTitle: 'Pauză',
    ffTitle: 'Paragraful următor',
    stopTitle: 'Oprește',
    outputLangTitle: 'Selectează limba de ieșire a sunetului',
    langs: { auto: 'Original', es: 'Spaniolă', en: 'Engleză', fr: 'Franceză', de: 'Germană', it: 'Italiană', pt: 'Portugheză', zh: 'Chineză', ja: 'Japoneză' },
    langTitles: { auto: 'Fără traducere: se citește în limba paginii', zh: 'Chineză (mandarină)' },
    voiceTitle: 'Voce',
    genderFemale: 'Feminină',
    genderMale: 'Masculină',
    voiceAuto: 'Automată (cea mai bună voce naturală)',
    voiceSelectLabel: 'Vocea preferată',
    voiceSelected: (n) => `Voce: ${n}`,
    voicePending: 'Vocea va fi aleasă la redare',
    voiceDefault: 'implicită',
    voiceWarn: '⚠️ Unele voci masculine/feminine pot să nu fie disponibile în toate limbile. Dacă dispozitivul nu are o voce masculină/feminină pentru limba aleasă, se va folosi vocea instalată disponibilă.',
    settingsTitle: 'Setări',
    muteTitle: 'Fără sunet',
    unmuteTitle: 'Activează sunetul',
    volLabel: 'Volum',
    rateLabel: 'Viteză',
    exportBtn: 'Exportă textul (.txt)',
    exporting: 'Se traduce și se exportă…',
    exported: 'Text exportat.',
    downloadingTranslator: (p) => `Se descarcă traducătorul… ${p}%`,
    translating: (k, n) => `Se traduce… ${k} / ${n}`,
    errNoTab: 'Nu există nicio filă activă.',
    errNeedGrant: 'Mai întâi acordă permisiunea de citire (cardul de mai sus).',
    errUnsupportedPage: 'Această pagină nu poate fi citită (pagini interne Chrome sau Chrome Web Store).',
    errAccessTab: 'Nu pot accesa această filă. Reîncarcă pagina și încearcă din nou.',
    errNoText: 'Nu am găsit text citibil pe această pagină.',
    errNoSelection: 'Selectează mai întâi un text pe pagină.',
    errNoTranslator: 'Această versiune de Chrome nu include traducerea integrată (este necesar Chrome 138 sau mai nou).',
    errPairUnavailable: (s, t) => `Chrome nu poate traduce din ${s} în ${t} pe acest dispozitiv.`,
    errTranslateFailed: 'Traducerea nu este disponibilă acum. Încearcă din nou sau alege altă limbă.',
    msgPickerStart: 'Treci cu mouse-ul peste un bloc și fă clic. ESC pentru a ieși.',
    msgGrantOk: 'Permisiune acordată. Poți începe citirea.',
    msgGrantDenied: 'Fără această permisiune nu pot citi site-urile.',
    msgLoadFirst: 'Încarcă mai întâi un text: Pagină, Selecție sau Zonă.',
    msgVoiceMismatch: (g, l) => `Unele voci ${g} pot să nu fie disponibile în ${l}. Folosesc cea mai bună voce instalată.`,
    genderAdjFemale: 'feminine',
    genderAdjMale: 'masculine',
    msgNoVoice: (l) => `Nu există voci instalate pentru ${l}.`,
    msgPlaybackFail: 'Nu s-a putut reda sunetul cu vocile acestui dispozitiv.',
    msgFailover: 'Vocea nu răspunde. Trec la altă voce disponibilă…',
    tipIdle: 'Treci cu mouse-ul peste un bloc · ESC anulează',
    tipWords: '{n} cuvinte · clic pentru a citi',
  },
};

const state = {
  mode: null,          // 'page' | 'selection' | 'zone'
  tabId: null,
  title: '',
  url: '',
  paras: [],           // párrafos originales (índice = párrafo resaltado en la web)
  spoken: [],          // párrafos que se leen (originales o traducidos)
  spokenFor: null,     // idioma de la traducción activa (null = original)
  cache: {},           // traducciones de párrafos ya hechas, por idioma de salida
  titleCache: {},      // traducciones de título ya hechas, por idioma de salida
  segs: [],            // fragmentos hablables {text, para, start}
  total: 0,            // longitud total en caracteres
  pos: 0,              // posición global de lectura
  status: 'idle',      // idle | preparing | playing | paused
  statusMsg: null,     // mensaje dinámico mientras se prepara o traduce
  finished: false,     // lectura terminada de forma natural (barra al 100 %)
  lang: 'auto',        // idioma de salida elegido
  uiLang: 'es',        // idioma de la interfaz
  docLang: null,       // idioma detectado de la página
  gender: 'female',
  voiceName: 'auto',   // 'auto' o nombre exacto elegido manualmente
  rate: 1,
  volume: 1,
  muted: false,
  theme: 'light',
  introCollapsed: false,
  picker: false,       // Selector de Zonas activo
  token: 0,            // invalida callbacks de locuciones anteriores
  lastPara: -1,
  lastSentence: '',
  cur: 0,              // fragmento que suena
  queued: -1,          // último fragmento encolado en chrome.tts
  supportsEnd: true,   // la voz emite el evento 'end'
  voices: [],
  voice: null,
  failed: new Set(),   // voces que han fallado en esta sesión de lectura
  started: false,      // ¿ha empezado a sonar algún fragmento?
  watchdog: null,      // temporizador: si la voz no arranca, se cambia de voz
  endTimer: null,      // temporizador de respaldo para voces sin evento 'end'
  baseCps: CPS_LATIN,  // velocidad real de la voz (caracteres/seg a 1x)
  cpsCalibrated: false,// ¿ya hay una medida real de esta voz?
  clock: null,         // { k, at, charAt }: avance estimado del fragmento actual
  segStart: null,      // { k, at, offset }: medida para calibrar la velocidad
  ticker: null,        // intervalo que refresca barra y cuenta atrás
};

const t = () => I18N[state.uiLang] || I18N.es;


// Textos de licencia ExtensionPay. Se mantienen separados del resto de la UI
// para que la pantalla de activación también esté traducida en los siete idiomas.
const LICENSE_I18N = {
  es: {
    brand: 'Acceso y licencia', loading: 'Comprobando tu licencia…', title: 'Activa WEBTALKER',
    startMessage: 'Empieza con 7 días de prueba gratuita. Después, un único pago de 7 € para siempre.',
    trial: 'Empezar prueba gratuita de 7 días', buy: 'Comprar licencia de por vida · 7 €',
    login: 'Ya tengo una cuenta / Recuperar compra', retry: 'Volver a comprobar',
    foot: 'Pago único, sin suscripciones ni renovaciones. Tras pagar 7 €, tendrás acceso permanente.',
    account: 'Cuenta:', settingsTitle: 'Licencia WEBTALKER', checking: 'Comprobando estado…',
    buyShort: 'Comprar licencia · 7 €', paidStatus: 'Licencia permanente activa',
    trialStatus: d => `Prueba gratuita activa hasta ${d}`,
    expiredTitle: 'Tu prueba gratuita de 7 días ha terminado',
    expiredMessage: 'Para seguir utilizando WEBTALKER, compra la licencia permanente por 7 €.',
    errorTitle: 'No se pudo comprobar tu licencia', errorMessage: 'Comprueba tu conexión a Internet y vuelve a intentarlo.',
    errorDetail: 'Error de conexión con ExtensionPay.',
    langLabel: 'Idioma',
    trialNote: 'Recibirás un enlace en tu correo para activar los 7 días. Si te equivocaste de dirección, cierra la ventana y vuelve a pulsar aquí para intentarlo con otro correo.',
    sentTo: email => `Hemos enviado un enlace a ${email}. ¿Te equivocaste? Cambiar correo`,
    sentGeneric: 'Hemos enviado un enlace a tu correo. ¿Te equivocaste? Cambiar correo',
    changeEmail: 'Cambiar correo',
    sentHelp: 'Si no recibes el enlace, revisa la carpeta de spam o prueba con otra dirección.',
    sentPending: 'Cuando confirmes el enlace, el panel se desbloqueará automáticamente.'
  },
  en: {
    brand: 'Access and licence', loading: 'Checking your licence…', title: 'Activate WEBTALKER',
    startMessage: 'Start with a 7-day free trial. Then pay €7 once for lifetime access.',
    trial: 'Start 7-day free trial', buy: 'Buy lifetime licence · €7',
    login: 'I already have an account / Restore purchase', retry: 'Check again',
    foot: 'One-time payment. No subscriptions or renewals. Pay €7 for permanent access.',
    account: 'Account:', settingsTitle: 'WEBTALKER licence', checking: 'Checking status…',
    buyShort: 'Buy licence · €7', paidStatus: 'Lifetime licence active',
    trialStatus: d => `Free trial active until ${d}`,
    expiredTitle: 'Your 7-day free trial has ended',
    expiredMessage: 'To keep using WEBTALKER, buy the lifetime licence for €7.',
    errorTitle: 'Your licence could not be checked', errorMessage: 'Check your Internet connection and try again.',
    errorDetail: 'Could not connect to ExtensionPay.',
    langLabel: 'Language',
    trialNote: 'You will receive a link by email to activate the 7 days. If you entered the wrong address, close the window and press here again to try with another email.',
    sentTo: email => `We sent a link to ${email}. Got it wrong? Change email`,
    sentGeneric: 'We sent a link to your email. Got it wrong? Change email',
    changeEmail: 'Change email',
    sentHelp: 'If you do not receive the link, check your spam folder or try another address.',
    sentPending: 'Once you confirm the link, the panel will unlock automatically.'
  },
  fr: {
    brand: 'Accès et licence', loading: 'Vérification de votre licence…', title: 'Activer WEBTALKER',
    startMessage: 'Commencez par 7 jours d’essai gratuit. Puis payez 7 € une seule fois pour un accès à vie.',
    trial: 'Commencer l’essai gratuit de 7 jours', buy: 'Acheter la licence à vie · 7 €',
    login: 'J’ai déjà un compte / Restaurer mon achat', retry: 'Vérifier à nouveau',
    foot: 'Paiement unique, sans abonnement ni renouvellement. Payez 7 € pour un accès permanent.',
    account: 'Compte :', settingsTitle: 'Licence WEBTALKER', checking: 'Vérification du statut…',
    buyShort: 'Acheter la licence · 7 €', paidStatus: 'Licence à vie active',
    trialStatus: d => `Essai gratuit actif jusqu’au ${d}`,
    expiredTitle: 'Votre essai gratuit de 7 jours est terminé',
    expiredMessage: 'Pour continuer à utiliser WEBTALKER, achetez la licence à vie pour 7 €.',
    errorTitle: 'Impossible de vérifier votre licence', errorMessage: 'Vérifiez votre connexion Internet et réessayez.',
    errorDetail: 'Impossible de se connecter à ExtensionPay.',
    langLabel: 'Langue',
    trialNote: 'Vous recevrez un lien par e-mail pour activer les 7 jours. Si vous vous êtes trompé d’adresse, fermez la fenêtre et appuyez à nouveau ici pour réessayer avec un autre e-mail.',
    sentTo: email => `Nous avons envoyé un lien à ${email}. Vous vous êtes trompé ? Changer d’e-mail`,
    sentGeneric: 'Nous avons envoyé un lien à votre adresse e-mail. Vous vous êtes trompé ? Changer d’e-mail',
    changeEmail: 'Changer d’e-mail',
    sentHelp: 'Si vous ne recevez pas le lien, vérifiez votre dossier de spam ou essayez une autre adresse.',
    sentPending: 'Une fois le lien confirmé, le panneau se débloquera automatiquement.'
  },
  de: {
    brand: 'Zugang und Lizenz', loading: 'Lizenz wird überprüft…', title: 'WEBTALKER aktivieren',
    startMessage: 'Beginne mit 7 Tagen kostenloser Testphase. Danach einmalig 7 € für lebenslangen Zugriff.',
    trial: '7-tägige kostenlose Testphase starten', buy: 'Lebenslange Lizenz kaufen · 7 €',
    login: 'Ich habe bereits ein Konto / Kauf wiederherstellen', retry: 'Erneut prüfen',
    foot: 'Einmalzahlung, kein Abonnement und keine Verlängerung. Für 7 € erhältst du dauerhaften Zugriff.',
    account: 'Konto:', settingsTitle: 'WEBTALKER-Lizenz', checking: 'Status wird geprüft…',
    buyShort: 'Lizenz kaufen · 7 €', paidStatus: 'Lebenslange Lizenz aktiv',
    trialStatus: d => `Kostenlose Testphase aktiv bis ${d}`,
    expiredTitle: 'Deine 7-tägige Testphase ist abgelaufen',
    expiredMessage: 'Kaufe die lebenslange Lizenz für 7 €, um WEBTALKER weiter zu nutzen.',
    errorTitle: 'Lizenz konnte nicht überprüft werden', errorMessage: 'Überprüfe deine Internetverbindung und versuche es erneut.',
    errorDetail: 'Verbindung zu ExtensionPay fehlgeschlagen.',
    langLabel: 'Sprache',
    trialNote: 'Du erhältst einen Link per E-Mail, um die 7 Tage zu aktivieren. Wenn du die Adresse falsch eingegeben hast, schließe das Fenster und klicke erneut hier, um es mit einer anderen E-Mail zu versuchen.',
    sentTo: email => `Wir haben einen Link an ${email} gesendet. Falsche Adresse? E-Mail ändern`,
    sentGeneric: 'Wir haben einen Link an deine E-Mail-Adresse gesendet. Falsche Adresse? E-Mail ändern',
    changeEmail: 'E-Mail ändern',
    sentHelp: 'Wenn du den Link nicht erhältst, prüfe deinen Spam-Ordner oder versuche eine andere Adresse.',
    sentPending: 'Sobald du den Link bestätigst, wird das Panel automatisch freigeschaltet.'
  },
  it: {
    brand: 'Accesso e licenza', loading: 'Verifica della licenza…', title: 'Attiva WEBTALKER',
    startMessage: 'Inizia con 7 giorni di prova gratuita. Poi paga 7 € una sola volta per l’accesso a vita.',
    trial: 'Inizia la prova gratuita di 7 giorni', buy: 'Acquista la licenza a vita · 7 €',
    login: 'Ho già un account / Ripristina acquisto', retry: 'Verifica di nuovo',
    foot: 'Pagamento unico, senza abbonamenti né rinnovi. Con 7 € ottieni l’accesso permanente.',
    account: 'Account:', settingsTitle: 'Licenza WEBTALKER', checking: 'Verifica dello stato…',
    buyShort: 'Acquista licenza · 7 €', paidStatus: 'Licenza a vita attiva',
    trialStatus: d => `Prova gratuita attiva fino al ${d}`,
    expiredTitle: 'La prova gratuita di 7 giorni è terminata',
    expiredMessage: 'Per continuare a usare WEBTALKER, acquista la licenza a vita per 7 €.',
    errorTitle: 'Impossibile verificare la licenza', errorMessage: 'Controlla la connessione Internet e riprova.',
    errorDetail: 'Connessione a ExtensionPay non riuscita.',
    langLabel: 'Lingua',
    trialNote: 'Riceverai un link via e-mail per attivare i 7 giorni. Se hai sbagliato indirizzo, chiudi la finestra e premi di nuovo qui per riprovare con un’altra e-mail.',
    sentTo: email => `Abbiamo inviato un link a ${email}. Hai sbagliato? Cambia e-mail`,
    sentGeneric: 'Abbiamo inviato un link al tuo indirizzo e-mail. Hai sbagliato? Cambia e-mail',
    changeEmail: 'Cambia e-mail',
    sentHelp: 'Se non ricevi il link, controlla la cartella spam o prova con un altro indirizzo.',
    sentPending: 'Dopo aver confermato il link, il pannello si sbloccherà automaticamente.'
  },
  pt: {
    brand: 'Acesso e licença', loading: 'A verificar a licença…', title: 'Ativar o WEBTALKER',
    startMessage: 'Comece com 7 dias de teste gratuito. Depois, pague 7 € uma única vez para acesso vitalício.',
    trial: 'Iniciar teste gratuito de 7 dias', buy: 'Comprar licença vitalícia · 7 €',
    login: 'Já tenho uma conta / Recuperar compra', retry: 'Verificar novamente',
    foot: 'Pagamento único, sem subscrições nem renovações. Por 7 €, terá acesso permanente.',
    account: 'Conta:', settingsTitle: 'Licença WEBTALKER', checking: 'A verificar o estado…',
    buyShort: 'Comprar licença · 7 €', paidStatus: 'Licença vitalícia ativa',
    trialStatus: d => `Teste gratuito ativo até ${d}`,
    expiredTitle: 'O seu teste gratuito de 7 dias terminou',
    expiredMessage: 'Para continuar a utilizar o WEBTALKER, compre a licença vitalícia por 7 €.',
    errorTitle: 'Não foi possível verificar a licença', errorMessage: 'Verifique a ligação à Internet e tente novamente.',
    errorDetail: 'Não foi possível ligar ao ExtensionPay.',
    langLabel: 'Idioma',
    trialNote: 'Vai receber um link por e-mail para ativar os 7 dias. Se introduziu o endereço errado, feche a janela e volte a premir aqui para tentar com outro e-mail.',
    sentTo: email => `Enviámos um link para ${email}. Enganou-se? Alterar e-mail`,
    sentGeneric: 'Enviámos um link para o seu e-mail. Enganou-se? Alterar e-mail',
    changeEmail: 'Alterar e-mail',
    sentHelp: 'Se não receber o link, verifique a pasta de spam ou tente outro endereço.',
    sentPending: 'Depois de confirmar o link, o painel será desbloqueado automaticamente.'
  },
  zh: {
    brand: '访问与许可证', loading: '正在检查许可证…', title: '激活 WEBTALKER',
    startMessage: '先免费试用 7 天，之后只需一次性支付 7 欧元，即可永久使用。',
    trial: '开始 7 天免费试用', buy: '购买终身许可证 · 7 欧元',
    login: '我已有账户 / 恢复购买', retry: '重新检查',
    foot: '一次性付款，无订阅、无续费。支付 7 欧元即可永久使用。',
    account: '账户：', settingsTitle: 'WEBTALKER 许可证', checking: '正在检查状态…',
    buyShort: '购买许可证 · 7 欧元', paidStatus: '终身许可证已激活',
    trialStatus: d => `免费试用有效期至 ${d}`,
    expiredTitle: '您的 7 天免费试用已结束',
    expiredMessage: '如需继续使用 WEBTALKER，请支付 7 欧元购买终身许可证。',
    errorTitle: '无法检查许可证', errorMessage: '请检查网络连接，然后重试。',
    errorDetail: '无法连接到 ExtensionPay。',
    langLabel: '语言',
    trialNote: '您将收到一封包含激活链接的邮件，用于开启 7 天试用。如果填错了邮箱地址，请关闭窗口并再次点击此处，换一个邮箱重试。',
    sentTo: email => `我们已向 ${email} 发送了链接。填错了？更改邮箱`,
    sentGeneric: '我们已向您的邮箱发送了链接。填错了？更改邮箱',
    changeEmail: '更改邮箱',
    sentHelp: '如果没有收到链接，请检查垃圾邮件文件夹，或换一个邮箱再试。',
    sentPending: '确认链接后，面板将自动解锁。'
  },
  ja: {
    brand: 'アクセスとライセンス', loading: 'ライセンスを確認しています…', title: 'WEBTALKERを有効化',
    startMessage: '7日間の無料トライアルから始められます。その後は一度だけ7 €をお支払いいただくと、永久に利用できます。',
    trial: '7日間の無料トライアルを開始', buy: '永久ライセンスを購入 · 7 €',
    login: '既にアカウントがあります / 購入を復元', retry: '再確認',
    foot: '買い切り型です。サブスクリプションや更新はありません。7 €をお支払いいただくと、永久に利用できます。',
    account: 'アカウント：', settingsTitle: 'WEBTALKERライセンス', checking: '状態を確認しています…',
    buyShort: 'ライセンスを購入 · 7 €', paidStatus: '永久ライセンスが有効です',
    trialStatus: d => `無料トライアル有効（${d}まで）`,
    expiredTitle: '7日間の無料トライアルが終了しました',
    expiredMessage: 'WEBTALKERを引き続き利用するには、永久ライセンス（7 €）を購入してください。',
    errorTitle: 'ライセンスを確認できませんでした', errorMessage: 'インターネット接続を確認して、もう一度お試しください。',
    errorDetail: 'ExtensionPayに接続できませんでした。',
    langLabel: '言語',
    trialNote: '7日間を有効にするためのリンクがメールで届きます。メールアドレスを間違えた場合は、ウィンドウを閉じてここをもう一度押すと、別のメールアドレスで再度お試しいただけます。',
    sentTo: email => `${email} にリンクを送信しました。間違えましたか？ メールアドレスを変更`,
    sentGeneric: 'メールアドレスにリンクを送信しました。間違えましたか？ メールアドレスを変更',
    changeEmail: 'メールアドレスを変更',
    sentHelp: 'リンクが届かない場合は、迷惑メールフォルダを確認するか、別のアドレスをお試しください。',
    sentPending: 'リンクを確認すると、パネルが自動的に利用可能になります。'
  },
  ro: {
    brand: 'Acces și licență', loading: 'Se verifică licența…', title: 'Activează WEBTALKER',
    startMessage: 'Începe cu 7 zile de probă gratuită. Apoi, o singură plată de 7 € pentru totdeauna.',
    trial: 'Începe proba gratuită de 7 zile', buy: 'Cumpără licența pe viață · 7 €',
    login: 'Am deja un cont / Recuperează achiziția', retry: 'Verifică din nou',
    foot: 'Plată unică, fără abonamente sau reînnoiri. După ce plătești 7 €, ai acces permanent.',
    account: 'Cont:', settingsTitle: 'Licența WEBTALKER', checking: 'Se verifică starea…',
    buyShort: 'Cumpără licența · 7 €', paidStatus: 'Licență permanentă activă',
    trialStatus: d => `Probă gratuită activă până la ${d}`,
    expiredTitle: 'Perioada de probă gratuită de 7 zile s-a încheiat',
    expiredMessage: 'Pentru a continua să folosești WEBTALKER, cumpără licența permanentă pentru 7 €.',
    errorTitle: 'Licența nu a putut fi verificată', errorMessage: 'Verifică conexiunea la internet și încearcă din nou.',
    errorDetail: 'Eroare de conexiune cu ExtensionPay.',
    langLabel: 'Limbă',
    trialNote: 'Vei primi un link pe e-mail pentru a activa cele 7 zile. Dacă ai greșit adresa, închide fereastra și apasă din nou aici pentru a încerca cu alt e-mail.',
    sentTo: email => `Am trimis un link la ${email}. Ai greșit adresa? Schimbă e-mailul`,
    sentGeneric: 'Am trimis un link la adresa ta de e-mail. Ai greșit adresa? Schimbă e-mailul',
    changeEmail: 'Schimbă e-mailul',
    sentHelp: 'Dacă nu primești e-mailul, verifică folderul Spam sau încearcă din nou cu altă adresă.',
    sentPending: 'După ce confirmi linkul, panoul se va debloca automat.'
  }
};
const licenseT = (key, ...args) => {
  const dict = LICENSE_I18N[state.uiLang] || LICENSE_I18N.es;
  const value = dict[key] !== undefined ? dict[key] : LICENSE_I18N.es[key];
  return typeof value === 'function' ? value(...args) : value;
};

// ---------- utilidades de idioma ----------
// Convierte cualquier etiqueta (ro-RO, zh_TW, iw…) en un código que entiende el traductor.
function normalizeLang(raw = '') {
  const s = String(raw).trim().replace(/_/g, '-').toLowerCase();
  if (!s || s === 'und' || s === 'auto' || s === 'unknown') return '';
  if (s === 'zh-hant' || s.startsWith('zh-tw') || s.startsWith('zh-hk') ||
      s.startsWith('zh-mo') || s.endsWith('-hant')) {
    return 'zh-Hant';
  }
  const short = s.split('-')[0];
  const code = LANG_ALIASES[short] || short;
  return code === 'zh' ? 'zh' : code;
}

const isTranslatorLang = (code) => {
  const norm = normalizeLang(code);
  return Boolean(norm) && TRANSLATOR_LANGS.has(norm.toLowerCase());
};

// Locale de síntesis para un idioma, aunque no sea uno de los 7 de la interfaz
function ttsLangFor(code) {
  if (!code || code === 'auto') return LANGS.auto.tts;
  const norm = normalizeLang(code);
  if (!norm) return LANGS.auto.tts;
  return TTS_LOCALES[norm] || TTS_LOCALES[norm.toLowerCase()] ||
    TTS_LOCALES[norm.split('-')[0]] || norm;
}

// Compara el lang de una voz con el idioma pedido (con trato especial para chino)
function voiceLangMatches(vLang, code) {
  const v = String(vLang || '').replace(/_/g, '-').toLowerCase();
  const c = normalizeLang(code).toLowerCase();
  if (!v || !c) return false;
  if (c === 'zh-hant') return v === 'zh-hant' || /^zh-(tw|hk|mo)/.test(v);
  const base = c.split('-')[0];
  if (base === 'zh') {
    return v === 'zh' || (v.startsWith('zh-') && !/^zh-(tw|hk|mo|hant)/.test(v));
  }
  return v === base || v.startsWith(base + '-');
}

// Nombre legible de cualquier idioma, en el idioma de la interfaz
function langName(code = '') {
  const tr = t();
  if (code === 'auto') return tr.langs.auto;
  const norm = normalizeLang(code) || String(code);
  const base = norm.split('-')[0].toLowerCase();
  if (tr.langs?.[base]) return tr.langs[base];
  try {
    return new Intl.DisplayNames([state.uiLang], { type: 'language' }).of(base) || base;
  } catch {
    return base.toUpperCase();
  }
}

const toastEl = $('#toast');
function toast(msg, ms = 3000) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => toastEl.classList.remove('show'), ms);
}

// Cuenta atrás: se redondea hacia arriba para que descienda segundo a segundo sin saltos
const fmt = (s) => {
  const total = Math.max(0, Math.ceil(s));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  const mm = String(m).padStart(2, '0');
  return h ? `${h}:${mm}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
};
const langCode = () => (state.lang === 'auto' ? state.docLang || 'es' : state.lang);
const send = (tabId, msg) => chrome.tabs.sendMessage(tabId, msg);
const effectiveCps = () => Math.max(1, state.baseCps * state.rate);

function clearTimers() {
  clearTimeout(state.watchdog);
  clearTimeout(state.endTimer);
  stopTicker();
  state.watchdog = null;
  state.endTimer = null;
  state.clock = null;
  state.segStart = null;
}

function stopTicker() {
  if (state.ticker) clearInterval(state.ticker);
  state.ticker = null;
}

// Muchas voces (sobre todo las de Google/Online) no emiten el evento 'word'.
// Este reloj interpola el avance dentro del fragmento: la barra se mueve de forma
// continua y el tiempo restante desciende en tiempo real. Cada 'start'/'word'/'end'
// vuelve a sincronizar la posición con la voz real.
function startTicker(token) {
  stopTicker();
  state.ticker = setInterval(() => {
    if (token !== state.token || state.status !== 'playing') return;
    const c = state.clock;
    if (c) {
      const seg = state.segs[c.k];
      if (seg) {
        const est = c.charAt + ((performance.now() - c.at) / 1000) * effectiveCps();
        if (est > state.pos) {
          state.pos = Math.min(seg.start + seg.text.length, est, state.total);
        }
      }
    }
    renderProgress();
  }, TICK_MS);
}

// Calibra los caracteres/segundo reales de la voz para que la cuenta atrás sea fiable
function calibrateCps(k, offset) {
  const s = state.segStart;
  state.segStart = null;
  if (!s || s.k !== k) return;
  const dur = (performance.now() - s.at) / 1000;
  const chars = state.segs[k].text.length - (offset ?? s.offset);
  if (chars < 40 || dur < 0.8) return;
  const sample = chars / dur / state.rate;
  const clamped = Math.min(40, Math.max(4, sample));
  state.baseCps = state.cpsCalibrated ? state.baseCps * 0.65 + clamped * 0.35 : clamped;
  state.cpsCalibrated = true;
}

function resetCps(code) {
  state.baseCps = defaultCps(code);
  state.cpsCalibrated = false;
}

// ---------- texto y segmentación ----------
// Prepara el texto para que la prosodia sea más natural: pausas limpias y sin símbolos raros
function prepText(p) {
  let text = p
    .replace(/\s+/g, ' ')
    .replace(/[|•·▪▸►]+/g, ', ')
    .replace(/\s+[—–]\s+/g, ', ')
    .replace(/,{2,}/g, ',')
    .trim();
  if (text && !/[.!?…:;»"”)。！？]$/.test(text)) text += /[\u3040-\u30ff\u3400-\u9fff\uff00-\uffef]/.test(text) ? '。' : '.';
  return text;
}

function chop(s, max) {
  const out = [];
  while (s.length > max) {
    let cut = s.lastIndexOf(' ', max);
    // Soporte para idiomas sin espacios (p. ej. chino): cortar en signos de pausa
    if (cut <= 0) {
      for (let idx = max; idx > 0; idx--) {
        if (/[，、；：,]/.test(s[idx])) { cut = idx; break; }
      }
    }
    if (cut <= 0) cut = max;
    out.push(s.slice(0, cut + 1));
    s = s.slice(cut + 1);
  }
  if (s) out.push(s);
  return out;
}

// Agrupa frases hasta 'max' caracteres, sin cortar frases si se puede
function groupSentences(text, max) {
  const out = [];
  let buf = '';
  for (const sent of text.split(/(?<=[.!?…])\s+|(?<=[。！？])/)) {
    for (const piece of chop(sent, max)) {
      if (buf && (buf + ' ' + piece).length > max) {
        out.push(buf);
        buf = '';
      }
      buf = buf ? buf + ' ' + piece : piece;
    }
  }
  if (buf) out.push(buf);
  return out;
}

function buildSegments(paras) {
  const segs = [];
  let start = 0;
  paras.forEach((p, para) => {
    for (const segText of groupSentences(prepText(p), SEG_MAX)) {
      segs.push({ text: segText, para, start });
      start += segText.length;
    }
  });
  return segs;
}

const segIndexAt = (pos) => state.segs.findIndex((s) => pos < s.start + s.text.length);

function setSegs(texts) {
  state.spoken = texts;
  state.segs = buildSegments(texts);
  state.total = state.segs.reduce((a, s) => a + s.text.length, 0);
}

function setContent(paras, mode) {
  state.mode = mode;
  state.failed = new Set();
  state.paras = paras;
  state.cache = {};
  state.titleCache = {};
  state.spokenFor = null;
  state.docLang = null;
  state.pos = 0;
  state.lastPara = -1;
  state.lastSentence = '';
  state.finished = false;
  state.statusMsg = null;
  resetCps(state.lang === 'auto' ? 'es' : state.lang);
  setSegs(paras);
}

// ---------- voces ----------
const normLang = (l = '') => l.replace('_', '-').toLowerCase();

function genderOf(name = '') {
  if (FEMALE.test(name)) return 'female';
  if (MALE.test(name)) return 'male';
  return null;
}

function isRemoteVoice(v) {
  const n = v.voiceName || '';
  return Boolean(v.remote) || /online/i.test(n) || GOOGLE_RE.test(n);
}

// Prioriza voces naturales/neuronales y Google; penaliza motores robóticos locales y voces remotas sin conexión
function qualityOf(v) {
  const n = v.voiceName || '';
  const online = navigator.onLine !== false;
  let q = 8;

  if (NATURAL_RE.test(n)) q = 30;
  else if (GOOGLE_RE.test(n) || v.remote) q = 20;

  if (ROBOTIC_RE.test(n) || (!NATURAL_RE.test(n) && !GOOGLE_RE.test(n) && LEGACY_SAPI_RE.test(n))) {
    q -= 12;
  }
  if (!online && isRemoteVoice(v)) {
    q -= 40;
  }
  return q;
}

function voicesForLang(code) {
  const want = normLang(ttsLangFor(code));
  const pool = state.voices.filter((v) => voiceLangMatches(v.lang, code));
  return [...pool].sort((a, b) => {
    const qa = qualityOf(a) + (normLang(a.lang) === want ? 2 : 0);
    const qb = qualityOf(b) + (normLang(b.lang) === want ? 2 : 0);
    return qb - qa || (a.voiceName || '').localeCompare(b.voiceName || '');
  });
}

function pickVoice(code, gender) {
  const want = normLang(ttsLangFor(code));
  const pool = state.voices.filter((v) => voiceLangMatches(v.lang, code) && !state.failed.has(v.voiceName));
  if (!pool.length) return null;

  // Si el usuario eligió una voz concreta disponible, se usa directamente
  if (state.voiceName && state.voiceName !== 'auto') {
    const manual = pool.find((v) => v.voiceName === state.voiceName);
    if (manual) return { voice: manual, mismatch: false };
  }

  const score = (v) => {
    const g = genderOf(v.voiceName);
    const localeBonus = normLang(v.lang) === want ? 2 : 1;
    // El género suma +6 si coincide, 0 si la voz no declara género (p. ej. Google español), -10 si es el opuesto
    const genderScore = g === gender ? 6 : g ? -10 : 0;
    return qualityOf(v) + localeBonus + genderScore;
  };

  const best = [...pool].sort((a, b) => score(b) - score(a) || (a.voiceName || '').localeCompare(b.voiceName || ''))[0];
  const g = genderOf(best.voiceName);
  return { voice: best, mismatch: g !== null && g !== gender };
}

function populateVoiceSelect() {
  const sel = $('#voiceSelect');
  if (!sel) return;
  const code = langCode();
  const list = voicesForLang(code);
  const curVal = state.voiceName || 'auto';

  sel.innerHTML = '';
  const autoOpt = document.createElement('option');
  autoOpt.value = 'auto';
  autoOpt.textContent = t().voiceAuto;
  sel.append(autoOpt);

  for (const v of list) {
    const opt = document.createElement('option');
    opt.value = v.voiceName;
    const isTop = NATURAL_RE.test(v.voiceName || '') || GOOGLE_RE.test(v.voiceName || '');
    const prefix = isTop ? '★ ' : '';
    const langTag = v.lang ? ` (${v.lang})` : '';
    opt.textContent = `${prefix}${v.voiceName}${langTag}`;
    sel.append(opt);
  }

  const stillExists = list.some((v) => v.voiceName === curVal);
  sel.value = stillExists ? curVal : 'auto';
  if (!stillExists && curVal !== 'auto') state.voiceName = 'auto';
}

async function resolveVoice() {
  state.voices = await chrome.tts.getVoices().catch(() => state.voices);
  populateVoiceSelect();
  const code = langCode();
  const pick = pickVoice(code, state.gender);
  if (!pick) {
    state.voice = { lang: ttsLangFor(code), voiceName: undefined, name: t().voiceDefault, eventTypes: undefined };
    return state.voice;
  }
  if (pick.mismatch) {
    const gWord = state.gender === 'female' ? t().genderAdjFemale : t().genderAdjMale;
    toast(t().msgVoiceMismatch(gWord, langName(code)), 5000);
  }
  state.voice = {
    lang: pick.voice.lang || ttsLangFor(code),
    voiceName: pick.voice.voiceName,
    name: pick.voice.voiceName,
    eventTypes: pick.voice.eventTypes,
  };
  return state.voice;
}

// ---------- idioma de la página y traducción ----------
async function ensureDocLang() {
  if (state.docLang) return;
  try {
    const sample = [state.title, ...state.paras].filter(Boolean).join(' ').slice(0, 1500);
    const r = await chrome.i18n.detectLanguage(sample);
    const top = [...(r.languages || [])].sort((a, b) => b.percentage - a.percentage)[0]?.language || '';
    // Se acepta cualquier idioma que detecte Chrome (p. ej. rumano), no solo los 7 de la interfaz.
    const code = normalizeLang(top);
    state.docLang = code && code !== 'auto' ? code : 'es';
  } catch {
    state.docLang = 'es';
  }
  // Idioma sin calibrar todavía: punto de partida adecuado (chino lee menos caracteres/s)
  if (!state.cpsCalibrated) {
    state.baseCps = defaultCps(state.lang === 'auto' ? state.docLang : state.lang);
  }
}

function setStatusMsg(msg) {
  state.statusMsg = msg;
  if (state.status === 'preparing') render();
}

async function translateParagraph(tr, text) {
  const parts = groupSentences(text, TR_MAX);
  const out = [];
  let ok = 0;
  for (const part of parts) {
    try {
      out.push(await tr.translate(part));
      ok++;
    } catch {
      out.push(part); // si un trozo falla, se conserva el original
    }
  }
  // Si no se pudo traducir ningún trozo, no se lee el original en silencio
  if (parts.length && !ok) throw new Error(t().errTranslateFailed);
  return out.join(' ');
}

// Traduce título y todos los párrafos con la Translator API integrada de Chrome (sin claves ni servidores externos)
async function translateAll(src, tgt) {
  if (!('Translator' in self)) {
    throw new Error(t().errNoTranslator);
  }
  src = normalizeLang(src) || src;
  tgt = normalizeLang(tgt) || tgt;
  if (!isTranslatorLang(src) || !isTranslatorLang(tgt)) {
    throw new Error(t().errPairUnavailable(langName(src), langName(tgt)));
  }
  let avail;
  try {
    avail = await Translator.availability({ sourceLanguage: src, targetLanguage: tgt });
  } catch {
    avail = 'unavailable';
  }
  if (avail === 'unavailable') {
    throw new Error(t().errPairUnavailable(langName(src), langName(tgt)));
  }
  const tr = await Translator.create({
    sourceLanguage: src,
    targetLanguage: tgt,
    monitor(m) {
      m.addEventListener('downloadprogress', (e) => {
        setStatusMsg(t().downloadingTranslator(Math.round(e.loaded * 100)));
      });
    },
  });
  const out = [];
  try {
    if (state.title && state.titleCache[tgt] == null) {
      state.titleCache[tgt] = await translateParagraph(tr, state.title);
    }
    for (let k = 0; k < state.paras.length; k++) {
      setStatusMsg(t().translating(k + 1, state.paras.length));
      out.push(await translateParagraph(tr, state.paras[k]));
    }
  } finally {
    tr.destroy?.();
  }
  return out;
}

// Decide qué texto se lee: el original, o la traducción al idioma de salida elegido
async function ensureSpoken(pos) {
  const target = normalizeLang(langCode());
  const src = normalizeLang(state.docLang);
  const wanted = state.lang !== 'auto' && target && target !== src ? target : null;
  if (state.spokenFor === wanted) return pos;

  let texts = state.paras;
  if (wanted) {
    if (!isTranslatorLang(src)) {
      throw new Error(t().errPairUnavailable(langName(src), langName(target)));
    }
    if (!state.cache[wanted]) state.cache[wanted] = await translateAll(src, wanted);
    texts = state.cache[wanted];
  }

  // Mantener el párrafo actual al cambiar de texto
  const i = segIndexAt(pos);
  const pi = i >= 0 ? state.segs[i].para : 0;
  setSegs(texts);
  state.spokenFor = wanted;
  const first = state.segs.find((s) => s.para === pi) || state.segs[0];
  return first ? first.start : 0;
}

// ---------- pestaña y permisos (<all_urls> opcional, pedido una vez) ----------
async function getTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) throw new Error(t().errNoTab);
  return tab;
}

async function hasAccess() {
  return chrome.permissions.contains({ origins: ['<all_urls>'] });
}

async function refreshAccess() {
  const ok = await hasAccess();
  $('#access').classList.toggle('hidden', ok);
  return ok;
}

async function prepareTab(tab) {
  if (!(await hasAccess())) {
    refreshAccess();
    throw new Error(t().errNeedGrant);
  }
  if (!/^https?:\/\//.test(tab.url || '')) {
    throw new Error(t().errUnsupportedPage);
  }
  try {
    await chrome.scripting.insertCSS({ target: { tabId: tab.id }, files: ['content.css'] });
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
  } catch {
    throw new Error(t().errAccessTab);
  }
}

// ---------- carga de contenido ----------
async function loadFrom(kind) {
  // Cambiar a Página o Selección abandona explícitamente el modo ZONA
  // y retira sus listeners de la pestaña anterior.
  if (state.tabId != null && state.picker) {
    await send(state.tabId, { type: 'WT_PICKER', on: false }).catch(() => {});
  }
  state.picker = false;
  stop();
  try {
    const tab = await getTab();
    await prepareTab(tab);
    state.tabId = tab.id;
    if (kind === 'page') {
      const r = await send(tab.id, { type: 'WT_EXTRACT_MAIN' });
      if (!r?.blocks?.length) return toast(t().errNoText);
      state.title = r.title || '';
      state.url = r.url || tab.url || '';
      setContent(r.blocks, 'page');
    } else {
      const r = await send(tab.id, { type: 'WT_GET_SELECTION' });
      if (!r?.text) return toast(t().errNoSelection);
      state.title = r.title || '';
      state.url = r.url || tab.url || '';
      setContent([r.text], 'selection');
    }
    togglePlay();
  } catch (e) {
    toast(e.message);
  } finally {
    render();
  }
}

async function togglePicker() {
  // ZONA es un modo persistente: pulsar de nuevo su botón no lo desactiva.
  // Tampoco se interrumpe una locución para abrir el selector a mitad de lectura.
  if (state.mode === 'zone' && state.picker) return;
  if (state.mode === 'zone' && (state.status === 'playing' || state.status === 'preparing')) return;
  try {
    const tab = await getTab();
    await prepareTab(tab);
    state.tabId = tab.id;
    await send(tab.id, {
      type: 'WT_PICKER',
      on: true,
      tipIdle: t().tipIdle,
      tipWords: t().tipWords,
    });
    state.mode = 'zone';
    state.picker = true;
    toast(t().msgPickerStart);
  } catch (e) {
    toast(e.message);
  }
  render();
}

// ---------- motor de locución ----------
function highlightPara(pi) {
  if (pi === state.lastPara) return;
  state.lastPara = pi;
  if (state.tabId != null) send(state.tabId, { type: 'WT_HIGHLIGHT', index: pi }).catch(() => {});
}

function sentenceAt(text, index) {
  const boundaries = /[.!?…]+(?:[\"'”’»）】\]]*)?(?:\s+|$)|[。！？]+(?:[\"'”’»」』）】\]]*)?/g;
  let start = 0;
  let end = text.length;
  let match;
  while ((match = boundaries.exec(text))) {
    const boundary = match.index + match[0].length;
    if (index < boundary) { end = boundary; break; }
    start = boundary;
  }
  return text.slice(start, end).trim();
}

function highlightSentence(seg, charIndex) {
  const sentence = sentenceAt(seg.text, charIndex);
  if (!sentence) return;
  const key = `${seg.para}:${sentence}`;
  if (key === state.lastSentence) return;
  state.lastSentence = key;
  if (state.tabId != null) {
    send(state.tabId, { type: 'WT_HIGHLIGHT_SENTENCE', index: seg.para, sentence }).catch(() => {});
  }
}

async function reactivateZonePicker() {
  if (state.mode !== 'zone' || state.tabId == null) return;
  try {
    await send(state.tabId, {
      type: 'WT_PICKER', on: true,
      tipIdle: t().tipIdle, tipWords: t().tipWords,
    });
    state.picker = true;
    render();
  } catch (_) {
    state.picker = false;
  }
}

function fillQueue(token) {
  const target = Math.min(state.cur + 1, state.segs.length - 1);
  while (state.queued < target) {
    state.queued++;
    speakSeg(state.queued, token, 0, true);
  }
}

function speakSeg(k, token, offset, enqueue) {
  const seg = state.segs[k];
  const v = state.voice;
  const last = k === state.segs.length - 1;
  chrome.tts.speak(seg.text.slice(offset), {
    lang: v.lang,
    voiceName: v.voiceName,
    rate: state.rate,
    pitch: 1,
    volume: state.muted ? 0 : state.volume,
    enqueue,
    onEvent(ev) {
      if (token !== state.token) return;
      switch (ev.type) {
        case 'start': {
          const now = performance.now();
          const charAt = seg.start + offset + (ev.charIndex || 0);
          state.started = true;
          clearTimeout(state.watchdog);
          state.cur = Math.max(state.cur, k);
          state.pos = Math.max(state.pos, charAt);
          state.clock = { k, at: now, charAt };
          state.segStart = { k, at: now, offset };
          highlightPara(seg.para);
          highlightSentence(seg, offset + (ev.charIndex || 0));
          startTicker(token);
          if (last && !state.supportsEnd) {
            clearTimeout(state.endTimer);
            const remaining = Math.max(1, seg.text.length - offset);
            state.endTimer = setTimeout(
              () => { if (token === state.token) finish(); },
              (remaining / effectiveCps()) * 1000 + 800
            );
          }
          render();
          break;
        }
        case 'word': {
          const charAt = seg.start + offset + (ev.charIndex || 0);
          // Algunas voces repiten charIndex 0: la barra nunca debe retroceder
          if (!state.clock || state.clock.k !== k || charAt > state.clock.charAt) {
            state.clock = { k, at: performance.now(), charAt };
          }
          if (charAt > state.pos) state.pos = Math.min(seg.start + seg.text.length, charAt);
          highlightSentence(seg, offset + (ev.charIndex || 0));
          renderProgress();
          break;
        }
        case 'end':
          calibrateCps(k, offset);
          state.cur = Math.max(state.cur, k);
          state.pos = Math.max(state.pos, seg.start + seg.text.length);
          state.clock = null;
          fillQueue(token);
          if (last) finish();
          else renderProgress();
          break;
        case 'error':
          failover(token);
          break;
        case 'interrupted':
        case 'cancelled':
          stop();
          break;
      }
    },
  });
}

function failover(token) {
  if (token !== state.token) return;
  const name = state.voice?.voiceName;
  if (!name) {
    toast(t().msgPlaybackFail, 5000);
    return stop();
  }
  state.failed.add(name);
  if (state.voiceName === name) state.voiceName = 'auto';
  toast(t().msgFailover, 2500);
  speakFrom(state.pos);
}

function startPlayback(pos, token) {
  const k = segIndexAt(pos);
  if (k < 0) return stop();
  state.cur = k;
  state.queued = k;
  state.started = false;
  state.supportsEnd = !!state.voice.eventTypes?.includes('end');
  clearTimers();
  state.watchdog = setTimeout(() => {
    if (!state.started) failover(token);
  }, 5000);
  speakSeg(k, token, pos - state.segs[k].start, false);
}

async function speakFrom(pos) {
  const token = ++state.token;
  clearTimers();
  chrome.tts.stop();
  // 'preparing' = traduciendo/descargando modelo o resolviendo la voz. No es "Leyendo".
  state.status = 'preparing';
  state.statusMsg = null;
  state.finished = false;
  state.pos = pos;
  render();
  try {
    await ensureDocLang();
    const newPos = await ensureSpoken(pos);
    if (token !== state.token) return;
    const voice = await resolveVoice();
    if (token !== state.token) return;
    if (!voice) {
      stop();
      return toast(t().msgNoVoice(langName(langCode())), 5000);
    }
    state.status = 'playing';
    state.statusMsg = null;
    state.pos = newPos;
    render();
    startPlayback(newPos, token);
  } catch (e) {
    stop();
    toast(e.message, 5000);
  }
}

function togglePlay() {
  if (!state.segs.length) return toast(t().msgLoadFirst);
  if (state.status === 'playing' || state.status === 'preparing') return pause();
  const pos = state.status === 'paused' ? state.pos : state.finished || state.pos >= state.total ? 0 : state.pos;
  state.finished = false;
  speakFrom(pos);
}

function pause() {
  state.token++;
  clearTimers();
  chrome.tts.stop();
  state.status = 'paused';
  state.statusMsg = null;
  render();
}

// Lectura terminada de forma natural: barra al 100 % y "Lectura terminada"
function finish() {
  state.token++;
  clearTimers();
  chrome.tts.stop();
  state.status = 'idle';
  state.finished = true;
  state.pos = state.total;
  state.statusMsg = null;
  state.lastPara = -1;
  state.lastSentence = '';
  if (state.tabId != null) send(state.tabId, { type: 'WT_CLEAR' }).catch(() => {});
  render();
  // En modo ZONA, vuelve automáticamente al selector para elegir el siguiente bloque.
  reactivateZonePicker();
}

function stop() {
  state.token++;
  clearTimers();
  chrome.tts.stop();
  state.status = 'idle';
  state.statusMsg = null;
  state.finished = false;
  state.pos = 0;
  state.lastPara = -1;
  state.lastSentence = '';
  if (state.tabId != null) send(state.tabId, { type: 'WT_CLEAR' }).catch(() => {});
  render();
}

function skipPara(dir) {
  if (!state.segs.length) return;
  const i = segIndexAt(state.pos);
  const cur = i < 0 ? state.paras.length - 1 : state.segs[i].para;
  const target = Math.min(state.paras.length - 1, Math.max(0, cur + dir));
  state.pos = state.segs.find((s) => s.para === target).start;
  state.finished = false;
  if (state.status === 'playing' || state.status === 'preparing') {
    speakFrom(state.pos);
  } else {
    highlightPara(target);
    render();
  }
}

function applyChange() {
  saveSettings();
  state.failed = new Set();
  populateVoiceSelect();
  if (state.status === 'playing' || state.status === 'preparing') speakFrom(state.pos);
  else render();
}

function saveSettings() {
  chrome.storage.local.set({
    wt_settings: {
      lang: state.lang,
      uiLang: state.uiLang,
      gender: state.gender,
      voiceName: state.voiceName,
      rate: state.rate,
      volume: state.volume,
      muted: state.muted,
      theme: state.theme,
      introCollapsed: state.introCollapsed,
    },
  });
}

// ---------- modo noche y guía ----------
function applyTheme() {
  document.documentElement.dataset.theme = state.theme;
  const dark = state.theme === 'dark';
  $('#theme').textContent = dark ? '☀️' : '🌙';
  $('#theme').title = dark ? t().themeLight : t().themeDark;
}

function toggleTheme() {
  state.theme = state.theme === 'dark' ? 'light' : 'dark';
  applyTheme();
  saveSettings();
}

function applyIntro() {
  $('#introCard').classList.toggle('collapsed', state.introCollapsed);
  const btn = $('#introToggle');
  btn.textContent = state.introCollapsed ? '▾' : '▴';
  btn.setAttribute('aria-expanded', String(!state.introCollapsed));
  btn.title = state.introCollapsed ? t().introShow : t().introHide;
}

// ---------- exportación en el idioma de traducción seleccionado ----------
async function exportText() {
  if (!state.paras.length) return;
  const btn = $('#exportTxt');
  btn.disabled = true;
  btn.textContent = t().exporting;
  try {
    await ensureDocLang();
    const target = normalizeLang(langCode());
    const wanted = state.lang !== 'auto' && target && target !== normalizeLang(state.docLang) ? target : null;

    let outParas = state.paras;
    let outTitle = state.title;

    if (wanted) {
      if (!state.cache[wanted]) {
        state.cache[wanted] = await translateAll(state.docLang, wanted);
      }
      outParas = state.cache[wanted];
      if (state.title && state.titleCache[wanted] == null) {
        const tr = await Translator.create({
          sourceLanguage: normalizeLang(state.docLang) || state.docLang,
          targetLanguage: wanted,
        });
        try {
          state.titleCache[wanted] = await translateParagraph(tr, state.title);
        } finally {
          tr.destroy?.();
        }
      }
      if (state.titleCache[wanted]) outTitle = state.titleCache[wanted];
    }

    const body = [outTitle, ...outParas].filter(Boolean).join('\n\n');
    const url = URL.createObjectURL(new Blob([body], { type: 'text/plain;charset=utf-8' }));
    const suffix = wanted ? `_${wanted}` : '';
    const name = (outTitle || 'webtalker').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 75);
    Object.assign(document.createElement('a'), { href: url, download: `${name}${suffix}.txt` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(t().exported);
  } catch (e) {
    toast(e.message, 5000);
  } finally {
    btn.textContent = t().exportBtn;
    render();
  }
}

// ---------- traducción dinámica de la interfaz (i18n) ----------
function applyI18n() {
  const tr = t();
  document.documentElement.lang = state.uiLang;

  $('#subtitle').textContent = tr.subtitle;
  $('#uiLangBtn').title = tr.uiLangTitle;
  const helpTitles = { es: 'Instrucciones', en: 'Instructions', fr: 'Instructions', de: 'Anleitung', it: 'Istruzioni', pt: 'Instruções', zh: '使用说明', ro: 'Instrucțiuni', ja: '使い方' };
  $('#helpBtn').title = helpTitles[state.uiLang] || helpTitles.es;
  $('#helpBtn').setAttribute('aria-label', helpTitles[state.uiLang] || helpTitles.es);
  $('#uiLangMenu').setAttribute('aria-label', tr.uiLangTitle);
  $('#uiLangFlag').innerHTML = flagSvg(state.uiLang);
  $('#uiLangCode').textContent = state.uiLang.toUpperCase();
  $$('#uiLangMenu .ui-lang-opt').forEach((b) => {
    const active = b.dataset.ui === state.uiLang;
    b.classList.toggle('on', active);
    b.setAttribute('aria-selected', String(active));
  });

  $('#introTitle').textContent = tr.introTitle;
  $('#introWhatLabel').textContent = tr.introWhatLabel;
  $('#introWhatText').textContent = tr.introWhatText;
  $('#introHowLabel').textContent = tr.introHowLabel;
  $('#introStep1').textContent = tr.introStep1;
  $('#introStep2').textContent = tr.introStep2;
  $('#introStep3').textContent = tr.introStep3;
  $('#introStep4').textContent = tr.introStep4;

  $('#accessStrong').textContent = tr.accessStrong;
  $('#accessText').textContent = tr.accessText;
  $('#grant').textContent = tr.grantBtn;

  $('#modeTitle').textContent = tr.modeTitle;
  $('#modePage .mode-lbl').textContent = tr.modePage;
  $('#modeSel .mode-lbl').textContent = tr.modeSel;
  $('#modeZone .mode-lbl').textContent = tr.modeZone;

  $('#rew').title = tr.rewTitle;
  $('#ff').title = tr.ffTitle;
  $('#stop').title = tr.stopTitle;

  $('#outputLangTitle').textContent = tr.outputLangTitle;
  $$('#langs .lang').forEach((b) => {
    const code = b.dataset.l;
    b.title = tr.langTitles[code] || tr.langs[code];
    b.querySelector('span:last-child').textContent = tr.langs[code];
  });

  $('#voiceTitle').textContent = tr.voiceTitle;
  $('#gender button[data-v="female"]').textContent = tr.genderFemale;
  $('#gender button[data-v="male"]').textContent = tr.genderMale;
  $('#voiceSelect').setAttribute('aria-label', tr.voiceSelectLabel);
  $('#voiceWarn').textContent = tr.voiceWarn;

  $('#settingsTitle').textContent = tr.settingsTitle;
  $('#vol').setAttribute('aria-label', tr.volLabel);
  $('#rateLabel').textContent = tr.rateLabel;
  $('#exportTxt').textContent = tr.exportBtn;
  applyLicenseI18n();

  applyTheme();
  applyIntro();
  populateVoiceSelect();
  render();
}

// ---------- render e interfaz ----------
// Parte ligera: se ejecuta en cada tick (200 ms) y en cada evento 'word'
function renderProgress() {
  const tr = t();
  const { status, pos, total, paras, spoken, segs } = state;
  const i = segIndexAt(pos);
  const pi = i >= 0 ? segs[i].para : -1;
  const pct = total ? Math.min(100, (pos / total) * 100) : 0;

  $('#bar').style.width = `${pct}%`;
  $('#progress').setAttribute('aria-valuenow', String(Math.round(pct)));
  $('#counter').textContent = paras.length
    ? tr.counter(state.finished ? paras.length : (pi < 0 ? 0 : pi) + 1, paras.length)
    : '0 / 0';
  // Cuenta atrás en tiempo real, con la velocidad real de la voz
  $('#eta').textContent = status === 'preparing'
    ? '…'
    : total ? fmt(Math.max(0, total - pos) / effectiveCps()) : '--:--';
  $('#preview').textContent = !paras.length
    ? tr.previewEmpty
    : state.finished ? tr.previewDone
    : pi >= 0 ? spoken[pi] : tr.previewDone;
}

function render() {
  const tr = t();
  const { status, pos, total, paras, rate, volume, muted } = state;
  const playing = status === 'playing';
  const preparing = status === 'preparing';
  const running = playing || preparing;

  $('.player').classList.toggle('playing', playing);
  $('.player').classList.toggle('preparing', preparing);
  $('#play').textContent = running ? '❚❚' : '▶';
  $('#play').title = running ? tr.pauseTitle : tr.playTitle;
  $('#status').textContent = !paras.length
    ? tr.statusEmpty
    : preparing
      ? (state.statusMsg || tr.statusPreparing)
      : { idle: tr.statusIdle, playing: tr.statusPlaying, paused: tr.statusPaused }[status] || tr.statusIdle;

  // Barra indeterminada mientras se traduce o prepara la voz
  $('#progress').classList.toggle('indeterminate', preparing);

  $('#rew').disabled = !paras.length;
  $('#ff').disabled = !paras.length;
  $('#stop').disabled = status === 'idle' && !state.finished;
  $('#exportTxt').disabled = !paras.length;

  renderProgress();

  const isMuted = muted || volume === 0;
  $('#mute').textContent = isMuted ? '🔇' : '🔊';
  $('#mute').title = isMuted ? tr.unmuteTitle : tr.muteTitle;
  $('#mute').setAttribute('aria-pressed', String(isMuted));
  $('#vol').value = volume;

  $$('#rates .chip').forEach((b) => b.classList.toggle('on', +b.dataset.r === rate));
  $$('#gender button').forEach((b) => {
    const on = b.dataset.v === state.gender;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  });
  $$('#langs .lang').forEach((b) => b.classList.toggle('on', b.dataset.l === state.lang));
  $('#voiceInfo').textContent = state.voice ? tr.voiceSelected(state.voice.name) : tr.voicePending;

  $('#modePage').classList.toggle('on', state.mode === 'page');
  $('#modeSel').classList.toggle('on', state.mode === 'selection');
  $('#modeZone').classList.toggle('on', state.picker || state.mode === 'zone');
}

function setUiLang(code) {
  if (!I18N[code]) return;
  state.uiLang = code;
  applyI18n();
  saveSettings();
}

function buildUI() {
  const uiMenu = $('#uiLangMenu');
  for (const item of UI_LANGS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ui-lang-opt';
    b.dataset.ui = item.code;
    b.setAttribute('role', 'option');
    b.innerHTML = `<span class="flag flag-sm">${flagSvg(item.code)}</span><span>${item.native}</span>`;
    b.addEventListener('click', () => {
      closeUiMenu();
      setUiLang(item.code);
    });
    uiMenu.append(b);
  }

  const licenseLang = $('#licenseLangMenu');
  if (licenseLang) {
    for (const item of UI_LANGS) {
      const opt = document.createElement('button');
      opt.type = 'button';
      opt.className = 'ui-lang-opt';
      opt.dataset.ui = item.code;
      opt.setAttribute('role', 'option');
      opt.innerHTML = `<span class="flag flag-sm">${flagSvg(item.code)}</span><span>${item.native}</span>`;
      opt.addEventListener('click', () => {
        closeLicenseLangMenu();
        setUiLang(item.code);
      });
      licenseLang.append(opt);
    }
  }

  const langs = $('#langs');
  for (const code of Object.keys(LANGS)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'lang';
    b.dataset.l = code;
    b.innerHTML = `<span class="flag">${flagSvg(code)}</span><span></span>`;
    b.addEventListener('click', () => {
      state.lang = code;
      resetCps(code === 'auto' ? state.docLang || 'es' : code);
      applyChange();
    });
    langs.append(b);
  }

  const rates = $('#rates');
  for (const r of RATES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.dataset.r = r;
    b.textContent = `${r === 0.5 ? '0.50' : r}x`;
    b.addEventListener('click', () => { state.rate = r; applyChange(); });
    rates.append(b);
  }

  $$('#gender button').forEach((b) =>
    b.addEventListener('click', () => {
      state.gender = b.dataset.v;
      state.voiceName = 'auto';
      resetCps(state.lang === 'auto' ? state.docLang || 'es' : state.lang);
      applyChange();
    })
  );
}

function openUiMenu() {
  $('#uiLangMenu').classList.remove('hidden');
  $('#uiLangBtn').setAttribute('aria-expanded', 'true');
}

function closeUiMenu() {
  $('#uiLangMenu').classList.add('hidden');
  $('#uiLangBtn').setAttribute('aria-expanded', 'false');
}

function openLicenseLangMenu() {
  $('#licenseLangMenu').classList.remove('hidden');
  $('#licenseLangBtn').setAttribute('aria-expanded', 'true');
}

function closeLicenseLangMenu() {
  $('#licenseLangMenu').classList.add('hidden');
  $('#licenseLangBtn').setAttribute('aria-expanded', 'false');
}

function bindUI() {
  $('#uiLangBtn').onclick = (e) => {
    e.stopPropagation();
    const isHidden = $('#uiLangMenu').classList.contains('hidden');
    if (isHidden) openUiMenu();
    else closeUiMenu();
  };

  $('#licenseLangBtn').onclick = (e) => {
    e.stopPropagation();
    const isHidden = $('#licenseLangMenu').classList.contains('hidden');
    if (isHidden) openLicenseLangMenu();
    else closeLicenseLangMenu();
  };

  document.addEventListener('click', (e) => {
    if (!e.target.closest?.('.ui-lang-wrap')) closeUiMenu();
    if (!e.target.closest?.('#licenseLangMenu, #licenseLangBtn')) closeLicenseLangMenu();
  });

  $('#introToggle').onclick = () => {
    state.introCollapsed = !state.introCollapsed;
    applyIntro();
    saveSettings();
  };

  $('#theme').onclick = toggleTheme;
  $('#helpBtn').onclick = () => chrome.tabs.create({ url: chrome.runtime.getURL('instructions.html') });
  $('#modePage').onclick = () => loadFrom('page');
  $('#modeSel').onclick = () => loadFrom('selection');
  $('#modeZone').onclick = togglePicker;
  $('#play').onclick = togglePlay;
  $('#stop').onclick = stop;
  $('#rew').onclick = () => skipPara(-1);
  $('#ff').onclick = () => skipPara(1);
  $('#mute').onclick = () => { state.muted = !state.muted; applyChange(); };
  $('#exportTxt').onclick = exportText;

  $('#voiceSelect').addEventListener('change', (e) => {
    state.voiceName = e.target.value || 'auto';
    resetCps(state.lang === 'auto' ? state.docLang || 'es' : state.lang);
    applyChange();
  });

  $('#progress').addEventListener('click', (e) => {
    if (!state.total || !state.segs.length || state.status === 'preparing') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const targetPos = Math.floor(ratio * state.total);
    const idx = segIndexAt(targetPos);
    const seg = idx >= 0 ? state.segs[idx] : state.segs[state.segs.length - 1];
    state.pos = seg.start;
    state.finished = false;
    if (state.status === 'playing') {
      speakFrom(state.pos);
    } else {
      highlightPara(seg.para);
      render();
    }
  });

  $('#grant').onclick = async () => {
    try {
      const ok = await chrome.permissions.request({ origins: ['<all_urls>'] });
      toast(ok ? t().msgGrantOk : t().msgGrantDenied, 4000);
    } catch (e) {
      toast(e.message);
    }
    refreshAccess();
  };

  const vol = $('#vol');
  vol.addEventListener('input', () => {
    state.volume = +vol.value;
    state.muted = false;
    saveSettings();
    render();
  });
  // El volumen se guarda sin reiniciar la locución. chrome.tts no permite
  // modificar el volumen del fragmento que ya está sonando; el nuevo valor
  // se utiliza en el siguiente fragmento que se encole.

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeUiMenu(); closeLicenseLangMenu(); }
    if (e.target.closest?.('button,input,select')) return;
    if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
    if (e.key === 'ArrowRight') skipPara(1);
    if (e.key === 'ArrowLeft') skipPara(-1);
  });

  chrome.runtime.onMessage.addListener((msg, sender) => {
    if (msg?.type === 'WT_PICKER_CLOSED') {
      state.picker = false;
      render();
    }
    if (msg?.type === 'WT_ZONE' && (msg.blocks?.length || msg.text)) {
      stop();
      state.tabId = sender.tab?.id ?? state.tabId;
      state.title = msg.title || '';
      state.url = msg.url || '';
      setContent(msg.blocks?.length ? msg.blocks : [msg.text], 'zone');
      state.picker = false;
      togglePlay();
    }
  });

  chrome.tts.onVoicesChanged?.addListener(async () => {
    state.voices = await chrome.tts.getVoices().catch(() => state.voices);
    populateVoiceSelect();
  });

  // REQUIREMENT: If the extension closes, the audio in progress stops.
  const hardStop = () => {
    state.token++;
    clearTimers();
    chrome.tts.stop();
  };
  addEventListener('pagehide', hardStop);
  addEventListener('beforeunload', hardStop);
}

(async function init() {
  const manifest = chrome.runtime.getManifest();
  $('#footVer').textContent = manifest.version;

  const browserUi = (chrome.i18n.getUILanguage?.() || 'es').split('-')[0].toLowerCase();
  const defaultUi = I18N[browserUi] ? browserUi : 'es';

  const { wt_settings: s = {}, wt_trial_request: trialRequest } = await chrome.storage.local.get(['wt_settings', 'wt_trial_request']);
  const systemDark = matchMedia('(prefers-color-scheme: dark)').matches;
  Object.assign(state, {
    lang: s.lang ?? 'auto',
    uiLang: s.uiLang && I18N[s.uiLang] ? s.uiLang : defaultUi,
    gender: s.gender ?? 'female',
    voiceName: s.voiceName ?? 'auto',
    rate: RATES.includes(s.rate) ? s.rate : 1,
    volume: s.volume ?? 1,
    muted: s.muted ?? false,
    theme: s.theme ?? (systemDark ? 'dark' : 'light'),
    introCollapsed: Boolean(s.introCollapsed),
  });

  // Si la ventana de ExtensionPay se cerró sin confirmar el correo, conservamos
  // el aviso para que el usuario pueda cambiarlo al volver a abrir el panel.
  if (trialRequest?.at && Date.now() - trialRequest.at < TRIAL_REQUEST_TTL) {
    trialRequestedAt = trialRequest.at;
    trialRequestEmail = trialRequest.email || '';
    if (trialRequest.email) lastKnownEmail = trialRequest.email;
  } else if (trialRequest) {
    chrome.storage.local.remove('wt_trial_request').catch(() => {});
  }

  buildUI();
  bindUI();
  bindLicenseUI();
  refreshAccess();
  // Puerto persistente: el service worker detiene la voz cuando el panel se cierra
  window.wtPort = chrome.runtime.connect({ name: 'wt-panel' });
  state.voices = await chrome.tts.getVoices().catch(() => []);
  applyI18n();
  await refreshLicense();
})();

function applyLicenseI18n() {
  const set = (selector, value) => { const el = $(selector); if (el) el.textContent = value; };
  set('#licBrand', licenseT('brand'));
  set('#licenseLoading', licenseT('loading'));
  set('#btnTrial', licenseT('trial'));
  set('#btnBuy', licenseT('buy'));
  set('#btnLogin', licenseT('login'));
  set('#btnLicenseRetry', licenseT('retry'));
  set('#licFoot', licenseT('foot'));
  set('#licSettingsTitle', licenseT('settingsTitle'));
  set('#licenseLangLabel', licenseT('langLabel'));
  set('#licenseTrialNote', licenseT('trialNote'));
  set('#licenseSentHelp', licenseT('sentHelp'));
  set('#licenseSentPending', licenseT('sentPending'));

  const langBtn = $('#licenseLangBtn');
  if (langBtn) {
    const label = licenseT('langLabel');
    $('#licenseLangFlag').innerHTML = flagSvg(state.uiLang);
    $('#licenseLangCode').textContent = state.uiLang.toUpperCase();
    langBtn.setAttribute('aria-label', label);
    langBtn.title = label;
    const langMenu = $('#licenseLangMenu');
    if (langMenu) {
      langMenu.setAttribute('aria-label', label);
      $$('#licenseLangMenu .ui-lang-opt').forEach((b) => {
        const active = b.dataset.ui === state.uiLang;
        b.classList.toggle('on', active);
        b.setAttribute('aria-selected', String(active));
      });
    }
  }

  const trial = $('#btnTrial');
  if (trial) {
    trial.setAttribute('aria-label', licenseT('trial'));
    trial.title = licenseT('trial');
  }

  renderLicenseStatus();
  renderLicenseGate();
}

// ---------- Licencia ExtensionPay (WEBTALKER: 7 días prueba + 7 € pago único) ----------
const extpay = window.ExtPay('webtalker');
const TRIAL_MS = 7 * 24 * 60 * 60 * 1000;
const TRIAL_REQUEST_KEY = 'wt_trial_request';
const TRIAL_REQUEST_TTL = 24 * 60 * 60 * 1000;
let currentLicenseUser = null;
let lastKnownEmail = '';
let licenseCheckBusy = false;
let licenseGateState = null;
let trialRequestedAt = 0;
let trialRequestEmail = '';
let trialWatchTimer = null;

function trialIsActive(user) {
  if (!user?.trialStartedAt) return false;
  const started = new Date(user.trialStartedAt).getTime();
  const now = Date.now();
  return Number.isFinite(started) && started <= now && (now - started) < TRIAL_MS;
}

function renderLicenseStatus() {
  const statusEl = $('#settingsLicenseStatus');
  const manageBtn = $('#btnManageLicense');
  if (!statusEl && !manageBtn) return;
  if (!currentLicenseUser) {
    if (statusEl) statusEl.textContent = licenseT('checking');
    return;
  }
  if (currentLicenseUser.paid) {
    if (statusEl) statusEl.textContent = licenseT('paidStatus');
    // Una licencia de por vida no necesita un botón de "gestionar cuenta".
    // Evitamos enviar al comprador de nuevo a la página de pago.
    if (manageBtn) manageBtn.hidden = true;
  } else if (trialIsActive(currentLicenseUser)) {
    const endDate = new Date(new Date(currentLicenseUser.trialStartedAt).getTime() + TRIAL_MS).toLocaleDateString(state.uiLang);
    if (statusEl) statusEl.textContent = licenseT('trialStatus', endDate);
    if (manageBtn) {
      manageBtn.hidden = false;
      manageBtn.textContent = licenseT('buyShort');
    }
  }
}

function storeTrialRequest(email = '') {
  trialRequestedAt = Date.now();
  trialRequestEmail = email || '';
  const payload = { at: trialRequestedAt, email: trialRequestEmail };
  chrome.storage.local.set({ [TRIAL_REQUEST_KEY]: payload }).catch(() => {});
}

function clearTrialRequest() {
  trialRequestedAt = 0;
  trialRequestEmail = '';
  chrome.storage.local.remove(TRIAL_REQUEST_KEY).catch(() => {});
}

function showLicenseGate(kind, user = null, hasError = false) {
  licenseGateState = { kind, user, hasError: Boolean(hasError) };
  if (user?.email) lastKnownEmail = user.email;
  if ($('#appShell')) $('#appShell').hidden = true;
  if ($('#licenseGate')) $('#licenseGate').hidden = false;
  if ($('#licenseLoading')) $('#licenseLoading').hidden = true;
  if ($('#licenseContent')) $('#licenseContent').hidden = false;
  renderLicenseGate();
}

function renderLicenseGate() {
  if (!licenseGateState) return;
  const { kind, user, hasError } = licenseGateState;
  const titles = {
    start: ['title', 'startMessage'],
    expired: ['expiredTitle', 'expiredMessage'],
    error: ['errorTitle', 'errorMessage'],
  };
  const [titleKey, messageKey] = titles[kind] || titles.start;

  if ($('#licenseTitle')) $('#licenseTitle').textContent = licenseT(titleKey);
  if ($('#licenseMessage')) $('#licenseMessage').textContent = licenseT(messageKey);

  const email = user?.email || lastKnownEmail;
  const emailEl = $('#licenseEmail');
  if (emailEl) {
    if (email) {
      emailEl.textContent = `${licenseT('account')} ${email}`;
      emailEl.hidden = false;
    } else {
      emailEl.hidden = true;
    }
  }

  const errEl = $('#licenseError');
  if (errEl) {
    if (hasError) {
      errEl.textContent = licenseT('errorDetail');
      errEl.hidden = false;
    } else {
      errEl.hidden = true;
    }
  }

  const trialStarted = Boolean(user?.trialStartedAt);
  const btnTrial = $('#btnTrial');
  if (btnTrial) {
    btnTrial.hidden = kind !== 'start' || trialStarted;
    // El botón nunca se bloquea: tras cerrar la ventana de ExtensionPay se puede
    // volver a pulsar para abrir el formulario con otra dirección de correo.
    btnTrial.disabled = false;
  }

  const note = $('#licenseTrialNote');
  if (note) {
    note.hidden = kind !== 'start' || trialStarted;
    note.textContent = licenseT('trialNote');
  }

  const sent = $('#licenseSent');
  const showSent = kind === 'start' && !trialStarted && Boolean(trialRequestedAt);
  if (sent) sent.hidden = !showSent;
  if (showSent) {
    const sentEmail = trialRequestEmail || user?.email || '';
    if ($('#licenseSentText')) {
      $('#licenseSentText').textContent = sentEmail ? licenseT('sentTo', sentEmail) : licenseT('sentGeneric');
    }
    if ($('#btnChangeEmail')) {
      $('#btnChangeEmail').textContent = licenseT('changeEmail');
      $('#btnChangeEmail').disabled = false;
    }
    if ($('#licenseSentHelp')) $('#licenseSentHelp').textContent = licenseT('sentHelp');
    if ($('#licenseSentPending')) $('#licenseSentPending').textContent = licenseT('sentPending');
  }
}

function startTrialWatch() {
  stopTrialWatch();
  const began = Date.now();
  trialWatchTimer = setInterval(() => {
    if (Date.now() - began > 5 * 60 * 1000) {
      stopTrialWatch();
      return;
    }
    if (document.visibilityState === 'hidden') return;
    if ($('#licenseGate')?.hidden) {
      stopTrialWatch();
      return;
    }
    refreshLicense({ quiet: true });
  }, 8000);
}

function stopTrialWatch() {
  if (trialWatchTimer) clearInterval(trialWatchTimer);
  trialWatchTimer = null;
}

async function beginTrialFlow() {
  storeTrialRequest('');
  if (licenseGateState?.kind === 'start') renderLicenseGate();
  startTrialWatch();
  try {
    await extpay.openTrialPage('7-day');
  } catch (err) {
    console.error('ExtensionPay: no se pudo abrir la página de prueba', err);
  }
}

// Si el usuario introdujo mal el correo y todavía no ha confirmado la prueba,
// eliminamos la clave de identidad anterior para que ExtensionPay cree una nueva.
async function changeTrialEmail() {
  stopTrialWatch();
  try {
    await chrome.storage.sync.remove(['extensionpay_api_key', 'extensionpay_user']);
    await chrome.storage.local.remove(['extensionpay_api_key', 'extensionpay_user']);

    currentLicenseUser = null;
    lastKnownEmail = '';
    clearTrialRequest();

    await beginTrialFlow();
  } catch (err) {
    console.error('WEBTALKER: no se pudo reiniciar el correo de confirmación', err);
    showLicenseGate('start', null, true);
  }
}

async function refreshLicense({ quiet = false } = {}) {
  if (licenseCheckBusy) return false;
  if (quiet && $('#licenseGate')?.hidden) return true;
  licenseCheckBusy = true;
  if (!quiet) {
    if ($('#licenseGate')) $('#licenseGate').hidden = false;
    if ($('#licenseLoading')) $('#licenseLoading').hidden = false;
    if ($('#licenseContent')) $('#licenseContent').hidden = true;
  }

  try {
    const user = await extpay.getUser();
    currentLicenseUser = user;
    if (user?.email) {
      lastKnownEmail = user.email;
      if (trialRequestedAt) {
        trialRequestEmail = user.email;
        chrome.storage.local.set({
          [TRIAL_REQUEST_KEY]: { at: trialRequestedAt, email: user.email },
        }).catch(() => {});
      }
    }
    const activeTrial = trialIsActive(user);

    if (user.paid || activeTrial) {
      clearTrialRequest();
      stopTrialWatch();
      licenseGateState = null;
      if ($('#licenseGate')) $('#licenseGate').hidden = true;
      if ($('#appShell')) $('#appShell').hidden = false;
      renderLicenseStatus();
      return true;
    } else if (user.trialStartedAt) {
      clearTrialRequest();
      stopTrialWatch();
      showLicenseGate('expired', user);
      return false;
    } else {
      showLicenseGate('start', user);
      return false;
    }
  } catch (err) {
    console.error('ExtensionPay: error al verificar licencia', err);
    showLicenseGate('error', currentLicenseUser, true);
    return false;
  } finally {
    licenseCheckBusy = false;
  }
}

function bindLicenseUI() {
  const onTrial = $('#btnTrial');
  const onChangeEmail = $('#btnChangeEmail');
  const onBuy = $('#btnBuy');
  const onLogin = $('#btnLogin');
  const onRetry = $('#btnLicenseRetry');
  const onManage = $('#btnManageLicense');

  if (onTrial) onTrial.onclick = () => beginTrialFlow();
  if (onChangeEmail) onChangeEmail.onclick = () => changeTrialEmail();
  if (onBuy) onBuy.onclick = () => { startTrialWatch(); extpay.openPaymentPage(); };
  if (onLogin) onLogin.onclick = () => { startTrialWatch(); extpay.openLoginPage(); };
  if (onRetry) onRetry.onclick = () => refreshLicense();
  if (onManage) onManage.onclick = () => { startTrialWatch(); extpay.openPaymentPage(); };

  const refreshAfterPopup = () => {
    if ($('#licenseGate') && !$('#licenseGate').hidden) refreshLicense({ quiet: true });
  };
  window.addEventListener('focus', refreshAfterPopup);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') refreshAfterPopup();
  });

  // Si la confirmación del enlace se procesa en segundo plano, ExtensionPay
  // actualiza extensionpay_user. Refrescamos el estado real sin recargar el panel.
  if (chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !changes.extensionpay_user) return;
      const before = changes.extensionpay_user.oldValue || {};
      const after = changes.extensionpay_user.newValue || {};
      // Solo nos interesa cuando cambia el estado real de la licencia. ExtensionPay
      // reescribe su caché en cada consulta y no queremos provocar un bucle.
      if (before.trialStartedAt === after.trialStartedAt &&
          before.paidAt === after.paidAt &&
          before.paid === after.paid) return;
      if ($('#licenseGate') && !$('#licenseGate').hidden) refreshLicense({ quiet: true });
    });
  }
}
