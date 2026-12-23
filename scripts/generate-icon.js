const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..');
const leggi = file => fs.readFileSync(path.join(root, file), 'utf8');
const desktop = leggi('assets/icon.svg');
const desktopPiccola = leggi('assets/icon-piccola.svg');
const logo = leggi('assets/logo.svg');
const mobile = leggi('mobile/assets/logo.svg');

const FONDO = /<rect [^>]*\/>/;
const colore = svg => svg.match(/fill="(#[0-9A-Fa-f]{6})"/)[1];
const viewBox = (svg, vb) => svg.replace(/viewBox="[^"]*"/, `viewBox="${vb}"`);
const pieno = svg => viewBox(svg, '0 0 100 100').replace(/ rx="[^"]*"/, '');
const primoPiano = svg => viewBox(svg.replace(FONDO, ''), '-25 -25 150 150');
const NASTRO = 'M72 146 ';
const NASTRO_STACCATO = 'M72 157 ';
const staccaNastro = svg => {
  if (!svg.includes(NASTRO)) throw new Error('Segnalibro non trovato in mobile/assets/logo.svg: aggiornare NASTRO');
  return svg.replace(NASTRO, NASTRO_STACCATO);
};
const tinta = svg => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1" fill="${colore(svg)}"/></svg>`;

const uscite = [
  { file: 'assets/icon.png', svg: desktop, lato: 1024 },
  { file: 'mobile/assets/icon.png', svg: pieno(mobile), lato: 1024 },
  { file: 'mobile/assets/android-icon-foreground.png', svg: primoPiano(mobile), lato: 512 },
  { file: 'mobile/assets/android-icon-background.png', svg: tinta(mobile), lato: 512 },
  { file: 'mobile/assets/android-icon-monochrome.png', svg: primoPiano(staccaNastro(mobile)), lato: 432 },
  { file: 'mobile/assets/splash-icon.png', svg: mobile, lato: 1024 },
  { file: 'mobile/assets/favicon.png', svg: mobile, lato: 48 },
  ...[16, 32, 48, 64, 128, 256, 512, 1024].map(lato => ({ file: `assets/brand/png/archiview-${lato}.png`, svg: logo, lato })),
  { file: 'assets/brand/png/archiview-nero-512.png', svg: leggi('assets/brand/logo-nero.svg'), lato: 512 },
  { file: 'assets/brand/png/archiview-bianco-512.png', svg: leggi('assets/brand/logo-bianco.svg'), lato: 512 },
];
const LATI_ICO = [16, 20, 24, 32, 40, 48, 64, 128, 256];

(async () => {
  const browser = await chromium.launch({ channel: process.env.ICON_BROWSER || 'msedge' });
  try {
    const page = await browser.newPage();
    const rasterizza = async (svg, lato) => {
      await page.setViewportSize({ width: lato, height: lato });
      const dimensionato = svg.replace('<svg ', `<svg width="${lato}" height="${lato}" `);
      await page.setContent(`<html><body style="margin:0;background:transparent">${dimensionato}</body></html>`);
      return page.locator('svg').screenshot({ omitBackground: true });
    };
    for (const u of uscite) {
      fs.writeFileSync(path.join(root, u.file), await rasterizza(u.svg, u.lato));
      console.log(`Generato ${u.file}`);
    }
    const { default: pngToIco } = await import('png-to-ico');
    const png = [];
    for (const l of LATI_ICO) png.push(await rasterizza(l <= 20 ? desktopPiccola : desktop, l));
    const ico = await pngToIco(png);
    fs.writeFileSync(path.join(root, 'assets', 'icon.ico'), ico);
    console.log(`Generato assets/icon.ico (${ico.length} byte)`);
  } finally {
    await browser.close();
  }
})().catch(err => {
  console.error('Generazione delle icone fallita:', err);
  process.exit(1);
});
