import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

test('built scheduled worker includes the NFL team identity dependency',async()=>{
  const source=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
  const runnable=source.replace('export default {','const workerExport = {');
  assert.notEqual(runnable,source);
  assert.equal(vm.runInNewContext(`${runnable}\nteamIdentity('ATL').name`),'Atlanta Falcons');
});

test('scheduled Worker includes the kickoff-guarded K/DST input archive',async()=>{
  const source=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
  assert.match(source,/captureKdstPregameInputs\(env/);
  assert.match(source,/kdst-weather-forecast-v1/);
  assert.match(source,/kdst-injury-snapshot-v1/);
  assert.match(source,/kdst-kicker-depth-v1/);
  assert.match(source,/env\.KDST_ARCHIVE_ENABLED==='true'\?captureKdstPregameInputs/);
  assert.match(source,/pathname==='\/api\/kdst-status'/);
});
