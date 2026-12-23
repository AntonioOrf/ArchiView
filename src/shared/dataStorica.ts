type AVIntervalloData = {
  raw: string;
  da: number | null;
  a: number | null;
  qualificatore: string;
  certa: boolean;
  riconosciuta: boolean;
  stile: string;
  stileScritto: string;
  indizione: number;
  latina: boolean;
};

type AVGiornoLetto = { anno: number; mese: number; giorno: number };

type AVLettura = { data: AVIntervalloData; doppio: boolean; annoScritto: number };

const AV_STILI = ['moderno', 'fiorentino', 'pisano', 'veneto', 'nativita', 'bizantino'];

const AV_INIZIO_STILE: { [k: string]: { md: number; scarto: number } } = {
  fiorentino: { md: 325, scarto: 0 },
  pisano: { md: 325, scarto: -1 },
  veneto: { md: 301, scarto: 0 },
  bizantino: { md: 901, scarto: -1 },
  nativita: { md: 1225, scarto: -1 }
};

const AV_CITTA_STILE: { nome: string; regione?: boolean; stile: string; da: number; al: number; it: string; en: string; pagina: number }[] = [
  { nome: 'Firenze', stile: 'fiorentino', da: 901, al: 1749, it: 'dal X secolo al 1749', en: 'from the 10th century to 1749', pagina: 13 },
  { nome: 'Siena', stile: 'fiorentino', da: 901, al: 1749, it: 'dal X secolo al 1749', en: 'from the 10th century to 1749', pagina: 15 },
  { nome: 'Prato', stile: 'fiorentino', da: 1101, al: 1749, it: 'dal XII secolo al 1749', en: 'from the 12th century to 1749', pagina: 14 },
  { nome: 'Fiesole', stile: 'fiorentino', da: 0, al: 1749, it: 'fino al 1749', en: 'until 1749', pagina: 13 },
  { nome: "Colle di Val d'Elsa", stile: 'fiorentino', da: 0, al: 1749, it: 'fino al 1749', en: 'until 1749', pagina: 12 },
  { nome: 'San Gimignano', stile: 'fiorentino', da: 0, al: 1749, it: 'fino al 1749', en: 'until 1749', pagina: 15 },
  { nome: 'San Miniato', stile: 'fiorentino', da: 1370, al: 1749, it: 'dal 1370 al 1749', en: 'from 1370 to 1749', pagina: 15 },
  { nome: 'Bobbio', stile: 'fiorentino', da: 1101, al: 1500, it: 'dal XII secolo a oltre il XV', en: 'from the 12th century to beyond the 15th', pagina: 12 },
  { nome: 'Cremona', stile: 'fiorentino', da: 0, al: 1600, it: 'ancora nel XVI secolo', en: 'still in the 16th century', pagina: 12 },
  { nome: 'Piacenza', stile: 'fiorentino', da: 901, al: 1800, it: 'dal X secolo al principio del XIX', en: 'from the 10th century to the early 19th', pagina: 14 },
  { nome: 'Ravenna', stile: 'fiorentino', da: 1101, al: 1300, it: 'nei secoli XII e XIII', en: 'in the 12th and 13th centuries', pagina: 14 },
  { nome: 'Verona', stile: 'fiorentino', da: 801, al: 1100, it: "dal IX secolo alla fine dell'XI", en: 'from the 9th century to the end of the 11th', pagina: 16 },
  { nome: 'Pisa', stile: 'pisano', da: 0, al: 1749, it: 'fino al 1749', en: 'until 1749', pagina: 14 },
  { nome: 'San Miniato', stile: 'pisano', da: 0, al: 1369, it: 'fino al 1369', en: 'until 1369', pagina: 15 },
  { nome: 'Venezia', stile: 'veneto', da: 0, al: 1797, it: 'fino al 1797, negli atti pubblici', en: 'until 1797, in public documents', pagina: 16 },
  { nome: 'Bari', stile: 'bizantino', da: 1001, al: 1510, it: "dall'XI secolo al principio del XVI", en: 'from the 11th century to the early 16th', pagina: 12 },
  { nome: 'Amalfi', stile: 'bizantino', da: 0, al: 1110, it: 'fino al principio del XII secolo', en: 'until the early 12th century', pagina: 11 },
  { nome: 'Genova', stile: 'nativita', da: 0, al: 1450, it: 'fin oltre la metà del XV secolo', en: 'until past the middle of the 15th century', pagina: 13 },
  { nome: 'Lucca', stile: 'nativita', da: 1201, al: 1510, it: 'dalla fine del XII secolo al 1510', en: 'from the end of the 12th century to 1510', pagina: 13 },
  { nome: 'Milano', stile: 'nativita', da: 1001, al: 1450, it: "dall'XI secolo a oltre la metà del XV", en: 'from the 11th century to past the middle of the 15th', pagina: 13 },
  { nome: 'Bologna', stile: 'nativita', da: 1073, al: 1500, it: 'dal 1073 alla fine del XV secolo', en: 'from 1073 to the end of the 15th century', pagina: 12 },
  { nome: 'Modena', stile: 'nativita', da: 1101, al: 1500, it: 'dal XII secolo alla fine del XV', en: 'from the 12th century to the end of the 15th', pagina: 13 },
  { nome: 'Monza', stile: 'nativita', da: 1201, al: 1500, it: 'dal XIII secolo al XV', en: 'from the 13th century to the 15th', pagina: 13 },
  { nome: 'Parma', stile: 'nativita', da: 1201, al: 1500, it: 'dalla fine del XII secolo al XVI', en: 'from the end of the 12th century to the 16th', pagina: 14 },
  { nome: 'Pavia', stile: 'nativita', da: 1101, al: 1475, it: 'dal XII secolo al XV', en: 'from the 12th century to the 15th', pagina: 14 },
  { nome: 'Padova', stile: 'nativita', da: 1101, al: 1650, it: 'dal XII secolo alla metà del XVII', en: 'from the 12th century to the middle of the 17th', pagina: 14 },
  { nome: 'Brescia', stile: 'nativita', da: 0, al: 1550, it: 'ancora alla metà del XVI secolo', en: 'still in the middle of the 16th century', pagina: 12 },
  { nome: 'Cortona', stile: 'nativita', da: 0, al: 1410, it: 'fino al principio del XV secolo', en: 'until the early 15th century', pagina: 12 },
  { nome: 'Crema', stile: 'nativita', da: 0, al: 1475, it: 'fino alla seconda metà del XV secolo', en: 'until the second half of the 15th century', pagina: 12 },
  { nome: 'Alessandria', stile: 'nativita', da: 0, al: 1475, it: 'fino alla seconda metà del XV secolo', en: 'until the second half of the 15th century', pagina: 11 },
  { nome: 'Ferrara', stile: 'nativita', da: 0, al: 1500, it: 'fino alla fine del XV secolo', en: 'until the end of the 15th century', pagina: 13 },
  { nome: 'Novara', stile: 'nativita', da: 1101, al: 1475, it: 'dal XII secolo al XV', en: 'from the 12th century to the 15th', pagina: 14 },
  { nome: 'Reggio Emilia', stile: 'nativita', da: 1201, al: 1378, it: 'dal XIII secolo a prima del 1379', en: 'from the 13th century to before 1379', pagina: 15 },
  { nome: 'Rimini', stile: 'nativita', da: 1201, al: 1500, it: 'dal XIII secolo al XV', en: 'from the 13th century to the 15th', pagina: 15 },
  { nome: 'Savona', stile: 'nativita', da: 0, al: 1476, it: 'ancora nel 1476', en: 'still in 1476', pagina: 15 },
  { nome: 'Torino', stile: 'nativita', da: 1201, al: 1476, it: 'dal XIII secolo ad almeno il 1476', en: 'from the 13th century to at least 1476', pagina: 16 },
  { nome: 'Tortona', stile: 'nativita', da: 0, al: 1661, it: 'ancora nel 1661', en: 'still in 1661', pagina: 16 },
  { nome: 'Vercelli', stile: 'nativita', da: 0, al: 1476, it: 'ancora nel 1476', en: 'still in 1476', pagina: 16 },
  { nome: 'Verona', stile: 'nativita', da: 1101, al: 1800, it: 'dal XII secolo alla fine del XVIII', en: 'from the 12th century to the end of the 18th', pagina: 16 },
  { nome: 'Vicenza', stile: 'nativita', da: 0, al: 1468, it: 'ancora nel 1468', en: 'still in 1468', pagina: 16 },
  { nome: 'Voghera', stile: 'nativita', da: 1201, al: 1300, it: 'nel XIII secolo', en: 'in the 13th century', pagina: 16 },
  { nome: 'Arezzo', stile: 'nativita', da: 0, al: 1748, it: 'prima del 1749; per il Giry lo stile era pisano', en: 'before 1749; according to Giry the style was Pisan', pagina: 11 },
  { nome: 'Benevento', stile: 'veneto', da: 1101, al: 1200, it: 'nel XII secolo, secondo il Carraresi', en: 'in the 12th century, according to Carraresi', pagina: 12 },
  { nome: 'Bergamo', stile: 'pisano', da: 0, al: 1309, it: 'prima del 1310', en: 'before 1310', pagina: 12 },
  { nome: 'Bergamo', stile: 'nativita', da: 1310, al: 1500, it: 'già in uso nel 1310', en: 'already in use in 1310', pagina: 12 },
  { nome: 'Bobbio', stile: 'pisano', da: 1001, al: 1100, it: "nell'XI secolo", en: 'in the 11th century', pagina: 12 },
  { nome: 'Bologna', stile: 'fiorentino', da: 1025, al: 1204, it: 'dal 1025 al 1204 circa, dal 1073 insieme alla Natività', en: 'from 1025 to about 1204, from 1073 alongside the Nativity style', pagina: 12 },
  { nome: 'Borgonovo', stile: 'fiorentino', da: 0, al: 1466, it: 'ancora nel 1466', en: 'still in 1466', pagina: 12 },
  { nome: 'Chiavenna', stile: 'nativita', da: 1250, al: 1500, it: 'almeno dalla metà del XIII secolo', en: 'from at least the middle of the 13th century', pagina: 12 },
  { nome: 'Como', stile: 'nativita', da: 1301, al: 1475, it: 'dal XIV secolo a prima del 1476', en: 'from the 14th century to before 1476', pagina: 12 },
  { nome: 'Corneto', stile: 'pisano', da: 0, al: 1234, it: 'fino al 1234', en: 'until 1234', pagina: 12 },
  { nome: 'Cortona', stile: 'fiorentino', da: 1411, al: 1500, it: 'già in uso nel 1411; qualche notaio restò alla Natività fino al 1450', en: 'already in use in 1411; some notaries kept the Nativity style until 1450', pagina: 12 },
  { nome: 'Gallarate', stile: 'nativita', da: 0, al: 1476, it: 'ancora nel 1476', en: 'still in 1476', pagina: 13 },
  { nome: 'Guastalla', stile: 'nativita', da: 0, al: 1466, it: 'ancora nel 1466', en: 'still in 1466', pagina: 13 },
  { nome: 'Lodi', stile: 'pisano', da: 0, al: 1000, it: 'fino al X secolo', en: 'until the 10th century', pagina: 13 },
  { nome: 'Lodi', stile: 'nativita', da: 1451, al: 1500, it: 'in uso nel 1476', en: 'in use in 1476', pagina: 13 },
  { nome: 'Lucca', stile: 'fiorentino', da: 0, al: 1190, it: 'fin verso la fine del XII secolo', en: 'until towards the end of the 12th century', pagina: 13 },
  { nome: 'Mantova', stile: 'fiorentino', da: 1101, al: 1200, it: 'nel XII secolo', en: 'in the 12th century', pagina: 13 },
  { nome: 'Mantova', stile: 'nativita', da: 1250, al: 1500, it: 'già in uso alla metà del XIII secolo', en: 'already in use in the middle of the 13th century', pagina: 13 },
  { nome: 'Massa', stile: 'nativita', da: 0, al: 1400, it: 'ancora nel XIV secolo', en: 'still in the 14th century', pagina: 13 },
  { nome: 'Milano', stile: 'pisano', da: 850, al: 990, it: 'dalla metà del IX secolo alla fine del X, negli atti pubblici e solenni', en: 'from the middle of the 9th century to the end of the 10th, in public and solemn acts', pagina: 13 },
  { nome: 'Milano', stile: 'nativita', da: 1451, al: 1700, it: 'fino al XVIII secolo, negli atti notarili', en: 'until the 18th century, in notarial deeds', pagina: 13 },
  { nome: 'Napoli', stile: 'nativita', da: 1250, al: 1269, it: 'dalla metà del XIII secolo', en: 'from the middle of the 13th century', pagina: 13 },
  { nome: 'Napoli', stile: 'fiorentino', da: 1270, al: 1500, it: 'dal 1270, soprattutto presso i notai; nel 1282-85 anche lo stile della Pasqua', en: 'from 1270, mostly among notaries; in 1282-85 also the Easter style', pagina: 13 },
  { nome: 'Orvieto', stile: 'nativita', da: 0, al: 1500, it: 'il Cappelli non indica il periodo', en: 'Cappelli gives no period', pagina: 14 },
  { nome: 'Padova', stile: 'pisano', da: 0, al: 1100, it: 'prima del XII secolo', en: 'before the 12th century', pagina: 14 },
  { nome: 'Parma', stile: 'fiorentino', da: 901, al: 1153, it: 'dal principio del X secolo alla metà del XII', en: 'from the early 10th century to the middle of the 12th', pagina: 14 },
  { nome: 'Piacenza', stile: 'nativita', da: 1600, al: 1800, it: 'dal 1600, solo nelle gride', en: 'from 1600, in public proclamations only', pagina: 14 },
  { nome: 'Piombino', stile: 'pisano', da: 1301, al: 1500, it: 'già in uso nel XIV secolo', en: 'already in use in the 14th century', pagina: 14 },
  { nome: 'Pistoia', stile: 'nativita', da: 0, al: 1749, it: 'fino al 1749; per il Giry lo stile era pisano', en: 'until 1749; according to Giry the style was Pisan', pagina: 14 },
  { nome: 'Pizzighettone', stile: 'nativita', da: 0, al: 1498, it: 'ancora nel 1498', en: 'still in 1498', pagina: 14 },
  { nome: 'Pontremoli', stile: 'fiorentino', da: 1201, al: 1749, it: 'dal principio del XIII secolo al 1749, insieme alla Natività', en: 'from the early 13th century to 1749, alongside the Nativity style', pagina: 14 },
  { nome: 'Pontremoli', stile: 'nativita', da: 1201, al: 1749, it: "dal principio del XIII secolo al 1749, insieme all'Incarnazione", en: 'from the early 13th century to 1749, alongside the Annunciation style', pagina: 14 },
  { nome: 'Reggio Emilia', stile: 'fiorentino', da: 0, al: 1177, it: 'ancora nel 1177', en: 'still in 1177', pagina: 15 },
  { nome: 'Roma', stile: 'nativita', da: 901, al: 1700, it: 'dal X secolo al XVII, per notai e privati; le bolle papali seguivano altri stili', en: 'from the 10th century to the 17th, for notaries and private persons; papal bulls followed other styles', pagina: 15 },
  { nome: 'Salerno', stile: 'fiorentino', da: 0, al: 1500, it: 'il Cappelli non indica il periodo', en: 'Cappelli gives no period', pagina: 15 },
  { nome: 'Spezia', stile: 'nativita', da: 0, al: 1476, it: 'ancora nel 1476', en: 'still in 1476', pagina: 15 },
  { nome: 'Torino', stile: 'fiorentino', da: 0, al: 1200, it: 'prima del XIII secolo', en: 'before the 13th century', pagina: 16 },
  { nome: 'Calabria', regione: true, stile: 'bizantino', da: 0, al: 1500, it: 'fino al XVI secolo', en: 'until the 16th century', pagina: 12 },
  { nome: 'Liguria', regione: true, stile: 'nativita', da: 0, al: 1450, it: 'fin oltre la metà del XV secolo', en: 'until past the middle of the 15th century', pagina: 13 },
  { nome: 'Puglia', regione: true, stile: 'bizantino', da: 0, al: 1500, it: 'nel Medioevo', en: 'in the Middle Ages', pagina: 14 },
  { nome: 'Sicilia', regione: true, stile: 'fiorentino', da: 0, al: 1604, it: 'fino al XVI secolo, insieme alla Natività; presso i notai fino al 1604', en: 'until the 16th century, alongside the Nativity style; among notaries until 1604', pagina: 15 },
  { nome: 'Sicilia', regione: true, stile: 'nativita', da: 0, al: 1500, it: "fino al XVI secolo, insieme all'Incarnazione", en: 'until the 16th century, alongside the Annunciation style', pagina: 15 }
];

const AV_FORME_CITTA: { [nome: string]: string[] } = {
  "Colle di Val d'Elsa": ['colle di valdelsa', "colle val d'elsa"],
  'San Gimignano': ['san geminiano', 's. gimignano'],
  'San Miniato': ['s. miniato'],
  'Reggio Emilia': ["reggio nell'emilia", 'regii lepidi', 'regium lepidi'],
  Alessandria: ['alexandrie', 'alexandriae', 'alexandria'],
  Amalfi: ['amalfie', 'amalfiae', 'amalphie', 'amalphiae'],
  Arezzo: ['aretii', 'aretium'],
  Bari: ['barii', 'barum'],
  Benevento: ['beneventi', 'beneventum'],
  Bergamo: ['pergami', 'pergamum'],
  Bobbio: ['bobii', 'bobium'],
  Bologna: ['bononie', 'bononiae', 'bononia'],
  Brescia: ['brixie', 'brixiae', 'brixia'],
  Chiavenna: ['clavenne', 'clavennae', 'clavenna'],
  Como: ['cumis', 'cumarum'],
  Corneto: ['corneti', 'cornetum', 'tarquinia'],
  Cortona: ['cortone', 'cortonae'],
  Crema: ['cremae'],
  Cremona: ['cremone', 'cremonae'],
  Ferrara: ['ferrarie', 'ferrariae', 'ferraria'],
  Fiesole: ['fesulis', 'fesularum'],
  Firenze: ['florentie', 'florentiae', 'florentia'],
  Genova: ['ianue', 'ianuae', 'janue', 'januae'],
  Lucca: ['lucae'],
  Mantova: ['mantue', 'mantuae', 'mantua'],
  Milano: ['mediolani', 'mediolanum', 'mediolano'],
  Modena: ['mutine', 'mutinae', 'mutina'],
  Monza: ['modoetie', 'modoetiae', 'modoetia'],
  Napoli: ['neapoli', 'neapolis', 'neapolim'],
  Novara: ['novarie', 'novariae', 'novaria'],
  Orvieto: ['urbeveteri', 'urbisveteris', 'urbs vetus'],
  Padova: ['padue', 'paduae', 'padua'],
  Parma: ['parme', 'parmae'],
  Pavia: ['papie', 'papiae', 'papia'],
  Piacenza: ['placentie', 'placentiae', 'placentia'],
  Piombino: ['plumbini', 'plumbinum'],
  Pisa: ['pisis', 'pisarum'],
  Pistoia: ['pistorii', 'pistorium', 'pistoria'],
  Ravenna: ['ravenne', 'ravennae'],
  Rimini: ['arimini', 'ariminum'],
  Roma: ['rome', 'romae'],
  Salerno: ['salerni', 'salernum'],
  Savona: ['saone', 'saonae', 'saona'],
  Siena: ['senis', 'senarum'],
  Torino: ['taurini', 'taurinum'],
  Tortona: ['terdone', 'terdonae', 'terdona'],
  Venezia: ['venetiis', 'venetiarum'],
  Vercelli: ['vercellis', 'vercellarum'],
  Verona: ['verone', 'veronae'],
  Vicenza: ['vincentie', 'vincentiae', 'vicentie', 'vicentiae'],
  Voghera: ['viquerie', 'viqueriae', 'viqueria'],
  Calabria: ['calabrie', 'calabriae'],
  Puglia: ['puglie', 'apulie', 'apuliae', 'apulia'],
  Sicilia: ['sicilie', 'siciliae']
};

const AV_MESI: { [k: string]: number } = {
  gennaio: 1, gennaro: 1, genn: 1, gen: 1, ianuarii: 1, januarii: 1, ian: 1,
  febbraio: 2, febbr: 2, feb: 2, februarii: 2,
  marzo: 3, mar: 3, martii: 3,
  aprile: 4, apr: 4, aprilis: 4,
  maggio: 5, magg: 5, mag: 5, maii: 5, madii: 5,
  giugno: 6, giu: 6, iunii: 6, junii: 6,
  luglio: 7, lug: 7, iulii: 7, julii: 7,
  agosto: 8, ago: 8, augusti: 8,
  settembre: 9, sett: 9, set: 9, septembris: 9,
  ottobre: 10, ott: 10, octobris: 10,
  novembre: 11, nov: 11, novembris: 11,
  dicembre: 12, dic: 12, decembris: 12
};

const AV_MESI_LATINI = ['[ij]anuari', 'februari', 'marti', 'april', 'ma(?:[ij]|di)', '[ij]uni', '[ij]uli', 'august',
  'septembr', 'oct[ou]br', 'novembr', 'decembr']
  .map((radice, i) => new RegExp('^' + radice + (i === 3 || i > 7 ? '(?:is|i|es)$' : '(?:[ij]|o|as)$')));

const AV_INDIZIONE = '(?:in(?:dict|dit|diz)ion[a-z]*|indictio|inditio|indiz\\b\\.?|ind\\b\\.?)';

const AV_SECOLO = /(?:sec\.?|secolo|s\.)\s*([ivxl]+)|(\b[ivxl]+)\s*(?:sec\.?|secolo)/;

const AV_FESTE = /\b(?:kalendas|kalendis|kal\b|kl\.|calende|cal\.|nonas|nonis|none|non\.|idus|idibus|idi|id\.)/;

const AV_SEGNI = /\b(?:((?:intrant|introeunt|incipient)(?:e|is)|entrante)|((?:exeunt|instant|astant|restant|stant)(?:e|is)|uscente)|((?:antepen|pen|terz)?ultim[oa]))\b/g;

const AV_ROMANI: { [k: string]: number } = {
  I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10,
  XI: 11, XII: 12, XIII: 13, XIV: 14, XV: 15, XVI: 16, XVII: 17, XVIII: 18,
  XIX: 19, XX: 20, XXI: 21
};

function avGiornoPrima(chiave: number): number {
  const anno = Math.floor(chiave / 10000);
  const mese = Math.floor((chiave % 10000) / 100);
  const giorno = chiave % 100;
  if (giorno > 1) return avChiaveData(anno, mese, giorno - 1);
  if (mese > 1) return avChiaveData(anno, mese - 1, avGiorniDelMese(anno, mese - 1));
  return avChiaveData(anno - 1, 12, 31);
}

function avGiornoDopo(chiave: number): number {
  const anno = Math.floor(chiave / 10000);
  const mese = Math.floor((chiave % 10000) / 100);
  const giorno = chiave % 100;
  if (giorno < avGiorniDelMese(anno, mese)) return avChiaveData(anno, mese, giorno + 1);
  if (mese < 12) return avChiaveData(anno, mese + 1, 1);
  return avChiaveData(anno + 1, 1, 1);
}

const AV_ANNO_MIN = 500;
const AV_ANNO_MAX = 2200;

function avGiorniDelMese(anno: number, mese: number): number {
  if (mese === 2) return anno % 4 === 0 && (anno <= 1582 || anno % 100 !== 0 || anno % 400 === 0) ? 29 : 28;
  return [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mese - 1] || 31;
}

function avChiaveData(anno: number, mese: number, giorno: number): number {
  return anno * 10000 + mese * 100 + giorno;
}

function avAnnoValido(n: number): boolean {
  return isFinite(n) && n >= AV_ANNO_MIN && n <= AV_ANNO_MAX;
}

function avNormalizza(testo: any): string {
  return String(testo === null || testo === undefined ? '' : testo)
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function avStileNoto(stile: any): string {
  return AV_STILI.indexOf(stile) >= 0 ? stile : '';
}

function avCorrezione(stile: string, mese: number, giorno: number): number {
  const inizio = AV_INIZIO_STILE[stile];
  if (!inizio) return 0;
  return inizio.scarto + (mese * 100 + giorno < inizio.md ? 1 : 0);
}

function avAnnoStile(anno: number, stile: string): { da: number; a: number } {
  const inizio = AV_INIZIO_STILE[stile];
  if (!inizio) return avAnnoIntero(anno);
  const da = (anno + inizio.scarto) * 10000 + inizio.md;
  return { da, a: avGiornoPrima(da + 10000) };
}

function avMeseStile(anno: number, mese: number, stile: string): { da: number; a: number } {
  const giorni = avGiorniDelMese(anno + avCorrezione(stile, mese, 1), mese);
  let da = Infinity;
  let a = -Infinity;
  for (let g = 1; g <= giorni; g++) {
    const chiave = avChiaveData(anno + avCorrezione(stile, mese, g), mese, g);
    da = Math.min(da, chiave);
    a = Math.max(a, chiave);
  }
  return { da, a };
}

function avRomano(parola: string): number {
  const p = parola.replace(/j/g, 'i');
  if (!p || !/^m{0,3}(cm|cd|d?c{0,4})(xc|xl|l?x{0,4})(ix|iv|v?i{0,4})$/.test(p)) return 0;
  const valori: { [k: string]: number } = { i: 1, v: 5, x: 10, l: 50, c: 100, d: 500, m: 1000 };
  let somma = 0;
  for (let i = 0; i < p.length; i++) somma += valori[p[i]] < (valori[p[i + 1]] || 0) ? -valori[p[i]] : valori[p[i]];
  return somma;
}

function avNumero(parola: string): number {
  return /^\d+$/.test(parola) ? Number(parola) : avRomano(parola);
}

function avStileScritto(t: string): { t: string; stile: string } {
  let stile = '';
  const resto = t.replace(
    /\b(?:(?:stile|st\.|more|modo)\s*(?:della\s+)?(fior(?:entin[a-z]*)?|florentin[a-z]*|pis(?:an[a-z]*)?|ven(?:et[a-z]*)?|modern[a-z]*|comun[a-z]*|bizantin[a-z]*|nativita)\b|(s\.\s?f\.)|(m\.\s?v\.))/g,
    (_tutto: string, nome: string, sf: string, mv: string) => {
      if (sf) stile = 'fiorentino';
      else if (mv) stile = 'veneto';
      else if (/^f/.test(nome)) stile = 'fiorentino';
      else if (/^pis/.test(nome)) stile = 'pisano';
      else if (/^ven/.test(nome)) stile = 'veneto';
      else if (/^bizantin/.test(nome)) stile = 'bizantino';
      else if (nome === 'nativita') stile = 'nativita';
      else stile = 'moderno';
      return ' ';
    });
  return { t: resto, stile };
}

function avEstraiIndizione(t: string): { t: string; indizione: number } {
  const dopo = new RegExp('\\b' + AV_INDIZIONE + '(?![a-z])\\s*(\\d{1,2}|[ivxlj]+)\\b').exec(t);
  const resto = dopo ? t.slice(dopo.index + dopo[0].length) : '';
  const seguito = /^\s*(?:-\s*\d{1,2}\s*)?(?:di\s+)?([a-z]+\.?)/.exec(resto);
  const ambiguo = /^[\/.]\d{1,2}[\/.]\d/.test(resto) ||
    !!seguito && (avMeseDaNome(seguito[1]) > 0 || /^(kal|kl\.|cal|non|id)/.test(seguito[1]));
  const prima = new RegExp('\\b(\\d{1,2}|[ivxlj]+)\\s+' + AV_INDIZIONE + '(?![a-z])').exec(t);
  const m = dopo && !(ambiguo && prima) ? dopo : prima;
  if (!m || !avNumero(m[1])) return { t, indizione: 0 };
  return { t: t.slice(0, m.index) + ' ' + t.slice(m.index + m[0].length), indizione: avNumero(m[1]) };
}

const AV_ORDINALI: [string, number][] = [
  ['prim', 1], ['secund|second', 2], ['terti|terci|terz', 3], ['quart', 4], ['quint', 5], ['sext|sest', 6],
  ['septim|settim', 7], ['octav|ottav', 8], ['non(?!e\\b)', 9], ['decim', 10], ['undecim|undicesim', 11],
  ['duodecim|dodicesim', 12], ['(?:terti|terci)[ao]decim|tredicesim', 13], ['quart[ao]decim|quattordicesim', 14],
  ['quint[ao]decim|quindicesim', 15], ['vicesim|vigesim|ventesim', 20], ['trigesim|tricesim|trentesim', 30]
];

function avOrdinali(t: string): string {
  const parole = (filtro: (n: number) => boolean) =>
    '(?:' + AV_ORDINALI.filter(o => filtro(o[1])).map(o => o[0]).join('|') + ')(?:am|um|a|o|e)\\b';
  const unita = parole(n => n < 10);
  const decine = parole(n => n % 10 === 0);
  const frase = '\\b(?:' + decine + '(?:\\s+(?:et\\s+)?' + unita + ')?|' +
    unita + '\\s+(?:et\\s+)?' + decine + '|' + parole(() => true) + ')';
  const cifre = (testo: string) => String(testo.split(/\s+/).reduce((somma, parola) => {
    const radice = parola.replace(/(am|um|a|o|e)$/, '');
    const voce = AV_ORDINALI.find(o => new RegExp('^(?:' + o[0] + ')$').test(radice));
    return somma + (voce ? voce[1] : 0);
  }, 0));
  return t
    .replace(new RegExp('(\\b' + AV_INDIZIONE + '\\s*)(' + frase + ')(?!\\s+meta)', 'g'),
      (_tutto: string, prima: string, ordinale: string) => prima + cifre(ordinale))
    .replace(new RegExp('(' + frase + ')(?=\\s+' + AV_INDIZIONE + '(?![a-z]))', 'g'), cifre)
    .replace(new RegExp(frase + '(?=\\s+(?:kalendas|kalendis|kal\\b|kl\\.|calende|cal\\.|nonas|nonis|none|non\\.|idus|idibus|idi|id\\.))', 'g'), cifre)
    .replace(new RegExp(frase + '(?=\\s+(di\\s+)?([a-z]{3,12}))', 'g'),
      (tutto: string, di: string, mese: string) =>
        !avMeseDaNome(mese) || (tutto === 'prima' && di) ? tutto : cifre(tutto));
}

function avPrepara(t: string): { t: string; latina: boolean; segno: string } {
  let latina = false;
  let segno = '';
  let parole = t
    .replace(/[°ºª]/g, '')
    .replace(/(?:\banno\s+)?\b(?:ab\s+incarnatione|a\s+nativitate)(?:\s+domini)?\b/g, ' ')
    .replace(/\bante\s+diem\b|\ba\.\s?d\./g, ' ')
    .replace(new RegExp('((?:\\b\\d{1,2}|\\b[ivxlj]+|a)\\s+' + AV_INDIZIONE + ')\\s*(?=[,;]|die\\b)', 'g'), '$1 | ')
    .replace(/\b(?:dell'\s?anno|anno(?:\s+domini)?|die|mensis|mense)\b/g, ' ')
    .replace(/[,;]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!AV_SECOLO.test(parole) && !AV_FESTE.test(parole) && (parole.match(/[a-z]{3,12}/g) || []).some(p => avMeseDaNome(p) > 0)) {
    parole = parole.replace(AV_SEGNI, (tutto: string, entra: string, esce: string, ultimo: string, qui: number, testo: string) => {
      if (ultimo) {
        const dopo = testo.slice(qui + tutto.length, qui + tutto.length + 20);
        const mese = /^\s*(?:di\s+)?([a-z]{3,12})/.exec(dopo);
        const prima = /([a-z]{3,12})\.?\s*$/.exec(testo.slice(Math.max(0, qui - 20), qui));
        if (!(mese && avMeseDaNome(mese[1])) && !(/^\s*(\d|$)/.test(dopo) && prima && avMeseDaNome(prima[1]))) return tutto;
        segno = 'ex';
        return /^(ante|terz)/.test(ultimo) ? '3' : /^pen/.test(ultimo) ? '2' : '1';
      }
      segno = entra ? 'in' : 'ex';
      if (!/^(entrante|uscente)$/.test(tutto)) latina = true;
      return ' ';
    });
  }
  const ordinato = avOrdinali(parole);
  if (ordinato !== parole) latina = true;
  const annoInCifre = (ordinato.match(/\b\d{3,4}\b/g) || []).some(n => avAnnoValido(Number(n)));
  const unito = annoInCifre ? ordinato : ordinato.replace(/\bm{1,3}\b(?:[. ]+(?!(?:di|idi?)\b)[ivxlcdmj]+\b)+\.?/g,
    (tutto: string, qui: number, testo: string) => {
      const gruppi = tutto.split(/[. ]+/).filter(g => g);
      const dopo = testo.slice(qui + tutto.length, qui + tutto.length + 20);
      const parola = /^ *(?:di )?([a-z]{3,12})/.exec(dopo);
      const ultimo = avRomano(gruppi[gruppi.length - 1]);
      const stacca = ultimo > 0 && ultimo <= 31 && (!!parola && avMeseDaNome(parola[1]) > 0 ||
        new RegExp('^ *(?:' + AV_FESTE.source + '|' + AV_INDIZIONE + ')').test(dopo));
      const coda = stacca ? ' ' + gruppi.pop() : '';
      const unita = gruppi.join('');
      const anno = avRomano(unita);
      if (unita.length < 3 || !avAnnoValido(anno)) return tutto;
      latina = true;
      return anno + coda;
    });
  const pulito = unito
    .replace(/\b[ivxlcdmj]{3,}\b/g, (parola) => {
      const n = avRomano(parola);
      if (annoInCifre || !avAnnoValido(n)) return parola;
      latina = true;
      return String(n);
    })
    .replace(/\b[ivxj]+\b/g, (parola: string, qui: number, testo: string) => {
      const n = avRomano(parola);
      if (!n || n > 31) return parola;
      const fine = qui + parola.length;
      const dopo = /^\s+(?:di\s+)?([a-z]{3,12})/.exec(testo.slice(fine, fine + 20));
      const prima = /\b([a-z]{3,12})\.?\s+$/.exec(testo.slice(Math.max(0, qui - 16), qui));
      if (!(dopo && avMeseDaNome(dopo[1])) &&
        !(prima && avMeseDaNome(prima[1]) && !/^\s*sec/.test(testo.slice(fine, fine + 8)))) return parola;
      latina = true;
      return String(n);
    });
  return { t: pulito, latina, segno };
}

function avCalende(t: string, stile: string): { data: AVGiornoLetto | null } | null {
  const m = /(?:\b(bis\s*(?:vi|sexto|6)|bissexto|pridie|prid\.?|pr\.|\d{1,2}|[ivxlj]+)\s+)?\b(kalendas|kalendis|kal\.?|kl\.|calende|cal\.|nonas|nonis|none|non\.|idus|idibus|idi|id\.)(?![a-z])\s*(?:di\s+)?([a-z]{3,12}\.?)/.exec(t);
  if (!m) return null;
  let mese = avMeseDaNome(m[3]);
  const mAnno = /\b(\d{3,4})\b/.exec(t.replace(m[0], ' '));
  if (!mese || !mAnno) return null;
  const nessuna = { data: null };
  if (!m[1] && /(cundo|tertio|quarto|quinto|sexto|septimo|octavo|nono|decimo|esim[oa])\s*$/.test(t.slice(0, m.index))) return nessuna;
  const anno = Number(mAnno[1]);
  const bis = /^bis/.test(m[1] || '');
  const n = !m[1] ? 1 : bis ? 6 : /^pr/.test(m[1]) ? 2 : avNumero(m[1]);
  if (!n) return nessuna;
  const lungo = [3, 5, 7, 10].indexOf(mese) >= 0;
  let giorno: number;
  if (/^(k|c)/.test(m[2])) {
    if (n === 1) return bis ? nessuna : { data: { anno, mese, giorno: 1 } };
    mese = mese === 1 ? 12 : mese - 1;
    const ultimo = avGiorniDelMese(anno + avCorrezione(stile, mese, 1), mese);
    if (bis && ultimo !== 29) return nessuna;
    giorno = bis ? 24 : (mese === 2 && n >= 7 ? 28 : ultimo) - (n - 2);
    if (giorno <= ([3, 5, 7, 10].indexOf(mese) >= 0 ? 15 : 13)) return nessuna;
  } else {
    const none = /^n/.test(m[2]);
    const base = none ? (lungo ? 7 : 5) : (lungo ? 15 : 13);
    giorno = base - (n - 1);
    if (bis || giorno < (none ? 2 : base - 7)) return nessuna;
  }
  return { data: { anno, mese, giorno } };
}

function avVuota(raw: string): AVIntervalloData {
  return {
    raw, da: null, a: null, qualificatore: 'nessuna', certa: false, riconosciuta: false,
    stile: '', stileScritto: '', indizione: 0, latina: false
  };
}

function avAnnoIntero(anno: number): { da: number; a: number } {
  return { da: avChiaveData(anno, 1, 1), a: avChiaveData(anno, 12, 31) };
}

function avSecolo(numero: number, parte: string): { da: number; a: number } | null {
  if (!isFinite(numero) || numero < 5 || numero > 22) return null;
  const primo = (numero - 1) * 100 + 1;
  const ultimo = numero * 100;
  if (parte === 'in') return { da: avChiaveData(primo, 1, 1), a: avChiaveData(primo + 24, 12, 31) };
  if (parte === 'ex') return { da: avChiaveData(ultimo - 24, 1, 1), a: avChiaveData(ultimo, 12, 31) };
  if (parte === 'med') return { da: avChiaveData(primo + 37, 1, 1), a: avChiaveData(primo + 62, 12, 31) };
  if (parte === 'prima') return { da: avChiaveData(primo, 1, 1), a: avChiaveData(primo + 49, 12, 31) };
  if (parte === 'seconda') return { da: avChiaveData(primo + 50, 1, 1), a: avChiaveData(ultimo, 12, 31) };
  return { da: avChiaveData(primo, 1, 1), a: avChiaveData(ultimo, 12, 31) };
}

function avMeseDaNome(nome: string): number {
  if (!nome) return 0;
  const pulito = nome.replace(/\./g, '');
  if (AV_MESI[pulito]) return AV_MESI[pulito];
  for (const chiave of Object.keys(AV_MESI)) {
    if (pulito.length >= 3 && chiave.indexOf(pulito) === 0) return AV_MESI[chiave];
  }
  return AV_MESI_LATINI.findIndex(forma => forma.test(pulito)) + 1;
}

function avEstremo(lato: string): { anno: number; mese: number; giorno: number } | null {
  const e = { anno: 0, mese: 0, giorno: 0 };
  for (const parola of lato.split(' ')) {
    const mese = avMeseDaNome(parola);
    const campo = mese ? 'mese' : /^\d{3,4}$/.test(parola) ? 'anno' : 'giorno';
    const valore = mese || avNumero(parola);
    if (!valore || e[campo]) return null;
    e[campo] = valore;
  }
  return e;
}

function avIntervallo(t: string, stile: string): { da: number; a: number } | null {
  const serie: string[][] = [[]];
  for (const parola of t.replace(/[-–—]/g, ' - ').split(' ')) {
    if (!parola || parola === 'di' || parola === 'il') continue;
    if (/^(-|e|et|a|al|\d{1,4}|[ivxj]+)$/.test(parola) || avMeseDaNome(parola)) serie[serie.length - 1].push(parola);
    else if (serie[serie.length - 1].length) serie.push([]);
  }
  const giorno = (anno: number, mese: number, g: number): { da: number; a: number } | null => {
    if (!avAnnoValido(anno)) return null;
    if (!g) return avMeseStile(anno, mese, stile);
    const corretto = anno + avCorrezione(stile, mese, g);
    const chiave = avChiaveData(corretto, mese, g);
    return g <= avGiorniDelMese(corretto, mese) ? { da: chiave, a: chiave } : null;
  };
  for (const parole of serie) {
    const lati = parole.join(' ').replace(/ (?:-|e|et|a|al)$/, '').split(/ (?:-|e|et|a|al) /);
    if (lati.length !== 2) continue;
    const x = avEstremo(lati[0]);
    const y = avEstremo(lati[1]);
    if (!x || !y || !x.giorno !== !y.giorno || (!y.mese && / \d{3,4}$/.test(lati[0]))) continue;
    const mx = x.mese || (x.giorno ? y.mese : 0);
    const my = y.mese || (y.giorno ? x.mese : 0);
    if (!mx || !my) continue;
    const ax = x.anno || y.anno;
    const ay = y.anno || x.anno;
    let primo = giorno(ax, mx, x.giorno);
    let secondo = giorno(ay, my, y.giorno);
    if (primo && secondo && primo.da > secondo.a && mx > my) {
      if (!x.anno) primo = giorno(ax - 1, mx, x.giorno);
      else if (!y.anno) secondo = giorno(ay + 1, my, y.giorno);
    }
    if (primo && secondo && primo.da <= secondo.a) return { da: primo.da, a: secondo.a };
  }
  return null;
}

function avGiornoMeseAnno(t: string): AVGiornoLetto | null {
  const dopoMese = /\b([a-z]{3,12}\.?)\s+(\d{1,2})\s+(\d{3,4})\b/.exec(t);
  let m = /(\b\d{1,2})\s*(?:di\s+)?([a-z]{3,12}\.?)\s+(\d{3,4})\b/.exec(t);
  if (m) {
    const mese = avMeseDaNome(m[2]);
    if (mese) return { anno: Number(m[3]), mese, giorno: Number(m[1]) };
  }
  m = /\b(\d{3,4})\s+([a-z]{3,12}\.?)\s+(\d{1,2})\b/.exec(t);
  if (m) {
    const mese = avMeseDaNome(m[2]);
    if (mese) return { anno: Number(m[1]), mese, giorno: Number(m[3]) };
  }
  m = /\b(\d{3,4})\s+(\d{1,2})\s+(?:di\s+)?([a-z]{3,12}\.?)/.exec(t);
  if (m) {
    const mese = avMeseDaNome(m[3]);
    if (mese) return { anno: Number(m[1]), mese, giorno: Number(m[2]) };
  }
  if (dopoMese) {
    const mese = avMeseDaNome(dopoMese[1]);
    if (mese) return { anno: Number(dopoMese[3]), mese, giorno: Number(dopoMese[2]) };
  }
  m = /\b(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{3,4})\b/.exec(t);
  if (m) return { anno: Number(m[3]), mese: Number(m[2]), giorno: Number(m[1]) };
  m = /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/.exec(t);
  if (m) return { anno: Number(m[1]), mese: Number(m[2]), giorno: Number(m[3]) };
  return null;
}

function avMeseAnno(t: string): { anno: number; mese: number } | null {
  let m = /\b([a-z]{3,12}\.?)\s+(\d{3,4})\b/.exec(t);
  if (m) {
    const mese = avMeseDaNome(m[1]);
    if (mese) return { anno: Number(m[2]), mese };
  }
  m = /\b(\d{3,4})\s+([a-z]{3,12}\.?)\b/.exec(t);
  if (m) {
    const mese = avMeseDaNome(m[2]);
    if (mese) return { anno: Number(m[1]), mese };
  }
  return null;
}

function avAnnoDoppio(t: string, stile: string): string | null {
  const moderno = /\b(\d{4})\s*[\[(]\s*(?:=\s*|ma\s+)?(\d{4})\s*[\])]/.exec(t);
  const m = moderno || /\b(\d{4})\s*[\/\-–—]\s*(\d{4}|\d{2})\b(?![\/.\-]\d)/.exec(t);
  if (!m) return null;
  const secondo = moderno ? Number(m[2]) : Number(m[1]) + 1;
  if (moderno ? Math.abs(secondo - Number(m[1])) !== 1 : Number(m[2]) !== (m[2].length === 2 ? secondo % 100 : secondo)) return null;
  const sostituito = t.slice(0, m.index) + secondo + t.slice(m.index + m[0].length);
  const calende = avCalende(sostituito, stile);
  const letta = calende ? calende.data : avGiornoMeseAnno(sostituito) || (moderno ? avMeseAnno(sostituito) : null);
  return letta ? sostituito : null;
}

function avLeggiData(testo: any, stileScelto?: string): AVLettura {
  const raw = String(testo === null || testo === undefined ? '' : testo);
  const data = avVuota(raw);
  const esito: AVLettura = { data, doppio: false, annoScritto: 0 };
  let t = avNormalizza(raw).replace(/’/g, "'");
  if (!t) return esito;

  if (/^(s\.?\s?d\.?|senza data|sine data|n\.?\s?d\.?)$/.test(t)) {
    data.riconosciuta = true;
    return esito;
  }

  const scritto = avStileScritto(t);
  const conIndizione = avPrepara(scritto.t);
  const senzaIndizione = avEstraiIndizione(conIndizione.t);
  t = senzaIndizione.t.replace(/\|/g, ' ').replace(/\s+/g, ' ').trim();
  data.stileScritto = scritto.stile;
  data.indizione = senzaIndizione.indizione;
  data.latina = conIndizione.latina;
  let stile = scritto.stile || avStileNoto(stileScelto);

  const doppio = avAnnoDoppio(t, stile);
  if (doppio) {
    t = doppio;
    stile = '';
    esito.doppio = true;
  }

  const mSec = AV_SECOLO.exec(t);
  if (mSec) {
    const numero = AV_ROMANI[String(mSec[1] || mSec[2]).toUpperCase()];
    let parte = '';
    if (/\bin(?:\.|izio)?\b|inizi/.test(t)) parte = 'in';
    else if (/\bex(?:\.|eunte)?\b|\bfine\b|\bultimi\b/.test(t)) parte = 'ex';
    else if (/\bmed(?:\.|io)?\b|\bmeta\b/.test(t) && !/prima meta|seconda meta/.test(t)) parte = 'med';
    if (/prima meta|1a meta|primi decenni/.test(t)) parte = 'prima';
    if (/seconda meta|2a meta|ultimi decenni/.test(t)) parte = 'seconda';
    const intervallo = avSecolo(numero, parte);
    if (intervallo) {
      Object.assign(data, { da: intervallo.da, a: intervallo.a, qualificatore: 'secolo', riconosciuta: true });
      return esito;
    }
  }

  const calende = avCalende(t, stile);
  let gma = calende ? calende.data : avGiornoMeseAnno(t);
  if (calende && calende.data) data.latina = true;
  let soloMese: AVGiornoLetto | null = null;
  const segno = conIndizione.segno;
  if (segno && gma && !calende && gma.mese >= 1 && gma.mese <= 12) {
    const lungo = avGiorniDelMese(gma.anno + avCorrezione(stile, gma.mese, 1), gma.mese);
    const limite = segno === 'ex' ? 15 : gma.mese === 2 ? 14 : lungo === 30 ? 15 : 16;
    if (gma.giorno > limite) {
      soloMese = gma;
      gma = null;
    } else if (segno === 'ex') gma = { anno: gma.anno, mese: gma.mese, giorno: lungo - gma.giorno + 1 };
  }

  const circa = /\b(c|ca|circ|circa|verso|intorno)\b\.?/.test(t) || /^c\.\s*\d/.test(t);
  const ante = /\b(ante|prima del|prima di|anteriore al?)\b/.test(t);
  const post = /\b(post|dopo il|dopo di|posteriore al?)\b/.test(t);
  const chiudi = (da: number, a: number, qualificatore: string): AVLettura => {
    data.riconosciuta = true;
    data.stile = stile;
    if (ante) Object.assign(data, { a: avGiornoPrima(da), qualificatore: 'ante' });
    else if (post) Object.assign(data, { da: avGiornoDopo(a), qualificatore: 'post' });
    else Object.assign(data, { da, a, qualificatore: circa ? 'circa' : qualificatore, certa: !circa });
    return esito;
  };

  const tratto = !segno && !calende && !ante && !post ? avIntervallo(t, stile) : null;
  if (tratto) {
    Object.assign(data, { da: tratto.da, a: tratto.a, qualificatore: 'intervallo', riconosciuta: true, stile });
    return esito;
  }

  const mFra = /\b(\d{3,4})\s*(?:-|\/|–|—|\s+e\s+il\s+|\s+e\s+|\s+al\s+)\s*(\d{2,4})\b/.exec(t);
  if (mFra && !gma) {
    const a1 = Number(mFra[1]);
    let a2 = Number(mFra[2]);
    if (a2 < 100 && a1 >= 100) a2 = Math.floor(a1 / 100) * 100 + a2;
    if (avAnnoValido(a1) && avAnnoValido(a2) && a2 >= a1) {
      Object.assign(data, {
        da: avAnnoStile(a1, stile).da, a: avAnnoStile(a2, stile).a,
        qualificatore: 'intervallo', riconosciuta: true, stile
      });
      return esito;
    }
  }

  if (gma && avAnnoValido(gma.anno) && gma.mese >= 1 && gma.mese <= 12 && gma.giorno >= 1) {
    const anno = gma.anno + avCorrezione(stile, gma.mese, gma.giorno);
    if (gma.giorno <= avGiorniDelMese(anno, gma.mese)) {
      const chiave = avChiaveData(anno, gma.mese, gma.giorno);
      esito.annoScritto = gma.anno;
      return chiudi(chiave, chiave, 'esatta');
    }
  }

  const ma = soloMese || avMeseAnno(t);
  if (ma && avAnnoValido(ma.anno) && ma.mese >= 1 && ma.mese <= 12) {
    const mese = avMeseStile(ma.anno, ma.mese, stile);
    return chiudi(mese.da, mese.a, 'anno');
  }

  const mAnno = /\b(\d{3,4})\b/.exec(t);
  if (mAnno) {
    const anno = Number(mAnno[1]);
    if (avAnnoValido(anno)) {
      const intero = avAnnoStile(anno, stile);
      return chiudi(intero.da, intero.a, 'anno');
    }
  }

  data.latina = false;
  data.indizione = 0;
  return esito;
}

function avAnalizzaData(testo: any, stile?: string): AVIntervalloData {
  return avLeggiData(testo, stile).data;
}

const AV_CACHE_DATE = new Map<string, AVIntervalloData>();
const AV_CACHE_MAX = 5000;

function avData(testo: any, stile?: string): AVIntervalloData {
  const raw = String(testo === null || testo === undefined ? '' : testo);
  const chiave = avStileNoto(stile) + '\u0000' + raw;
  const memo = AV_CACHE_DATE.get(chiave);
  if (memo) return memo;
  const esito = avAnalizzaData(raw, stile);
  if (AV_CACHE_DATE.size >= AV_CACHE_MAX) AV_CACHE_DATE.clear();
  AV_CACHE_DATE.set(chiave, esito);
  return esito;
}

function avChiaveOrdinamento(testo: any, stile?: string): number | null {
  const d = avData(testo, stile);
  if (!d.riconosciuta) return null;
  if (d.da !== null) return d.da;
  if (d.a !== null) return d.a;
  return null;
}

function avNelPeriodo(testo: any, daAnno: any, aAnno: any, stile?: string): boolean {
  const d = avData(testo, stile);
  if (!d.riconosciuta || (d.da === null && d.a === null)) return false;
  const da = daAnno === '' || daAnno === null || daAnno === undefined ? null : Number(daAnno);
  const a = aAnno === '' || aAnno === null || aAnno === undefined ? null : Number(aAnno);
  const inizio = d.da !== null ? d.da : -Infinity;
  const fine = d.a !== null ? d.a : Infinity;
  if (da !== null && isFinite(da) && fine < avChiaveData(da, 1, 1)) return false;
  if (a !== null && isFinite(a) && inizio > avChiaveData(a, 12, 31)) return false;
  return true;
}

function avAnnoDi(chiave: number | null): number | null {
  return chiave === null ? null : Math.floor(chiave / 10000);
}

function avIndizioni(chiave: number): { romana: number; natalizia: number; usi: { [k: string]: number } } {
  const md = chiave % 10000;
  const romana = (Math.floor(chiave / 10000) + 3) % 15 || 15;
  const piu = romana % 15 + 1;
  const meno = (romana + 13) % 15 + 1;
  return {
    romana,
    natalizia: md >= 1225 ? piu : romana,
    usi: {
      greca: md >= 901 ? piu : romana,
      senese: md >= 908 ? piu : romana,
      bedana: md >= 924 ? piu : romana,
      genovese: md < 924 ? meno : romana
    }
  };
}

function avTornaIndizione(numero: number, chiave: number): boolean {
  const i = avIndizioni(chiave);
  return [i.romana, i.natalizia].concat(Object.keys(i.usi).map(k => i.usi[k])).indexOf(numero) >= 0;
}

function avVerificaIndizione(testo: any, stile?: string): { numero: number; esito: string; sistemi: string[]; romana: number; altre: number[] } | null {
  const d = avData(testo, stile);
  if (!d.indizione || d.da === null || d.a === null || d.a - d.da >= 20000) return null;
  const da = d.da;
  const a = d.a;
  const giorni = [da, a];
  for (let anno = Math.floor(da / 10000); anno <= Math.floor(a / 10000); anno++) {
    for (const md of [101, 831, 901, 907, 908, 923, 924, 1224, 1225, 1231]) {
      const chiave = anno * 10000 + md;
      if (chiave > da && chiave < a) giorni.push(chiave);
    }
  }
  const tutte = giorni.map(avIndizioni);
  const romana = tutte[0].romana;
  const sistemi = ['greca', 'senese', 'bedana', 'genovese'].filter(k => tutte.some(i => i.usi[k] === d.indizione));
  const eRomana = tutte.some(i => i.romana === d.indizione || i.natalizia === d.indizione);
  const altre: number[] = [];
  for (const i of tutte) {
    for (const n of [i.natalizia].concat(Object.keys(i.usi).map(k => i.usi[k]))) {
      if (n !== romana && altre.indexOf(n) < 0) altre.push(n);
    }
  }
  return {
    numero: d.indizione,
    esito: eRomana ? 'romana' : sistemi.length ? 'altra' : 'errata',
    sistemi: eRomana ? [] : sistemi,
    romana,
    altre: altre.sort((x, y) => x - y)
  };
}

function avStiliDelLuogo(luoghi: string[], anno: number) {
  for (const luogo of luoghi || []) {
    const testo = avNormalizza(luogo).replace(/’/g, "'")
      .replace(/\bmassa (?:marittima|lombarda|fermana|martana|finalese|lubrense|e cozzile|di somma|d'albe)\b/g, ' ');
    const voci = AV_CITTA_STILE.filter(c => anno >= c.da && anno <= c.al &&
      [c.nome.toLowerCase()].concat(AV_FORME_CITTA[c.nome] || []).some(forma =>
        new RegExp('(^|[^a-z])' + forma.replace(/\./g, '\\.') + '($|[^a-z])').test(testo)));
    if (voci.length) return voci.filter(c => c.nome === voci[0].nome);
  }
  return [];
}

function avSuggerimentoStile(testo: any, stile: string, luoghi: string[]) {
  if (avStileNoto(stile)) return null;
  const letta = avLeggiData(testo);
  const d = letta.data;
  if (d.stileScritto || letta.doppio || d.da === null || d.da !== d.a) return null;
  const citta = avStiliDelLuogo(luoghi, letta.annoScritto).find(c => avData(testo, c.stile).da !== d.da);
  if (!citta) return null;
  const chiave = avData(testo, citta.stile).da;
  if (chiave === null) return null;
  return {
    stile: citta.stile,
    citta: citta.nome,
    regione: !!citta.regione,
    periodo: { it: citta.it, en: citta.en },
    pagina: citta.pagina,
    chiave,
    indizioneConferma: !!d.indizione && avTornaIndizione(d.indizione, chiave) && !avTornaIndizione(d.indizione, d.da),
    indizioneSenza: avIndizioni(d.da).romana
  };
}

const ArchiViewData = {
  analizza: avData,
  analizzaSenzaCache: avAnalizzaData,
  chiaveOrdinamento: avChiaveOrdinamento,
  nelPeriodo: avNelPeriodo,
  verificaIndizione: avVerificaIndizione,
  suggerimentoStile: avSuggerimentoStile,
  annoDi: avAnnoDi,
  chiaveData: avChiaveData,
  secolo: avSecolo,
  STILI: AV_STILI,
  ANNO_MIN: AV_ANNO_MIN,
  ANNO_MAX: AV_ANNO_MAX
};

const avModuloCjsData = typeof module !== 'undefined' ? module : null;
if (avModuloCjsData && avModuloCjsData.exports) avModuloCjsData.exports = ArchiViewData;
if (typeof window !== 'undefined') (window as any).DataStorica = ArchiViewData;
