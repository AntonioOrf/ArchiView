import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canali, nitidezza, nomeFiltro, quadratoCentrale, SOGLIA_NITIDEZZA } from '../src/filtri.ts';

test('canali: RGBA e BGRA, formato sconosciuto rifiutato', () => {
  assert.deepEqual(canali('RGBA'), { r: 0, g: 1, b: 2, passo: 4 });
  assert.deepEqual(canali('BGRA'), { r: 2, g: 1, b: 0, passo: 4 });
  assert.throws(() => canali('unknown'), /formato_pixel_non_gestito/);
});

test('nomeFiltro: assente = Originale', () => {
  assert.equal(nomeFiltro(undefined), 'Originale');
  assert.equal(nomeFiltro('bn'), 'B/N');
});

function pagina(w, h, sfoca = 0) {
  let y = Array.from({ length: w * h }, (_, k) => ((k % w) % 6 < 2 && Math.floor(k / w) % 9 < 7 ? 20 : 235));
  for (let giro = 0; giro < sfoca; giro++) {
    y = y.map((_, k) => {
      const x0 = k % w, y0 = Math.floor(k / w);
      let s = 0, n = 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const x = x0 + dx, yy = y0 + dy;
        if (x >= 0 && x < w && yy >= 0 && yy < h) { s += y[yy * w + x]; n++; }
      }
      return Math.round(s / n);
    });
  }
  return new Uint8Array(y.flatMap(v => [v, v, v, 255]));
}

test('nitidezza: scrittura netta sopra la soglia, sfocata e carta bianca sotto', () => {
  assert.ok(nitidezza(pagina(60, 60), 'RGBA', 60, 60) > SOGLIA_NITIDEZZA);
  assert.ok(nitidezza(pagina(60, 60, 2), 'RGBA', 60, 60) < SOGLIA_NITIDEZZA);
  assert.equal(nitidezza(new Uint8Array(40 * 40 * 4).fill(230), 'RGBA', 40, 40), 0);
});

test('nitidezza: righe con riempimento e BGRA danno lo stesso valore', () => {
  const w = 30, h = 30, px = pagina(w, h);
  const conRiempimento = new Uint8Array((w * 4 + 8) * h);
  for (let y = 0; y < h; y++) conRiempimento.set(px.subarray(y * w * 4, (y + 1) * w * 4), y * (w * 4 + 8));
  assert.equal(nitidezza(conRiempimento, 'RGBA', w, h), nitidezza(px, 'RGBA', w, h));
  assert.equal(nitidezza(px, 'BGRA', w, h), nitidezza(px, 'RGBA', w, h));
});

test('quadratoCentrale: 1000 px al centro, o tutta l\'immagine se più piccola', () => {
  assert.deepEqual(quadratoCentrale(3000, 4000), [1000, 1500, 2000, 2500]);
  assert.deepEqual(quadratoCentrale(800, 4000), [0, 1500, 800, 2500]);
});
