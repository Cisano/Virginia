// Struttura delle tabelle e registro delle lingue di Virginia Web / PWA
//
// "Parla per me" ha 6 categorie; ogni categoria ha 6 tabelle; ogni tabella ha 6 voci.
// Ogni voce ha un nome descrittivo (es. "food.pasta") usato in tre posti:
//   - nei pacchetti lingua (languages/<codice>.js) per scritta e frase pronunciata;
//   - come nome dell'icona: images/<nome>.png;
//   - qui sotto, per decidere in quale tabella e in quale posizione compare.
// Per spostare una voce basta spostarne il nome in questo elenco.
// Nomi delle scritte: categoria -> "cat.<id>", tabella -> "table.<id>".
const VIRGINIA_DATA = {
  categories: [
    {
      "id": "food",
      "tables": [
        {
          "id": "foodDishes",
          "items": ["food.pasta", "food.rice", "food.soup", "food.pizza", "food.meat", "food.fish"]
        },
        {
          "id": "foodMore",
          "items": ["food.chicken", "food.eggs", "food.cheese", "food.legumes", "food.vegetables", "food.potatoes"]
        },
        {
          "id": "foodBreakfast",
          "items": ["food.bread", "food.jam", "food.chocoSpread", "food.cereal", "food.biscuits", "food.yogurt"]
        },
        {
          "id": "foodFruitSweets",
          "items": ["food.fruit", "food.smoothie", "food.dessert", "food.iceCream", "food.chocolate", "food.pudding"]
        },
        {
          "id": "foodDrinks",
          "items": ["drink.water", "drink.juice", "drink.milk", "drink.coffee", "drink.tea", "drink.cold"]
        },
        {
          "id": "foodEating",
          "items": ["eat.choking", "eat.swallowing", "eat.smallerBites", "eat.tooHot", "eat.wipeMouth", "eat.dislike"]
        }
      ]
    },
    {
      "id": "talk",
      "tables": [
        {
          "id": "talkUnderstand",
          "items": ["talk.notUnderstood", "talk.repeat", "talk.wait", "talk.wrongKey", "talk.dontKnow", "talk.askYesNo"]
        },
        {
          "id": "talkQuick",
          "items": ["quick.now", "quick.ok", "quick.please", "quick.later", "quick.maybe", "quick.sorry"]
        },
        {
          "id": "talkCall",
          "items": ["call.nurse", "call.doctor", "call.family", "call.seeFamily", "call.talkSomeone", "call.pray"]
        },
        {
          "id": "feelings",
          "items": ["feel.happy", "feel.bored", "feel.angry", "feel.sad", "feel.nervous", "feel.tired"]
        },
        {
          "id": "worries",
          "items": ["feel.afraid", "feel.worried", "life.lonely", "out.home", "life.keepDistance", "life.beAlone"]
        },
        {
          "id": "night",
          "items": ["night.sleep", "night.whatTime", "ctrl.lightOn", "night.cantSleep", "night.whatDay", "ctrl.lightOff"]
        }
      ]
    },
    {
      "id": "care",
      "tables": [
        {
          "id": "careWash",
          "items": ["care.washHands", "care.washFace", "care.brushTeeth", "care.bidet", "care.washFeet", "care.shower"]
        },
        {
          "id": "careHair",
          "items": ["care.washHair", "care.dryHair", "care.haircut", "care.combHair", "care.hairInEyes", "care.tieHair"]
        },
        {
          "id": "careGrooming",
          "items": ["care.wax", "care.fingernails", "care.cleanEars", "care.shave", "care.toenails", "care.cream"]
        },
        {
          "id": "carePersonal",
          "items": ["care.toilet", "care.changeClothes", "care.braOn", "care.pad", "care.changeUnderwear", "care.braOff"]
        },
        {
          "id": "careBed",
          "items": ["care.getUp", "care.raiseBackrest", "care.lieDown", "care.sitUp", "care.lowerBackrest", "care.extraPillow"]
        },
        {
          "id": "careTurn",
          "items": ["turn.right", "turn.back", "turn.sheets", "turn.left", "turn.uncomfortable", "turn.sore"]
        }
      ]
    },
    {
      "id": "pain",
      "tables": [
        {
          "id": "painHead",
          "items": ["pain.head", "pain.rightEar", "pain.tooth", "pain.neck", "pain.leftEar", "pain.throat"]
        },
        {
          "id": "painUpper",
          "items": ["pain.eyesBurn", "pain.rightShoulder", "pain.rightArm", "pain.chest", "pain.leftShoulder", "pain.leftArm"]
        },
        {
          "id": "painTorso",
          "items": ["pain.rightHand", "pain.stomach", "pain.back", "pain.leftHand", "pain.belly", "pain.buttocks"]
        },
        {
          "id": "painLegs",
          "items": ["pain.rightLeg", "pain.rightKnee", "pain.rightFoot", "pain.leftLeg", "pain.leftKnee", "pain.leftFoot"]
        },
        {
          "id": "painIntimate",
          "items": ["pain.breast", "pain.renalColic", "pain.ovaries", "pain.testicles", "pain.vagina", "pain.prostate"]
        },
        {
          "id": "painLevel",
          "items": ["painLevel.mild", "painLevel.moderate", "painLevel.severe", "painLevel.better", "painLevel.painkiller", "painLevel.worse"]
        }
      ]
    },
    {
      "id": "discomfort",
      "tables": [
        {
          "id": "itchUpper",
          "items": ["itch.head", "itch.face", "itch.neck", "itch.breast", "itch.chest", "itch.back"]
        },
        {
          "id": "itchArms",
          "items": ["itch.rightShoulder", "itch.rightArm", "itch.rightHand", "itch.leftShoulder", "itch.leftArm", "itch.leftHand"]
        },
        {
          "id": "itchLower",
          "items": ["itch.belly", "itch.rightLeg", "itch.rightFoot", "itch.buttocks", "itch.leftLeg", "itch.leftFoot"]
        },
        {
          "id": "numbness",
          "items": ["numb.rightArm", "numb.rightLeg", "numb.rightFoot", "numb.leftArm", "numb.leftLeg", "numb.leftFoot"]
        },
        {
          "id": "painSwelling",
          "items": ["swelling.breast", "swelling.arms", "swelling.hands", "swelling.belly", "swelling.legs", "swelling.feet"]
        },
        {
          "id": "health",
          "items": ["health.unwell", "health.fever", "health.nausea", "health.fine", "health.breathless", "health.medicine"]
        }
      ]
    },
    {
      "id": "assist",
      "tables": [
        {
          "id": "assistBreath",
          "items": ["assist.phlegm", "assist.suction", "assist.oxygen", "assist.alarm", "assist.diaper", "assist.dryMouth"]
        },
        {
          "id": "carePosition",
          "items": ["care.changePosition", "care.moveRightArm", "care.moveRightLeg", "care.fixPillow", "care.moveLeftArm", "care.moveLeftLeg"]
        },
        {
          "id": "comfort",
          "items": ["comfort.hot", "comfort.blanketOff", "comfort.blowNose", "comfort.cold", "comfort.blanketOn", "comfort.drooling"]
        },
        {
          "id": "assistGlasses",
          "items": ["glasses.on", "glasses.change", "glasses.clean", "glasses.off", "glasses.wrong", "hearing.bad"]
        },
        {
          "id": "leisureTv",
          "items": ["fun.tv", "fun.radio", "ctrl.volumeUp", "ctrl.channel", "ctrl.station", "ctrl.volumeDown"]
        },
        {
          "id": "leisure2",
          "items": ["fun.music", "fun.read", "fun.computer", "fun.movie", "fun.readToMe", "fun.videoCall"]
        }
      ]
    }
  ],

  // Ordine delle lingue nel menu (i dati di ogni lingua sono nel suo pacchetto in languages/)
  languageOrder: ["it", "en", "en-US", "en-AU", "es", "es-PE", "fr", "de", "pt", "pt-BR", "ro", "hu", "pl", "nb", "ru", "uk", "mk", "tr", "ar", "fa", "ur", "iw", "hi", "bn", "ml", "th", "id", "zh", "ja", "ko", "vi"],

  // Categorie in cui ogni lingua può usare immagini diverse (variante per paese)
  variantCategories: ["food"],
  // Icone con una direzione di lettura (es. freccia "dopo" verso destra): per le lingue scritte
  // da destra a sinistra l'app cerca prima images/<nome>.rtl.png (e .rtl.m.png per l'uomo)

  // Corrispondenza con i vecchi nomi (tbXcY per i testi, iN per le icone): serve a convertire
  // le modifiche salvate dagli utenti nell'editor e i file config.json di versioni precedenti,
  // e a tools/rename-legacy-images.js per rinominare le immagini.
  legacy: {
    keys: {"tb0c1":"cat.food","tb7c1":"food.pasta","tb7c2":"food.rice","tb7c3":"food.soup","tb7c5":"food.pizza","tb8c3":"food.fish","tb8c2":"food.chicken","tb8c4":"food.eggs","tb8c6":"food.cheese","tb7c4":"food.legumes","tb9c2":"food.vegetables","tb7c6":"food.bread","tb13c1":"food.cereal","tb14c3":"food.biscuits","tb18c4":"food.yogurt","tb12c5":"food.iceCream","tb14c5":"food.chocolate","tb14c6":"food.pudding","tb16c1":"drink.water","tb18c3":"drink.juice","tb17c1":"drink.milk","tb17c2":"drink.coffee","tb0c2":"cat.snacks","tb2c1":"table.snackSalty","tb13c2":"snack.tortillas","tb13c3":"snack.popcorn","tb13c4":"snack.crisps","tb13c5":"snack.crackers","tb13c6":"snack.taralli","tb2c2":"table.snackSweet","tb14c1":"snack.croissant","tb14c2":"snack.sweetRoll","tb14c4":"snack.strudel","tb2c3":"table.snackSandwiches","tb15c1":"snack.breadChoco","tb15c2":"snack.breadJam","tb15c3":"snack.sandwichHam","tb15c4":"snack.sandwichTuna","tb15c5":"snack.sandwichCheese","tb15c6":"snack.sandwichVeg","tb2c4":"table.snackColdDrinks","tb16c2":"drink.tonic","tb16c4":"drink.cola","tb16c5":"drink.sprite","tb16c6":"drink.icedTea","tb2c5":"table.snackHotDrinks","tb17c3":"drink.hotChocolate","tb17c5":"drink.camomile","tb17c6":"drink.herbalTea","tb2c6":"table.snackOtherDrinks","tb18c1":"drink.beer","tb18c2":"drink.wine","tb18c6":"drink.vegSmoothie","tb0c3":"cat.care","tb3c1":"table.careWash","tb19c1":"care.washHands","tb19c2":"care.washFace","tb19c3":"care.brushTeeth","tb19c4":"care.bidet","tb19c5":"care.washFeet","tb19c6":"care.shower","tb3c2":"table.careHair","tb20c1":"care.washHair","tb20c2":"care.dryHair","tb20c3":"care.haircut","tb20c4":"care.combHair","tb20c5":"care.hairInEyes","tb20c6":"care.tieHair","tb3c3":"table.careGrooming","tb21c1":"care.wax","tb21c2":"care.fingernails","tb21c3":"care.cleanEars","tb21c4":"care.shave","tb21c5":"care.toenails","tb21c6":"care.cream","tb3c4":"table.carePersonal","tb22c1":"care.toilet","tb22c2":"care.changeClothes","tb22c3":"care.braOn","tb22c4":"care.pad","tb22c5":"care.changeUnderwear","tb22c6":"care.braOff","tb3c5":"table.careBed","tb23c1":"care.getUp","tb23c2":"care.raiseBackrest","tb23c3":"care.lieDown","tb23c4":"care.sitUp","tb23c5":"care.lowerBackrest","tb23c6":"care.extraPillow","tb3c6":"table.carePosition","tb24c1":"care.changePosition","tb24c2":"care.moveRightArm","tb24c3":"care.moveRightLeg","tb24c4":"care.fixPillow","tb24c5":"care.moveLeftArm","tb24c6":"care.moveLeftLeg","tb0c4":"cat.pain","tb4c1":"table.painHead","tb25c1":"pain.head","tb25c2":"pain.rightEar","tb25c3":"pain.tooth","tb25c4":"pain.neck","tb25c5":"pain.leftEar","tb25c6":"pain.throat","tb4c2":"table.painUpper","tb26c1":"pain.eyesBurn","tb26c2":"pain.rightShoulder","tb26c3":"pain.rightArm","tb26c4":"pain.chest","tb26c5":"pain.leftShoulder","tb26c6":"pain.leftArm","tb4c3":"table.painTorso","tb27c1":"pain.rightHand","tb27c2":"pain.stomach","tb27c3":"pain.back","tb27c4":"pain.leftHand","tb27c5":"pain.belly","tb27c6":"pain.buttocks","tb4c4":"table.painLegs","tb28c1":"pain.rightLeg","tb28c2":"pain.rightKnee","tb28c3":"pain.rightFoot","tb28c4":"pain.leftLeg","tb28c5":"pain.leftKnee","tb28c6":"pain.leftFoot","tb4c5":"table.painIntimate","tb29c1":"pain.breast","tb29c2":"pain.renalColic","tb29c3":"pain.ovaries","tb29c4":"pain.testicles","tb29c5":"pain.vagina","tb29c6":"pain.prostate","tb4c6":"table.painSwelling","tb30c1":"swelling.breast","tb30c2":"swelling.arms","tb30c3":"swelling.hands","tb30c4":"swelling.belly","tb30c5":"swelling.legs","tb30c6":"swelling.feet","tb0c5":"cat.discomfort","tb5c1":"table.itchUpper","tb31c1":"itch.head","tb31c2":"itch.face","tb31c3":"itch.neck","tb31c4":"itch.breast","tb31c5":"itch.chest","tb31c6":"itch.back","tb5c2":"table.itchArms","tb32c1":"itch.rightShoulder","tb32c2":"itch.rightArm","tb32c3":"itch.rightHand","tb32c4":"itch.leftShoulder","tb32c5":"itch.leftArm","tb32c6":"itch.leftHand","tb5c3":"table.itchLower","tb33c1":"itch.belly","tb33c2":"itch.rightLeg","tb33c3":"itch.rightFoot","tb33c4":"itch.buttocks","tb33c5":"itch.leftLeg","tb33c6":"itch.leftFoot","tb5c4":"table.numbness","tb34c1":"numb.rightArm","tb34c2":"numb.rightLeg","tb34c3":"numb.rightFoot","tb34c4":"numb.leftArm","tb34c5":"numb.leftLeg","tb34c6":"numb.leftFoot","tb5c5":"table.health","tb35c1":"health.unwell","tb35c2":"health.fever","tb35c3":"health.nausea","tb35c4":"health.breathless","tb35c5":"health.medicine","tb35c6":"health.fine","tb5c6":"table.comfort","tb36c1":"comfort.hot","tb36c2":"comfort.blanketOff","tb36c3":"comfort.blowNose","tb36c4":"comfort.cold","tb36c5":"comfort.blanketOn","tb36c6":"comfort.drooling","tb0c6":"cat.life","tb6c1":"table.feelings","tb37c1":"feel.happy","tb37c2":"feel.bored","tb37c3":"feel.angry","tb37c4":"feel.sad","tb37c5":"feel.nervous","tb37c6":"feel.tired","tb6c2":"table.lifeNeeds","tb38c1":"life.beAlone","tb38c2":"life.keepDistance","tb38c3":"glasses.on","tb38c4":"life.lonely","tb38c5":"life.otherRoom","tb38c6":"life.break","tb6c3":"table.leisure","tb39c1":"fun.tv","tb39c2":"fun.computer","tb39c3":"fun.play","tb39c4":"fun.movie","tb39c5":"fun.music","tb39c6":"fun.read","tb6c4":"table.controls","tb40c1":"ctrl.channel","tb40c2":"ctrl.volumeUp","tb40c3":"ctrl.lightOn","tb40c4":"ctrl.changeMusic","tb40c5":"ctrl.volumeDown","tb40c6":"ctrl.lightOff","tb6c5":"table.outings","tb41c1":"out.outside","tb41c2":"out.park","tb41c3":"out.relative","tb41c4":"out.home","tb41c5":"out.pool","tb41c6":"out.friend","tb6c6":"table.outings2","tb42c1":"out.eatOut","tb42c2":"out.cinema","tb42c3":"out.church","tb42c4":"out.shopping","tb42c5":"out.theatre","tb42c6":"out.mosque"},
    icons: {"i1":"cat.food","i43":"food.pasta","i44":"food.rice","i45":"food.soup","i47":"food.pizza","i51":"food.fish","i50":"food.chicken","i52":"food.eggs","i54":"food.cheese","i46":"food.legumes","i56":"food.vegetables","i48":"food.bread","i79":"food.cereal","i87":"food.biscuits","i112":"food.yogurt","i77":"food.iceCream","i89":"food.chocolate","i90":"food.pudding","i97":"drink.water","i111":"drink.juice","i103":"drink.milk","i104":"drink.coffee","i2":"cat.snacks","i80":"snack.tortillas","i81":"snack.popcorn","i82":"snack.crisps","i83":"snack.crackers","i84":"snack.taralli","i85":"snack.croissant","i86":"snack.sweetRoll","i88":"snack.strudel","i91":"snack.breadChoco","i92":"snack.breadJam","i93":"snack.sandwichHam","i94":"snack.sandwichTuna","i95":"snack.sandwichCheese","i96":"snack.sandwichVeg","i98":"drink.tonic","i100":"drink.cola","i101":"drink.sprite","i102":"drink.icedTea","i105":"drink.hotChocolate","i107":"drink.camomile","i108":"drink.herbalTea","i109":"drink.beer","i110":"drink.wine","i114":"drink.vegSmoothie","i3":"cat.care","i115":"care.washHands","i116":"care.washFace","i117":"care.brushTeeth","i118":"care.bidet","i119":"care.washFeet","i120":"care.shower","i121":"care.washHair","i122":"care.dryHair","i123":"care.haircut","i124":"care.combHair","i125":"care.hairInEyes","i126":"care.tieHair","i127":"care.wax","i128":"care.fingernails","i129":"care.cleanEars","i130":"care.shave","i131":"care.toenails","i132":"care.cream","i133":"care.toilet","i134":"care.changeClothes","i135":"care.braOn","i136":"care.pad","i137":"care.changeUnderwear","i138":"care.braOff","i139":"care.getUp","i140":"care.raiseBackrest","i141":"care.lieDown","i142":"care.sitUp","i143":"care.lowerBackrest","i144":"care.extraPillow","i145":"care.changePosition","i146":"care.moveRightArm","i147":"care.moveRightLeg","i148":"care.fixPillow","i149":"care.moveLeftArm","i150":"care.moveLeftLeg","i4":"cat.pain","i151":"pain.head","i152":"pain.rightEar","i153":"pain.tooth","i154":"pain.neck","i155":"pain.leftEar","i156":"pain.throat","i157":"pain.eyesBurn","i158":"pain.rightShoulder","i159":"pain.rightArm","i160":"pain.chest","i161":"pain.leftShoulder","i162":"pain.leftArm","i163":"pain.rightHand","i164":"pain.stomach","i165":"pain.back","i166":"pain.leftHand","i167":"pain.belly","i168":"pain.buttocks","i169":"pain.rightLeg","i170":"pain.rightKnee","i171":"pain.rightFoot","i172":"pain.leftLeg","i173":"pain.leftKnee","i174":"pain.leftFoot","i175":"pain.breast","i176":"pain.renalColic","i177":"pain.ovaries","i178":"pain.testicles","i179":"pain.vagina","i180":"pain.prostate","i181":"swelling.breast","i182":"swelling.arms","i183":"swelling.hands","i184":"swelling.belly","i185":"swelling.legs","i186":"swelling.feet","i5":"cat.discomfort","i187":"itch.head","i188":"itch.face","i189":"itch.neck","i190":"itch.breast","i191":"itch.chest","i192":"itch.back","i193":"itch.rightShoulder","i194":"itch.rightArm","i195":"itch.rightHand","i196":"itch.leftShoulder","i197":"itch.leftArm","i198":"itch.leftHand","i199":"itch.belly","i200":"itch.rightLeg","i201":"itch.rightFoot","i202":"itch.buttocks","i203":"itch.leftLeg","i204":"itch.leftFoot","i205":"numb.rightArm","i206":"numb.rightLeg","i207":"numb.rightFoot","i208":"numb.leftArm","i209":"numb.leftLeg","i210":"numb.leftFoot","i211":"health.unwell","i212":"health.fever","i213":"health.nausea","i214":"health.breathless","i215":"health.medicine","i216":"health.fine","i217":"comfort.hot","i218":"comfort.blanketOff","i219":"comfort.blowNose","i220":"comfort.cold","i221":"comfort.blanketOn","i222":"comfort.drooling","i6":"cat.life","i223":"feel.happy","i224":"feel.bored","i225":"feel.angry","i226":"feel.sad","i227":"feel.nervous","i228":"feel.tired","i229":"life.beAlone","i230":"life.keepDistance","i231":"glasses.on","i232":"life.lonely","i233":"life.otherRoom","i234":"life.break","i235":"fun.tv","i236":"fun.computer","i237":"fun.play","i238":"fun.movie","i239":"fun.music","i240":"fun.read","i241":"ctrl.channel","i242":"ctrl.volumeUp","i243":"ctrl.lightOn","i244":"ctrl.changeMusic","i245":"ctrl.volumeDown","i246":"ctrl.lightOff","i247":"out.outside","i248":"out.park","i249":"out.relative","i250":"out.home","i251":"out.pool","i252":"out.friend","i253":"out.eatOut","i254":"out.cinema","i255":"out.church","i256":"out.shopping","i257":"out.theatre","i258":"out.mosque","i49":"food.meat","i58":"food.potatoes","i61":"food.fruit","i113":"food.smoothie","i74":"food.dessert","i106":"drink.tea","i99":"drink.cold"}
  },

  stringsByLang: {},
  imageVariantsByLang: {},
  pronunciationsByLang: {},
  metaByLang: {},

  // Tutte le voci (senza ripetizioni) di una o più categorie
  itemsOf(categoryIds) {
    const ids = new Set();
    this.categories
      .filter((c) => !categoryIds || categoryIds.includes(c.id))
      .forEach((c) => c.tables.forEach((t) => t.items.forEach((id) => ids.add(id))));
    return Array.from(ids);
  },

  // Formato delle frasi nei pacchetti lingua (languages/<code>.js):
  //   "pain.head": "Ho mal di testa"                                  -> scritta e voce uguali
  //   "feel.tired": { "m": "Sono stanco", "f": "Sono stanca" }        -> cambia in base al genere
  //   "food.pasta": { "label": "Pasta", "say": "Vorrei la pasta" }    -> scritta breve, frase completa
  //   (label e say possono essere a loro volta coppie { "m", "f" })
  // Se una coppia ha un solo lato, quel lato vale per entrambi i generi.
  // Il vecchio formato con blocchi separati "female"/"male" viene convertito automaticamente in coppie.
  registerLanguage(code, payload) {
    const rawStrings = { ...(payload.strings || {}) };
    const legacyF = { ...(rawStrings.female || {}), ...(payload.female || {}) };
    const legacyM = { ...(rawStrings.male || {}), ...(payload.male || {}) };
    delete rawStrings.female;
    delete rawStrings.male;
    for (const key of new Set([...Object.keys(legacyF), ...Object.keys(legacyM)])) {
      const cur = rawStrings[key];
      const curM = typeof cur === "string" ? cur : (cur && cur.m) || "";
      const curF = typeof cur === "string" ? cur : (cur && cur.f) || "";
      rawStrings[key] = { m: legacyM[key] || curM, f: legacyF[key] || curF };
    }
    this.stringsByLang[code] = rawStrings;
    const allowed = new Set(this.itemsOf(this.variantCategories));
    const filtered = {};
    for (const [k, v] of Object.entries(payload.imageVariants || {})) {
      if (allowed.has(k) && typeof v === "string" && v.trim()) filtered[k] = v.trim();
    }
    this.imageVariantsByLang[code] = filtered;
    // Dizionario di pronuncia (solo per la voce): { "parola scritta": "come deve leggerla la voce" }
    const pron = {};
    for (const [k, v] of Object.entries(payload.pronunciations || {})) {
      if (typeof k === "string" && k.trim() && typeof v === "string" && v.trim()) pron[k.trim()] = v.trim();
    }
    this.pronunciationsByLang[code] = pron;
    this.metaByLang[code] = {
      code,
      label: payload.label || code,
      locale: payload.locale || "it-IT",
      rtl: Boolean(payload.rtl),
      fallback: payload.fallback || null
    };
  }
};
