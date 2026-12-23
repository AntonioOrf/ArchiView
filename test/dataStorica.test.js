const assert = require('assert');
const D = require('../out/shared/dataStorica');

function letta(testo) {
  const d = D.analizza(testo);
  return [d.da, d.a, d.qualificatore, d.riconosciuta];
}

{
  for (const forma of ['12 maggio 1340', '12 magg. 1340', '12 di maggio 1340', '1340 maggio 12',
                       '12/5/1340', '12-05-1340', '1340-05-12']) {
    assert.deepStrictEqual(letta(forma), [13400512, 13400512, 'esatta', true], forma);
  }
  assert.deepStrictEqual(letta('12 maii 1340'), [13400512, 13400512, 'esatta', true]);
  assert.deepStrictEqual(letta('31 aprile 1340'), [13400401, 13400430, 'anno', true]);
}

{
  assert.deepStrictEqual(letta('1340'), [13400101, 13401231, 'anno', true]);
  assert.deepStrictEqual(letta('maggio 1340'), [13400501, 13400531, 'anno', true]);
  assert.deepStrictEqual(letta('1340 maggio'), [13400501, 13400531, 'anno', true]);
  assert.strictEqual(D.analizza('febbraio 1340').a, 13400229);
  assert.strictEqual(D.analizza('febbraio 1341').a, 13410228);
}

{
  for (const forma of ['c. 1340', 'ca. 1340', 'circa 1340', 'verso il 1340', 'intorno al 1340']) {
    const d = D.analizza(forma);
    assert.strictEqual(d.qualificatore, 'circa', forma);
    assert.strictEqual(d.certa, false, forma);
    assert.deepStrictEqual([d.da, d.a], [13400101, 13401231], forma);
  }
  assert.strictEqual(D.analizza('12 maggio 1340').certa, true);
}

{
  assert.deepStrictEqual(letta('ante 1350'), [null, 13491231, 'ante', true]);
  assert.deepStrictEqual(letta('prima del 1350'), [null, 13491231, 'ante', true]);
  assert.deepStrictEqual(letta('post 1340'), [13410101, null, 'post', true]);
  assert.deepStrictEqual(letta('dopo il 1340'), [13410101, null, 'post', true]);
  assert.deepStrictEqual(letta('ante 1 maggio 1340'), [null, 13400430, 'ante', true]);
  assert.deepStrictEqual(letta('post 31 dicembre 1340'), [13410101, null, 'post', true]);
}

{
  assert.deepStrictEqual(letta('1340-1345'), [13400101, 13451231, 'intervallo', true]);
  assert.deepStrictEqual(letta('1340/1345'), [13400101, 13451231, 'intervallo', true]);
  assert.deepStrictEqual(letta('tra il 1340 e il 1345'), [13400101, 13451231, 'intervallo', true]);
  assert.deepStrictEqual(letta('1340-45'), [13400101, 13451231, 'intervallo', true]);
  assert.strictEqual(D.analizza('1345-1340').qualificatore, 'anno');
}

{
  assert.deepStrictEqual(letta('sec. XIV'), [13010101, 14001231, 'secolo', true]);
  assert.deepStrictEqual(letta('XIV secolo'), [13010101, 14001231, 'secolo', true]);
  assert.deepStrictEqual(letta('sec. XIV in.'), [13010101, 13251231, 'secolo', true]);
  assert.deepStrictEqual(letta('sec. XIV ex.'), [13760101, 14001231, 'secolo', true]);
  assert.deepStrictEqual(letta('prima meta del sec. XIV'), [13010101, 13501231, 'secolo', true]);
  assert.deepStrictEqual(letta('seconda metà del sec. XIV'), [13510101, 14001231, 'secolo', true]);
  assert.deepStrictEqual(letta('metà sec. XIV'), [13380101, 13631231, 'secolo', true]);
  assert.strictEqual(D.analizza('sec. XIV').certa, false, 'un secolo non è mai una data certa');
}

{
  for (const testo of ['pergamena', 'reg. 4520', 'n. 12', '', '   ', 'ASP 1']) {
    assert.strictEqual(D.analizza(testo).riconosciuta, false, JSON.stringify(testo));
    assert.strictEqual(D.chiaveOrdinamento(testo), null, JSON.stringify(testo));
  }
  assert.strictEqual(D.analizza('4520').riconosciuta, false);
  const sd = D.analizza('s.d.');
  assert.strictEqual(sd.riconosciuta, true);
  assert.deepStrictEqual([sd.da, sd.a], [null, null]);
  assert.strictEqual(D.chiaveOrdinamento('s.d.'), null, 'senza data resta in coda');
}

{
  const date = ['12 maggio 1340', '3 aprile 1290', 'sec. XIV', 'c. 1400', 'pergamena', 'ante 1200'];
  const ordinate = date.slice().sort((a, b) => {
    const ka = D.chiaveOrdinamento(a), kb = D.chiaveOrdinamento(b);
    if (ka === null && kb === null) return 0;
    if (ka === null) return 1;
    if (kb === null) return -1;
    return ka - kb;
  });
  assert.deepStrictEqual(ordinate, ['ante 1200', '3 aprile 1290', 'sec. XIV', '12 maggio 1340', 'c. 1400', 'pergamena']);
  assert.strictEqual(D.chiaveOrdinamento('ante 1200'), 11991231);
}

{
  assert.strictEqual(D.nelPeriodo('12 maggio 1340', 1300, 1400), true);
  assert.strictEqual(D.nelPeriodo('12 maggio 1340', 1400, 1500), false);
  assert.strictEqual(D.nelPeriodo('1290-1310', 1301, 1400), true);
  assert.strictEqual(D.nelPeriodo('sec. XIV', 1301, 1400), true);
  assert.strictEqual(D.nelPeriodo('sec. XV', 1301, 1400), false);
  assert.strictEqual(D.nelPeriodo('1340', 1350, ''), false);
  assert.strictEqual(D.nelPeriodo('1340', '', 1350), true);
  assert.strictEqual(D.nelPeriodo('post 1340', '', 1300), false, 'dopo il 1340 non è prima del 1300');
  assert.strictEqual(D.nelPeriodo('post 1340', 1500, ''), true, 'dopo il 1340 può essere nel 1500');
  assert.strictEqual(D.nelPeriodo('pergamena', 1301, 1400), false);
  assert.strictEqual(D.nelPeriodo('s.d.', 1301, 1400), false);
}

{
  const a = D.analizza('c. 1340');
  const b = D.analizza('c. 1340');
  assert.deepStrictEqual(a, b);
  assert.deepStrictEqual(a, D.analizzaSenzaCache('c. 1340'));
  assert.strictEqual(D.analizza('Sec. XIV In.').raw, 'Sec. XIV In.');
  assert.strictEqual(D.annoDi(13400512), 1340);
  assert.strictEqual(D.annoDi(null), null);
}

function giorno(testo, chiave, stile) {
  const d = D.analizza(testo, stile);
  assert.deepStrictEqual([d.da, d.a, d.riconosciuta], [chiave, chiave, true], testo + ' ' + (stile || ''));
}

function estremi(testo, stile, da, a) {
  const d = D.analizza(testo, stile);
  assert.deepStrictEqual([d.da, d.a], [da, a], testo + ' ' + stile);
}

{
  for (const [testo, chiave] of [
    ['III kalendas maii 1290', 12900429], ['idibus martii 1290', 12900315],
    ['VI kalendas martii 1290', 12900224], ['VI kalendas martii 1292', 12920225],
    ['VII kal. martii 1292', 12920223], ['pridie kal. martii 1292', 12920229],
    ['bis VI kalendas martii 1292', 12920224], ['bissexto kalendas martii 1292', 12920224],
    ['XVIII kalendas februarii 1290', 12900115], ['XV kalendas ianuarii 1290', 12901218],
    ['kalendis ianuarii 1290', 12900101], ['XVII kal. aprilis 1290', 12900316],
    ['VIII idus octobris 1290', 12901008], ['ante diem III kalendas maii 1290', 12900429],
    ['a. d. III kal. maii 1290', 12900429], ['1290, III kal. maii', 12900429],
    ['MCCLXXXX, III kal. mensis maii', 12900429]
  ]) {
    giorno(testo, chiave);
    assert.strictEqual(D.analizza(testo).latina, true, testo);
  }
  assert.strictEqual(D.analizza('ante diem III kalendas maii 1290').qualificatore, 'esatta');
  assert.strictEqual(D.analizza('12 maggio 1340').latina, false);
  for (const testo of ['XXV kalendas maii 1290', 'X nonas maii 1290', 'duodevicesimo kalendas maii 1290']) {
    estremi(testo, '', 12900501, 12900531);
  }
}

{
  const nomi = ['ianuarii', 'februarii', 'martii', 'aprilis', 'maii', 'iunii',
                'iulii', 'augusti', 'septembris', 'octobris', 'novembris', 'decembris'];
  const romani = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X',
                  'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX'];
  const conta = (n, festa, m) => (n === 2 ? 'pridie' : romani[n]) + ' ' + festa + ' ' + nomi[m - 1];
  const latino = (anno, m, g) => {
    const ultimo = new Date(Date.UTC(anno, m, 0)).getUTCDate();
    const none = [3, 5, 7, 10].includes(m) ? 7 : 5;
    if (g === 1) return 'kalendis ' + nomi[m - 1];
    if (g < none) return conta(none - g + 1, 'nonas', m);
    if (g === none) return 'nonis ' + nomi[m - 1];
    if (g < none + 8) return conta(none + 9 - g, 'idus', m);
    if (g === none + 8) return 'idibus ' + nomi[m - 1];
    const dopo = m % 12 + 1;
    if (m === 2 && ultimo === 29) {
      if (g === 24) return 'bis VI kalendas martii';
      if (g < 24) return conta(30 - g, 'kalendas', 3);
    }
    return conta(ultimo - g + 2, 'kalendas', dopo);
  };
  let contati = 0;
  for (const [anno, mesi] of [[1290, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]], [1292, [2]]]) {
    for (const m of mesi) {
      for (let g = 1; g <= new Date(Date.UTC(anno, m, 0)).getUTCDate(); g++) {
        giorno(latino(anno, m, g) + ' ' + anno, anno * 10000 + m * 100 + g);
        contati++;
      }
    }
  }
  assert.strictEqual(contati, 365 + 29);
}

{
  for (const testo of ['die 5 mensis februarii 1290', 'MCCLXXXX die V mensis februarii',
                       '1290, die V mensis februarii', '1290, 5 febbraio', '5 febbraio, 1290',
                       'anno domini 1290 die V februarii', '1290 februarii V']) {
    giorno(testo, 12900205);
  }
  giorno('xiiij aprilis mccclxviiij', 13690414);
  giorno('29 febbraio 1300', 13000229);
  estremi('MCCCXXXXVIIII', '', 13490101, 13491231);
  assert.strictEqual(D.analizza('MCCCXXXXVIIII').latina, true);
  assert.strictEqual(D.analizza('sec. XIV').latina, false);
}

{
  giorno('5 febbraio 1290', 12910205, 'fiorentino');
  for (const testo of ['5 febbraio 1290 stile fiorentino', '5 febbraio 1290 s.f.', '5 febbraio 1290, more veneto',
                       '5 febbraio 1290 m.v.', '5 febbraio 1290, st. florentino',
                       '5 febbraio 1290 (st. fior.)', '5 febbraio 1290, st. ven.']) {
    giorno(testo, 12910205, 'pisano');
    assert.ok(D.analizza(testo, 'pisano').stileScritto, testo);
  }
  assert.strictEqual(D.analizza('5 febbraio 1290 s. f.').stile, 'fiorentino');
  assert.strictEqual(D.analizza('26 dicembre 1310, stile della natività').stile, 'nativita');
  for (const testo of ['5 febbraio 1290/91', '5 febbraio 1290/1291', '5 febbraio 1290-91']) {
    giorno(testo, 12910205, 'fiorentino');
    assert.strictEqual(D.analizza(testo, 'fiorentino').stile, '', testo);
  }
  giorno('1311-12-05', 13111205);
  giorno('3 giugno 1290', 12890603, 'pisano');
  giorno('26 dicembre 1310', 13091226, 'nativita');
  giorno('29 febbraio 1299', 13000229, 'veneto');
  estremi('1290', 'fiorentino', 12900325, 12910324);
  estremi('1290', 'pisano', 12890325, 12900324);
  estremi('1291', 'veneto', 12910301, 12920229);
  estremi('1290', 'bizantino', 12890901, 12900831);
  estremi('1290', 'nativita', 12891225, 12901224);
  estremi('1290', 'moderno', 12900101, 12901231);
  estremi('marzo 1290', 'fiorentino', 12900325, 12910324);
  estremi('marzo 1290', 'pisano', 12890325, 12900324);
  estremi('dicembre 1290', 'nativita', 12891225, 12901224);
  estremi('maggio 1290', 'fiorentino', 12900501, 12900531);
  estremi('1340-1345', 'fiorentino', 13400325, 13460324);
  estremi('ante 1350', 'fiorentino', null, 13500324);
  estremi('sec. XIV', 'fiorentino', 13010101, 14001231);
  assert.strictEqual(D.analizza('sec. XIV', 'fiorentino').stile, '');
  assert.strictEqual(D.analizza('5 febbraio 1290, ab incarnatione').stile, '');
  assert.strictEqual(D.analizza('5 febbraio 1290, a nativitate domini').stileScritto, '');
  giorno('5 febbraio 1290, ab incarnatione', 12900205);
  assert.strictEqual(D.analizza('5 febbraio 1290', 'boh').stile, '');
  assert.deepStrictEqual(D.STILI, ['moderno', 'fiorentino', 'pisano', 'veneto', 'nativita', 'bizantino']);
}

{
  assert.strictEqual(D.analizza('7 gennaio 1290').da, 12900107);
  assert.strictEqual(D.analizza('7 gennaio 1290', 'fiorentino').da, 12910107);
  assert.strictEqual(D.analizza('7 gennaio 1290').da, 12900107);
  assert.strictEqual(D.chiaveOrdinamento('7 gennaio 1290', 'veneto'), 12910107);
  assert.strictEqual(D.nelPeriodo('7 gennaio 1290', 1291, 1291, 'fiorentino'), true);
  assert.strictEqual(D.nelPeriodo('7 gennaio 1290', 1291, 1291), false);
  assert.deepStrictEqual(D.analizza('1290', 'pisano'), D.analizzaSenzaCache('1290', 'pisano'));
}

{
  const v = (testo, stile) => D.verificaIndizione(testo, stile);
  assert.strictEqual(D.analizza('1464, indizione XI').indizione, 11);
  assert.strictEqual(D.analizza('4 luglio 1464 XI indizione').indizione, 11);
  assert.strictEqual(D.analizza('1290, indictione IIII').indizione, 4);
  assert.strictEqual(D.analizza('1290, ind. iij').indizione, 3);
  assert.strictEqual(D.analizza('III indictione V kal. maii 1290').indizione, 3);
  estremi('1464, indizione XI', '', 14640101, 14641231);
  assert.deepStrictEqual(v('4 luglio 1464, indizione XI'),
    { numero: 11, esito: 'altra', sistemi: ['genovese'], romana: 12, altre: [11] });
  assert.strictEqual(v('17 novembre 1447, indictione X').esito, 'romana');
  const greche = v('17 novembre 1447, indictione XI');
  assert.deepStrictEqual([greche.esito, greche.sistemi], ['altra', ['greca', 'senese', 'bedana']]);
  assert.strictEqual(v('20 marzo 1781, indizione XV', 'fiorentino').esito, 'romana');
  assert.deepStrictEqual(v('12 maggio 1340, indizione X'),
    { numero: 10, esito: 'errata', sistemi: [], romana: 8, altre: [7] });
  assert.notStrictEqual(v('1340, ind. VII').esito, 'errata');
  assert.strictEqual(v('26 dicembre 1340, ind. IX').esito, 'romana');
  assert.strictEqual(v('12 maggio 1340, ind. XX').esito, 'errata');
  assert.strictEqual(v('12 maggio 1340'), null);
  assert.strictEqual(v('ante 1340, ind. VIII'), null);
  assert.strictEqual(v('1340-1345, ind. VIII'), null);
}

{
  const s = (testo, luoghi, stile) => D.suggerimentoStile(testo, stile || '', luoghi);
  assert.deepStrictEqual(s('5 febbraio 1290, indizione IV', ['Firenze']), {
    stile: 'fiorentino', citta: 'Firenze', regione: false,
    periodo: { it: 'dal X secolo al 1749', en: 'from the 10th century to 1749' },
    pagina: 13, chiave: 12910205, indizioneConferma: true, indizioneSenza: 3
  });
  assert.strictEqual(s('8 giugno 1290', ['Firenze']), null);
  assert.strictEqual(s('1290', ['Firenze']), null);
  assert.strictEqual(s('3 giugno 1290', ['Pisa']).stile, 'pisano');
  assert.strictEqual(s('5 febbraio 1290', ['in burgo pisano']), null);
  assert.strictEqual(s('5 febbraio 1290', ['', 'Curia di Siena']).citta, 'Siena');
  assert.strictEqual(s('3 giugno 1300', ['San Miniato']).stile, 'pisano');
  assert.strictEqual(s('5 febbraio 1400', ['S. Miniato']).stile, 'fiorentino');
  assert.strictEqual(s('5 febbraio 1290', ["Colle di Val d\u2019Elsa"]).citta, "Colle di Val d'Elsa");
  assert.strictEqual(s('5 febbraio 1290', ['Firenze'], 'moderno'), null);
  assert.strictEqual(s('5 febbraio 1290 stile moderno', ['Firenze']), null);
  assert.strictEqual(s('5 febbraio 1290/91', ['Firenze']), null);
  assert.strictEqual(s('5 febbraio 1290', []), null);

  for (const [testo, luogo, citta, stile, pagina] of [
    ['26 dicembre 1300', 'Arezzo', 'Arezzo', 'nativita', 11],
    ['5 febbraio 1150', 'Benevento', 'Benevento', 'veneto', 12],
    ['3 giugno 1250', 'Bergamo', 'Bergamo', 'pisano', 12],
    ['26 dicembre 1350', 'Bergamo', 'Bergamo', 'nativita', 12],
    ['3 giugno 1050', 'Bobbio', 'Bobbio', 'pisano', 12],
    ['5 febbraio 1100', 'Bologna', 'Bologna', 'fiorentino', 12],
    ['26 dicembre 1100', 'Bologna', 'Bologna', 'nativita', 12],
    ['5 febbraio 1400', 'Borgonovo', 'Borgonovo', 'fiorentino', 12],
    ['26 dicembre 1300', 'Chiavenna', 'Chiavenna', 'nativita', 12],
    ['26 dicembre 1350', 'Como', 'Como', 'nativita', 12],
    ['3 giugno 1200', 'Tarquinia', 'Corneto', 'pisano', 12],
    ['5 febbraio 1420', 'Cortona', 'Cortona', 'fiorentino', 12],
    ['26 dicembre 1400', 'Gallarate', 'Gallarate', 'nativita', 13],
    ['26 dicembre 1400', 'Guastalla', 'Guastalla', 'nativita', 13],
    ['3 giugno 950', 'Lodi', 'Lodi', 'pisano', 13],
    ['26 dicembre 1476', 'Lodi', 'Lodi', 'nativita', 13],
    ['5 febbraio 1150', 'Lucca', 'Lucca', 'fiorentino', 13],
    ['5 febbraio 1150', 'Mantova', 'Mantova', 'fiorentino', 13],
    ['26 dicembre 1300', 'Mantova', 'Mantova', 'nativita', 13],
    ['26 dicembre 1300', 'Massa', 'Massa', 'nativita', 13],
    ['3 giugno 900', 'Milano', 'Milano', 'pisano', 13],
    ['26 dicembre 1600', 'Milano', 'Milano', 'nativita', 13],
    ['26 dicembre 1260', 'Napoli', 'Napoli', 'nativita', 13],
    ['5 febbraio 1300', 'Napoli', 'Napoli', 'fiorentino', 13],
    ['26 dicembre 1300', 'Orvieto', 'Orvieto', 'nativita', 14],
    ['3 giugno 1050', 'Padova', 'Padova', 'pisano', 14],
    ['5 febbraio 1000', 'Parma', 'Parma', 'fiorentino', 14],
    ['26 dicembre 1650', 'Piacenza', 'Piacenza', 'nativita', 14],
    ['3 giugno 1350', 'Piombino', 'Piombino', 'pisano', 14],
    ['26 dicembre 1300', 'Pistoia', 'Pistoia', 'nativita', 14],
    ['26 dicembre 1400', 'Pizzighettone', 'Pizzighettone', 'nativita', 14],
    ['5 febbraio 1300', 'Pontremoli', 'Pontremoli', 'fiorentino', 14],
    ['26 dicembre 1300', 'Pontremoli', 'Pontremoli', 'nativita', 14],
    ['5 febbraio 1150', 'Reggio Emilia', 'Reggio Emilia', 'fiorentino', 15],
    ['26 dicembre 1300', 'Roma', 'Roma', 'nativita', 15],
    ['5 febbraio 1300', 'Salerno', 'Salerno', 'fiorentino', 15],
    ['26 dicembre 1400', 'La Spezia', 'Spezia', 'nativita', 15],
    ['5 febbraio 1150', 'Torino', 'Torino', 'fiorentino', 16],
    ['3 ottobre 1300', 'Cosenza, Calabria', 'Calabria', 'bizantino', 12],
    ['26 dicembre 1300', 'Liguria', 'Liguria', 'nativita', 13],
    ['3 ottobre 1300', 'Puglie', 'Puglia', 'bizantino', 14],
    ['5 febbraio 1300', 'Sicilia', 'Sicilia', 'fiorentino', 15],
    ['26 dicembre 1300', 'Sicilia', 'Sicilia', 'nativita', 15],
    ['5 febbraio 1290', 'Actum Florentie', 'Firenze', 'fiorentino', 13],
    ['3 giugno 1290', 'Pisis', 'Pisa', 'pisano', 14],
    ['26 dicembre 1300', 'Genova, Liguria', 'Genova', 'nativita', 13]
  ]) {
    const v = s(testo, [luogo]);
    assert.ok(v, testo + ' ' + luogo);
    assert.deepStrictEqual([v.citta, v.stile, v.pagina], [citta, stile, pagina], testo + ' ' + luogo);
    assert.strictEqual(v.regione, ['Calabria', 'Liguria', 'Puglia', 'Sicilia'].includes(citta), luogo);
  }
  assert.strictEqual(s('26 dicembre 1300', ['Massa Marittima']), null);
  assert.strictEqual(s('5 febbraio 1300', ['Roma']), null);
  assert.strictEqual(s('5 febbraio 1290', ['Luca notaio']), null);
}

{
  assert.deepStrictEqual(letta('non leggibile, maggio 1290'), [12900501, 12900531, 'anno', true]);
  for (const testo of ['pergamena', 'reg. 4520', 'ASP 1']) {
    assert.strictEqual(D.analizza(testo, 'fiorentino').riconosciuta, false, testo);
  }
}

{
  estremi('mix 1340', '', 13400101, 13401231);
  assert.strictEqual(D.analizza('mix 1340').latina, false);
  giorno('xiiij aprilis 1340, civ', 13400414);
}

{
  for (const [testo, chiave, indizione] of [
    ['1290 indictione tertia, die V februarii', 12900205, 3],
    ['1290, tertia indictione, die prima maii', 12900501, 3],
    ['die quinta mensis maii 1340', 13400505, 0],
    ['MCCC, die prima maii', 13000501, 0],
    ['die primo di maggio 1340', 13400501, 0],
    ['tertio kalendas maii 1290', 12900429, 0],
    ['tercio kalendas maii 1290', 12900429, 0],
    ['quarto idus octobris 1290', 12901012, 0],
    ['quarto nonas maii 1290', 12900504, 0],
    ['decimo septimo kalendas maii 1290', 12900415, 0],
    ['tertio decimo kalendas maii 1290', 12900419, 0],
    ['die vicesima quinta maii 1340', 13400525, 0],
    ['die vigesimo secundo maii 1340', 13400522, 0],
    ['die quinta et vicesima maii 1340', 13400525, 0],
    ['die trigesimo maii 1340', 13400530, 0],
    ['die tertiadecima maii 1340', 13400513, 0],
    ['die nona maii 1340', 13400509, 0]
  ]) {
    giorno(testo, chiave);
    assert.strictEqual(D.analizza(testo).indizione, indizione, testo);
    assert.strictEqual(D.analizza(testo).latina, true, testo);
  }
  assert.strictEqual(D.analizza('1340, indictione quintadecima').indizione, 15);
  assert.strictEqual(D.analizza('1340, quartadecima indictione').indizione, 14);
  assert.strictEqual(D.analizza('1340, indizione terza').indizione, 3);
  giorno('nonas maii 1290', 12900507);
  giorno('none maii 1290', 12900507);
  estremi('non maggio 1340', '', 13400501, 13400531);
  for (const testo of ['prima del maggio 1340', 'prima di maggio 1340']) {
    assert.deepStrictEqual(letta(testo), [null, 13400430, 'ante', true], testo);
  }
  assert.deepStrictEqual(letta('prima del 1350'), [null, 13491231, 'ante', true]);
  assert.deepStrictEqual(letta('prima metà del sec. XIV'), [13010101, 13501231, 'secolo', true]);
  assert.deepStrictEqual(letta('seconda metà del sec. XIV'), [13510101, 14001231, 'secolo', true]);
}

function lettura(testo, da, a, indizione, stile) {
  const d = D.analizza(testo, stile);
  assert.deepStrictEqual([d.da, d.a, d.indizione], [da, a === undefined ? da : a, indizione || 0], testo + ' ' + (stile || ''));
}

function tratto(testo, da, a, stile) {
  const d = D.analizza(testo, stile);
  assert.deepStrictEqual([d.da, d.a, d.qualificatore, d.certa], [da, a, 'intervallo', false], testo + ' ' + (stile || ''));
}

{
  for (const testo of ['1290, III ind., 5 febbraio', '5 febbraio 1290, III ind.', '5 febbraio 1290, tertia ind.',
                       '1290, III ind. 5 febbraio', '1290, III indiz., 5 febbraio', '1290, III ind., 5/2/1290',
                       '1290, III inditione, 5 febbraio', '1290, III inditio, 5 febbraio', '1290, III indictionis, 5 febbraio',
                       '1290, III indictionem, 5 febbraio', '1290, ind. III, 5 febbraio']) {
    lettura(testo, 12900205, 12900205, 3);
  }
  lettura('1290, III indictione, die V maii', 12900505, 12900505, 3);
  lettura('1290 indictione III die V mensis maii', 12900505, 12900505, 3);
  lettura('1290, III ind., 5-7 febbraio', 12900205, 12900207, 3);
  lettura('1290 febbraio 5, ind. IV', 12900205, 12900205, 4);
  lettura('III indictione V kal. maii 1290', 12900427, 12900427, 3);
}

{
  for (const testo of ['mensis maii die XII 1340', 'mensis maii die XII, MCCCXL', 'maggio 12 1340',
                       'MCCCXL° die XII° maii', 'M°CCC°XL°, die XII maii']) {
    giorno(testo, 13400512);
  }
  giorno('1° maggio 1340', 13400501);
  assert.strictEqual(D.analizza('mensis maii die XII 1340').latina, true);
  assert.strictEqual(D.analizza('maggio 12 1340').latina, false);
  estremi('maggio XIV sec.', '', 13010101, 14001231);
}

{
  giorno('M CCC XL, die XII maii', 13400512);
  giorno('M.CCC.XL. die XII maii', 13400512);
  estremi('M CCC XL', '', 13400101, 13401231);
  giorno('M CCC XL V maii', 13400505);
  giorno('M CCC XL III kal. maii', 13400429);
  giorno('M CCC XL, V maii', 13400505);
  estremi('M CCC XL di maggio', '', 13400101, 13401231);
  assert.strictEqual(D.analizza('M CCC XL').latina, true);
}

{
  for (const [testo, chiave] of [
    ['die XIII exeuntis mensis aprilis 1290', 12900418], ['die tertiadecima exeuntis mensis aprilis 1290', 12900418],
    ['die nona instantis mensis maii 1290', 12900523], ['die XV exeunte maio 1290', 12900517],
    ['1290 die XV exeunte mense maii', 12900517], ['die XV mensis maii exeuntis 1290', 12900517],
    ['exeunte maio die XV 1290', 12900517], ['15 uscente maggio 1290', 12900517],
    ['die V intrante maio 1290', 12900505], ['die V intrante mense februarii 1290', 12900205],
    ['die ultimo februarii 1290', 12900228], ['ultimo di febbraio 1292', 12920229],
    ['die ultima maii 1290', 12900531], ['die penultimo maii 1290', 12900530],
    ['mensis maii die ultimo 1290', 12900531], ['antepenultimo maii 1290', 12900529],
    ['terzultimo di maggio 1290', 12900529]
  ]) {
    giorno(testo, chiave);
  }
  for (const testo of ['die XX exeunte maio 1290', '1290 die XX exeunte maio', 'exeunte maio die XX 1290',
                       'die XVII intrante maio 1290']) {
    estremi(testo, '', 12900501, 12900531);
  }
  giorno('die ultimo februarii 1291', 12920229, 'fiorentino');
  assert.strictEqual(D.analizza('die XV exeunte maio 1290').latina, true);
  assert.strictEqual(D.analizza('ultimo di febbraio 1292').latina, false);
  estremi('sec. XIV exeunte', '', 13760101, 14001231);
  estremi('sec. XIV ex.', '', 13760101, 14001231);
  estremi('ultimi decenni del sec. XIV', '', 13510101, 14001231);
}

{
  giorno('III kalendas maias 1290', 12900429);
  giorno('5 maij 1340', 13400505);
  giorno('die martis 5 maii 1290', 12900505);
  ['ianuario januario ianuarias', 'februario februarias', 'martio martias', 'aprili apriles',
   'maio madio maij maias', 'iunio junio iunias junij', 'iulio julio iulias julij', 'augusto augustas',
   'septembri septembres', 'octobri octubris', 'novembri', 'decembri decembres'].forEach((forme, i) => {
    for (const forma of forme.split(' ')) giorno('5 ' + forma + ' 1340', 13400005 + (i + 1) * 100);
  });
}

{
  for (const testo of ['1340 [1341] febbraio 5', '5 febbraio 1340 (=1341)', '5 febbraio 1340 [1341]',
                       '5 febbraio 1340 [ma 1341]']) {
    giorno(testo, 13410205);
    giorno(testo, 13410205, 'fiorentino');
  }
  estremi('febbraio 1340 [1341]', '', 13410201, 13410228);
  estremi('1340 [1341]', '', 13400101, 13401231);
  giorno('5 febbraio 1340 [1345]', 13400205);
}

{
  for (const testo of ['5-7 febbraio 1290', '1290 febbraio 5-7', 'dal 5 al 7 febbraio 1290', '5 e 7 febbraio 1290',
                       'die V et VII februarii 1290']) {
    tratto(testo, 12900205, 12900207);
  }
  for (const testo of ['febbraio-marzo 1290', '1290 febbraio-marzo', 'tra febbraio e marzo 1290']) {
    tratto(testo, 12900201, 12900331);
  }
  tratto('5 febbraio - 7 marzo 1290', 12900205, 12900307);
  tratto('1290 febbraio 5 - marzo 7', 12900205, 12900307);
  tratto('5 febbraio 1290 - 7 marzo 1291', 12900205, 12910307);
  tratto('maggio 1340 - giugno 1341', 13400501, 13410630);
  tratto('25 dicembre - 6 gennaio 1290', 12891225, 12900106);
  tratto('25 dicembre - 6 gennaio 1290', 12901225, 12910106, 'fiorentino');
  tratto('1290 dicembre 25 - gennaio 6', 12901225, 12910106);
  assert.strictEqual(D.analizza('5-7 febbraio 1290').latina, false);
  estremi('1340-1345', '', 13400101, 13451231);
  estremi('maggio 1340-1345', '', 13400101, 13451231);
  giorno('5 febbraio 1290/91', 12910205);
  giorno('1340-05-12', 13400512);
  giorno('12-05-1340', 13400512);
  giorno('1290 febbraio 5, a Roma', 12900205);
  giorno('7-5 febbraio 1290', 12900205);
  assert.notStrictEqual(D.analizza('30 - 31 febbraio 1290').qualificatore, 'intervallo');
  assert.strictEqual(D.analizza('ante 5-7 febbraio 1290').qualificatore, 'ante');
  tratto('5-7 febbraio 1290 - Firenze', 12900205, 12900207);
  tratto('da febbraio a marzo 1290', 12900201, 12900331);
  giorno('5 febbraio 1290 e 7 carte', 12900205);
  giorno('5 febbraio 1290 - 7 carte', 12900205);
  assert.strictEqual(D.analizza('M. C. notaio').riconosciuta, false);
}

{
  for (const testo of ['m '.repeat(2500) + 'maio', '5 '.repeat(2500) + 'maio', 'm. '.repeat(1700),
                       'ultimo maio '.repeat(420), '5 - '.repeat(1250), 'v ind '.repeat(830)]) {
    const inizio = Date.now();
    D.analizzaSenzaCache(testo);
    assert.ok(Date.now() - inizio < 100, testo.slice(0, 20));
  }
}

console.log('dataStorica: 28 gruppi di test OK');
