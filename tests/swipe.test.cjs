'use strict';
const assert = require('node:assert'), { intent, pull, verdict, NEED } = require('../swipe.js');
assert.strictEqual(intent(5, 5), 'wait'); assert.strictEqual(intent(30, 5), 'swipe'); assert.strictEqual(intent(-30, 5), 'swipe'); assert.strictEqual(intent(20, 18), 'scroll', 'a slanted scroll stays a scroll'); assert.strictEqual(intent(0, 40), 'scroll');
assert.strictEqual(pull(50), 50); assert.strictEqual(pull(-50), -50); assert(pull(300) < 160 && pull(300) > NEED);
assert.strictEqual(verdict(NEED, 0), 'next'); assert.strictEqual(verdict(-NEED, 0), 'like'); assert.strictEqual(verdict(40, .1), null); assert.strictEqual(verdict(60, .9), 'next', 'a quick flick counts'); assert.strictEqual(verdict(20, 3), null);
console.log('swipe ok');
