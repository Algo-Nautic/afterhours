'use strict';
const assert = require('node:assert'), { words, once } = require('../quiet.js');
assert.strictEqual(words('✣ Smart rules'), 'Smart rules'); assert.strictEqual(words('▶  Play 27 new'), 'Play 27 new'); assert.strictEqual(words('♪'), ''); assert.strictEqual(words('+ हिंदी  गाने'), 'हिंदी गाने');
assert.deepStrictEqual(once([{ name: 'Ask' }, { name: '' }, { name: 'ask' }, { name: 'Brain' }]).map(x => x.name), ['Ask', 'Brain']); console.log('quiet ok');
