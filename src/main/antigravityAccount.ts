import { execFile, spawn } from 'node:child_process';
import { constants } from 'node:fs';
import { access, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { delimiter, isAbsolute, join } from 'node:path';
import { promisify } from 'node:util';
import type { AntigravityAccountStatus } from '../shared/contracts.js';
import { JsonRpcPeer, type JsonRpcServerRequest } from './jsonRpcPeer.js';

const exec = promisify(execFile);
const LOGIN_TIMEOUT_MS = 5 * 60_000;

export async function locateAntigravity(): Promise<string | null> {
  const override = process.env.NOOBI_ANTIGRAVITY_BIN?.trim();
  const directories = [join(homedir(), '.local', 'bin'), ...(process.env.PATH ?? '').split(delimiter)];
  const executable = process.platform === 'win32' ? 'agy.exe' : 'agy';
  const paths = override ? [override] : directories.filter(isAbsolute).map((dir) => join(dir, executable));
  for (const path of new Set(paths)) {
    try {
      if (!isAbsolute(path) || !(await stat(path)).isFile()) continue;
      await access(path, constants.X_OK);
      return path;
    } catch {
      // Electron may inherit a different PATH than the user's login shell.
    }
  }
  return null;
}

function status(
  state: AntigravityAccountStatus['state'],
  binaryPath: string | null,
  detail: string | null = null,
): AntigravityAccountStatus {
  return { state, binaryPath, detail };
}

export function antigravityRequiresSignIn(message: string): boolean {
  return /not (?:logged|signed) in|not authenticated|unauthenticated|authentication (?:is )?required|no (?:(?:saved|stored|cached) )?credentials|please (?:log|sign) in/i.test(message);
}

async function inspectAccount(binaryPath: string, signal: AbortSignal): Promise<AntigravityAccountStatus> {
  try {
    const { stdout } = await exec(binaryPath, ['usage', '--json'], {
      encoding: 'utf8',
      timeout: 30_000,
      maxBuffer: 1024 * 1024,
      signal,
    });
    // `usage` queries account quotas without sending a model turn. Check the
    // structured command result as some CLI errors also exit successfully.
    const usage = JSON.parse(stdout);
    if (usage?.command?.name === 'usage' && usage.status === 'SUCCESS' && usage.num_turns === 0
      && Array.isArray(usage.command.data?.groups) && usage.command.data.groups.length > 0) {
      return status('signed-in', binaryPath);
    }
    if (antigravityRequiresSignIn([usage?.response, usage?.error?.message, usage?.command?.data?.description].join('\n'))) {
      return status('signed-out', binaryPath);
    }
  } catch (error) {
    const failure = error as { stdout?: string; stderr?: string };
    if (antigravityRequiresSignIn(`${failure.stdout ?? ''}\n${failure.stderr ?? ''}`)) {
      return status('signed-out', binaryPath);
    }
  }
  return status('error', binaryPath, '无法查询 Antigravity 账户。请检查网络及 CLI 版本后刷新。');
}

async function authenticate(binaryPath: string, signal: AbortSignal): Promise<void> {
  const child = spawn(binaryPath, ['acp'], { signal, stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
  const peer = new JsonRpcPeer(child.stdout, child.stdin, '2.0');
  child.once('error', (error) => peer.close(error));
  child.stdin.on('error', (error) => peer.close(error));
  peer.on('serverRequest', (request: JsonRpcServerRequest) => {
    peer.respondError(request.id, { code: -32601, message: 'Unsupported client method' });
  });
  peer.start();
  try {
    const init = await peer.request<{ protocolVersion: number; authMethods?: { id: string }[] }>('initialize', {
      protocolVersion: 1,
      clientCapabilities: {},
      clientInfo: { name: 'noobi-ai', title: 'Robi AI', version: '0.1.0' },
    });
    if (init.protocolVersion !== 1 || !init.authMethods?.some((method) => method.id === 'oauth-personal')) {
      throw new Error('Unsupported Antigravity sign-in method');
    }
    await peer.request('authenticate', { methodId: 'oauth-personal' }, LOGIN_TIMEOUT_MS);
  } finally {
    peer.close();
    child.stdin.end();
    child.kill();
  }
}

export class AntigravityAccount {
  #login: AbortController | null = null;
  #waiting: AntigravityAccountStatus | null = null;
  #completed: AntigravityAccountStatus | null = null;
  #inspection: Promise<AntigravityAccountStatus> | null = null;
  readonly #lifetime = new AbortController();

  async getStatus(): Promise<AntigravityAccountStatus> {
    if (this.#waiting) return this.#waiting;
    if (this.#completed) {
      const result = this.#completed;
      this.#completed = null;
      return result;
    }
    if (!this.#inspection) {
      this.#inspection = this.#inspect().finally(() => { this.#inspection = null; });
    }
    const inspected = await this.#inspection;
    return this.#waiting ?? inspected;
  }

  async #inspect(): Promise<AntigravityAccountStatus> {
    const path = await locateAntigravity();
    return path ? inspectAccount(path, this.#lifetime.signal) : status('unavailable', null);
  }

  async startLogin(): Promise<AntigravityAccountStatus> {
    const path = await locateAntigravity();
    if (!path) return status('unavailable', null);
    if (this.#waiting) return this.#waiting;
    if (this.#lifetime.signal.aborted) return status('error', path, '应用正在退出。');
    const login = new AbortController();
    this.#login = login;
    this.#completed = null;
    this.#waiting = status('waiting', path);
    void this.#finishLogin(path, login);
    return this.#waiting;
  }

  async #finishLogin(path: string, login: AbortController): Promise<void> {
    try {
      await authenticate(path, login.signal);
      if (!login.signal.aborted) this.#completed = status('signed-in', path);
    } catch {
      if (!login.signal.aborted) this.#completed = status('error', path, 'Google 授权未完成。请检查浏览器或重新登录。');
    } finally {
      if (this.#login === login) {
        this.#login = null;
        this.#waiting = null;
      }
    }
  }

  async cancelLogin(): Promise<AntigravityAccountStatus> {
    this.#login?.abort();
    this.#login = null;
    this.#waiting = null;
    this.#completed = null;
    return this.getStatus();
  }

  dispose(): void {
    this.#lifetime.abort();
    this.#login?.abort();
  }
}
