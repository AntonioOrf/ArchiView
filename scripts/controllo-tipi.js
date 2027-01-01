const { spawnSync } = require('child_process');
const path = require('path');

const radice = path.resolve(__dirname, '..');
const tsc = require.resolve('typescript/bin/tsc');

const CONTROLLI = [
  {
    nome: 'strictNullChecks nel renderer',
    argomenti: ['-p', 'tsconfig.renderer.json'],
    file: [/^src\/renderer\/js\/state\.ts\(/, /^src\/renderer\/js\/logic\//]
  },
  {
    nome: 'noImplicitAny nel main',
    argomenti: ['-p', 'tsconfig.main.json', '--noImplicitAny'],
    file: [/^src\/main\/ipc\/hub/, /^src\/main\/scritturaAtomica\.ts\(/, /^src\/main\/guardieErrori\.ts\(/]
  }
];

for (const { nome, argomenti, file } of CONTROLLI) {
  const esito = spawnSync(process.execPath, [tsc, ...argomenti], { cwd: radice, encoding: 'utf8' });
  const righe = (esito.stdout + esito.stderr).split(/\r?\n/).filter(r => /error TS\d+/.test(r));
  const errori = righe.filter(r => file.some(re => re.test(r.replace(/\\/g, '/'))));
  if (errori.length) {
    console.error(errori.join('\n'));
    console.error(`controllo-tipi: ${errori.length} errori di ${nome} nei file controllati`);
    process.exitCode = 1;
  } else {
    console.log(`controllo-tipi: ${nome} ok (${righe.length} errori fuori dai file controllati)`);
  }
}
