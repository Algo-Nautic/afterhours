'use strict';
const assert = require('node:assert'), { slot, crawl } = require('../reorder.js'), m = [10, 30, 50, 70];
assert.strictEqual(slot(m, 1, 30), 1); assert.strictEqual(slot(m, 1, 40), 1); assert.strictEqual(slot(m, 1, 41), 2); assert.strictEqual(slot(m, 0, 999), 3);
assert.strictEqual(slot(m, 3, -50), 0); assert.strictEqual(slot(m, 2, 40), 2); assert.strictEqual(slot(m, 2, 39), 1); assert.strictEqual(slot([5], 0, 900), 0);
assert.strictEqual(crawl(400, 0, 800), 0); assert(crawl(10, 0, 800) < 0); assert(crawl(790, 0, 800) > 0); assert.strictEqual(crawl(5000, 0, 800), 14); assert.strictEqual(crawl(-5000, 0, 800), -14);
console.log('reorder ok');
