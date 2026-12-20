window.addEventListener("error", function (ev) {
  try {
    console.error("VIRGINIA_ERR:", ev.message, "at", ev.filename, "line", ev.lineno, "col", ev.colno);
  } catch (_) {}
});

(() => {
  const STORAGE_KEY = "virginia_prefs_v1";
  const CUSTOM_LANGS_KEY = "virginia_custom_langs_v1";
  const IDB_NAME = "virginia_images_db";
  const IDB_STORE = "custom_images";

  const prefs = {
    lang: "it",
    gender: null,
    confirmDialog: false,
    pink: false,
    buttonTheme: "blue",
    passport: { name: "", lastName: "", date: "", allergies: "" },
    like: [],
    dontLike: [],
    voicePitch: { male: null, female: null },
    deviceKeyboard: {},
    noScreenKeyboard: false,
    scan: { on: false, ms: 2000 },
    // selezione con lo sguardo fermo (puntatori oculari o con la testa)
    dwell: { on: false, ms: 1500 },
    // copia di sicurezza: ultima copia, dati cambiati da allora, ultima volta che si è risposto "Non ora"
    backup: { lastAt: 0, dirty: false, laterAt: 0 }
  };

  // Stato della scansione (vedi più sotto "Scansione")
  const SCAN_GRIDS = { screenMain: "grid12", screenSimple: "gridSimple", screenCenter: "gridCenter" };
  const SCAN_MAX_CYCLES = 3;
  const scan = { timer: null, items: [], idx: -1, cycles: 0, paused: false, lastSelect: 0 };

  let customLangEdits = {};
  const customImageUrls = {};

  function safeStorageGet(key) {
    try { return window.localStorage.getItem(key); } catch (_) { return null; }
  }

  function safeStorageSet(key, val) {
    try { window.localStorage.setItem(key, val); } catch (_) {}
  }

  function normalizeGender(val) {
    return val === "male" || val === "female" ? val : null;
  }

  // "index.html?scegli": chiede sempre ragazza/ragazzo all'avvio (per controllare le immagini)
  const FORCE_GENDER_CHOICE = (() => { try { return new URLSearchParams(window.location.search).has("scegli"); } catch (_) { return false; } })();

  function loadStorage() {
    try {
      const saved = JSON.parse(safeStorageGet(STORAGE_KEY) || "null");
      if (saved) {
        Object.assign(prefs, saved);
        // il sesso scelto si ricorda; si cambia da Impostazioni → Scegli genere
        prefs.gender = FORCE_GENDER_CHOICE ? null : normalizeGender(saved.gender);
        prefs.confirmDialog = saved.confirmDialog === true;
        const validThemes = ["blue", "pink", "slate-blue", "dusty-rose-gray"];
        if (validThemes.includes(saved.buttonTheme)) {
          prefs.buttonTheme = saved.buttonTheme;
          prefs.pink = saved.buttonTheme === "pink";
        } else {
          prefs.pink = saved.pink === true;
          prefs.buttonTheme = prefs.pink ? "pink" : "blue";
        }
        prefs.passport = { ...prefs.passport, ...(saved.passport || {}) };
        prefs.like = Array.isArray(saved.like) ? saved.like : [];
        prefs.dontLike = Array.isArray(saved.dontLike) ? saved.dontLike : [];
        const vp = saved.voicePitch || {};
        const okPitch = (x) => (typeof x === "number" && x >= 0.5 && x <= 1.5 ? x : null);
        prefs.voicePitch = { male: okPitch(vp.male), female: okPitch(vp.female) };
        prefs.deviceKeyboard = saved.deviceKeyboard && typeof saved.deviceKeyboard === "object" ? saved.deviceKeyboard : {};
        prefs.noScreenKeyboard = saved.noScreenKeyboard === true;
        const sc = saved.scan || {};
        const okMs = (x) => (typeof x === "number" && x >= 800 && x <= 6000 ? x : 2000);
        prefs.scan = { on: sc.on === true, ms: okMs(sc.ms) };
        const dw = saved.dwell || {};
        prefs.dwell = { on: dw.on === true, ms: typeof dw.ms === "number" && dw.ms >= 600 && dw.ms <= 4000 ? dw.ms : 1500 };
        const bk = saved.backup || {};
        const num = (x) => (typeof x === "number" && x > 0 ? x : 0);
        prefs.backup = { lastAt: num(bk.lastAt), dirty: bk.dirty === true, laterAt: num(bk.laterAt) };
      }
    } catch (_) {}
    if (FORCE_GENDER_CHOICE) prefs.gender = null;

    try {
      const parsedCustom = JSON.parse(safeStorageGet(CUSTOM_LANGS_KEY) || "{}");
      if (parsedCustom && typeof parsedCustom === "object") {
        customLangEdits = migrateLegacyEdits(parsedCustom);
      }
    } catch (_) {
      customLangEdits = {};
    }
  }

  // Modifiche dell'editor salvate con versioni precedenti (nomi tbXcY e iN): convertite ai nomi attuali
  // Voci rinominate dopo la conversione: le modifiche salvate con il vecchio nome passano al nuovo
  const RENAMED_IDS = { "drink.soft": "drink.cold", "passport": "mydata", "life.glasses": "glasses.on",
    "noodles": "food.noodles", "thaiomelet": "food.thaiOmelet", "arrozconleche": "food.arrozConLeche" };

  function migrateLegacyEdits(edits) {
    const legacy = VIRGINIA_DATA.legacy || { keys: {}, icons: {} };
    const out = {};
    for (const [code, ed] of Object.entries(edits || {})) {
      if (!ed || typeof ed !== "object") continue;
      const strings = {};
      for (const [k, v] of Object.entries(ed.strings || {})) {
        if (/^tb\d+c\d+$/.test(k)) {
          if (legacy.keys[k]) strings[legacy.keys[k]] = v;
        } else {
          strings[RENAMED_IDS[k] || k] = v;
        }
      }
      const imageVariants = {};
      for (const [k, v] of Object.entries(ed.imageVariants || {})) {
        const key0 = /^i\d+$/.test(k) ? legacy.icons[k] : k;
        const val0 = /^i\d+$/.test(v) ? legacy.icons[v] : v;
        const key = RENAMED_IDS[key0] || key0;
        const val = RENAMED_IDS[val0] || val0;
        if (key && val) imageVariants[key] = val;
      }
      out[code] = { ...ed, strings, imageVariants };
    }
    return out;
  }

  function savePrefs() {
    safeStorageSet(STORAGE_KEY, JSON.stringify(prefs));
  }

  function saveCustomEdits() {
    safeStorageSet(CUSTOM_LANGS_KEY, JSON.stringify(customLangEdits));
  }

  function openImageDb() {
    return new Promise((resolve, reject) => {
      if (!("indexedDB" in window)) return reject(new Error("No IndexedDB"));
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function saveImageToDb(name, file) {
    const db = await openImageDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put(file, name);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function loadAllImagesFromDb() {
    try {
      const db = await openImageDb();
      return new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, "readonly");
        const store = tx.objectStore(IDB_STORE);
        const keysReq = store.getAllKeys();
        const valsReq = store.getAll();
        tx.oncomplete = () => {
          (keysReq.result || []).forEach((k, i) => {
            const blob = valsReq.result[i];
            if (blob) {
              const name = RENAMED_IDS[k] || k;
              if (customImageUrls[name]) URL.revokeObjectURL(customImageUrls[name]);
              customImageUrls[name] = URL.createObjectURL(blob);
            }
          });
          resolve();
        };
        tx.onerror = () => resolve();
      });
    } catch (_) {}
  }

  function getAllLanguageCodes() {
    const registered = Object.keys(VIRGINIA_DATA.metaByLang || {});
    const ordered = (VIRGINIA_DATA.languageOrder || []).filter((c) => registered.includes(c));
    const baseCodes = [...ordered, ...registered.filter((c) => !ordered.includes(c))];
    const extraCodes = Object.keys(customLangEdits || {}).filter((c) => !baseCodes.includes(c));
    return [...baseCodes, ...extraCodes];
  }

  function getLangMeta(code) {
    const baseMeta = (VIRGINIA_DATA.metaByLang && VIRGINIA_DATA.metaByLang[code]) || null;
    const editMeta = (customLangEdits[code] && customLangEdits[code].meta) || null;
    if (!baseMeta && !editMeta) return null;
    return { ...(baseMeta || { code, label: code, locale: "it-IT", rtl: false, fallback: "it" }), ...(editMeta || {}) };
  }

  function getFallbackChain(code) {
    const chain = [];
    let current = code || "it";
    const visited = new Set();
    while (current && !visited.has(current)) {
      visited.add(current);
      chain.push(current);
      const meta = getLangMeta(current);
      current = meta ? meta.fallback : null;
    }
    // Ultima rete di sicurezza: prima l'inglese (comprensibile ai più), poi l'italiano (lingua di riferimento completa)
    if (!visited.has("en")) chain.push("en");
    if (!visited.has("it")) chain.push("it");
    return chain;
  }

  // Testi della lingua (pacchetto + modifiche fatte nell'editor). I valori possono essere
  // stringhe oppure coppie { m, f } per le frasi che cambiano col genere (vedi data.js).
  function getStringsForLang(code) {
    const base = (VIRGINIA_DATA.stringsByLang && VIRGINIA_DATA.stringsByLang[code]) || {};
    const custom = (customLangEdits[code] && customLangEdits[code].strings) || {};
    return { ...base, ...custom };
  }

  function isGenderPair(value) {
    return Boolean(value) && typeof value === "object" && !Array.isArray(value) && ("m" in value || "f" in value);
  }

  // Sceglie la variante per il genere indicato; se manca, usa l'altra
  function resolveGendered(value, gender = prefs.gender) {
    if (typeof value === "string") return value;
    if (!isGenderPair(value)) return "";
    const first = gender === "male" ? "m" : "f";
    const second = first === "m" ? "f" : "m";
    return (typeof value[first] === "string" && value[first]) || (typeof value[second] === "string" && value[second]) || "";
  }

  // Voci per cui ogni lingua può usare un'immagine diversa (categorie elencate in data.js)
  const variantItems = new Set(VIRGINIA_DATA.itemsOf(VIRGINIA_DATA.variantCategories || []));

  function isVariantItem(id) {
    return variantItems.has(id);
  }

  function getImageVariantsForLang(code) {
    const base = (VIRGINIA_DATA.imageVariantsByLang && VIRGINIA_DATA.imageVariantsByLang[code]) || {};
    const custom = (customLangEdits[code] && customLangEdits[code].imageVariants) || {};
    const merged = { ...base };
    for (const [k, v] of Object.entries(custom)) {
      if (isVariantItem(k) && typeof v === "string" && v.trim()) {
        merged[k] = RENAMED_IDS[v.trim()] || v.trim();
      }
    }
    return merged;
  }

  // Una voce può essere: "testo", { m, f }, oppure { label, say } (scritta breve + frase pronunciata)
  function isLabelSay(value) {
    return Boolean(value) && typeof value === "object" && !Array.isArray(value) && ("label" in value || "say" in value);
  }

  function resolveField(value, field) {
    if (isLabelSay(value)) {
      if (field === "label") return value.label !== undefined ? resolveGendered(value.label) : "";
      return value.say !== undefined ? resolveGendered(value.say) : resolveGendered(value.label);
    }
    return resolveGendered(value);
  }

  // Scritta da mostrare (tessere, pulsanti, titoli)
  function tr(key) {
    const chain = getFallbackChain(prefs.lang);
    for (const code of chain) {
      const text = resolveField(getStringsForLang(code)[key], "label");
      if (text) return text;
    }
    // nessuna scritta breve: si mostra la frase completa
    return trSay(key);
  }

  // Frase da pronunciare
  function trSay(key) {
    for (const code of getFallbackChain(prefs.lang)) {
      const text = resolveField(getStringsForLang(code)[key], "say");
      if (text) return text;
    }
    return key;
  }

  // Immagine per una voce o un'icona dell'interfaccia: images/<nome>.png, con variante per paese
  function imgName(base) {
    if (!base) return "";
    if (!isVariantItem(base)) return base;
    for (const code of getFallbackChain(prefs.lang)) {
      const map = getImageVariantsForLang(code);
      if (map && map[base]) return map[base];
    }
    return base;
  }

  function resolveImageSrc(base) {
    const resolved = imgName(base);
    if (customImageUrls[resolved]) return customImageUrls[resolved];
    if (customImageUrls[base]) return customImageUrls[base];
    return `images/${resolved}.png`;
  }

  // Immagini da provare in ordine: con il ragazzo scelto prima la versione maschile
  // (images/<nome>.m.png), poi quella normale; se c'è una variante per paese, alla fine
  // anche l'immagine di base. Le versioni maschili si aggiungono semplicemente mettendo
  // il file nella cartella: se manca, si usa quella normale.
  function imageCandidates(base) {
    const resolved = imgName(base);
    const custom = customImageUrls[resolved] || customImageUrls[base];
    if (custom) return [custom];
    const list = [];
    // Lingue da destra a sinistra: per QUALSIASI icona si prova prima <nome>.rtl.png (come .m.png per il ragazzo)
    const rtl = document.documentElement.dir === "rtl";
    for (const name of resolved !== base ? [resolved, base] : [base]) {
      if (rtl) {
        if (prefs.gender === "male") list.push(`images/${name}.rtl.m.png`);
        list.push(`images/${name}.rtl.png`);
      }
      if (prefs.gender === "male") list.push(`images/${name}.m.png`);
      list.push(`images/${name}.png`);
    }
    return list;
  }

  // Carica la prima immagine disponibile tra i candidati; se nessuna c'è, chiama onMissing.
  // Ricorda quale file ha funzionato: così, quando una schermata viene ridisegnata, non si
  // riprovano i file che mancano (es. le versioni .m.png non ancora disegnate) e l'immagine
  // compare subito, senza lasciare vedere per un attimo la scritta alternativa.
  const imageSrcMemo = new Map();
  function loadImageWithFallback(img, base, onMissing) {
    const candidates = imageCandidates(base);
    const key = candidates.join("|");
    if (imageSrcMemo.has(key)) {
      const known = imageSrcMemo.get(key);
      if (known) {
        img.onerror = () => { imageSrcMemo.delete(key); img.onerror = null; loadImageWithFallback(img, base, onMissing); };
        img.src = known;
      } else queueMicrotask(onMissing); // dopo che l'immagine è stata messa nella pagina
      return;
    }
    let i = 0;
    img.onload = () => { imageSrcMemo.set(key, candidates[i]); };
    img.onerror = () => {
      i += 1;
      if (i < candidates.length) img.src = candidates[i];
      else {
        img.onerror = null;
        imageSrcMemo.set(key, "");
        onMissing();
      }
    };
    img.src = candidates[0];
  }

  function setTextWithBold(el, text) {
    // Rende "**parola**" in grassetto senza usare innerHTML (le traduzioni restano testo puro)
    el.textContent = "";
    String(text).split("**").forEach((part, i) => {
      if (!part) return;
      if (i % 2 === 1) {
        const strong = document.createElement("strong");
        strong.textContent = part;
        el.appendChild(strong);
      } else {
        el.appendChild(document.createTextNode(part));
      }
    });
  }

  // Testi fissi dell'interfaccia presenti in index.html: vengono riscritti nella lingua attiva
  // Numero di versione mostrato in fondo alle Impostazioni: deve essere uguale a CACHE_NAME in service-worker.js
  const APP_VERSION = 49;

  function applyStaticTexts() {
    updateVoiceMissing();
    const ver = document.getElementById("appVersion");
    if (ver) ver.textContent = `Virginia v${APP_VERSION}`;
    const setText = (id, key) => {
      const el = document.getElementById(id);
      if (el) el.textContent = tr(key);
    };
    const setAria = (id, key) => {
      const el = document.getElementById(id);
      if (el) el.setAttribute("aria-label", tr(key));
    };
    setText("installAppBtn", "ui_installApp");
    setText("wlToast", "ui_phraseSaved");
    setText("wlConfirmDeleteText", "ui_deletePhrase");
    setText("wlConfirmYesBtn", "textYes");
    setText("wlConfirmNoBtn", "textNo");
    setText("lblDonateTitle", "ui_donateTitle");
    setText("descDonateText", "ui_donateDesc");
    setText("donateBtn", "ui_donate");
    setAria("donateBtn", "ui_donate");
    const donateImg = document.getElementById("donateIconImg");
    if (donateImg) donateImg.alt = tr("ui_donate");
    setText("lblReopenGender", "ui_chooseGender");
    setAria("settingReopenGenderBtn", "ui_chooseGender");
    const di = document.getElementById("digitInput");
    if (di) di.placeholder = tr("ui_writeHere");
    const wi = document.getElementById("whatILikeInput");
    if (wi) wi.placeholder = tr("ui_writePhrase");
    setText("lblEditor", "ui_editorTitle");
    setText("descEditor", "ui_editorDesc");
    setText("openLangEditorBtn", "ui_editorOpen");
    const swatchKeys = { blue: "ui_colorBlue", pink: "ui_colorPink", "slate-blue": "ui_colorSlate", "dusty-rose-gray": "ui_colorRose" };
    document.querySelectorAll("#buttonColorSwatches .color-swatch-card").forEach((b) => {
      const key = swatchKeys[b.dataset.colorTheme];
      if (key) b.setAttribute("aria-label", tr(key));
    });
    const sBack = document.getElementById("settingBackBtn");
    if (sBack) sBack.setAttribute("aria-label", tr("textBack"));
    setText("lblBackup", "ui_backupTitle");
    setText("descBackup", "ui_backupDesc");
    setText("backupSaveBtn", "ui_backupSave");
    setText("backupRestoreBtn", "ui_backupRestore");
    if (typeof refreshBackupUi === "function") refreshBackupUi();
    setText("lblDwell", "ui_dwellTitle");
    setText("descDwell", "ui_dwellDesc");
    setText("lblDwellSpeed", "ui_dwellTime");
    setText("lblDwellFaster", "ui_scanFaster");
    setText("lblDwellSlower", "ui_scanSlower");
    if (typeof refreshDwellUi === "function") refreshDwellUi();
    setText("lblScan", "ui_scanTitle");
    setText("descScan", "ui_scanDesc");
    setText("lblScanSpeed", "ui_scanSpeed");
    setText("lblScanFaster", "ui_scanFaster");
    setText("lblScanSlower", "ui_scanSlower");
    if (typeof refreshScanUi === "function") refreshScanUi();
    setText("lblVoice", "ui_voiceTitle");
    setText("descVoice", "ui_voiceDesc");
    setText("voiceTestBtn", "ui_voiceTest");
    setText("lblVoicePitch", "ui_voicePitch");
    setText("lblVoiceLower", "ui_voiceLower");
    setText("lblVoiceHigher", "ui_voiceHigher");
    setText("voicePitchAutoBtn", "ui_voiceAuto");
    setText("voiceHowToBtn", "ui_voiceHowTo");
    setTextWithBold(document.getElementById("voiceHowToAndroid"), tr("ui_voiceAndroid"));
    setTextWithBold(document.getElementById("voiceHowToIphone"), tr("ui_voiceIphone"));
    setText("lblButtonColor", "ui_buttonColor");
    setText("descButtonColor", "ui_buttonColorDesc");
    setAria("whatILikeConfirmSaveBtn", "buttonSave");
    setAria("wlDeleteBtn", "buttonDelete");
    setAria("whatILikeCancelBtn", "textBack");
    setAria("infoBackBtn", "textBack");
    setText("iosInstallTitle", "ui_iosTitle");
    setText("iosInstallDismissBtn", "ui_iosDismiss");
    setText("iosInstallCloseBtn", "ui_iosOk");
    document.querySelectorAll("#iosInstallModal .ios-install-steps li").forEach((li, i) => {
      setTextWithBold(li, tr(`ui_iosStep${i + 1}`));
    });
  }

  function applyDirection() {
    const meta = getLangMeta(prefs.lang);
    const isRtl = Boolean(meta && meta.rtl);
    document.documentElement.lang = prefs.lang;
    document.documentElement.dir = isRtl ? "rtl" : "ltr";
  }

  function rebuildLanguageSelect() {
    const sel = document.getElementById("langSelect");
    const prev = prefs.lang;
    sel.innerHTML = "";
    for (const code of getAllLanguageCodes()) {
      const meta = getLangMeta(code);
      const opt = document.createElement("option");
      opt.value = code;
      opt.textContent = (meta && meta.label) || code;
      sel.appendChild(opt);
    }
    sel.value = getAllLanguageCodes().includes(prev) ? prev : "it";
    prefs.lang = sel.value;
  }

  loadStorage();

  // Navigazione in "Parla per me": level 0 = griglia principale, 1 = categorie,
  // 2 = tabelle della categoria "cat", 3 = voci della tabella "table" (struttura in data.js)
  const nav = { level: 0, cat: 0, table: 0 };

  let currentScreen = "screenGender";
  let whatILikeMode = "like";
  let selectedWhatILikeIndex = -1;
  let whatILikeEditMode = null;
  let pendingDialogFn = null;
  let editorLangCode = "it";
  let lastScreenSwitchTime = 0;

  function makeFallbackBadge(label) {
    const badge = document.createElement("div");
    badge.className = "img-fallback";
    badge.textContent = (label || "?").slice(0, 2).toUpperCase();
    return badge;
  }

  function makeBackArrowSvg() {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 64 64");
    svg.setAttribute("class", "back-arrow-svg");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", "M28 12 L8 32 L28 52 L28 39 L56 39 L56 25 L28 25 Z");
    path.setAttribute("fill", "#ffffff");
    svg.appendChild(path);
    return svg;
  }

  function makeImg(base, alt = "") {
    const img = document.createElement("img");
    img.draggable = false;
    // La scritta alternativa si mette solo a immagine caricata: mentre si cercano i file
    // il browser la mostrerebbe al posto dell'icona (la tessera ha già la sua aria-label)
    img.alt = "";
    img.addEventListener("load", () => { img.alt = alt; }, { once: true });
    loadImageWithFallback(img, base, () => {
      img.replaceWith(base === "back" ? makeBackArrowSvg() : makeFallbackBadge(alt || base));
    });
    return img;
  }

  // Anteprima di una tabella: le icone delle sue 6 voci
  function makeMosaic(itemIds) {
    const div = document.createElement("div");
    div.className = "mosaic-6";
    itemIds.forEach((id) => {
      const im = document.createElement("img");
      im.draggable = false;
      im.alt = "";
      loadImageWithFallback(im, id, () => { im.style.visibility = "hidden"; });
      div.appendChild(im);
    });
    return div;
  }

  let activeUtterance = null;
  let speakResumeTimer = null;

  function scoreVoiceForGender(voice, gender) {
    if (!voice || !gender) return 0;
    const rawHay = `${voice.name || ""} ${voice.voiceURI || ""}`;
    const hay = rawHay.toLowerCase();

    // Nomi propri maschili e femminili (inclusi nomi romanizzati cinesi/thailandesi/europei e caratteri nativi)
    const femaleTokens = [
      "female", "woman", "girl", "lady", "feminine", "femminile", "mujer", "femme", "mulher", "frau",
      "kobieta", "femeie", "n\u0151", "kvinne", "\u0436\u0435\u043d", "\u0434\u0435\u0432",
      "alice", "elsa", "federica", "isabella", "giulia", "chiara", "sofia", "samantha", "victoria",
      "zira", "aria", "jenny", "michelle", "susan", "helena", "paulina", "sabina", "lucia", "monica",
      "amelie", "audrey", "denise", "hedda", "katja", "vicki", "ines", "fernanda", "camila", "ioana",
      "alina", "mariska", "zofia", "agnieszka", "ida", "runa", "irina", "svetlana", "tatyana",
      "hoda", "naayila", "salma", "carmit", "lekha", "veena",
      "premwadee", "achara", "เปรมวดี",
      "xiaoxiao", "xiaoyi", "xiaobei", "xiaoni", "xiaoman", "xiaojia", "xiaozhen", "xiaoyu",
      "fiamma", "imelda", "irma", "palmira", "pierina", "seraphina", "svetlana", "dariya", "zuzana",
      "huihui", "yaoyao", "晓晓", "晓伊", "晓北", "晓妮", "曉曼", "曉佳", "曉臻", "曉雨",
      // voci di hindi, bengalese, urdu, persiano, turco, ucraino, indonesiano, giapponese, coreano, vietnamita
      "swara", "kalpana", "ananya", "nabanita", "tanishaa", "uzma", "gul", "dilara", "emel", "yelda", "seda",
      "filiz", "polina", "lesya", "gadis", "damayanti", "nanami", "kyoko", "ayumi", "haruka", "sayaka",
      "sunhi", "yuna", "heami", "hoaimy", "linh"
    ];

    const maleTokens = [
      "male", "man", "boy", "guy", "masculine", "maschile", "hombre", "homme", "homem", "mann",
      "m\u0119\u017cczyzna", "b\u0103rbat", "f\u00e9rfi", "mann", "\u043c\u0443\u0436",
      "luca", "matteo", "giorgio", "cosimo", "marco", "andrea", "daniel", "david", "mark", "thomas",
      "arthur", "ryan", "guy", "jorge", "diego", "pablo", "alvaro", "henri", "paul", "martin", "stefan",
      "duarte", "rafael", "bogdan", "emil", "szabolcs", "marek", "piotr", "finn", "erlend", "dmitry", "ivan",
      "tariq", "naayil", "avraham", "ravi", "diego", "giuseppe", "benigno", "calimero", "cataldo",
      "gianni", "lisandro", "rinaldo", "conrad", "killian", "florian", "pavel", "remy", "antonio",
      "niwat", "นิวัฒน์",
      "yunxi", "yunjian", "yunyang", "yunxia", "yunzhe", "kangkang",
      "云希", "云健", "云扬", "云夏", "雲龍", "雲哲",
      "madhur", "hemant", "pradeep", "bashkar", "asad", "salman", "farid", "ahmet", "tolga", "cem",
      "ostap", "ardi", "andika", "keita", "otoya", "ichiro", "hattori", "injoon", "namminh"
    ];

    const hasExplicitFemale = /(?:^|[^a-z])(female|woman|girl|lady|femminile|feminine)(?:[^a-z]|$)/i.test(hay);
    const hasExplicitMale = /(?:^|[^a-z])(male|man|boy|guy|maschile|masculine)(?:[^a-z]|$)/i.test(hay);

    // Le parole latine/cirilliche devono comparire intere: "man" non deve scattare dentro
    // "German", "Romania" o "Germania"; "ida" non dentro "Florida". I nomi cinesi e thai
    // (scritti senza spazi) si cercano invece come parte del testo.
    const words = new Set(hay.split(/[^\p{L}\p{N}]+/u).filter(Boolean));
    const hasToken = (t) => {
      if (/^\p{Script=Cyrillic}+$/u.test(t)) return [...words].some((w) => w.startsWith(t)); // жен-, муж-
      if (/^\p{Script=Latin}+$/u.test(t)) return words.has(t);
      return hay.includes(t);
    };
    const matchFemale = hasExplicitFemale || femaleTokens.some(hasToken);
    const matchMale = hasExplicitMale || maleTokens.some(hasToken);

    if (gender === "female") {
      if (matchFemale && !matchMale) return hasExplicitFemale ? 4 : 2;
      if (matchMale && !matchFemale) return hasExplicitMale ? -4 : -2;
    } else if (gender === "male") {
      if (matchMale && !matchFemale) return hasExplicitMale ? 4 : 2;
      if (matchFemale && !matchMale) return hasExplicitFemale ? -4 : -2;
    }
    return 0;
  }

  function getAvailableVoicesSafe() {
    if (!("speechSynthesis" in window)) return [];
    try {
      const list = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
      return Array.isArray(list) ? list : [];
    } catch (_) {
      return [];
    }
  }

  function getLangVoiceHints(langCode) {
    const meta = getLangMeta(langCode) || {};
    const dict = getStringsForLang(langCode) || {};
    const customMeta = (customLangEdits[langCode] && customLangEdits[langCode].meta) || {};
    const femaleHints = [
      customMeta.voiceFemale, customMeta.voiceFemaleHint,
      meta.voiceFemale, meta.voiceFemaleHint,
      dict.voiceFemale, dict.voiceFemaleHint
    ].filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim().toLowerCase());

    const maleHints = [
      customMeta.voiceMale, customMeta.voiceMaleHint,
      meta.voiceMale, meta.voiceMaleHint,
      dict.voiceMale, dict.voiceMaleHint
    ].filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim().toLowerCase());

    return { femaleHints, maleHints };
  }

  // Alcuni motori vocali usano codici diversi per la stessa lingua
  // (ebraico: he / iw; norvegese: nb / no; filippino: fil / tl; indonesiano: id / in)
  const LANG_ALIASES = { he: ["iw"], iw: ["he"], nb: ["no"], no: ["nb"], fil: ["tl"], tl: ["fil"], id: ["in"], in: ["id"] };
  function voiceLangBase(lang) { return String(lang || "").toLowerCase().replace("_", "-").split("-")[0]; }
  function sameLangBase(voiceLang, base) {
    const vb = voiceLangBase(voiceLang);
    return vb === base || (LANG_ALIASES[base] || []).includes(vb);
  }

  // C'è almeno una voce installata per la lingua? (null = non si sa ancora: elenco voci vuoto)
  function hasVoiceForLocale(locale) {
    const voices = getAvailableVoicesSafe();
    if (!voices.length) return null;
    const base = voiceLangBase(locale);
    return voices.some((v) => v && v.lang && sameLangBase(v.lang, base));
  }

  function currentLocale() {
    const meta = getLangMeta(prefs.lang);
    const dict = getStringsForLang(prefs.lang);
    return (meta && meta.locale) || dict.locale || "it-IT";
  }

  // Avviso nelle Impostazioni → Voce quando sul dispositivo manca la voce della lingua scelta
  function updateVoiceMissing() {
    const el = document.getElementById("voiceMissing");
    if (!el) return;
    const ok = "speechSynthesis" in window ? hasVoiceForLocale(currentLocale()) : false;
    if (ok === false) {
      const meta = getLangMeta(prefs.lang) || {};
      el.textContent = tr("ui_voiceMissing").replace("{lang}", meta.label || prefs.lang);
      el.classList.remove("hidden");
    } else {
      el.classList.add("hidden");
    }
  }

  function pickVoiceForLang(targetLang, gender = prefs.gender) {
    const voices = getAvailableVoicesSafe();
    if (!voices.length) return null;
    const norm = String(targetLang || "it-IT").toLowerCase().replace("_", "-");
    const base = norm.split("-")[0];

    const exactLang = voices.filter((v) => v && v.lang && v.lang.toLowerCase().replace("_", "-") === norm);
    const sameBase = voices.filter((v) => v && v.lang && sameLangBase(v.lang, base));

    // Se la lingua richiesta ha voci installate, usa quelle; altrimenti usa tutte le voci disponibili come fallback
    const pool = exactLang.length ? exactLang : (sameBase.length ? sameBase : voices);

    if (!gender) {
      return exactLang[0] || sameBase[0] || voices[0];
    }

    const { femaleHints, maleHints } = getLangVoiceHints(prefs.lang);
    const activeHints = gender === "female" ? femaleHints : maleHints;
    const oppositeHints = gender === "female" ? maleHints : femaleHints;

    const customHintScore = (v) => {
      const hay = `${v.name || ""} ${v.voiceURI || ""}`.toLowerCase();
      if (activeHints.some((h) => hay.includes(h))) return 6;
      if (oppositeHints.some((h) => hay.includes(h))) return -6;
      return 0;
    };

    // Ordina per hint personalizzati della lingua + punteggio di genere + corrispondenza locale > voce locale
    const rankVoice = (v) => {
      let score = customHintScore(v) * 10 + scoreVoiceForGender(v, gender) * 10;
      const vl = (v.lang || "").toLowerCase().replace("_", "-");
      if (vl === norm) score += 4;
      else if (sameLangBase(vl, base)) score += 2;
      if (v.localService) score += 1;
      return score;
    };

    const sorted = [...pool].sort((a, b) => rankVoice(b) - rankVoice(a));

    // Se tutte le voci del pool hanno punteggio 0 (lingua futura con nomi sconosciuti) e ci sono almeno 2 voci,
    // evita che maschile e femminile collassino identicamente sulla stessa voce se esiste un'alternativa distinta
    const anyScored = pool.some((v) => customHintScore(v) !== 0 || scoreVoiceForGender(v, gender) !== 0);
    if (!anyScored && pool.length >= 2) {
      return gender === "male" ? sorted[1] : sorted[0];
    }

    return sorted[0];
  }

  // Correzioni di pronuncia dal pacchetto lingua ("pronunciations"): ogni parola intera
  // (maiuscole o minuscole) viene sostituita, solo per la voce, con la grafia indicata.
  function applyPronunciations(text, langCode) {
    let out = text;
    const seen = new Set();
    for (const code of getFallbackChain(langCode)) {
      if (code.split("-")[0] !== langCode.split("-")[0]) continue; // solo la stessa lingua
      const map = (VIRGINIA_DATA.pronunciationsByLang && VIRGINIA_DATA.pronunciationsByLang[code]) || {};
      for (const [word, sayAs] of Object.entries(map)) {
        const key = word.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const re = new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}(?=$|[^\\p{L}\\p{N}])`, "giu");
        out = out.replace(re, (m, before) => before + sayAs);
      }
    }
    return out;
  }

  function speakWords(text) {
    if (!text) return;
    let spoken = String(text).trim();
    if (!spoken) return;
    spoken = applyPronunciations(spoken, prefs.lang);

    if (!("speechSynthesis" in window)) return;
    const synth = window.speechSynthesis;
    const meta = getLangMeta(prefs.lang);
    const dict = getStringsForLang(prefs.lang);
    const targetLang = (meta && meta.locale) || dict.locale || "it-IT";

    const doSpeak = () => {
      const utter = new SpeechSynthesisUtterance(spoken);
      utter.lang = targetLang;
      const matchedVoice = pickVoiceForLang(targetLang, prefs.gender);
      if (matchedVoice) {
        utter.voice = matchedVoice;
        // Se non esiste una voce installata per quella lingua e usiamo un fallback, manteniamo comunque targetLang
        if (matchedVoice.lang) {
          const vl = matchedVoice.lang.toLowerCase().split("-")[0];
          const tl = targetLang.toLowerCase().split("-")[0];
          if (vl === tl) utter.lang = matchedVoice.lang;
        }
      }

      const voiceScore = matchedVoice ? scoreVoiceForGender(matchedVoice, prefs.gender) : 0;
      // Modulazione del tono/velocità anche quando il sistema ha una sola voce per quella lingua (es. solo femminile)
      if (prefs.gender === "male") {
        utter.pitch = voiceScore > 0 ? 0.92 : (voiceScore < 0 ? 0.72 : 0.82);
        utter.rate = voiceScore < 0 ? 0.94 : 0.98;
      } else if (prefs.gender === "female") {
        utter.pitch = voiceScore > 0 ? 1.08 : (voiceScore < 0 ? 1.24 : 1.15);
        utter.rate = 1.02;
      } else {
        utter.pitch = 1.0;
        utter.rate = 1.0;
      }
      // Tono scelto a mano nelle Impostazioni (per uomo e donna separatamente)
      const manualPitch = prefs.gender && prefs.voicePitch ? prefs.voicePitch[prefs.gender] : null;
      if (typeof manualPitch === "number") utter.pitch = manualPitch;

      utter.volume = 1.0;
      activeUtterance = utter;
      utter.onend = () => { activeUtterance = null; };
      utter.onerror = () => { activeUtterance = null; };
      try {
        if (synth.paused) synth.resume();
        synth.speak(utter);
      } catch (_) {}
    };

    if (speakResumeTimer) {
      clearTimeout(speakResumeTimer);
      speakResumeTimer = null;
    }

    if (synth.speaking || synth.pending) {
      try { synth.cancel(); } catch (_) {}
      speakResumeTimer = setTimeout(() => {
        speakResumeTimer = null;
        doSpeak();
      }, 60);
    } else {
      doSpeak();
    }
  }

  function triggerSpeak(phrase) {
    speakWords(phrase);
  }

  function getButtonTheme() {
    const validThemes = ["blue", "pink", "slate-blue", "dusty-rose-gray"];
    if (validThemes.includes(prefs.buttonTheme)) {
      return prefs.buttonTheme;
    }
    return prefs.pink ? "pink" : "blue";
  }

  function applyButtonTheme() {
    const theme = getButtonTheme();
    prefs.buttonTheme = theme;
    prefs.pink = theme === "pink";
    if (document.body) {
      document.body.setAttribute("data-btn-theme", theme);
    }
    document.querySelectorAll("#buttonColorSwatches .color-swatch-card").forEach((btn) => {
      const active = btn.getAttribute("data-color-theme") === theme;
      btn.classList.toggle("is-selected", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }

  function setButtonTheme(theme) {
    const validThemes = ["blue", "pink", "slate-blue", "dusty-rose-gray"];
    prefs.buttonTheme = validThemes.includes(theme) ? theme : "blue";
    prefs.pink = prefs.buttonTheme === "pink";
    savePrefs();
    applyButtonTheme();
    if (currentScreen === "screenMain") renderMainGrid();
    else if (currentScreen === "screenSimple") openSimpleMode();
    else if (currentScreen === "screenCenter") openCenter();
  }

  function palette() {
    const theme = getButtonTheme();
    if (theme === "pink") {
      return { top: "#963a63", bottom: "#85315a", selected: "#ffe082" };
    }
    if (theme === "slate-blue") {
      return { top: "#2f4858", bottom: "#243846", selected: "#ffd54f" };
    }
    if (theme === "dusty-rose-gray") {
      return { top: "#6b4c5b", bottom: "#543b47", selected: "#ffd54f" };
    }
    return { top: "#0064b3", bottom: "#275d8a", selected: "#ffd54f" };
  }

  function showScreen(id) {
    if (id === "screenSetting") refreshVoicePitchUi();
    currentScreen = id;
    lastScreenSwitchTime = Date.now();
    document.querySelectorAll(".screen").forEach((el) => {
      el.classList.toggle("hidden", el.id !== id);
    });
    const backBtn = document.getElementById("backBtn");
    if (backBtn) {
      backBtn.classList.remove("hidden");
      const isGenderScreen = id === "screenGender";
      backBtn.disabled = isGenderScreen;
      backBtn.classList.toggle("is-disabled", isGenderScreen);
      backBtn.setAttribute("aria-disabled", isGenderScreen ? "true" : "false");
    }
    scanRestartSoon();
    if (typeof dwellCancel === "function") dwellCancel();
  }

  function goToMainGrid() {
    nav.level = 0;
    showScreen("screenMain");
    renderMainGrid();
  }

  function setGender(gender, goToMain = true) {
    const normalized = normalizeGender(gender);
    if (!normalized) return;
    prefs.gender = normalized;
    savePrefs();
    refreshGenderUi();
    if (goToMain) {
      nav.level = 0;
      showScreen("screenMain");
      renderMainGrid();
    }
  }

  function refreshGenderUi() {}

  function openGenderScreen() {
    showScreen("screenGender");
  }

  // Tempo dopo un cambio schermata durante il quale una pressione appena iniziata viene ignorata:
  // evita che il tocco che apre una schermata attivi la tessera che compare sotto il dito
  // (per esempio il campanello all'apertura del Centro comunicazione).
  const SCREEN_SETTLE_MS = 450;

  // Pressione sicura per tessere e riquadri: il comando parte solo se
  //  - la pressione è reale (non simulata da script) e inizia dopo SCREEN_SETTLE_MS dal cambio schermata;
  //  - il dito/puntatore si alza sulla stessa tessera senza esserne mai uscito
  //    (piccoli spostamenti dentro la tessera sono ammessi).
  // Funziona anche da tastiera (Invio/Spazio), base per sensori e scansione.
  function attachSafePress(el, { baseBg, selectedBg, onActivate, label }) {
    el._scanActivate = () => onActivate({ type: "scan" });
    el.setAttribute("role", "button");
    el.tabIndex = 0;
    if (label) el.setAttribute("aria-label", label);
    let armed = false;
    let activePointer = null;

    const reset = () => {
      armed = false;
      activePointer = null;
      if (baseBg) el.style.backgroundColor = baseBg;
    };
    const screenSettled = () => Date.now() - lastScreenSwitchTime >= SCREEN_SETTLE_MS;

    el.addEventListener("pointerdown", (e) => {
      if (!e.isTrusted || !e.isPrimary || !screenSettled()) return;
      armed = true;
      activePointer = e.pointerId;
      if (selectedBg) el.style.backgroundColor = selectedBg;
    });
    el.addEventListener("pointermove", (e) => {
      if (!armed || e.pointerId !== activePointer) return;
      const r = el.getBoundingClientRect();
      const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      if (!inside) reset();
    });
    el.addEventListener("pointerleave", (e) => {
      if (armed && e.pointerId === activePointer) reset();
    });
    el.addEventListener("pointercancel", reset);
    el.addEventListener("pointerup", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const ok = armed && e.isTrusted && e.pointerId === activePointer;
      reset();
      if (ok) onActivate(e);
    });
    el.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      if (e.repeat || !e.isTrusted || !screenSettled()) return;
      onActivate(e);
    });
  }

  // Crea una tessera (immagine o mosaico + etichetta) con pressione sicura
  function makeTile({ label, img, mosaicItems, bg, onActivate }) {
    const tile = document.createElement("div");
    tile.className = "tile";
    tile.style.backgroundColor = bg;
    tile.appendChild(Array.isArray(mosaicItems) ? makeMosaic(mosaicItems) : makeImg(img, label));
    const span = document.createElement("span");
    span.textContent = label;
    tile.appendChild(span);
    attachSafePress(tile, { baseBg: bg, selectedBg: palette().selected, onActivate, label });
    return tile;
  }

  function playBellSound() {
    const bell = document.getElementById("bellAudio");
    if (!bell) {
      speakWords(trSay("textViewRingBell"));
      return;
    }
    try { bell.pause(); } catch (_) {}
    try { bell.currentTime = 0; } catch (_) {}
    const played = bell.play();
    if (played && typeof played.catch === "function") {
      played.catch(() => speakWords(trSay("textViewRingBell")));
    }
  }

  function renderMainGrid() {
    const grid = document.getElementById("grid12");
    grid.innerHTML = "";
    const pal = palette();

    const cells = [
      { label: tr("textViewSetting"), img: "setting" },
      { label: tr("textViewSimpleMode"), img: "simplemode" },
      { label: tr("textViewTalkForMe"), img: "talkforme" },
      { label: tr("textViewCommunicationCenter"), img: "communicationcenter" },
      { label: tr("textViewRingBell"), img: "bell" },
      { label: tr("textCall"), img: "call" },
      { label: tr("textAgain"), img: "again" },
      { label: tr("textYes"), img: "yes" },
      { label: tr("textViewIloveYou"), img: "iloveyou" },
      { label: tr("textEnough"), img: "enough" },
      { label: tr("textNo"), img: "no" },
      { label: tr("textThanks"), img: "thanks" }
    ];

    if (nav.level > 0) {
      const cats = VIRGINIA_DATA.categories;
      for (let i = 0; i < 6; i++) {
        if (nav.level === 1) {
          const c = cats[i];
          cells[i] = c ? { label: tr(`cat.${c.id}`), img: `cat.${c.id}` } : { label: "", img: "" };
        } else if (nav.level === 2) {
          const t = cats[nav.cat].tables[i];
          cells[i] = t ? { label: tr(`table.${t.id}`), mosaicItems: t.items } : { label: "", img: "" };
        } else {
          const id = cats[nav.cat].tables[nav.table].items[i];
          cells[i] = id ? { label: tr(id), img: id } : { label: "", img: "" };
        }
      }
      cells[8] = { label: tr("textBack"), img: "back" };
    }

    cells.forEach((c, pos) => {
      grid.appendChild(makeTile({
        label: c.label,
        img: c.img,
        mosaicItems: c.mosaicItems,
        bg: pos < 6 ? pal.top : pal.bottom,
        onActivate: () => onMainTileAction(pos)
      }));
    });
  }

  function onMainTileAction(pos) {
    switch (pos) {
      case 0:
        if (nav.level === 0) openSetting();
        else { stepDownTable(pos); renderMainGrid(); }
        break;
      case 1:
        if (nav.level === 0) openSimpleMode();
        else { stepDownTable(pos); renderMainGrid(); }
        break;
      case 2:
        if (nav.level === 0) { nav.level = 1; renderMainGrid(); }
        else { stepDownTable(pos); renderMainGrid(); }
        break;
      case 3:
        if (nav.level === 0) openCenter();
        else { stepDownTable(pos); renderMainGrid(); }
        break;
      case 4:
        if (nav.level === 0) {
          playBellSound();
        } else {
          stepDownTable(pos);
          renderMainGrid();
        }
        break;
      case 5:
        if (nav.level === 0) speakWords(trSay("textCall"));
        else { stepDownTable(pos); renderMainGrid(); }
        break;
      case 6:
        speakWords(trSay("textAgain"));
        break;
      case 7:
        speakWords(trSay("textYes"));
        break;
      case 8:
        if (nav.level === 0) {
          speakWords(trSay("textViewIloveYou"));
        } else {
          goBackOneLevel();
        }
        break;
      case 9:
        speakWords(trSay("textEnough"));
        break;
      case 10:
        speakWords(trSay("textNo"));
        break;
      case 11:
        speakWords(trSay("textThanks"));
        break;
    }
  }

  // Un passo avanti nelle tabelle: categoria -> tabella -> voce (la voce viene pronunciata)
  function stepDownTable(pos) {
    const cats = VIRGINIA_DATA.categories;
    if (nav.level === 1) {
      if (!cats[pos]) return;
      nav.cat = pos;
      nav.level = 2;
    } else if (nav.level === 2) {
      if (!cats[nav.cat].tables[pos]) return;
      nav.table = pos;
      nav.level = 3;
    } else if (nav.level === 3) {
      const id = cats[nav.cat].tables[nav.table].items[pos];
      if (id) triggerSpeak(trSay(id));
    }
  }

  // Un livello indietro; usata sia dalla tessera "Indietro" sia dalla freccia in alto
  function goBackOneLevel() {
    if (nav.level > 0) nav.level--;
    renderMainGrid();
  }

  function openSimpleMode() {
    const grid = document.getElementById("gridSimple");
    grid.innerHTML = "";
    const pal = palette();
    const items = [
      { label: tr("textSimpleFood"), img: "food.pasta", key: "textSimpleFood" },
      { label: tr("textSimpleDrink"), img: "drink.water", key: "textSimpleDrink" },
      { label: tr("textSimpleToilette"), img: "care.toilet", key: "textSimpleToilette" },
      { label: tr("textCall"), img: "call", key: "textCall" },
      { label: tr("textYes"), img: "yes", key: "textYes" },
      { label: tr("textNo"), img: "no", key: "textNo" }
    ];
    items.forEach((it) => {
      grid.appendChild(makeTile({ label: it.label, img: it.img, bg: pal.top, onActivate: () => speakWords(trSay(it.key)) }));
    });
    showScreen("screenSimple");
  }

  function openCenter() {
    const grid = document.getElementById("gridCenter");
    grid.innerHTML = "";
    const pal = palette();
    const items = [
      { label: tr("textViewPassport"), img: "mydata", fn: openPassport },
      { label: tr("textViewThatILike"), img: "thatilike", fn: () => openWhatILike("like") },
      { label: tr("textViewRingBell"), img: "bell", fn: playBellSound },
      { label: tr("textViewThatIDontLike"), img: "thatidontlike", fn: () => openWhatILike("dontLike") },
      { label: tr("textViewDigitAndTalk"), img: "digitaparla", fn: openDigit },
      { label: tr("textBack"), img: "back", fn: goToMainGrid }
    ];
    items.forEach((it) => {
      grid.appendChild(makeTile({ label: it.label, img: it.img, bg: pal.top, onActivate: () => it.fn() }));
    });
    showScreen("screenCenter");
  }

  function openDigit() {
    refreshAllKeyboardsForLang();
    const digitSpeakBtn = document.getElementById("digitSpeakBtn");
    digitSpeakBtn.setAttribute("aria-label", tr("textViewTalkForMe"));
    digitSpeakBtn.innerHTML = "<span class=\"speak-combo-icons\" aria-hidden=\"true\"><svg class=\"action-icon speak-bubble-icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.3\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M21 14a2 2 0 0 1-2 2H7l-4 4V6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z\"></path><line x1=\"8\" y1=\"9\" x2=\"16\" y2=\"9\"></line><line x1=\"8\" y1=\"13\" x2=\"13\" y2=\"13\"></line></svg><svg class=\"action-icon speak-speaker-icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><polygon points=\"11 5 6 9 2 9 2 15 6 15 11 19 11 5\"></polygon><path d=\"M15.54 8.46a5 5 0 0 1 0 7.07\"></path><path d=\"M19.07 4.93a10 10 0 0 1 0 14.14\"></path></svg></span>";
    const digitClearBtn = document.getElementById("digitClearBtn");
    digitClearBtn.setAttribute("aria-label", tr("buttonCancelDigitaEParla"));
    digitClearBtn.innerHTML = "<svg class=\"action-icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><polyline points=\"3 6 5 6 21 6\"></polyline><path d=\"M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6\"></path><path d=\"M10 11v6\"></path><path d=\"M14 11v6\"></path><path d=\"M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2\"></path></svg>";
    const digitExitBtn = document.getElementById("digitExitBtn");
    digitExitBtn.setAttribute("aria-label", tr("textBack"));
    digitExitBtn.innerHTML = "<svg class=\"nav-back-icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><line x1=\"19\" y1=\"12\" x2=\"5\" y2=\"12\"></line><polyline points=\"12 19 5 12 12 5\"></polyline></svg>";
    showScreen("screenDigit");
    if (usesDeviceKeyboard(prefs.lang)) {
      const ta = document.getElementById("digitInput");
      try { ta.focus(); } catch (_) {}
      checkDeviceKeyboardAppeared(ta);
    }
  }

  function refreshPassportButtons() {
    const p = prefs.passport;
    document.getElementById("passportSpeakBtn").textContent = tr("passportEditSpeakPhrase");
    document.getElementById("passNameBtn").textContent = `${tr("passportEditName")}
${p.name}`;
    document.getElementById("passLastNameBtn").textContent = `${tr("passportEditLastName")}
${p.lastName}`;
    document.getElementById("passDateBtn").textContent = `${tr("passportEditDate")}
${p.date}`;
    document.getElementById("passAllergiesBtn").textContent = `${tr("passportEditAllergies")}
${p.allergies || ""}`;
    document.getElementById("passportPhotoBtn").setAttribute("aria-label", tr("passportEditPhoto"));
    showMyPhoto();
    const passSaveExitBtn = document.getElementById("passSaveExitBtn");
    passSaveExitBtn.setAttribute("aria-label", tr("passportEditSaveAndExit"));
    passSaveExitBtn.innerHTML = "<svg class=\"action-icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z\"></path><polyline points=\"17 21 17 13 7 13 7 21\"></polyline><polyline points=\"7 3 7 8 15 8\"></polyline></svg>";
  }

  // Frase completa per "I miei dati": nome, data di nascita e allergie (le parti vuote si saltano).
  // Si usa la forma "Etichetta: valore", uguale per uomo e donna e corretta in tutte le lingue.
  function buildPassportSpeech(p) {
    const clean = (v) => String(v || "").trim().replace(/[.\s]+$/, "");
    const parts = [];
    const fullName = [clean(p.name), clean(p.lastName)].filter(Boolean).join(" ");
    if (fullName) parts.push(`${trSay("passportEditSpeakPhrase")} ${fullName}`);
    if (clean(p.date)) parts.push(`${trSay("passportEditDate")}: ${clean(p.date)}`);
    if (clean(p.allergies)) parts.push(`${trSay("passportEditAllergies")}: ${clean(p.allergies)}`);
    return parts.length ? `${parts.join(". ")}.` : "";
  }

  // Foto della persona in "I miei dati": sta sul tablet (IndexedDB) ed entra nella copia di sicurezza
  const MY_PHOTO_KEY = "mydata.photo";

  function showMyPhoto() {
    const img = document.getElementById("passportPhoto");
    const url = customImageUrls[MY_PHOTO_KEY];
    img.src = url || "images/digital.png";
    img.classList.toggle("has-photo", Boolean(url));
  }

  // Riduce la foto (le foto del telefono sono enormi) a un quadrato di 640 px, centrato sul viso/soggetto
  async function shrinkPhoto(file) {
    const SIZE = 640;
    let source;
    try {
      source = await createImageBitmap(file);
    } catch (_) {
      source = await new Promise((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = reject;
        im.src = URL.createObjectURL(file);
      });
    }
    const w = source.width, h = source.height;
    const side = Math.min(w, h);
    const canvas = document.createElement("canvas");
    canvas.width = SIZE;
    canvas.height = SIZE;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.drawImage(source, (w - side) / 2, (h - side) / 2, side, side, 0, 0, SIZE, SIZE);
    return new Promise((resolve) => canvas.toBlob((b) => resolve(b || file), "image/jpeg", 0.85));
  }

  document.getElementById("passportPhotoBtn").addEventListener("click", () => {
    document.getElementById("passportPhotoInput").click();
  });

  document.getElementById("passportPhotoInput").addEventListener("change", async (ev) => {
    const file = ev.target.files && ev.target.files[0];
    ev.target.value = "";
    if (!file) return;
    try {
      const blob = await shrinkPhoto(file);
      await saveImageToDb(MY_PHOTO_KEY, blob);
      if (customImageUrls[MY_PHOTO_KEY]) URL.revokeObjectURL(customImageUrls[MY_PHOTO_KEY]);
      customImageUrls[MY_PHOTO_KEY] = URL.createObjectURL(blob);
      showMyPhoto();
      personalDataChanged();
    } catch (_) {
      // foto non leggibile: resta l'immagine precedente
    }
  });

  function openPassport() {
    refreshPassportButtons();
    showScreen("screenPassport");
  }

  document.querySelectorAll(".passport-fields button").forEach((btn) => {
    btn.addEventListener("click", () => {
      const field = btn.dataset.field;
      const title = (btn.textContent || "").split("\n")[0];
      const val = window.prompt(title, prefs.passport[field] || "");
      if (val !== null) {
        prefs.passport[field] = val.trim();
        refreshPassportButtons();
      }
    });
  });

  document.getElementById("passportSpeakBtn").addEventListener("click", () => {
    speakWords(buildPassportSpeech(prefs.passport));
  });

  document.getElementById("passSaveExitBtn").addEventListener("click", () => {
    savePrefs();
    openCenter();
    if (prefs.passport.name || prefs.passport.lastName || prefs.passport.date || prefs.passport.allergies) personalDataChanged();
  });

  let wlKbShift = false;
  let wlToastTimer = null;

  function syncSingleButtonLayout() {
    const topBar = document.querySelector(".whatilike-top-bar");
    if (topBar) {
      const visibleTop = Array.from(topBar.children).filter((el) => !el.classList.contains("hidden"));
      topBar.classList.toggle("single-btn", visibleTop.length === 1);
    }

    const editorActions = document.querySelector(".wl-editor-main-actions");
    if (editorActions) {
      const visibleEd = Array.from(editorActions.children).filter((el) => !el.classList.contains("hidden"));
      editorActions.classList.toggle("single-btn", visibleEd.length === 1);
    }

    const confirmActions = document.querySelector(".wl-confirm-actions");
    if (confirmActions) {
      const visibleCf = Array.from(confirmActions.children).filter((el) => !el.classList.contains("hidden"));
      confirmActions.classList.toggle("single-btn", visibleCf.length === 1);
    }
  }

  function showWlToast(msg = tr("ui_phraseSaved")) {
    const toast = document.getElementById("wlToast");
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.remove("hidden");
    if (wlToastTimer) {
      clearTimeout(wlToastTimer);
    }
    wlToastTimer = setTimeout(() => {
      toast.classList.add("hidden");
    }, 2000);
  }



  function setWlEditorVisible(visible) {
    document.getElementById("whatILikeListView").classList.toggle("hidden", visible);
    document.getElementById("whatILikeEditor").classList.toggle("hidden", !visible);
    document.getElementById("wlConfirmDeleteBox").classList.add("hidden");
    if (!visible) {
      const toast = document.getElementById("wlToast");
      if (toast) toast.classList.add("hidden");
    }
    syncSingleButtonLayout();
  }

  function openWhatILike(mode) {
    whatILikeMode = mode;
    selectedWhatILikeIndex = -1;
    whatILikeEditMode = null;
    setWlEditorVisible(false);

    const box = document.getElementById("whatILikeBox");
    box.classList.toggle("dont-like", mode === "dontLike");
    document.getElementById("whatILikeTitle").textContent =
      mode === "like" ? tr("textViewThatILike") : tr("textViewThatIDontLike");
    const addBtn = document.getElementById("wlAddBtn");
    addBtn.setAttribute("aria-label", tr("ui_create"));
    addBtn.innerHTML = '<svg class="wl-btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>';

    const editBtn = document.getElementById("wlEditBtn");
    editBtn.setAttribute("aria-label", tr("buttonEdit"));
    editBtn.innerHTML = '<svg class="wl-btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"></path><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"></path></svg>';
    const wlPlayBtn = document.getElementById("wlPlayBtn");
    wlPlayBtn.setAttribute("aria-label", tr("ui_speak"));
    wlPlayBtn.innerHTML = "<svg class=\"action-icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><polygon points=\"11 5 6 9 2 9 2 15 6 15 11 19 11 5\"></polygon><path d=\"M15.54 8.46a5 5 0 0 1 0 7.07\"></path><path d=\"M19.07 4.93a10 10 0 0 1 0 14.14\"></path></svg>";
    const wlListBackBtn = document.getElementById("wlListBackBtn");
    wlListBackBtn.setAttribute("aria-label", tr("textBack"));
    wlListBackBtn.innerHTML = "<svg class=\"nav-back-icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><line x1=\"19\" y1=\"12\" x2=\"5\" y2=\"12\"></line><polyline points=\"12 19 5 12 12 5\"></polyline></svg>";
    const wlSaveBtn = document.getElementById("whatILikeConfirmSaveBtn");
    wlSaveBtn.setAttribute("aria-label", tr("buttonSave"));
    wlSaveBtn.innerHTML = "<svg class=\"action-icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z\"></path><polyline points=\"17 21 17 13 7 13 7 21\"></polyline><polyline points=\"7 3 7 8 15 8\"></polyline></svg>";
    const wlDeleteBtn = document.getElementById("wlDeleteBtn");
    wlDeleteBtn.setAttribute("aria-label", tr("buttonDelete"));
    wlDeleteBtn.innerHTML = "<svg class=\"action-icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><polyline points=\"3 6 5 6 21 6\"></polyline><path d=\"M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6\"></path><path d=\"M10 11v6\"></path><path d=\"M14 11v6\"></path><path d=\"M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2\"></path></svg>";
    const whatILikeCancelBtn = document.getElementById("whatILikeCancelBtn");
    whatILikeCancelBtn.setAttribute("aria-label", "Indietro");
    whatILikeCancelBtn.innerHTML = "<svg class=\"nav-back-icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><line x1=\"19\" y1=\"12\" x2=\"5\" y2=\"12\"></line><polyline points=\"12 19 5 12 12 5\"></polyline></svg>";
    document.getElementById("wlConfirmYesBtn").textContent = "Sì";
    document.getElementById("wlConfirmNoBtn").textContent = "No";

    syncSingleButtonLayout();
    renderWhatILikeList();
    showScreen("screenWhatILike");
  }

  let wlDragActive = false;
  let wlDragMoved = false;
  let wlLastY = 0;
  let wlStartX = 0;
  let wlStartY = 0;
  let wlJustDraggedAt = 0;

  (function bindWhatILikeTouchScroll() {
    const listEl = document.getElementById("whatILikeList");
    if (!listEl || listEl.dataset.touchScrollBound === "1") return;
    listEl.dataset.touchScrollBound = "1";
    let activePointerId = null;

    const finishDrag = () => {
      if (wlDragMoved) {
        wlJustDraggedAt = Date.now();
      }
      wlDragActive = false;
      activePointerId = null;
    };

    listEl.addEventListener("pointerdown", (e) => {
      if (!e.isTrusted) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      wlDragActive = true;
      wlDragMoved = false;
      activePointerId = e.pointerId;
      wlLastY = e.clientY;
      wlStartX = e.clientX;
      wlStartY = e.clientY;
    }, { passive: true });

    window.addEventListener("pointermove", (e) => {
      if (!wlDragActive || !e.isTrusted) return;
      if (activePointerId !== null && e.pointerId !== activePointerId) return;
      if (e.pointerType === "mouse" && (e.buttons & 1) === 0) {
        finishDrag();
        return;
      }
      const dx = e.clientX - wlStartX;
      const dy = e.clientY - wlStartY;
      if (Math.abs(dy) > 6 || Math.hypot(dx, dy) > 8) {
        wlDragMoved = true;
      }
      const deltaY = wlLastY - e.clientY;
      if (Math.abs(deltaY) > 0 && listEl.scrollHeight > listEl.clientHeight) {
        listEl.scrollTop += deltaY;
        wlLastY = e.clientY;
        wlJustDraggedAt = Date.now();
      }
    }, { passive: true });

    window.addEventListener("pointerup", (e) => {
      if (activePointerId !== null && e.pointerId !== activePointerId) return;
      finishDrag();
    }, { passive: true });
    window.addEventListener("pointercancel", (e) => {
      if (activePointerId !== null && e.pointerId !== activePointerId) return;
      finishDrag();
    }, { passive: true });
    window.addEventListener("mouseup", finishDrag, { passive: true });
    window.addEventListener("touchend", finishDrag, { passive: true });
    window.addEventListener("touchcancel", finishDrag, { passive: true });
    window.addEventListener("blur", finishDrag, { passive: true });
  })();

  function renderWhatILikeList() {
    const listEl = document.getElementById("whatILikeList");
    listEl.innerHTML = "";
    const arr = prefs[whatILikeMode];
    if (!Array.isArray(arr) || arr.length === 0) {
      const empty = document.createElement("div");
      empty.className = "whatilike-item";
      empty.textContent = tr("ui_noPhrases");
      listEl.appendChild(empty);
        return;
    }
    arr.forEach((itemText, idx) => {
      const row = document.createElement("div");
      row.className = "whatilike-item" + (idx === selectedWhatILikeIndex ? " selected" : "");
      row.textContent = itemText;
      let rowDown = false;
      let rowMoved = false;
      let rowStartX = 0;
      let rowStartY = 0;
      row.addEventListener("pointerdown", (e) => {
        if (!e.isTrusted) return;
        rowDown = true;
        rowMoved = false;
        rowStartX = e.clientX;
        rowStartY = e.clientY;
      });
      row.addEventListener("pointermove", (e) => {
        if (!rowDown) return;
        if (Math.hypot(e.clientX - rowStartX, e.clientY - rowStartY) > 6) {
          rowMoved = true;
        }
      });
      row.addEventListener("pointerup", (e) => {
        if (!rowDown || !e.isTrusted) return;
        rowDown = false;
        if (rowMoved || wlDragMoved || (Date.now() - wlJustDraggedAt < 180)) return;
        const rect = row.getBoundingClientRect();
        const inside = e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom;
        if (!inside) return;
        selectedWhatILikeIndex = idx;
        renderWhatILikeList();
      });
      row.addEventListener("pointercancel", () => {
        rowDown = false;
        rowMoved = true;
      });
      listEl.appendChild(row);
    });
  }

  document.getElementById("wlAddBtn").addEventListener("click", () => {
    whatILikeEditMode = "ADD";
    wlKbShift = false;
    updateWlKeyboardCase();
    const input = document.getElementById("whatILikeInput");
    input.value = "";
    document.getElementById("wlDeleteBtn").classList.add("hidden");
    setWlEditorVisible(true);
    input.focus();
  });

  document.getElementById("wlEditBtn").addEventListener("click", () => {
    const arr = prefs[whatILikeMode] || [];
    if (!arr.length) return;
    const idx = selectedWhatILikeIndex >= 0 ? selectedWhatILikeIndex : 0;
    selectedWhatILikeIndex = idx;
    renderWhatILikeList();
    whatILikeEditMode = "EDIT";
    wlKbShift = false;
    updateWlKeyboardCase();
    const input = document.getElementById("whatILikeInput");
    input.value = arr[idx] || "";
    document.getElementById("wlDeleteBtn").classList.remove("hidden");
    setWlEditorVisible(true);
    input.focus();
  });



  document.getElementById("whatILikeConfirmSaveBtn").addEventListener("click", () => {
    const cleaned = document.getElementById("whatILikeInput").value.replace(/\n/g, "").trim();
    if (!cleaned) return;
    if (whatILikeEditMode === "ADD") {
      prefs[whatILikeMode].push(cleaned);
      selectedWhatILikeIndex = prefs[whatILikeMode].length - 1;
      whatILikeEditMode = "EDIT";
      document.getElementById("wlDeleteBtn").classList.remove("hidden");
      syncSingleButtonLayout();
    } else if (whatILikeEditMode === "EDIT" && selectedWhatILikeIndex >= 0) {
      prefs[whatILikeMode][selectedWhatILikeIndex] = cleaned;
    }
    savePrefs();
    renderWhatILikeList();
    showWlToast(tr("ui_phraseSaved"));
    personalDataChanged();
  });

  document.getElementById("wlDeleteBtn").addEventListener("click", () => {
    if (whatILikeEditMode !== "EDIT" || selectedWhatILikeIndex < 0) return;
    const phrase = prefs[whatILikeMode][selectedWhatILikeIndex] || "";
    document.getElementById("wlConfirmDeleteText").textContent =
      phrase ? tr("ui_deletePhraseNamed").replace("{phrase}", phrase) : tr("ui_deletePhrase");
    document.getElementById("wlConfirmDeleteBox").classList.remove("hidden");
    syncSingleButtonLayout();
  });

  document.getElementById("wlConfirmYesBtn").addEventListener("click", () => {
    if (whatILikeEditMode === "EDIT" && selectedWhatILikeIndex >= 0) {
      prefs[whatILikeMode].splice(selectedWhatILikeIndex, 1);
      selectedWhatILikeIndex = -1;
      savePrefs();
    }
    whatILikeEditMode = null;
    setWlEditorVisible(false);
    renderWhatILikeList();
  });

  document.getElementById("wlConfirmNoBtn").addEventListener("click", () => {
    document.getElementById("wlConfirmDeleteBox").classList.add("hidden");
    syncSingleButtonLayout();
  });

  document.getElementById("whatILikeCancelBtn").addEventListener("click", () => {
    whatILikeEditMode = null;
    setWlEditorVisible(false);
    renderWhatILikeList();
  });

  document.getElementById("wlPlayBtn").addEventListener("click", () => {
    if (selectedWhatILikeIndex < 0) return;
    speakWords(prefs[whatILikeMode][selectedWhatILikeIndex]);
  });

  document.getElementById("wlListBackBtn").addEventListener("click", () => {
    whatILikeEditMode = null;
    setWlEditorVisible(false);
    openCenter();
  });

  function openInfo() {
    document.getElementById("infoText").textContent = tr("teamANDtrademark");
    const infoBackBtn = document.getElementById("infoBackBtn");
    infoBackBtn.setAttribute("aria-label", tr("textBack"));
    infoBackBtn.innerHTML = "<svg class=\"nav-back-icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><line x1=\"19\" y1=\"12\" x2=\"5\" y2=\"12\"></line><polyline points=\"12 19 5 12 12 5\"></polyline></svg>";
    showScreen("screenInfo");
  }

  const DONATION_URL = "https://paypal.me/VirginiaApp";
  // Le donazioni compaiono solo sul sito ufficiale: chi copia la app sul proprio sito non le vede.
  // (localhost serve solo per le prove sul proprio computer)
  const OFFICIAL_HOSTS = ["cisano.github.io", "localhost", "127.0.0.1"];
  function donationsAllowed() {
    let host = "";
    try { host = window.location.hostname; } catch (_) {}
    return OFFICIAL_HOSTS.includes(host) && /^https?:\/\//i.test(DONATION_URL);
  }

  function ensureDonateFirst() {
    const panel = document.querySelector("#screenSetting .panel");
    const donateEl = document.getElementById("donateSection");
    // Finché non c'è un link per le donazioni il riquadro non si mostra (niente testo provvisorio agli utenti)
    if (donateEl) donateEl.classList.toggle("hidden", !donationsAllowed());
    if (panel && donateEl && panel.firstElementChild !== donateEl) {
      panel.prepend(donateEl);
    }
  }

  function openSetting() {
    ensureDonateFirst();
    refreshGenderUi();
    applyStaticTexts();
    const settingBackBtn = document.getElementById("settingBackBtn");
    settingBackBtn.setAttribute("aria-label", tr("textBack"));
    settingBackBtn.innerHTML = "<svg class=\"nav-back-icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><line x1=\"19\" y1=\"12\" x2=\"5\" y2=\"12\"></line><polyline points=\"12 19 5 12 12 5\"></polyline></svg>";
    applyButtonTheme();
    showScreen("screenSetting");
  }

  document.getElementById("chooseFemaleBtn").addEventListener("click", () => {
    setGender("female", true);
  });

  document.getElementById("chooseMaleBtn").addEventListener("click", () => {
    setGender("male", true);
  });

  document.getElementById("settingReopenGenderBtn").addEventListener("click", () => {
    openGenderScreen();
  });

  document.querySelectorAll("#buttonColorSwatches .color-swatch-card").forEach((btn) => {
    btn.addEventListener("click", () => {
      setButtonTheme(btn.getAttribute("data-color-theme"));
    });
  });

  document.getElementById("donateBtn").addEventListener("click", () => {
    if (donationsAllowed()) {
      window.open(DONATION_URL, "_blank", "noopener,noreferrer");
      return;
    }
    const details = document.getElementById("donateDetails");
    if (details) {
      details.classList.toggle("hidden");
    }
  });

  document.getElementById("settingBackBtn").addEventListener("click", () => {
    showScreen("screenMain");
    renderMainGrid();
  });

  document.getElementById("infoBackBtn").addEventListener("click", () => {
    showScreen("screenMain");
    renderMainGrid();
  });

  document.getElementById("digitSpeakBtn").addEventListener("click", () => {
    const val = document.getElementById("digitInput").value.trim();
    if (val) speakWords(val);
  });

  document.getElementById("digitClearBtn").addEventListener("click", () => {
    document.getElementById("digitInput").value = "";
  });

  document.getElementById("digitExitBtn").addEventListener("click", openCenter);

  const KEYBOARD_LAYOUTS = {
    it: {
      rows: [
        ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
        ["a", "s", "d", "f", "g", "h", "j", "k", "l"],
        ["z", "x", "c", "v", "b", "n", "m"]
      ],
      accents: ["è", "é", "à", "ò", "ù"]
    },
    en: {
      rows: [
        ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
        ["a", "s", "d", "f", "g", "h", "j", "k", "l"],
        ["z", "x", "c", "v", "b", "n", "m"]
      ],
      accents: ["'", "-"]
    },
    "en-US": {
      rows: [
        ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
        ["a", "s", "d", "f", "g", "h", "j", "k", "l"],
        ["z", "x", "c", "v", "b", "n", "m"]
      ],
      accents: ["'", "-"]
    },
    "en-AU": {
      rows: [
        ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
        ["a", "s", "d", "f", "g", "h", "j", "k", "l"],
        ["z", "x", "c", "v", "b", "n", "m"]
      ],
      accents: ["'", "-"]
    },
    es: {
      rows: [
        ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
        ["a", "s", "d", "f", "g", "h", "j", "k", "l", "ñ"],
        ["z", "x", "c", "v", "b", "n", "m"]
      ],
      accents: ["á", "é", "í", "ó", "ú", "¿", "¡"]
    },
    "es-PE": {
      rows: [
        ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
        ["a", "s", "d", "f", "g", "h", "j", "k", "l", "ñ"],
        ["z", "x", "c", "v", "b", "n", "m"]
      ],
      accents: ["á", "é", "í", "ó", "ú", "¿", "¡"]
    },
    fr: {
      rows: [
        ["a", "z", "e", "r", "t", "y", "u", "i", "o", "p"],
        ["q", "s", "d", "f", "g", "h", "j", "k", "l", "m"],
        ["w", "x", "c", "v", "b", "n"]
      ],
      accents: ["é", "è", "ê", "à", "ç", "ù"]
    },
    de: {
      rows: [
        ["q", "w", "e", "r", "t", "z", "u", "i", "o", "p", "ü"],
        ["a", "s", "d", "f", "g", "h", "j", "k", "l", "ö", "ä"],
        ["y", "x", "c", "v", "b", "n", "m", "ß"]
      ],
      accents: ["ä", "ö", "ü", "ß"]
    },
    pt: {
      rows: [
        ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
        ["a", "s", "d", "f", "g", "h", "j", "k", "l", "ç"],
        ["z", "x", "c", "v", "b", "n", "m"]
      ],
      accents: ["á", "â", "ã", "é", "ê", "í", "ó", "ô", "õ", "ú"]
    },
    "pt-BR": {
      rows: [
        ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
        ["a", "s", "d", "f", "g", "h", "j", "k", "l", "ç"],
        ["z", "x", "c", "v", "b", "n", "m"]
      ],
      accents: ["á", "â", "ã", "é", "ê", "í", "ó", "ô", "õ", "ú"]
    },
    ro: {
      rows: [
        ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
        ["a", "s", "d", "f", "g", "h", "j", "k", "l"],
        ["z", "x", "c", "v", "b", "n", "m"]
      ],
      accents: ["ă", "â", "î", "ș", "ț"]
    },
    hu: {
      rows: [
        ["q", "w", "e", "r", "t", "z", "u", "i", "o", "p"],
        ["a", "s", "d", "f", "g", "h", "j", "k", "l"],
        ["y", "x", "c", "v", "b", "n", "m"]
      ],
      accents: ["á", "é", "í", "ó", "ö", "ő", "ú", "ü", "ű"]
    },
    pl: {
      rows: [
        ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
        ["a", "s", "d", "f", "g", "h", "j", "k", "l"],
        ["z", "x", "c", "v", "b", "n", "m"]
      ],
      accents: ["ą", "ć", "ę", "ł", "ń", "ó", "ś", "ź", "ż"]
    },
    nb: {
      rows: [
        ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p", "å"],
        ["a", "s", "d", "f", "g", "h", "j", "k", "l", "ø", "æ"],
        ["z", "x", "c", "v", "b", "n", "m"]
      ],
      accents: ["æ", "ø", "å"]
    },
    ru: {
      rows: [
        ["й", "ц", "у", "к", "е", "н", "г", "ш", "щ", "з", "х", "ъ"],
        ["ф", "ы", "в", "а", "п", "р", "о", "л", "д", "ж", "э"],
        ["я", "ч", "с", "м", "и", "т", "ь", "б", "ю"]
      ],
      accents: ["ё"]
    },
    ar: {
      dir: "rtl",
      rows: [
        ["ض", "ص", "ث", "ق", "ف", "غ", "ع", "ه", "خ", "ح", "ج", "د"],
        ["ش", "س", "ي", "ب", "ل", "ا", "ت", "ن", "م", "ك", "ط"],
        ["ئ", "ء", "ؤ", "ر", "لا", "ى", "ة", "و", "ز", "ظ"]
      ],
      accents: ["أ", "إ", "آ", "ى", "ة", "؟"]
    },
    uk: {
      rows: [
        ["й", "ц", "у", "к", "е", "н", "г", "ш", "щ", "з", "х", "ї"],
        ["ф", "і", "в", "а", "п", "р", "о", "л", "д", "ж", "є"],
        ["я", "ч", "с", "м", "и", "т", "ь", "б", "ю"]
      ],
      accents: ["ґ", "'"]
    },
    mk: {
      rows: [
        ["љ", "њ", "е", "р", "т", "ѕ", "у", "и", "о", "п", "ш", "ѓ"],
        ["а", "с", "д", "ф", "г", "х", "ј", "к", "л", "ч", "ќ", "ж"],
        ["з", "џ", "ц", "в", "б", "н", "м"]
      ],
      accents: ["ѐ", "ѝ"]
    },
    tr: {
      rows: [
        ["q", "w", "e", "r", "t", "y", "u", "ı", "o", "p", "ğ", "ü"],
        ["a", "s", "d", "f", "g", "h", "j", "k", "l", "ş", "i"],
        ["z", "x", "c", "v", "b", "n", "m", "ö", "ç"]
      ],
      accents: ["â", "î", "û"]
    },
    id: {
      rows: [
        ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
        ["a", "s", "d", "f", "g", "h", "j", "k", "l"],
        ["z", "x", "c", "v", "b", "n", "m"]
      ],
      accents: ["-", "'"]
    },
    fa: {
      dir: "rtl",
      rows: [
        ["ض", "ص", "ث", "ق", "ف", "غ", "ع", "ه", "خ", "ح", "ج", "چ"],
        ["ش", "س", "ی", "ب", "ل", "ا", "ت", "ن", "م", "ک", "گ"],
        ["ظ", "ط", "ز", "ر", "ذ", "د", "پ", "و", "ژ"]
      ],
      accents: ["آ", "ء", "ئ", "ۀ", "؟"]
    },
    ur: {
      dir: "rtl",
      rows: [
        ["ق", "و", "ع", "ر", "ت", "ٹ", "ے", "ء", "ی", "ہ", "پ"],
        ["ا", "س", "د", "ڈ", "ف", "گ", "ح", "ج", "ک", "ل", "ں"],
        ["ز", "ش", "چ", "ط", "ب", "ن", "م", "ڑ", "خ", "غ"]
      ],
      accents: ["ث", "ص", "ض", "ذ", "ظ", "ژ", "آ", "ھ", "ؤ", "؟"]
    },
    iw: {
      dir: "rtl",
      rows: [
        ["ק", "ר", "א", "ט", "ו", "ן", "ם", "פ"],
        ["ש", "ד", "ג", "כ", "ע", "י", "ח", "ל", "ך"],
        ["ז", "ס", "ב", "ה", "נ", "מ", "צ", "ת", "ץ"]
      ],
      accents: ["׳", "״", "־"]
    }
  };

  // C'è una tastiera dell'app per questa lingua? (altrimenti si usa quella del dispositivo)
  function hasAppKeyboard(langCode) {
    const base = (langCode || "it").split("-")[0];
    const meta = getLangMeta(langCode);
    return Boolean(KEYBOARD_LAYOUTS[langCode] || KEYBOARD_LAYOUTS[base] || (meta && meta.rtl));
  }

  // Il dispositivo ha una tastiera sullo schermo (telefono, tablet)? Sul computer si scrive con quella fisica.
  // Conta il puntatore principale: un portatile con schermo touch usa il mouse/touchpad, quindi è un computer.
  function hasTouchKeyboard() {
    if (prefs.noScreenKeyboard) return false; // già provato: su questo dispositivo la tastiera sullo schermo non compare
    try {
      return window.matchMedia("(pointer: coarse)").matches && window.matchMedia("(hover: none)").matches;
    } catch (_) {
      return false;
    }
  }

  // Dopo aver chiesto la tastiera del dispositivo: se entro poco lo schermo non si è ristretto
  // (cioè nessuna tastiera è comparsa: simulatore, tastiera fisica collegata…), si torna alla tastiera grande.
  function checkDeviceKeyboardAppeared(input) {
    if (!input || !hasAppKeyboard(prefs.lang)) return;
    const vv = window.visualViewport;
    const startH = vv ? vv.height : window.innerHeight;
    let shrank = false;
    const onResize = () => {
      const h = vv ? vv.height : window.innerHeight;
      if (startH - h > 80) shrank = true;
    };
    (vv || window).addEventListener("resize", onResize);
    setTimeout(() => {
      (vv || window).removeEventListener("resize", onResize);
      if (!shrank && usesDeviceKeyboard(prefs.lang)) {
        // nessuna tastiera è comparsa: da ora in poi su questo dispositivo il tasto non si mostra più
        prefs.noScreenKeyboard = true;
        prefs.deviceKeyboard[prefs.lang] = false;
        savePrefs();
        refreshAllKeyboardsForLang();
      }
    }, 1500);
  }

  function usesDeviceKeyboard(langCode) {
    if (!hasAppKeyboard(langCode)) return true;
    return hasTouchKeyboard() && prefs.deviceKeyboard[langCode] === true;
  }

  function getKeyboardLayoutForLang(langCode) {
    if (KEYBOARD_LAYOUTS[langCode]) return KEYBOARD_LAYOUTS[langCode];
    const base = (langCode || "it").split("-")[0];
    if (KEYBOARD_LAYOUTS[base]) return KEYBOARD_LAYOUTS[base];
    const meta = getLangMeta(langCode);
    if (meta && meta.rtl) {
      return { ...KEYBOARD_LAYOUTS.ar, dir: "rtl" };
    }
    return KEYBOARD_LAYOUTS.it;
  }

  let kbShift = false;

  function formatKeyChar(ch, isShift) {
    if (!ch) return "";
    return isShift ? ch.toLocaleUpperCase() : ch.toLocaleLowerCase();
  }

  function updateKeyboardCase() {
    document.querySelectorAll("#onscreenKeyboard .kb-key[data-key]").forEach((btn) => {
      const ch = btn.dataset.key || "";
      btn.textContent = formatKeyChar(ch, kbShift);
    });
    const shiftBtn = document.getElementById("kbShiftBtn");
    if (shiftBtn) shiftBtn.classList.toggle("shift-active", kbShift);
  }

  function updateWlKeyboardCase() {
    document.querySelectorAll("#wlKeyboard .kb-key[data-key]").forEach((btn) => {
      const ch = btn.dataset.key || "";
      btn.textContent = formatKeyChar(ch, wlKbShift);
    });
    const shiftBtn = document.getElementById("wlKbShiftBtn");
    if (shiftBtn) shiftBtn.classList.toggle("shift-active", wlKbShift);
  }

  function insertAtTextarea(ta, textToInsert) {
    if (!ta) return;
    const start = typeof ta.selectionStart === "number" ? ta.selectionStart : ta.value.length;
    const end = typeof ta.selectionEnd === "number" ? ta.selectionEnd : ta.value.length;
    const before = ta.value.slice(0, start);
    const after = ta.value.slice(end);
    ta.value = before + textToInsert + after;
    const nextPos = start + textToInsert.length;
    try {
      ta.setSelectionRange(nextPos, nextPos);
    } catch (_) {}
  }

  function backspaceTextarea(ta) {
    if (!ta) return;
    const start = typeof ta.selectionStart === "number" ? ta.selectionStart : ta.value.length;
    const end = typeof ta.selectionEnd === "number" ? ta.selectionEnd : ta.value.length;
    if (start !== end) {
      ta.value = ta.value.slice(0, start) + ta.value.slice(end);
      try { ta.setSelectionRange(start, start); } catch (_) {}
      return;
    }
    if (start > 0) {
      ta.value = ta.value.slice(0, start - 1) + ta.value.slice(end);
      try { ta.setSelectionRange(start - 1, start - 1); } catch (_) {}
    }
  }

  function handleKeyboardKeyPress(btn, targetInputId, getShift, setShift, updateCaseFn) {
    const ta = document.getElementById(targetInputId);
    const action = btn.dataset.action;
    if (action === "shift") {
      setShift(!getShift());
      updateCaseFn();
      return;
    }
    if (action === "backspace") {
      backspaceTextarea(ta);
      return;
    }
    if (action === "space") {
      insertAtTextarea(ta, " ");
      return;
    }
    if (action === "comma") {
      insertAtTextarea(ta, ", ");
      return;
    }
    if (action === "period") {
      insertAtTextarea(ta, ". ");
      setShift(true);
      updateCaseFn();
      return;
    }
    const ch = btn.dataset.key || "";
    if (ch) {
      insertAtTextarea(ta, formatKeyChar(ch, getShift()));
      if (getShift()) {
        setShift(false);
        updateCaseFn();
      }
    }
  }

  function renderKeyboardInto(containerId, targetInputId, getShift, setShift, updateCaseFn, shiftBtnId) {
    const container = document.getElementById(containerId);
    if (!container) return;
    const input = document.getElementById(targetInputId);
    const meta0 = getLangMeta(prefs.lang);
    if (input) {
      input.lang = (meta0 && meta0.locale) || prefs.lang;
      input.dir = meta0 && meta0.rtl ? "rtl" : "ltr";
    }
    const switchBtn = (toDevice) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "kb-switch";
      b.textContent = "⌨ " + tr(toDevice ? "ui_kbDevice" : "ui_kbApp");
      b.addEventListener("pointerdown", (e) => e.preventDefault());
      b.addEventListener("click", (e) => {
        e.preventDefault();
        prefs.deviceKeyboard[prefs.lang] = toDevice;
        savePrefs();
        refreshAllKeyboardsForLang();
        if (toDevice && input) {
          input.focus();
          checkDeviceKeyboardAppeared(input);
        }
      });
      return b;
    };
    if (usesDeviceKeyboard(prefs.lang)) {
      // tastiera del dispositivo: il campo la apre da solo; qui resta solo il tasto per tornare alla tastiera grande
      container.innerHTML = "";
      container.dir = input ? input.dir : "ltr";
      container.classList.add("kb-device-mode");
      container.classList.remove("hidden");
      if (input) input.removeAttribute("inputmode");
      // un'indicazione, così lo spazio della tastiera non resta vuoto
      const hint = document.createElement("div");
      hint.className = "kb-hint";
      hint.textContent = "⌨ " + tr(hasTouchKeyboard() ? "ui_kbTapToType" : "ui_kbPhysical");
      hint.addEventListener("click", () => { if (input) input.focus(); });
      container.appendChild(hint);
      if (hasAppKeyboard(prefs.lang)) container.appendChild(switchBtn(false));
      return;
    }
    container.classList.remove("kb-device-mode", "hidden");
    // tastiera dell'app: il campo non deve far comparire anche quella del dispositivo
    if (input) input.setAttribute("inputmode", "none");
    const layout = getKeyboardLayoutForLang(prefs.lang);
    const meta = getLangMeta(prefs.lang);
    const isRtl = Boolean(layout.dir === "rtl" || (meta && meta.rtl));
    container.dir = isRtl ? "rtl" : "ltr";
    container.innerHTML = "";

    (layout.rows || []).forEach((rowKeys, rowIdx) => {
      const rowEl = document.createElement("div");
      rowEl.className = "kb-row";

      if (rowIdx === 2) {
        const shiftBtn = document.createElement("button");
        shiftBtn.type = "button";
        shiftBtn.className = "kb-key kb-fn" + (getShift() ? " shift-active" : "");
        shiftBtn.id = shiftBtnId;
        shiftBtn.dataset.action = "shift";
        shiftBtn.textContent = "⇧";
        rowEl.appendChild(shiftBtn);
      }

      rowKeys.forEach((ch) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "kb-key";
        btn.dataset.key = ch;
        btn.textContent = formatKeyChar(ch, getShift());
        rowEl.appendChild(btn);
      });

      if (rowIdx === 2) {
        const bkBtn = document.createElement("button");
        bkBtn.type = "button";
        bkBtn.className = "kb-key kb-fn";
        bkBtn.dataset.action = "backspace";
        bkBtn.textContent = "⌫";
        rowEl.appendChild(bkBtn);
      }

      container.appendChild(rowEl);
    });

    const bottomRow = document.createElement("div");
    bottomRow.className = "kb-row kb-row-bottom";

    (layout.accents || []).forEach((acc) => {
      const accBtn = document.createElement("button");
      accBtn.type = "button";
      accBtn.className = "kb-key kb-acc";
      accBtn.dataset.key = acc;
      accBtn.textContent = formatKeyChar(acc, getShift());
      bottomRow.appendChild(accBtn);
    });

    const spaceBtn = document.createElement("button");
    spaceBtn.type = "button";
    spaceBtn.className = "kb-key kb-space";
    spaceBtn.dataset.action = "space";
    spaceBtn.textContent = "␣";
    spaceBtn.setAttribute("aria-label", tr("ui_kbSpace"));
    bottomRow.appendChild(spaceBtn);

    const commaBtn = document.createElement("button");
    commaBtn.type = "button";
    commaBtn.className = "kb-key kb-fn";
    commaBtn.dataset.action = "comma";
    commaBtn.textContent = isRtl ? "،" : ",";
    bottomRow.appendChild(commaBtn);

    const periodBtn = document.createElement("button");
    periodBtn.type = "button";
    periodBtn.className = "kb-key kb-fn";
    periodBtn.dataset.action = "period";
    periodBtn.textContent = ".";
    bottomRow.appendChild(periodBtn);

    container.appendChild(bottomRow);
    if (hasTouchKeyboard()) {
      // il tasto c'è solo dove esiste una tastiera sullo schermo del dispositivo (non sul computer)
      const switchRow = document.createElement("div");
      switchRow.className = "kb-row kb-row-switch";
      switchRow.appendChild(switchBtn(true));
      container.appendChild(switchRow);
    }

    container.querySelectorAll(".kb-key").forEach((btn) => {
      btn.addEventListener("pointerdown", (e) => {
        e.preventDefault();
      });
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        handleKeyboardKeyPress(btn, targetInputId, getShift, setShift, updateCaseFn);
      });
    });
  }

  function refreshAllKeyboardsForLang() {
    kbShift = false;
    wlKbShift = false;
    renderKeyboardInto(
      "onscreenKeyboard",
      "digitInput",
      () => kbShift,
      (v) => { kbShift = v; },
      updateKeyboardCase,
      "kbShiftBtn"
    );
    renderKeyboardInto(
      "wlKeyboard",
      "whatILikeInput",
      () => wlKbShift,
      (v) => { wlKbShift = v; },
      updateWlKeyboardCase,
      "wlKbShiftBtn"
    );
  }


  document.getElementById("dialogSpeakBtn").addEventListener("click", () => {
    document.getElementById("speakDialog").classList.add("hidden");
    if (typeof pendingDialogFn === "function") {
      const fn = pendingDialogFn;
      pendingDialogFn = null;
      fn();
    }
  });

  document.getElementById("dialogCancelBtn").addEventListener("click", () => {
    pendingDialogFn = null;
    document.getElementById("speakDialog").classList.add("hidden");
  });

  // Protezioni globali contro tocchi accidentali e trascinamenti (registrate una sola volta all'avvio)
  document.addEventListener("selectstart", (e) => {
    if (e.target && e.target.closest && e.target.closest("#whatILikeList, .whatilike-item")) {
      e.preventDefault();
    }
  }, { capture: true });
  // Un pulsante premuto viene annullato se, prima del rilascio, il dito/puntatore esce dalla sua area
  // (anche se poi vi rientra). Si controlla solo il pulsante su cui è iniziata la pressione e solo
  // mentre il puntatore è premuto: su touch l'evento "pointerleave" arriva sempre dopo il rilascio
  // e non deve annullare il tocco.
  const cancelledButtons = new WeakSet();
  const pressedButtons = new Map(); // pointerId -> button
  document.addEventListener("pointerdown", (e) => {
    if (!e.isTrusted) return;
    const btn = e.target && e.target.closest ? e.target.closest("button") : null;
    if (btn) {
      cancelledButtons.delete(btn);
      pressedButtons.set(e.pointerId, btn);
    }
  }, { capture: true });
  document.addEventListener("pointermove", (e) => {
    if (!e.isTrusted) return;
    const btn = pressedButtons.get(e.pointerId);
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const inside = e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom;
    if (!inside) cancelledButtons.add(btn);
  }, { capture: true });
  const releasePointer = (e) => {
    pressedButtons.delete(e.pointerId);
  };
  document.addEventListener("pointerup", releasePointer, { capture: true });
  document.addEventListener("pointercancel", (e) => {
    const btn = pressedButtons.get(e.pointerId);
    if (btn) cancelledButtons.add(btn);
    releasePointer(e);
  }, { capture: true });
  document.addEventListener("click", (e) => {
    const btn = e.target && e.target.closest ? e.target.closest("button") : null;
    if (btn && cancelledButtons.has(btn)) {
      cancelledButtons.delete(btn);
      e.preventDefault();
      e.stopPropagation();
    }
  }, { capture: true });
  document.querySelectorAll("img").forEach((img) => {
    img.draggable = false;
  });
  document.addEventListener("dragstart", (e) => {
    if (e.target && (e.target.tagName === "IMG" || (e.target.closest && e.target.closest("img, .tile")))) {
      e.preventDefault();
    }
  }, { capture: true });

  document.getElementById("langSelect").addEventListener("change", (e) => {
    prefs.lang = e.target.value;
    savePrefs();
    applyDirection();
    applyStaticTexts();
    refreshAllKeyboardsForLang();
    document.getElementById("headerTitle").textContent = tr("app_name");
    const headerBackBtn = document.getElementById("backBtn");
    if (headerBackBtn) {
      headerBackBtn.setAttribute("aria-label", tr("textBack"));
      headerBackBtn.innerHTML = "<svg class=\"nav-back-icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><line x1=\"19\" y1=\"12\" x2=\"5\" y2=\"12\"></line><polyline points=\"12 19 5 12 12 5\"></polyline></svg>";
    }
    if (currentScreen === "screenMain") renderMainGrid();
    else if (currentScreen === "screenSimple") openSimpleMode();
    else if (currentScreen === "screenCenter") openCenter();
    else if (currentScreen === "screenSetting") openSetting();
    else if (currentScreen === "screenInfo") openInfo();
    else if (currentScreen === "screenLangEditor") renderEditorForm();
  });

  document.getElementById("backBtn").addEventListener("click", () => {
    if (currentScreen === "screenLangEditor") {
      openSetting();
      return;
    }
    if (currentScreen === "screenGender") {
      return;
    }
    if (currentScreen === "screenMain") {
      goBackOneLevel();
      return;
    }
    if (currentScreen === "screenPassport" || currentScreen === "screenWhatILike" || currentScreen === "screenDigit") {
      openCenter();
      return;
    }
    goToMainGrid();
  });

  function ensureDraftEdit(code) {
    if (!customLangEdits[code]) {
      customLangEdits[code] = { meta: {}, strings: {}, imageVariants: {} };
    }
    customLangEdits[code].meta = customLangEdits[code].meta || {};
    customLangEdits[code].strings = customLangEdits[code].strings || {};
    customLangEdits[code].imageVariants = customLangEdits[code].imageVariants || {};
    return customLangEdits[code];
  }

  function populateEditorSelects() {
    const codes = getAllLanguageCodes();
    const edLangSel = document.getElementById("edLangSelect");
    const fbSel = document.getElementById("edMetaFallback");
    const newFbSel = document.getElementById("newLangFallback");
    const newBaseSel = document.getElementById("newLangBase");

    if (!codes.includes(editorLangCode)) editorLangCode = codes[0] || "it";

    edLangSel.innerHTML = "";
    newBaseSel.innerHTML = "";
    codes.forEach((c) => {
      const m = getLangMeta(c);
      const lbl = (m && m.label) || c;
      const o1 = document.createElement("option");
      o1.value = c;
      o1.textContent = lbl;
      edLangSel.appendChild(o1);

      const o2 = document.createElement("option");
      o2.value = c;
      o2.textContent = lbl;
      newBaseSel.appendChild(o2);
    });
    edLangSel.value = editorLangCode;
    newBaseSel.value = codes.includes("it") ? "it" : codes[0];

    [fbSel, newFbSel].forEach((sel) => {
      sel.innerHTML = "";
      const noneOpt = document.createElement("option");
      noneOpt.value = "";
      noneOpt.textContent = "(none -> it)";
      sel.appendChild(noneOpt);
      codes.forEach((c) => {
        const m = getLangMeta(c);
        const opt = document.createElement("option");
        opt.value = c;
        opt.textContent = (m && m.label) || c;
        sel.appendChild(opt);
      });
    });
  }

  function renderEditorForm() {
    populateEditorSelects();
    const meta = getLangMeta(editorLangCode) || { code: editorLangCode, label: editorLangCode, locale: "it-IT", rtl: false, fallback: "it" };
    document.getElementById("edMetaLabel").value = meta.label || "";
    document.getElementById("edMetaLocale").value = meta.locale || "";
    document.getElementById("edMetaFallback").value = meta.fallback || "";
    document.getElementById("edMetaRtl").value = String(Boolean(meta.rtl));

    renderFoodEditorList();
    renderStringsEditorList();
  }

  // Immagini selezionabili come variante: le icone delle voci variabili, le varianti già usate
  // dai pacchetti lingua e le immagini caricate dall'utente
  function getAvailableImageNames() {
    const names = new Set([...variantItems, ...Object.keys(customImageUrls)]);
    Object.values(VIRGINIA_DATA.imageVariantsByLang || {}).forEach((mp) => {
      Object.values(mp || {}).forEach((v) => v && names.add(v));
    });
    Object.values(customLangEdits || {}).forEach((ed) => {
      Object.values((ed && ed.imageVariants) || {}).forEach((v) => v && names.add(v));
    });
    return Array.from(names).sort();
  }

  function renderFoodEditorList() {
    const container = document.getElementById("edFoodList");
    container.innerHTML = "";
    const filter = (document.getElementById("edFoodFilter").value || "").trim().toLowerCase();
    const strings = getStringsForLang(editorLangCode);
    const variants = getImageVariantsForLang(editorLangCode);
    const allImgs = getAvailableImageNames();

    for (const base of variantItems) {
      const phrase = resolveField(strings[base], "label") || tr(base);
      const currentImg = variants[base] || base;

      if (filter && !base.toLowerCase().includes(filter) && !currentImg.toLowerCase().includes(filter) && !phrase.toLowerCase().includes(filter)) {
        continue;
      }

      const row = document.createElement("div");
      row.className = "food-row";

      const prev = document.createElement("img");
      prev.className = "food-preview";
      prev.alt = phrase;
      prev.src = resolveImageSrc(base);
      prev.onerror = () => {
        prev.onerror = null;
        prev.src = `images/${base}.png`;
      };

      const info = document.createElement("div");
      const infoName = document.createElement("strong");
      infoName.textContent = base;
      const infoPhrase = document.createElement("div");
      infoPhrase.textContent = phrase;
      info.appendChild(infoName);
      info.appendChild(infoPhrase);

      const sel = document.createElement("select");
      allImgs.forEach((imName) => {
        const opt = document.createElement("option");
        opt.value = imName;
        opt.textContent = imName;
        if (imName === currentImg) opt.selected = true;
        sel.appendChild(opt);
      });
      sel.addEventListener("change", () => {
        const draft = ensureDraftEdit(editorLangCode);
        if (sel.value === base) {
          delete draft.imageVariants[base];
        } else {
          draft.imageVariants[base] = sel.value;
        }
        prev.src = resolveImageSrc(base);
      });

      const resetBtn = document.createElement("button");
      resetBtn.type = "button";
      resetBtn.textContent = "Default";
      resetBtn.addEventListener("click", () => {
        const draft = ensureDraftEdit(editorLangCode);
        delete draft.imageVariants[base];
        sel.value = base;
        prev.src = `images/${base}.png`;
      });

      row.appendChild(prev);
      row.appendChild(info);
      row.appendChild(sel);
      row.appendChild(resetBtn);
      container.appendChild(row);
    }
  }

  // Editor dei testi. Ogni voce può essere: testo, coppia { m, f } (cambia col genere)
  // oppure { label, say } (scritta breve sulla tessera + frase pronunciata).
  function renderStringsEditorList() {
    const container = document.getElementById("edStringsList");
    container.innerHTML = "";
    const filter = (document.getElementById("edStringFilter").value || "").trim().toLowerCase();
    const scope = document.getElementById("edStringScope").value;
    const strings = getStringsForLang(editorLangCode);
    const flatText = (v) => {
      if (isLabelSay(v)) return `${flatText(v.label)} ${flatText(v.say)}`;
      if (isGenderPair(v)) return `${v.m || ""} ${v.f || ""}`;
      return String(v || "");
    };
    const hasPair = (v) => isGenderPair(v) || (isLabelSay(v) && (isGenderPair(v.label) || isGenderPair(v.say)));
    const structureKeys = new Set([
      ...VIRGINIA_DATA.itemsOf(),
      ...VIRGINIA_DATA.categories.map((c) => `cat.${c.id}`),
      ...VIRGINIA_DATA.categories.flatMap((c) => c.tables.map((t) => `table.${t.id}`))
    ]);

    const keys = Object.keys((VIRGINIA_DATA.stringsByLang && VIRGINIA_DATA.stringsByLang.it) || strings);
    const filteredKeys = keys.filter((k) => {
      if (k === "locale") return false;
      if (scope === "food" && !variantItems.has(k)) return false;
      if (scope === "ui" && structureKeys.has(k)) return false;
      if (scope === "gender" && !hasPair(strings[k])) return false;
      if (filter && !k.toLowerCase().includes(filter) && !flatText(strings[k]).toLowerCase().includes(filter)) {
        return false;
      }
      return true;
    });

    const saveValue = (k, value) => {
      const draft = ensureDraftEdit(editorLangCode);
      draft.strings[k] = value;
    };
    const smallButton = (text, onClick) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "editor-gender-toggle";
      btn.textContent = text;
      btn.addEventListener("click", onClick);
      return btn;
    };
    // Caselle per un testo semplice o per una coppia maschile/femminile
    const textInputs = (value, placeholder, onChange) => {
      const wrap = document.createElement("div");
      wrap.className = "editor-inputs";
      if (isGenderPair(value)) {
        const pair = { m: value.m || "", f: value.f || "" };
        [["m", "Male"], ["f", "Female"]].forEach(([side, name]) => {
          const inp = document.createElement("input");
          inp.type = "text";
          inp.value = pair[side];
          inp.placeholder = `${placeholder} (${name})`;
          inp.setAttribute("aria-label", `${placeholder} (${name})`);
          inp.addEventListener("change", () => {
            pair[side] = inp.value;
            onChange({ ...pair });
          });
          wrap.appendChild(inp);
        });
      } else {
        const inp = document.createElement("input");
        inp.type = "text";
        inp.value = typeof value === "string" ? value : "";
        inp.placeholder = placeholder;
        inp.setAttribute("aria-label", placeholder);
        inp.addEventListener("change", () => onChange(inp.value));
        wrap.appendChild(inp);
      }
      return wrap;
    };
    const toggleGender = (v) => (isGenderPair(v) ? (v.m || v.f || "") : { m: v || "", f: v || "" });

    filteredKeys.slice(0, 120).forEach((k) => {
      const row = document.createElement("div");
      row.className = "editor-row";
      const lbl = document.createElement("label");
      lbl.textContent = k;
      row.appendChild(lbl);

      // Le modifiche si leggono dalla bozza se presente, così il cambio di formato si vede subito
      const draftVal = customLangEdits[editorLangCode] && customLangEdits[editorLangCode].strings
        ? customLangEdits[editorLangCode].strings[k] : undefined;
      const value = draftVal !== undefined ? draftVal : strings[k];
      const fields = document.createElement("div");
      fields.className = "editor-fields";
      const actions = document.createElement("div");
      actions.className = "editor-actions";

      if (isLabelSay(value)) {
        const entry = { label: value.label !== undefined ? value.label : "", say: value.say !== undefined ? value.say : "" };
        fields.appendChild(textInputs(entry.label, "Label", (v) => { entry.label = v; saveValue(k, { ...entry }); }));
        fields.appendChild(textInputs(entry.say, "Spoken phrase", (v) => { entry.say = v; saveValue(k, { ...entry }); }));
        actions.appendChild(smallButton(isGenderPair(entry.say) ? "Same for both genders" : "Varies by gender", () => {
          saveValue(k, { ...entry, say: toggleGender(entry.say) });
          renderStringsEditorList();
        }));
        actions.appendChild(smallButton("Remove short label", () => {
          saveValue(k, entry.say);
          renderStringsEditorList();
        }));
      } else {
        fields.appendChild(textInputs(value, "Text", (v) => saveValue(k, v)));
        actions.appendChild(smallButton(isGenderPair(value) ? "Same for both genders" : "Varies by gender", () => {
          saveValue(k, toggleGender(value));
          renderStringsEditorList();
        }));
        if (structureKeys.has(k)) {
          actions.appendChild(smallButton("Add short label", () => {
            saveValue(k, { label: resolveGendered(value), say: value });
            renderStringsEditorList();
          }));
        }
      }
      row.appendChild(fields);
      row.appendChild(actions);
      container.appendChild(row);
    });
  }

  function openLangEditor() {
    editorLangCode = prefs.lang || "it";
    renderEditorForm();
    showScreen("screenLangEditor");
  }

  document.getElementById("openLangEditorBtn").addEventListener("click", openLangEditor);
  document.getElementById("edBackToSettingsBtn").addEventListener("click", openSetting);

  document.getElementById("edLangSelect").addEventListener("change", (e) => {
    editorLangCode = e.target.value;
    renderEditorForm();
  });

  document.getElementById("edNewLangBtn").addEventListener("click", () => {
    document.getElementById("edNewLangBox").classList.remove("hidden");
  });

  document.getElementById("createLangCancelBtn").addEventListener("click", () => {
    document.getElementById("edNewLangBox").classList.add("hidden");
  });

  document.getElementById("createLangConfirmBtn").addEventListener("click", () => {
    const code = document.getElementById("newLangCode").value.trim();
    if (!code) return;
    const label = document.getElementById("newLangLabel").value.trim() || code;
    const locale = document.getElementById("newLangLocale").value.trim() || code;
    const fallback = document.getElementById("newLangFallback").value || "it";
    const baseCode = document.getElementById("newLangBase").value || "it";
    const rtl = document.getElementById("newLangRtl").value === "true";

    const baseStrings = getStringsForLang(baseCode);
    const baseVariants = getImageVariantsForLang(baseCode);

    customLangEdits[code] = {
      meta: { code, label, locale, fallback, rtl },
      strings: { ...baseStrings, locale },
      imageVariants: { ...baseVariants }
    };
    saveCustomEdits();
    rebuildLanguageSelect();
    editorLangCode = code;
    document.getElementById("edNewLangBox").classList.add("hidden");
    renderEditorForm();
  });

  document.addEventListener("touchmove", (e) => {
    const active = document.getElementById(currentScreen);
    if (!active || !active.classList.contains("grid-locked")) return;
    if (e.touches && e.touches.length === 1) {
      e.preventDefault();
    }
  }, { passive: false });

  // Impostazioni → Voce: prova, tono a mano (per il sesso scelto), istruzioni per il telefono
  function autoPitchFor(gender) {
    return gender === "male" ? 0.82 : gender === "female" ? 1.15 : 1.0;
  }

  function refreshVoicePitchUi() {
    updateVoiceMissing();
    if (typeof refreshScanUi === "function") refreshScanUi();
    const range = document.getElementById("voicePitchRange");
    if (!range) return;
    const manual = prefs.gender ? prefs.voicePitch[prefs.gender] : null;
    range.value = String(typeof manual === "number" ? manual : autoPitchFor(prefs.gender));
    document.getElementById("voicePitchAutoBtn").disabled = typeof manual !== "number";
  }


  // Tocco "fantasma": il dito che apre una schermata non deve premere anche il pulsante
  // che si trova nello stesso punto della schermata nuova (es. Impostazioni → Scegli genere).
  // Si blocca solo il clic di un tocco iniziato PRIMA del cambio di schermata.
  let lastPointerDownTime = 0;
  document.addEventListener("pointerdown", () => { lastPointerDownTime = Date.now(); }, { capture: true });
  document.addEventListener("click", (e) => {
    const pressBeganOnOldScreen = lastPointerDownTime && lastPointerDownTime < lastScreenSwitchTime;
    if (e.isTrusted && pressBeganOnOldScreen && Date.now() - lastScreenSwitchTime < 1000 &&
        !(e.target && e.target.closest && e.target.closest(".tile"))) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, { capture: true });

  // ===== Scansione: le tessere si illuminano una alla volta; un tocco ovunque
  // (o il tasto Spazio/Invio di un sensore) sceglie quella illuminata =====

  function scanScreenOk() {
    // con una finestra aperta (copia di sicurezza, installazione) si tocca normalmente
    if (document.querySelector(".ios-install-modal:not(.hidden)")) return false;
    return !!(prefs.scan && prefs.scan.on) && (currentScreen === "screenGender" || !!SCAN_GRIDS[currentScreen]);
  }

  function scanCollect() {
    if (currentScreen === "screenGender") {
      return [...document.querySelectorAll("#screenGender .gender-card")].filter((b) => b.offsetParent);
    }
    const grid = document.getElementById(SCAN_GRIDS[currentScreen] || "");
    if (!grid) return [];
    const items = [...grid.querySelectorAll(".tile")].filter((t) => t.offsetParent && typeof t._scanActivate === "function");
    // La modalità semplice non ha la tessera "Indietro": nel giro entra la freccia in alto,
    // così anche chi usa la scansione può tornare alla schermata principale
    if (currentScreen === "screenSimple") {
      const back = document.getElementById("backBtn");
      if (back && back.getClientRects().length && !back.disabled) items.push(back);
    }
    return items;
  }

  function scanClearFocus() {
    document.querySelectorAll(".scan-focus").forEach((el) => el.classList.remove("scan-focus"));
  }

  function scanBanner(show) {
    let b = document.getElementById("scanBanner");
    if (!b) {
      b = document.createElement("div");
      b.id = "scanBanner";
      b.className = "scan-banner hidden";
      b.setAttribute("role", "status");
      document.body.appendChild(b);
    }
    b.textContent = tr("ui_scanPaused");
    b.classList.toggle("hidden", !show);
  }

  function scanStop() {
    clearTimeout(scan.timer);
    scan.timer = null;
    scan.idx = -1;
    scanClearFocus();
    scanBanner(false);
    document.body.classList.remove("scanning");
  }

  function scanStep() {
    scanClearFocus();
    if (!scanScreenOk()) return scanStop();
    scan.items = scanCollect();
    if (!scan.items.length) { scan.timer = setTimeout(scanStep, 300); return; }
    scan.idx += 1;
    if (scan.idx >= scan.items.length) {
      scan.idx = 0;
      scan.cycles += 1;
      if (scan.cycles >= SCAN_MAX_CYCLES) {
        // Dopo alcuni giri senza scelta si ferma, per non girare all'infinito
        scan.paused = true;
        scan.idx = -1;
        scanBanner(true);
        return;
      }
    }
    scan.items[scan.idx].classList.add("scan-focus");
    scan.timer = setTimeout(scanStep, prefs.scan.ms);
  }

  function scanStart() {
    scanStop();
    if (!scanScreenOk()) return;
    document.body.classList.add("scanning");
    scan.paused = false;
    scan.cycles = 0;
    scan.idx = -1;
    // Un po' di respiro prima della prima tessera
    scan.timer = setTimeout(scanStep, Math.round(prefs.scan.ms * 0.75));
  }

  function scanRestartSoon() {
    clearTimeout(scan.timer);
    scanClearFocus();
    if (!(prefs.scan && prefs.scan.on)) { scanStop(); return; }
    setTimeout(scanStart, 0);
  }

  function scanSelect() {
    const now = Date.now();
    if (now - scan.lastSelect < 400) return;
    scan.lastSelect = now;
    if (scan.paused || scan.idx < 0) { scanStart(); return; }
    const el = scan.items[scan.idx];
    scanStop();
    if (!el) { scanStart(); return; }
    if (typeof el._scanActivate === "function") el._scanActivate();
    else { scan.synthetic = true; try { el.click(); } finally { scan.synthetic = false; } }
    scanRestartSoon();
  }

  function scanInterceptPointer(e) {
    if (scan.synthetic || !scanScreenOk()) return;
    // Il pulsante in alto per tornare indietro resta toccabile da chi assiste
    if (e.target && e.target.closest && e.target.closest("#backBtn, .app-header, header")) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "pointerdown" && e.isPrimary !== false) scanSelect();
  }
  ["pointerdown", "pointerup", "click"].forEach((type) => {
    document.addEventListener(type, scanInterceptPointer, { capture: true });
  });
  document.addEventListener("keydown", (e) => {
    if (!scanScreenOk()) return;
    if (e.key === " " || e.key === "Enter" || e.key === "Spacebar") {
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) scanSelect();
    }
  }, { capture: true });

  function refreshScanUi() {
    const btn = document.getElementById("scanToggleBtn");
    if (!btn) return;
    const on = !!prefs.scan.on;
    btn.textContent = tr(on ? "ui_scanTurnOff" : "ui_scanTurnOn");
    btn.setAttribute("aria-pressed", String(on));
    const range = document.getElementById("scanSpeedRange");
    range.value = String(prefs.scan.ms / 1000);
    document.getElementById("scanSpeedValue").textContent = (prefs.scan.ms / 1000).toLocaleString(currentLocale(), { maximumFractionDigits: 2 }) + " s";
    document.getElementById("scanSpeedRow").classList.toggle("hidden", !on);
  }

  document.getElementById("scanToggleBtn").addEventListener("click", () => {
    prefs.scan.on = !prefs.scan.on;
    savePrefs();
    refreshScanUi();
  });
  document.getElementById("scanSpeedRange").addEventListener("input", (ev) => {
    prefs.scan.ms = Math.round(Number(ev.target.value) * 1000);
    savePrefs();
    refreshScanUi();
  });


  // ===== Selezione con lo sguardo fermo =====
  // Il puntatore (mosso da un puntatore oculare, dalla testa o da un mouse) resta fermo su una
  // tessera: un anello si riempie e alla fine la tessera viene scelta. Il tocco col dito non c'entra.
  const dwell = { target: null, timer: null, needMove: false, lastX: 0, lastY: 0, startedAt: 0 };
  const DWELL_SELECTOR = ".tile, .gender-card, #backBtn";

  function dwellCancel() {
    clearTimeout(dwell.timer);
    dwell.timer = null;
    if (dwell.target) dwell.target.classList.remove("dwell-active");
    dwell.target = null;
  }

  function dwellFire() {
    const el = dwell.target;
    dwellCancel();
    if (!el || !document.body.contains(el)) return;
    // dopo una scelta bisogna spostare il puntatore prima di sceglierne un'altra
    dwell.needMove = true;
    if (typeof el._scanActivate === "function") el._scanActivate();
    else { scan.synthetic = true; try { el.click(); } finally { scan.synthetic = false; } }
  }

  function dwellStart(el) {
    dwellCancel();
    if (!el || el.disabled || el.classList.contains("is-disabled")) return;
    dwell.target = el;
    el.style.setProperty("--dwell-ms", prefs.dwell.ms + "ms");
    // riavvia l'animazione dell'anello
    el.classList.remove("dwell-active");
    void el.offsetWidth;
    el.classList.add("dwell-active");
    dwell.timer = setTimeout(dwellFire, prefs.dwell.ms);
  }

  document.addEventListener("pointermove", (e) => {
    if (!(prefs.dwell && prefs.dwell.on) || e.pointerType === "touch") return;
    if (document.querySelector(".ios-install-modal:not(.hidden)")) { dwellCancel(); return; }
    if (dwell.needMove) {
      if (Math.hypot(e.clientX - dwell.lastX, e.clientY - dwell.lastY) < 12) return;
      dwell.needMove = false;
    }
    dwell.lastX = e.clientX;
    dwell.lastY = e.clientY;
    const el = e.target && e.target.closest ? e.target.closest(DWELL_SELECTOR) : null;
    if (el === dwell.target) return;
    if (!el) { dwellCancel(); return; }
    dwellStart(el);
  }, { passive: true });
  document.addEventListener("pointerleave", dwellCancel);
  window.addEventListener("blur", dwellCancel);

  function refreshDwellUi() {
    const btn = document.getElementById("dwellToggleBtn");
    if (!btn) return;
    const on = !!prefs.dwell.on;
    btn.textContent = tr(on ? "ui_dwellTurnOff" : "ui_dwellTurnOn");
    btn.setAttribute("aria-pressed", String(on));
    document.getElementById("dwellSpeedRange").value = String(prefs.dwell.ms / 1000);
    document.getElementById("dwellSpeedValue").textContent = (prefs.dwell.ms / 1000).toLocaleString(currentLocale(), { maximumFractionDigits: 2 }) + " s";
    document.getElementById("dwellSpeedRow").classList.toggle("hidden", !on);
  }
  document.getElementById("dwellToggleBtn").addEventListener("click", () => {
    prefs.dwell.on = !prefs.dwell.on;
    if (!prefs.dwell.on) dwellCancel();
    savePrefs();
    refreshDwellUi();
  });
  document.getElementById("dwellSpeedRange").addEventListener("input", (ev) => {
    prefs.dwell.ms = Math.round(Number(ev.target.value) * 1000);
    savePrefs();
    refreshDwellUi();
  });

  document.getElementById("voiceTestBtn").addEventListener("click", () => {
    speakWords(`${trSay("textThanks")}. ${trSay("textYes")}. ${trSay("textNo")}.`);
  });

  document.getElementById("voicePitchRange").addEventListener("change", (ev) => {
    if (!prefs.gender) return;
    prefs.voicePitch[prefs.gender] = Math.round(Number(ev.target.value) * 100) / 100;
    savePrefs();
    refreshVoicePitchUi();
    speakWords(trSay("textThanks"));
  });

  document.getElementById("voicePitchAutoBtn").addEventListener("click", () => {
    if (!prefs.gender) return;
    prefs.voicePitch[prefs.gender] = null;
    savePrefs();
    refreshVoicePitchUi();
    speakWords(trSay("textThanks"));
  });

  document.getElementById("voiceHowToBtn").addEventListener("click", (ev) => {
    const box = document.getElementById("voiceHowTo");
    const open = box.classList.toggle("hidden") === false;
    ev.currentTarget.setAttribute("aria-expanded", String(open));
  });

  if ("speechSynthesis" in window) {
    try { window.speechSynthesis.getVoices(); } catch (_) {}
    if (typeof window.speechSynthesis.onvoiceschanged !== "undefined") {
      window.speechSynthesis.onvoiceschanged = () => {
        try { getAvailableVoicesSafe(); updateVoiceMissing(); } catch (_) {}
      };
    }
  }

  document.getElementById("edFoodFilter").addEventListener("input", renderFoodEditorList);
  document.getElementById("edStringFilter").addEventListener("input", renderStringsEditorList);
  document.getElementById("edStringScope").addEventListener("change", renderStringsEditorList);

  document.getElementById("edUploadImageBtn").addEventListener("click", () => {
    document.getElementById("edUploadImageInput").click();
  });

  document.getElementById("edUploadImageInput").addEventListener("change", async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const rawBase = file.name.replace(/\.[^/.]+$/, "").toLowerCase().replace(/[^a-z0-9_-]+/g, "_");
    const imgKey = rawBase || `custom_${Date.now()}`;
    if (customImageUrls[imgKey]) URL.revokeObjectURL(customImageUrls[imgKey]);
    customImageUrls[imgKey] = URL.createObjectURL(file);
    await saveImageToDb(imgKey, file);
    renderFoodEditorList();
    personalDataChanged();
    e.target.value = "";
  });

  document.getElementById("edSaveAllBtn").addEventListener("click", () => {
    const draft = ensureDraftEdit(editorLangCode);
    draft.meta = {
      code: editorLangCode,
      label: document.getElementById("edMetaLabel").value.trim() || editorLangCode,
      locale: document.getElementById("edMetaLocale").value.trim() || "it-IT",
      fallback: document.getElementById("edMetaFallback").value || null,
      rtl: document.getElementById("edMetaRtl").value === "true"
    };
    draft.strings.locale = draft.meta.locale;
    saveCustomEdits();
    rebuildLanguageSelect();
    applyDirection();
    refreshAllKeyboardsForLang();
    document.getElementById("headerTitle").textContent = tr("app_name");
    const headerBackBtn = document.getElementById("backBtn");
    if (headerBackBtn) {
      headerBackBtn.setAttribute("aria-label", tr("textBack"));
      headerBackBtn.innerHTML = "<svg class=\"nav-back-icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><line x1=\"19\" y1=\"12\" x2=\"5\" y2=\"12\"></line><polyline points=\"12 19 5 12 12 5\"></polyline></svg>";
    }
  });

  document.getElementById("edResetLangBtn").addEventListener("click", () => {
    delete customLangEdits[editorLangCode];
    saveCustomEdits();
    rebuildLanguageSelect();
    renderEditorForm();
  });

  document.getElementById("edExportLangJsBtn").addEventListener("click", () => {
    const meta = getLangMeta(editorLangCode) || { code: editorLangCode, label: editorLangCode, locale: "it-IT", rtl: false, fallback: "it" };
    const payload = {
      code: editorLangCode,
      label: meta.label,
      locale: meta.locale,
      rtl: Boolean(meta.rtl),
      fallback: meta.fallback || null,
      imageVariants: getImageVariantsForLang(editorLangCode),
      pronunciations: (VIRGINIA_DATA.pronunciationsByLang && VIRGINIA_DATA.pronunciationsByLang[editorLangCode]) || {},
      strings: getStringsForLang(editorLangCode)
    };
    // Coppie maschile/femminile su una sola riga (stesso formato di tools/format-language.js)
    const pairRe = /\{\n\s+"m": ("(?:[^"\\]|\\.)*"),\n\s+"f": ("(?:[^"\\]|\\.)*")\n\s+\}/g;
    const body = JSON.stringify(payload, null, 2).replace(pairRe, '{ "m": $1, "f": $2 }');
    const jsText = `// Language pack: ${payload.label}
VIRGINIA_DATA.registerLanguage(${JSON.stringify(editorLangCode)}, ${body});
`;
    const blob = new Blob([jsText], { type: "application/javascript;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${editorLangCode}.js`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  });

  function applyLoadedConfig(data) {
    if (!data || typeof data !== "object") return false;
    if (data.customLangEdits && typeof data.customLangEdits === "object") {
      customLangEdits = { ...customLangEdits, ...migrateLegacyEdits(data.customLangEdits) };
      saveCustomEdits();
      rebuildLanguageSelect();
    }
    if (typeof data.lang === "string" && getAllLanguageCodes().includes(data.lang)) {
      prefs.lang = data.lang;
    }
    if ("gender" in data) {
      prefs.gender = normalizeGender(data.gender);
    }
    if (typeof data.confirmDialog === "boolean") {
      prefs.confirmDialog = data.confirmDialog;
    }
    const validThemes = ["blue", "pink", "slate-blue", "dusty-rose-gray"];
    if (validThemes.includes(data.buttonTheme)) {
      prefs.buttonTheme = data.buttonTheme;
      prefs.pink = data.buttonTheme === "pink";
    } else if (typeof data.pink === "boolean") {
      prefs.pink = data.pink;
      prefs.buttonTheme = prefs.pink ? "pink" : "blue";
    }
    applyButtonTheme();
    if (data.passport && typeof data.passport === "object") {
      const { msg: _ignoredMsg, ref1: _ignoredRef1, ref2: _ignoredRef2, ...cleanPassport } = data.passport;
      prefs.passport = { ...prefs.passport, ...cleanPassport };
    }
    if (Array.isArray(data.like)) {
      prefs.like = data.like.map(String);
    }
    if (Array.isArray(data.dontLike)) {
      prefs.dontLike = data.dontLike.map(String);
    }
    if (data.voicePitch && typeof data.voicePitch === "object") {
      const okPitch = (x) => (typeof x === "number" && x >= 0.5 && x <= 1.5 ? x : null);
      prefs.voicePitch = { male: okPitch(data.voicePitch.male), female: okPitch(data.voicePitch.female) };
    }
    if (data.scan && typeof data.scan === "object") {
      const ms = typeof data.scan.ms === "number" && data.scan.ms >= 800 && data.scan.ms <= 6000 ? data.scan.ms : 2000;
      prefs.scan = { on: data.scan.on === true, ms };
    }
    if (typeof data.noScreenKeyboard === "boolean") prefs.noScreenKeyboard = data.noScreenKeyboard;
    if (data.dwell && typeof data.dwell === "object") {
      const ms = typeof data.dwell.ms === "number" && data.dwell.ms >= 600 && data.dwell.ms <= 4000 ? data.dwell.ms : 1500;
      prefs.dwell = { on: data.dwell.on === true, ms };
    }
    savePrefs();
    refreshGenderUi();
    document.getElementById("langSelect").value = prefs.lang;
    applyDirection();
    refreshAllKeyboardsForLang();
    document.getElementById("headerTitle").textContent = tr("app_name");
    const headerBackBtn = document.getElementById("backBtn");
    if (headerBackBtn) {
      headerBackBtn.setAttribute("aria-label", tr("textBack"));
      headerBackBtn.innerHTML = "<svg class=\"nav-back-icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><line x1=\"19\" y1=\"12\" x2=\"5\" y2=\"12\"></line><polyline points=\"12 19 5 12 12 5\"></polyline></svg>";
    }
    return true;
  }


  // ===== Copia di sicurezza =====
  // Tutto (impostazioni, frasi, "I miei dati", foto e immagini personali) in un solo file,
  // che si manda a un familiare con la condivisione del telefono (WhatsApp, email...).
  const BACKUP_REMIND_DAYS = 30;
  let backupAskTimer = null;

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => reject(r.error);
      r.readAsDataURL(blob);
    });
  }

  async function readAllImageBlobs() {
    try {
      const db = await openImageDb();
      return await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, "readonly");
        const store = tx.objectStore(IDB_STORE);
        const keysReq = store.getAllKeys();
        const valsReq = store.getAll();
        tx.oncomplete = () => {
          const out = {};
          (keysReq.result || []).forEach((k, i) => { if (valsReq.result[i]) out[RENAMED_IDS[k] || k] = valsReq.result[i]; });
          resolve(out);
        };
        tx.onerror = () => resolve({});
      });
    } catch (_) {
      return {};
    }
  }

  async function buildBackup() {
    const { backup: _b, ...cleanPrefs } = prefs;
    const images = {};
    const blobs = await readAllImageBlobs();
    for (const [k, blob] of Object.entries(blobs)) {
      try { images[k] = await blobToDataUrl(blob); } catch (_) {}
    }
    return { app: "virginia", backupVersion: 1, appVersion: APP_VERSION, savedAt: new Date().toISOString(),
      prefs: cleanPrefs, customLangEdits, images };
  }

  function backupFileName() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `virginia-copia-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
  }

  function downloadFile(file) {
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function showAppToast(msg) {
    let t = document.getElementById("appToast");
    if (!t) {
      t = document.createElement("div");
      t.id = "appToast";
      t.className = "app-toast hidden";
      t.setAttribute("role", "status");
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.remove("hidden");
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.add("hidden"), 3500);
  }

  async function sendBackup() {
    const data = await buildBackup();
    const file = new File([JSON.stringify(data)], backupFileName(), { type: "application/json" });
    let shared = false;
    try {
      if (navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: tr("ui_backupTitle"), text: tr("ui_backupShareText") });
        shared = true;
      }
    } catch (err) {
      // annullato dall'utente: non è una copia fatta
      if (err && err.name === "AbortError") return false;
    }
    if (!shared) downloadFile(file);
    prefs.backup.lastAt = Date.now();
    prefs.backup.dirty = false;
    savePrefs();
    refreshBackupUi();
    showAppToast(tr("ui_backupDone"));
    return true;
  }

  async function restoreBackup(data) {
    const isNew = data && data.app === "virginia" && data.prefs && typeof data.prefs === "object";
    const config = isNew ? { ...data.prefs, customLangEdits: data.customLangEdits } : data;
    if (!config || typeof config !== "object") return false;
    if (isNew && data.images && typeof data.images === "object") {
      for (const [key, dataUrl] of Object.entries(data.images)) {
        try {
          const blob = await (await fetch(dataUrl)).blob();
          await saveImageToDb(key, blob);
          if (customImageUrls[key]) URL.revokeObjectURL(customImageUrls[key]);
          customImageUrls[key] = URL.createObjectURL(blob);
        } catch (_) {}
      }
    }
    const ok = applyLoadedConfig(config);
    if (ok) {
      prefs.backup.dirty = false;
      savePrefs();
      showMyPhoto();
    }
    return ok;
  }

  function readBackupFile(file) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = async () => {
        try { resolve(await restoreBackup(JSON.parse(String(reader.result || "{}")))); } catch (_) { resolve(false); }
      };
      reader.onerror = () => resolve(false);
      reader.readAsText(file, "utf-8");
    });
  }

  function refreshBackupUi() {
    const info = document.getElementById("backupInfo");
    if (!info) return;
    if (prefs.backup.lastAt) {
      const when = new Date(prefs.backup.lastAt).toLocaleDateString(currentLocale(), { day: "numeric", month: "long", year: "numeric" });
      info.textContent = tr("ui_backupLast").replace("{date}", when);
    } else {
      info.textContent = tr("ui_backupNever");
    }
  }

  // Chiamata quando la persona salva qualcosa di suo: propone la copia al momento giusto, senza insistere
  function personalDataChanged() {
    prefs.backup.dirty = true;
    savePrefs();
    const day = 24 * 3600 * 1000;
    const now = Date.now();
    const neverDone = !prefs.backup.lastAt;
    const old = prefs.backup.lastAt && now - prefs.backup.lastAt > BACKUP_REMIND_DAYS * day;
    const recentlyDeclined = prefs.backup.laterAt && now - prefs.backup.laterAt < BACKUP_REMIND_DAYS * day;
    if ((neverDone || old) && !recentlyDeclined) {
      clearTimeout(backupAskTimer);
      backupAskTimer = setTimeout(openBackupAsk, 1200);
    }
  }

  function openBackupAsk() {
    document.getElementById("backupAskTitle").textContent = tr("ui_backupAskTitle");
    document.getElementById("backupAskText").textContent = tr("ui_backupAskText");
    document.getElementById("backupAskSendBtn").textContent = tr("ui_backupSave");
    document.getElementById("backupAskLaterBtn").textContent = tr("ui_backupLater");
    document.getElementById("backupAskModal").classList.remove("hidden");
  }

  function closeBackupAsk() {
    document.getElementById("backupAskModal").classList.add("hidden");
  }

  document.getElementById("backupAskSendBtn").addEventListener("click", async () => {
    closeBackupAsk();
    await sendBackup();
  });
  document.getElementById("backupAskLaterBtn").addEventListener("click", () => {
    prefs.backup.laterAt = Date.now();
    savePrefs();
    closeBackupAsk();
  });
  document.getElementById("backupSaveBtn").addEventListener("click", () => { sendBackup(); });
  document.getElementById("backupRestoreBtn").addEventListener("click", () => {
    document.getElementById("backupRestoreInput").click();
  });
  document.getElementById("backupRestoreInput").addEventListener("change", async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    const ok = await readBackupFile(file);
    showAppToast(tr(ok ? "ui_backupRestored" : "ui_backupBad"));
    if (ok) openSetting();
  });

  function exportConfigFile() {
    const payload = JSON.stringify({ ...prefs, customLangEdits }, null, 2);
    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "config.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  const exportConfigBtn = document.getElementById("exportConfigBtn");
  if (exportConfigBtn) exportConfigBtn.addEventListener("click", () => { sendBackup(); });

  const importConfigBtn = document.getElementById("importConfigBtn");
  if (importConfigBtn) importConfigBtn.addEventListener("click", () => {
    document.getElementById("importConfigFile").click();
  });

  document.getElementById("importConfigFile").addEventListener("change", async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    if (await readBackupFile(file)) openSetting();
  });
  if (navigator.storage && typeof navigator.storage.persist === "function") {
    navigator.storage.persist().catch(() => {});
  }

try {
    rebuildLanguageSelect();
    applyDirection();
    applyStaticTexts();
    refreshGenderUi();
    document.getElementById("headerTitle").textContent = tr("app_name");
    const headerBackBtn = document.getElementById("backBtn");
    if (headerBackBtn) {
      headerBackBtn.setAttribute("aria-label", tr("textBack"));
      headerBackBtn.innerHTML = "<svg class=\"nav-back-icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><line x1=\"19\" y1=\"12\" x2=\"5\" y2=\"12\"></line><polyline points=\"12 19 5 12 12 5\"></polyline></svg>";
    }
    applyButtonTheme();
    renderMainGrid();
    if (prefs.gender) {
      nav.level = 0;
      showScreen("screenMain");
    } else {
      showScreen("screenGender");
    }
  } catch (err) {
    console.warn("Init fallback:", err);
    try {
      showScreen("screenGender");
    } catch (_) {}
  }

  loadAllImagesFromDb().then(() => {
    if (currentScreen === "screenMain") renderMainGrid();
    else if (currentScreen === "screenSimple") openSimpleMode();
    else if (currentScreen === "screenCenter") openCenter();
    else if (currentScreen === "screenLangEditor") renderFoodEditorList();
  });

  if (!safeStorageGet(STORAGE_KEY) && window.location.protocol.startsWith("http")) {
    fetch("./config.json", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && applyLoadedConfig(data)) {
          renderMainGrid();
          if (!prefs.gender) showScreen("screenGender");
        }
      })
      .catch(() => {});
  }

  if ("serviceWorker" in navigator && window.location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("./service-worker.js").catch(() => {});
  }

  let deferredInstallPrompt = null;
  const installBtn = document.getElementById("installAppBtn");
  const iosInstallModal = document.getElementById("iosInstallModal");
  const iosInstallCloseBtn = document.getElementById("iosInstallCloseBtn");
  const iosInstallDismissBtn = document.getElementById("iosInstallDismissBtn");
  const IOS_INSTALL_DISMISSED_KEY = "virginia_ios_install_dismissed_v1";

  function isIosDevice() {
    const ua = window.navigator.userAgent || "";
    const isAppleMobile = /iPhone|iPad|iPod/i.test(ua);
    const isIpadOsDesktopMode = window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1;
    return isAppleMobile || isIpadOsDesktopMode;
  }

  function isStandaloneApp() {
    return Boolean(
      window.navigator.standalone === true ||
      (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches)
    );
  }

  function openIosInstallModal() {
    if (!iosInstallModal) return;
    iosInstallModal.classList.remove("hidden");
  }

  function closeIosInstallModal(permanently = false) {
    if (!iosInstallModal) return;
    iosInstallModal.classList.add("hidden");
    if (permanently) {
      safeStorageSet(IOS_INSTALL_DISMISSED_KEY, "1");
    }
  }

  const isIosBrowser = isIosDevice() && !isStandaloneApp();
  if (isIosBrowser && installBtn) {
    installBtn.classList.remove("hidden");
    if (!safeStorageGet(IOS_INSTALL_DISMISSED_KEY)) {
      setTimeout(openIosInstallModal, 700);
    }
  }

  if (iosInstallCloseBtn) {
    iosInstallCloseBtn.addEventListener("click", () => closeIosInstallModal(false));
  }
  if (iosInstallDismissBtn) {
    iosInstallDismissBtn.addEventListener("click", () => closeIosInstallModal(true));
  }
  if (iosInstallModal) {
    iosInstallModal.addEventListener("click", (e) => {
      if (e.target === iosInstallModal) closeIosInstallModal(false);
    });
  }

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    installBtn.classList.remove("hidden");
  });

  installBtn.addEventListener("click", async () => {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      installBtn.classList.add("hidden");
      return;
    }
    if (isIosBrowser) {
      openIosInstallModal();
    }
  });

  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    installBtn.classList.add("hidden");
    closeIosInstallModal(true);
  });
})();
