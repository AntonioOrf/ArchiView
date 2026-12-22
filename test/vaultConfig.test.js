const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { readVaultConfig, syncUnifiedFromLegacy, assicuraArchivioId } = require('../out/main/vaultConfig');

console.log('Running vaultConfig tests...');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'archiview-vaultcfg-'));
const vault = (nome, files) => {
  const dir = path.join(tmp, nome);
  fs.mkdirSync(dir);
  for (const [f, v] of Object.entries(files)) fs.writeFileSync(path.join(dir, f), JSON.stringify(v));
  return dir;
};

try {
  const ms = vault('ms', { '.archiview-drive.json': { isSharedVault: true, sharedVaultId: 'ONEDRIVE!123' } });
  const cfg = readVaultConfig(ms, { workspacePath: ms, cloudProvider: 'microsoft' });
  assert.strictEqual(cfg.vaultType, 'local');
  assert.strictEqual(cfg.provider, 'none');
  assert.strictEqual(cfg.migratedFromMicrosoft, true);
  assert.strictEqual(cfg.sync.sharedVaultId, null);

  const unif = vault('unificato', { '.archiview-vault.json': {
    schemaVersion: 1, vaultType: 'shared', provider: 'microsoft', sync: { sharedVaultId: 'ONEDRIVE!9' } } });
  const u = readVaultConfig(unif, {});
  assert.deepStrictEqual([u.vaultType, u.provider, u.sync.sharedVaultId, u.migratedFromMicrosoft], ['local', 'none', null, true]);

  const scritto = syncUnifiedFromLegacy(ms, { workspacePath: ms, cloudProvider: 'microsoft' });
  assert.strictEqual(scritto.provider, 'none');
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(ms, '.archiview-vault.json'), 'utf8')).provider, 'none');

  const g = vault('google', { '.archiview-drive.json': { isSharedVault: true, sharedVaultId: 'drive123' } });
  const cg = readVaultConfig(g, {});
  assert.deepStrictEqual([cg.vaultType, cg.provider, cg.sync.sharedVaultId, cg.migratedFromMicrosoft], ['shared', 'google', 'drive123', undefined]);
  const h = vault('hub', { '.archiview-hub.json': { hubUrl: 'https://hub.example', repoId: 'repo_1' } });
  assert.strictEqual(readVaultConfig(h, {}).provider, 'hub');

  const ripristinato = vault('ripristinato', {
    'settings.json': { isSharedVault: true, sharedVaultId: 'drive456' },
    '.archiview-drive.json': { isSharedVault: false, isPersonalCloud: false, sharedVaultId: null }
  });
  const scollegato = syncUnifiedFromLegacy(ripristinato, {});
  assert.deepStrictEqual([scollegato.vaultType, scollegato.sync.sharedVaultId], ['local', null], 'scollegato resta scollegato');
  const vecchio = vault('vecchio', { 'settings.json': { isSharedVault: true, sharedVaultId: 'drive789' } });
  assert.strictEqual(readVaultConfig(vecchio, {}).vaultType, 'shared');

  const suDisco = (dir) => JSON.parse(fs.readFileSync(path.join(dir, '.archiview-vault.json'), 'utf8'));
  const casi = [
    ['id-locale', {}, {}, 'local', 'none'],
    ['id-drive', { '.archiview-drive.json': { isSharedVault: true, sharedVaultId: 'drive1' } }, {}, 'shared', 'google'],
    ['id-hub', { '.archiview-hub.json': { hubUrl: 'https://hub.example', repoId: 'repo_2' } }, {}, 'shared', 'hub'],
    ['id-senza-schema', { '.archiview-vault.json': { customAttachmentsPath: 'D:\\all', altro: 1 } },
      { customAttachmentsPath: 'D:\\all', altro: 1 }, 'local', 'none'],
    ['id-valido', { '.archiview-vault.json': { schemaVersion: 1, vaultType: 'backup', provider: 'google' } },
      { schemaVersion: 1, vaultType: 'backup', provider: 'google' }, 'backup', 'google']
  ];
  for (const [nome, files, prima, tipo, provider] of casi) {
    const dir = vault(nome, files);
    const id = assicuraArchivioId(dir, {});
    assert.deepStrictEqual(suDisco(dir), { ...prima, archivioId: id }, nome + ': si scrive solo archivioId');
    assert.strictEqual(assicuraArchivioId(dir, {}), id, nome + ': id stabile');
    const letto = readVaultConfig(dir, {});
    assert.deepStrictEqual([letto.archivioId, letto.vaultType, letto.provider], [id, tipo, provider], nome);
    assert.strictEqual(letto.customAttachmentsPath, prima.customAttachmentsPath, nome + ': cartella allegati');
    syncUnifiedFromLegacy(dir, {});
    assert.strictEqual(assicuraArchivioId(dir, {}), id, nome + ': id stabile dopo il sync');
  }

  const rotto = vault('rotto', {});
  fs.writeFileSync(path.join(rotto, '.archiview-vault.json'), '{"archivioId": "abc", tronco');
  const errore = console.error;
  console.error = () => {};
  try {
    assert.strictEqual(assicuraArchivioId(rotto, {}), null);
  } finally {
    console.error = errore;
  }
  assert.strictEqual(fs.readFileSync(path.join(rotto, '.archiview-vault.json'), 'utf8'), '{"archivioId": "abc", tronco', 'un file corrotto non si sovrascrive');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log('vaultConfig tests passed.');
