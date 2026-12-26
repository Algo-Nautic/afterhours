'use strict';
// Gives a test's small world the real queue.js, on the queue that world already has.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), src = fs.readFileSync(path.join(__dirname, '../../queue.js'), 'utf8');
module.exports = ctx => vm.runInContext(`if(typeof persist==='undefined')globalThis.persist=()=>{};if(typeof renderQueue==='undefined')globalThis.renderQueue=()=>{};
{const had=typeof window!=='undefined',box=had?window:{};(function(window,module,dispatchEvent,CustomEvent,queueMicrotask){${src}\n})(box,undefined,()=>{},class{},f=>f());globalThis.AfterhoursQueue=box.AfterhoursQueue}`, ctx);
