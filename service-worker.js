// Virginia PWA service worker
//
// Obiettivi:
// 1. Funzionare completamente offline fin dalla prima installazione: TUTTE le icone (ricavate
//    da data.js e dai pacchetti lingua) e il suono del campanello vengono scaricati subito.
// 2. Ricevere gli aggiornamenti senza dover cambiare a mano il numero di versione: i file di
//    codice (html, js, css, json) vengono serviti dalla cache e aggiornati in background,
//    quindi la versione nuova è attiva dall'apertura successiva.
// 3. Riprodurre l'audio dalla cache anche su Safari/iOS, che chiede i file audio "a pezzi"
//    (richieste Range): la risposta 206 viene costruita dalla copia in cache.

const CACHE_NAME = "virginia-pwa-v51"; // uguale a APP_VERSION in app.js

const LANGUAGE_CODES = [
  "it", "en", "en-US", "en-AU", "es", "es-PE", "fr", "de", "pt", "pt-BR",
  "ro", "hu", "pl", "nb", "ru", "ar", "iw", "ml", "th", "zh", "ja", "ko", "vi",
  "uk", "tr", "fa", "ur", "hi", "bn", "id", "mk"
];

const CODE_ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./data.js",
  "./app.js",
  "./manifest.json",
  ...LANGUAGE_CODES.map((c) => `./languages/${c}.js`)
];

// Icone usate direttamente da app.js / index.html (non elencate in data.js)
const UI_IMAGES = [
  "setting", "simplemode", "talkforme", "communicationcenter", "bell", "call",
  "again", "yes", "iloveyou", "enough", "no", "thanks",
  "mydata", "thatilike", "thatidontlike", "digitaparla",
  "avatar_female", "avatar_male", "digital", "gift"
];

const MEDIA_ASSETS = [
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./images/sfondo.jpg",
  "./audio/alarm.mp3"
];

// Elenco completo delle immagini: icone UI + icone delle tabelle + varianti per lingua
function collectImageAssets() {
  const names = new Set(UI_IMAGES);
  try {
    importScripts("./data.js", ...LANGUAGE_CODES.map((c) => `./languages/${c}.js`));
    // eslint-disable-next-line no-undef
    const data = VIRGINIA_DATA;
    // icone delle categorie (cat.<id>) e di tutte le voci delle tabelle
    data.categories.forEach((c) => names.add(`cat.${c.id}`));
    data.itemsOf().forEach((id) => names.add(id));
    Object.values(data.imageVariantsByLang || {}).forEach((map) => {
      Object.values(map || {}).forEach((n) => n && names.add(n));
    });
  } catch (err) {
    // Se data.js non si carica, si scaricano comunque le icone principali
  }
  return [...names].map((n) => `./images/${n}.png`);
}


const IMAGE_ASSETS = collectImageAssets();
// Versioni maschili (images/<nome>.m.png): si prova a scaricarle tutte; quelle che non
// esistono vengono semplicemente saltate
const PNG_ASSETS = IMAGE_ASSETS.filter((u) => u.endsWith(".png"));
const MALE_IMAGE_ASSETS = PNG_ASSETS.map((u) => u.replace(/\.png$/, ".m.png"))
  // versioni per le lingue da destra a sinistra (<nome>.rtl.png e <nome>.rtl.m.png), anche queste facoltative
  .concat(PNG_ASSETS.flatMap((u) => [u.replace(/\.png$/, ".rtl.png"), u.replace(/\.png$/, ".rtl.m.png")]));

// Scarica un file e lo mette in cache. Un file mancante non blocca l'installazione.
async function cacheOne(cache, url) {
  try {
    const res = await fetch(url, { cache: "reload" });
    if (res && res.ok) await cache.put(url, res);
    return res && res.ok;
  } catch (_) {
    return false;
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Codice e audio prima: sono indispensabili
    await Promise.all([...CODE_ASSETS, ...MEDIA_ASSETS].map((u) => cacheOne(cache, u)));
    // Immagini a gruppi per non saturare la connessione dei dispositivi lenti
    const batchSize = 12;
    const allImages = [...IMAGE_ASSETS, ...MALE_IMAGE_ASSETS];
    for (let i = 0; i < allImages.length; i += batchSize) {
      await Promise.all(allImages.slice(i, i + batchSize).map((u) => cacheOne(cache, u)));
    }
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function isCodeRequest(url) {
  return /\.(html|js|css|json)$/i.test(url.pathname) || url.pathname.endsWith("/");
}

// Risposta parziale (206) costruita dalla copia completa in cache, per l'audio su Safari/iOS
async function rangeResponse(request, cachedResponse) {
  const rangeHeader = request.headers.get("range") || "";
  const match = /bytes=(\d*)-(\d*)/.exec(rangeHeader);
  if (!match) return cachedResponse;
  const buf = await cachedResponse.arrayBuffer();
  const size = buf.byteLength;
  let start = match[1] === "" ? NaN : Number(match[1]);
  let end = match[2] === "" ? NaN : Number(match[2]);
  if (Number.isNaN(start)) {
    // bytes=-N : ultimi N byte
    start = Math.max(0, size - (Number.isNaN(end) ? size : end));
    end = size - 1;
  } else if (Number.isNaN(end) || end >= size) {
    end = size - 1;
  }
  if (start >= size || start > end) {
    return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  }
  return new Response(buf.slice(start, end + 1), {
    status: 206,
    statusText: "Partial Content",
    headers: {
      "Content-Type": cachedResponse.headers.get("Content-Type") || "audio/mpeg",
      "Content-Range": `bytes ${start}-${end}/${size}`,
      "Content-Length": String(end - start + 1),
      "Accept-Ranges": "bytes"
    }
  });
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Audio con richiesta Range (Safari/iOS)
  if (request.headers.has("range")) {
    event.respondWith((async () => {
      const cached = await caches.match(url.origin + url.pathname, { ignoreSearch: true });
      if (cached) return rangeResponse(request, cached);
      return fetch(request);
    })());
    return;
  }

  // Codice: risposta immediata dalla cache + aggiornamento in background (stale-while-revalidate)
  if (request.mode === "navigate" || isCodeRequest(url)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request, { ignoreSearch: request.mode === "navigate" })
        || (request.mode === "navigate" ? await cache.match("./index.html") : null);
      const network = fetch(request)
        .then((res) => {
          if (res && res.ok && request.mode !== "navigate") cache.put(request, res.clone());
          else if (res && res.ok) cache.put("./index.html", res.clone());
          return res;
        })
        .catch(() => null);
      if (cached) {
        event.waitUntil(network);
        return cached;
      }
      const fresh = await network;
      return fresh || new Response("Offline", { status: 503, headers: { "Content-Type": "text/plain" } });
    })());
    return;
  }

  // Immagini, audio e altri file: prima la cache, poi la rete (e salvataggio in cache)
  event.respondWith((async () => {
    const cached = await caches.match(request, { ignoreSearch: true });
    if (cached) return cached;
    try {
      const res = await fetch(request);
      if (res && res.ok && res.status === 200) {
        const cache = await caches.open(CACHE_NAME);
        cache.put(request, res.clone());
      }
      return res;
    } catch (_) {
      // Nessun index.html al posto di un'immagine: l'app mostra già un segnaposto se l'immagine manca
      return new Response("", { status: 504 });
    }
  })());
});
