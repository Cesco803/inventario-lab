// ItalianNames.js - Deterministic rule-based + dictionary Italian -> English chemical name translator.
// Pure functions, testable in Node.js and runnable in Apps Script V8.

var IT_DIRECT_NAMES = {
  'etanolo': 'ethanol',
  'metanolo': 'methanol',
  'propanolo': '1-propanol',
  '1-propanolo': '1-propanol',
  'isopropanolo': 'isopropanol',
  '2-propanolo': 'isopropanol',
  'alcol isopropilico': 'isopropanol',
  'butanolo': '1-butanol',
  'acetone': 'acetone',
  'acetonitrile': 'acetonitrile',
  'toluene': 'toluene',
  'benzene': 'benzene',
  'xilene': 'xylene',
  'esano': 'hexane',
  'n-esano': 'hexane',
  'eptano': 'heptane',
  'pentano': 'pentane',
  'cicloesano': 'cyclohexane',
  'diclorometano': 'dichloromethane',
  'cloruro di metilene': 'dichloromethane',
  'cloroformio': 'chloroform',
  'tetracloruro di carbonio': 'carbon tetrachloride',
  'etere dietilico': 'diethyl ether',
  'etere etilico': 'diethyl ether',
  'tetraidrofurano': 'tetrahydrofuran',
  'thf': 'tetrahydrofuran',
  'dimetilsolfossido': 'dimethyl sulfoxide',
  'dmso': 'dimethyl sulfoxide',
  'dimetilformammide': 'dimethylformamide',
  'dmf': 'dimethylformamide',
  'glicerolo': 'glycerol',
  'glicerina': 'glycerol',
  'glicole etilenico': 'ethylene glycol',
  'acqua ossigenata': 'hydrogen peroxide',
  'perossido di idrogeno': 'hydrogen peroxide',
  'ammoniaca': 'ammonia',
  'idrossido di ammonio': 'ammonium hydroxide',
  'urea': 'urea',
  'glucosio': 'glucose',
  'saccarosio': 'sucrose',
  'fenolftaleina': 'phenolphthalein',
  'metilarancio': 'methyl orange',
  'blu di metilene': 'methylene blue',
  'iodio': 'iodine',
  'zolfo': 'sulfur',
  'carbone attivo': 'activated charcoal',
  'edta': 'edetic acid',
  'formaldeide': 'formaldehyde',
  'fenolo': 'phenol',
  'anilina': 'aniline',
  'piridina': 'pyridine',
  'naftalene': 'naphthalene',
  'amido': 'starch',
  'soda caustica': 'sodium hydroxide',
  'potassa caustica': 'potassium hydroxide',
  'candeggina': 'sodium hypochlorite',
  'bicarbonato': 'sodium bicarbonate',
};

var IT_ACIDS = {
  'solforico': 'sulfuric',
  'cloridrico': 'hydrochloric',
  'nitrico': 'nitric',
  'fosforico': 'phosphoric',
  'acetico': 'acetic',
  'citrico': 'citric',
  'ossalico': 'oxalic',
  'formico': 'formic',
  'borico': 'boric',
  'fluoridrico': 'hydrofluoric',
  'bromidrico': 'hydrobromic',
  'perclorico': 'perchloric',
  'solforoso': 'sulfurous',
  'nitroso': 'nitrous',
  'lattico': 'lactic',
  'tartarico': 'tartaric',
  'benzoico': 'benzoic',
  'salicilico': 'salicylic',
  'ascorbico': 'ascorbic',
  'stearico': 'stearic',
  'oleico': 'oleic',
  'tricloroacetico': 'trichloroacetic',
  'cromico': 'chromic',
  'carbonico': 'carbonic',
};

var IT_ANIONS = {
  'cloruro': 'chloride',
  'bromuro': 'bromide',
  'ioduro': 'iodide',
  'fluoruro': 'fluoride',
  'solfato': 'sulfate',
  'solfito': 'sulfite',
  'solfuro': 'sulfide',
  'tiosolfato': 'thiosulfate',
  'nitrato': 'nitrate',
  'nitrito': 'nitrite',
  'carbonato': 'carbonate',
  'bicarbonato': 'bicarbonate',
  'idrogenocarbonato': 'bicarbonate',
  'fosfato': 'phosphate',
  'idrogenofosfato': 'hydrogen phosphate',
  'diidrogenofosfato': 'dihydrogen phosphate',
  'acetato': 'acetate',
  'citrato': 'citrate',
  'ossalato': 'oxalate',
  'tartrato': 'tartrate',
  'idrossido': 'hydroxide',
  'ossido': 'oxide',
  'perossido': 'peroxide',
  'permanganato': 'permanganate',
  'cromato': 'chromate',
  'dicromato': 'dichromate',
  'clorato': 'chlorate',
  'perclorato': 'perchlorate',
  'ipoclorito': 'hypochlorite',
  'cianuro': 'cyanide',
  'tiocianato': 'thiocyanate',
  'silicato': 'silicate',
  'borato': 'borate',
  'formiato': 'formate',
  'benzoato': 'benzoate',
};

var IT_CATIONS = {
  'sodio': 'sodium',
  'potassio': 'potassium',
  'litio': 'lithium',
  'calcio': 'calcium',
  'magnesio': 'magnesium',
  'bario': 'barium',
  'stronzio': 'strontium',
  'alluminio': 'aluminum',
  'ammonio': 'ammonium',
  'rame': 'copper',
  'ferro': 'iron',
  'zinco': 'zinc',
  'argento': 'silver',
  'oro': 'gold',
  'piombo': 'lead',
  'stagno': 'tin',
  'mercurio': 'mercury',
  'manganese': 'manganese',
  'nichel': 'nickel',
  'cobalto': 'cobalt',
  'cromo': 'chromium',
  'cadmio': 'cadmium',
  'platino': 'platinum',
  'palladio': 'palladium',
  'titanio': 'titanium',
  'metile': 'methyl',
  'etile': 'ethyl',
  'propile': 'propyl',
  'isopropile': 'isopropyl',
  'butile': 'butyl',
  'benzile': 'benzyl',
  'fenile': 'phenyl',
};

var IT_HYDRATES = {
  'monoidrato': 'monohydrate',
  'diidrato': 'dihydrate',
  'triidrato': 'trihydrate',
  'tetraidrato': 'tetrahydrate',
  'pentaidrato': 'pentahydrate',
  'esaidrato': 'hexahydrate',
  'eptaidrato': 'heptahydrate',
  'decaidrato': 'decahydrate',
  'anidro': 'anhydrous',
};

function normalizeItalianName(s) {
  if (typeof s !== 'string') return '';
  return s
    .toLowerCase()
    .replace(/[àáâãäå]/g, 'a')
    .replace(/[èéêë]/g, 'e')
    .replace(/[ìíîï]/g, 'i')
    .replace(/[òóôõö]/g, 'o')
    .replace(/[ùúûü]/g, 'u')
    .replace(/\s+/g, ' ')
    .trim();
}

function translateItalianName(s) {
  var norm = normalizeItalianName(s);
  if (!norm) return null;

  // 1. Direct dictionary
  if (IT_DIRECT_NAMES.hasOwnProperty(norm)) {
    return IT_DIRECT_NAMES[norm];
  }

  // 2. Acids: "acido <x>"
  var acidMatch = norm.match(/^acido\s+([a-z]+)$/);
  if (acidMatch && IT_ACIDS.hasOwnProperty(acidMatch[1])) {
    return IT_ACIDS[acidMatch[1]] + ' acid';
  }

  // 3. Salts / esters with optional hydrate suffix: "<anion> di <cation>[(ox)] [hydrate]"
  var saltMatch = norm.match(/^([a-z]+)\s+d[i']\s*([a-z]+)(\s*\([ivx]+\))?(?:\s+([a-z]+))?$/);
  if (saltMatch) {
    var anion = IT_ANIONS[saltMatch[1]];
    var cation = IT_CATIONS[saltMatch[2]];
    var ox = saltMatch[3] ? saltMatch[3].replace(/\s+/g, '').toUpperCase() : '';
    var hyd = saltMatch[4] ? IT_HYDRATES[saltMatch[4]] : null;
    if (saltMatch[4] && !hyd) return null;
    if (anion && cation) {
      return cation + ox + ' ' + anion + (hyd ? ' ' + hyd : '');
    }
  }

  return null;
}

if (typeof module !== 'undefined') {
  module.exports = {
    normalize: normalizeItalianName,
    translateItalianName: translateItalianName,
  };
}
