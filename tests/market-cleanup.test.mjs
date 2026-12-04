import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const app=readFileSync(new URL('../dist/app.js',import.meta.url),'utf8');
const ui=readFileSync(new URL('../dist/upgrade-ui.js',import.meta.url),'utf8');
const jumps=readFileSync(new URL('../dist/page-jumps.js',import.meta.url),'utf8');

test('public Market selector exposes only NFL Slate and Player Profiles',()=>{
  assert.match(ui,/const tabs=\[\['slate','NFL slate'\],\['players','Player profiles'\]\]/);
  assert.doesNotMatch(ui,/\['accuracy','Forecast accuracy'\]|\['manager','My matchup'\]|\['archive','Forecast log'\]/);
  assert.match(ui,/function marketDecisions\(/); // Historical code is retained.
});

test('standalone closing lines benchmark is not rendered or linked',()=>{
  assert.doesNotMatch(app,/market: \(\) => upgrade\.market\(\) \+ marketBenchmark\(\)/);
  assert.doesNotMatch(jumps,/\['How close were the closing lines\?', 'Closing lines'\]/);
  assert.match(app,/function marketBenchmark\(/); // Research stays in source for later use.
});
