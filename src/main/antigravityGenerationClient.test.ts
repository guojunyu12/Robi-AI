import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AntigravityGenerationClient } from './antigravityGenerationClient.js';

describe('Antigravity generation client', () => {
  let directory: string;
  let binary: string;
  const client = new AntigravityGenerationClient();

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'noobi-agy-generation-test-'));
    binary = join(directory, 'agy.cjs');
    vi.stubEnv('NOOBI_ANTIGRAVITY_BIN', binary);
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    await rm(directory, { recursive: true, force: true });
  });

  async function fakeCli(source: string) {
    await writeFile(binary, '#!/usr/bin/env node\n' + source, { mode: 0o700 });
  }

  function generationScript(model: string, result: object, mode = 'strict') {
    return `
      const fs = require('node:fs');
      const args = process.argv.slice(2);
      fs.writeFileSync(${JSON.stringify(join(directory, 'args.json'))}, JSON.stringify({ args, cwd: process.cwd() }));
      console.log(JSON.stringify({ event: 'init', init: { model: ${JSON.stringify(model)}, permission_mode: ${JSON.stringify(mode)} } }));
      require('node:readline').createInterface({ input: process.stdin }).on('line', line => {
        fs.writeFileSync(${JSON.stringify(join(directory, 'prompt'))}, JSON.parse(line).message.content);
        console.log(JSON.stringify({ event: 'result', result: ${JSON.stringify(result)} }));
      });
    `;
  }

  it('lists only CLI-advertised model IDs and their actual effort variants', async () => {
    await fakeCli("console.log('Fetching available models...\\ngemini-4-example-low\\tExample Low\\nother\\tOther');");
    expect((await client.listModels()).map((m) => [m.model, m.efforts])).toEqual([
      ['gemini-4-example-low', ['low']], ['other', []],
    ]);
    await fakeCli("console.log('Authentication required');");
    await expect(client.listModels()).rejects.toThrow('登录');
  });

  it('selects the model before sending input, uses a private empty workspace and returns validated structured output', async () => {
    await fakeCli(generationScript('gemini-example', {
      status: 'SUCCESS', response: 'Unstructured duplicate', structured_output: { title: 'Dew' },
    }));
    expect(await client.generate({
      cwd: directory, model: 'gemini-example', prompt: '/a prompt with\nnewlines', jsonSchema: { type: 'object' },
    })).toBe('{"title":"Dew"}');
    const { args, cwd } = JSON.parse(await readFile(join(directory, 'args.json'), 'utf8'));
    expect(args).toContain('--disable-slash-commands');
    expect(JSON.parse(args[args.indexOf('--settings') + 1]).permissions.deny).toContain('command(*)');
    expect(args).not.toContain('/a prompt with\nnewlines');
    expect(cwd).not.toBe(directory);
    await expect(readFile(cwd)).rejects.toMatchObject({ code: 'ENOENT' });
    expect(await readFile(join(directory, 'prompt'), 'utf8')).toBe('/a prompt with\nnewlines');
  });

  it('refuses to send a prompt if the model or permissions differ', async () => {
    for (const [model, mode] of [['other', 'strict'], ['wanted', 'always-proceed']]) {
      await fakeCli(generationScript(model, { status: 'SUCCESS', response: 'no' }, mode));
      await expect(client.generate({ cwd: directory, model: 'wanted', prompt: 'my brief' })).rejects.toThrow('未确认');
      await expect(readFile(join(directory, 'prompt'))).rejects.toMatchObject({ code: 'ENOENT' });
    }
  });

  it('reports model errors and honors cancellation without substituting a model', async () => {
    await fakeCli(generationScript('wanted', { status: 'ERROR', response: 'Quota exceeded' }));
    await expect(client.generate({ cwd: directory, model: 'wanted', prompt: 'test' })).rejects.toThrow('额度');
    await fakeCli("setInterval(() => {}, 500);");
    const abort = new AbortController();
    const run = client.generate({ cwd: directory, model: 'wanted', prompt: 'test', signal: abort.signal });
    const timer = setTimeout(() => abort.abort(), 150);
    try {
      await expect(run).rejects.toMatchObject({ name: 'AbortError' });
    } finally {
      clearTimeout(timer);
    }
  });
});
