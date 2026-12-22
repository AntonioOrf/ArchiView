const path = require('path');
const assert = require('assert');

const workspaceManager = require.resolve(path.join(__dirname, '..', 'out', 'main', 'workspaceManager.js'));
require.cache[workspaceManager] = { id: workspaceManager, filename: workspaceManager, loaded: true, exports: { state: {} } };

const { nomeFileSicuro } = require('../out/main/ipc/recordSelection');

assert.strictEqual(nomeFileSicuro('\\\\host\\s\\x', 'f'), '__host_s_x', 'una segnatura UNC non resta un percorso');
assert.strictEqual(nomeFileSicuro('..\\..\\x', 'f'), '.._.._x');
assert.strictEqual(nomeFileSicuro('a/b:c*d?e"f<g>h|i\\j', 'f'), 'a_b_c_d_e_f_g_h_i_j');
assert.strictEqual(nomeFileSicuro('', 'Schedatura'), 'Schedatura');

console.log('recordSelection.test.js OK');
