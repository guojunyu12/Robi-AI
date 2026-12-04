import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AntigravityAccount } from './antigravityAccount.js';

describe('Antigravity account', () => {
  let directory: string;
  let binary: string;
  let account: AntigravityAccount;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'noobi-agy-test-'));
    binary = join(directory, 'agy.cjs');
    vi.stubEnv('NOOBI_ANTIGRAVITY_BIN', binary);
    account = new AntigravityAccount();
  });

  afterEach(async () => {
    account.dispose();
    vi.unstubAllEnvs();
    await rm(directory, { recursive: true, force: true });
  });

  async function installCli(script: string): Promise<void> {
    await writeFile(binary, '#!/usr/bin/env node\n' + script, { mode: 0o700 });
  }

  it('reports an unavailable CLI, then discovers an installation', async () => {
    expect((await account.getStatus()).state).toBe('unavailable');
    await installCli(`console.log(JSON.stringify({
      command: { name: 'usage', data: { groups: [{ buckets: [] }] } },
      status: 'SUCCESS', num_turns: 0
    }));`);
    expect(await account.getStatus()).toEqual({ state: 'signed-in', binaryPath: binary, detail: null });
  });

  it('distinguishes an authentication requirement from a network failure or invalid quota response', async () => {
    await installCli("console.error('Authentication required'); process.exit(1);");
    expect((await account.getStatus()).state).toBe('signed-out');
    await installCli("console.error('Network deadline exceeded'); process.exit(1);");
    expect((await account.getStatus()).state).toBe('error');
    await installCli("console.log(JSON.stringify({ status: 'SUCCESS' }));");
    expect((await account.getStatus()).state).toBe('error');
  });

  function acpCli(finish: boolean): string {
    return `
      if (process.argv[2] === 'usage') {
        console.log(JSON.stringify({ response: 'Please sign in' }));
        process.exit(0);
      }
      if (process.argv[2] !== 'acp') process.exit(2);
      require('node:readline').createInterface({ input: process.stdin }).on('line', line => {
        const r = JSON.parse(line);
        if (r.jsonrpc !== '2.0') process.exit(3);
        let result;
        if (r.method === 'initialize' && r.params.protocolVersion === 1) {
          result = { protocolVersion: 1, authMethods: [{ id: 'oauth-personal' }] };
        } else if (r.method === 'authenticate' && r.params.methodId === 'oauth-personal') {
          if (!${finish}) return;
          result = {};
        } else {
          process.exit(4);
        }
        console.log(JSON.stringify({ jsonrpc: '2.0', id: r.id, result }));
      });
    `;
  }

  it('uses official ACP Google sign-in and waits for its success response', async () => {
    await installCli(acpCli(true));
    expect((await account.startLogin()).state).toBe('waiting');
    await vi.waitFor(async () => {
      expect((await account.getStatus()).state).toBe('signed-in');
    });
  });

  it('cancels a pending authorization and rechecks the shared account', async () => {
    await installCli(acpCli(false));
    expect((await account.startLogin()).state).toBe('waiting');
    expect((await account.getStatus()).state).toBe('waiting');
    expect((await account.cancelLogin()).state).toBe('signed-out');
  });
});
