import test from 'node:test';
import assert from 'node:assert/strict';
import {makeCsv} from '../js/reports.js';
test('CSV preserva acentos, aspas e impede fórmulas de texto',()=>{
  assert.equal(makeCsv([['João; Silva','a"b','=1+1',2]]),`\uFEFF"João; Silva";"a""b";"'=1+1";"2"`);
});
