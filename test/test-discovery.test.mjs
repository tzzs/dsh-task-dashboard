import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const runner = new URL('../scripts/run-all-tests.mjs', import.meta.url);
test('default discovery selects new top-level tests and propagates their results', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'dsh-task-test-discovery-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const scripts = join(root, 'scripts');
  const fixtures = join(root, 'test');
  mkdirSync(scripts);
  mkdirSync(join(fixtures, 'nested'), { recursive: true });
  copyFileSync(runner, join(scripts, 'run-all-tests.mjs'));
  const run = () => {
    // A node:test subprocess adds this variable; unset it to start an independent runner.
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    const result = spawnSync(process.execPath, [join(scripts, 'run-all-tests.mjs')], {
      cwd: tmpdir(), encoding: 'utf8', env, timeout: 15_000
    });
    assert.ifError(result.error);
    return { code: result.status, output: result.stdout + result.stderr };
  };

  const empty = run();
  assert.notEqual(empty.code, 0);
  assert.match(empty.output, /No top-level/);

  mkdirSync(join(fixtures, 'directory.test.mjs'));
  writeFileSync(join(fixtures, 'nested', 'nested.test.mjs'), 'throw new Error("nested ignored")');
  writeFileSync(join(fixtures, 'helper.mjs'), 'throw new Error("helper ignored")');
  writeFileSync(join(fixtures, 'new # passing.test.mjs'), "import { test } from 'node:test'; test('new passing fixture', () => {});");
  const passing = run();
  assert.equal(passing.code, 0, passing.output);
  assert.match(passing.output, /new passing fixture/);

  writeFileSync(join(fixtures, 'second-failure.test.mjs'), "import { test } from 'node:test'; test('new failing fixture', () => { throw new Error('intentional synthetic fixture'); });");
  const failing = run();
  assert.notEqual(failing.code, 0);
  assert.match(failing.output, /new failing fixture/);
  assert.match(failing.output, /intentional synthetic fixture/);
});
