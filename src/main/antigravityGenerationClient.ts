import { execFile, spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { createInterface } from 'node:readline';
import { promisify } from 'node:util';
import type { ModelOption } from '../shared/contracts.js';
import { antigravityRequiresSignIn, locateAntigravity } from './antigravityAccount.js';

const exec = promisify(execFile);
const TIMEOUT_MS = 6 * 60_000;
const MAX_RESPONSE_BYTES = 16 * 1024 * 1024;
const generationSettings = {
  agentMode: '',
  modelProvider: '',
  toolPermission: 'strict',
  allowNonWorkspaceAccess: false,
  useG1Credits: false,
  permissions: { deny: ['command(*)', 'read_file(*)', 'write_file(*)', 'mcp(*)', 'read_url(*)', 'execute_url(*)'] },
};

export interface AntigravityGenerationRequest {
  cwd: string;
  model: string;
  prompt: string;
  signal?: AbortSignal;
  jsonSchema?: Record<string, unknown>;
}

async function requireCli(): Promise<string> {
  const binary = await locateAntigravity();
  if (!binary) throw new Error('未找到 Antigravity CLI，请先在设置中连接 Antigravity。');
  return binary;
}

function cliFailure(diagnostic: string, action: string): Error {
  if (/quota|credit limit|RESOURCE_EXHAUSTED|rate limit/i.test(diagnostic)) {
    return new Error('Antigravity 模型额度不足或请求过于频繁，请检查账户额度后重试。');
  }
  if (antigravityRequiresSignIn(diagnostic)) {
    return new Error('Antigravity 需要登录，请在设置中连接 Google 账户。');
  }
  if (/model.*(?:unknown|not found|not available|not supported)|(?:unknown|invalid) model/i.test(diagnostic)) {
    return new Error('当前 Antigravity 账户无法使用所选模型，请刷新模型列表。');
  }
  return new Error(`Antigravity ${action}失败，请检查 CLI、账户状态及网络连接。`);
}

export class AntigravityGenerationClient {
  async listModels(): Promise<ModelOption[]> {
    const binary = await requireCli();
    let output: string;
    try {
      const result = await exec(binary, ['models'], { cwd: tmpdir(), timeout: 30_000, maxBuffer: 1024 * 1024 });
      output = result.stdout;
    } catch (error) {
      throw cliFailure(String((error as { stderr?: string }).stderr ?? ''), '模型查询');
    }
    const models = new Map<string, ModelOption>();
    for (const row of output.split(/\r?\n/)) {
      const match = /^([\w][\w./:-]*)\t+([^\t]+)$/.exec(row.trim());
      if (!match) continue;
      const [, id, displayName] = match;
      const effort = /-(low|medium|high|xhigh|max)$/.exec(id)?.[1];
      models.set(id, {
        id, model: id, displayName, description: '', isDefault: false,
        defaultEffort: effort ?? '', efforts: effort ? [effort] : [],
      });
    }
    if (!models.size) throw cliFailure(output, '模型查询');
    return [...models.values()];
  }

  async generate(request: AntigravityGenerationRequest): Promise<string> {
    request.signal?.throwIfAborted();
    if (!request.model.trim() || !request.prompt.trim()) throw new Error('请选择 Antigravity 模型并填写任务。');
    const binary = await requireCli();
    // Keep project files, workspace hooks and instructions out of this text-only turn.
    const project = basename(request.cwd).replace(/[^\p{L}\p{N}_-]/gu, '').slice(0, 24);
    const workspace = await mkdtemp(join(tmpdir(), `noobi-agy-${project}-`));
    try {
      return await generateInWorkspace(binary, workspace, request);
    } finally {
      await rm(workspace, { recursive: true, force: true });
    }
  }
}

async function generateInWorkspace(binary: string, workspace: string, request: AntigravityGenerationRequest): Promise<string> {
  const deadline = AbortSignal.timeout(TIMEOUT_MS);
  const signal = request.signal ? AbortSignal.any([request.signal, deadline]) : deadline;
  signal.throwIfAborted();
  const args = [
    '--sandbox', '--disable-slash-commands', '--settings', JSON.stringify(generationSettings),
    '--model', request.model, '--input-format', 'stream-json', '--output-format', 'stream-json',
    '--print-timeout', '5m',
  ];
  if (request.jsonSchema) args.push('--json-schema', JSON.stringify(request.jsonSchema));
  const child = spawn(binary, args, { cwd: workspace, signal, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
  let diagnostic = '';
  let initialized = false;
  let answer: string | null = null;
  const exited = new Promise<number | null>((resolve) => child.once('close', resolve));
  child.once('error', (error) => { diagnostic = error.message; });
  child.stdin.on('error', (error) => { diagnostic = error.message; });
  child.stderr.setEncoding('utf8').on('data', (chunk: string) => { diagnostic = (diagnostic + chunk).slice(-4096); });
  const reader = createInterface({ input: child.stdout, crlfDelay: Infinity });
  try {
    for await (const line of reader) {
      if (!line.trim()) continue;
      if (Buffer.byteLength(line) > MAX_RESPONSE_BYTES) throw new Error('Antigravity 的响应超出大小限制。');
      const event = JSON.parse(line);
      if (event.event === 'init') {
        // Verify the actual CLI invocation before releasing the user's brief.
        if (initialized || event.init?.model !== request.model || event.init?.permission_mode !== 'strict') {
          throw new Error('Antigravity 未确认所选模型或工具权限，任务已停止。');
        }
        initialized = true;
        child.stdin.end(JSON.stringify({ event: 'user', message: { content: request.prompt } }) + '\n');
      }
      if (event.event === 'result') {
        const result = event.result;
        if (!initialized || result?.status !== 'SUCCESS') {
          throw cliFailure([diagnostic, result?.status, result?.response, result?.error?.message].join(' '), '生成');
        }
        answer = request.jsonSchema
          ? JSON.stringify(result.structured_output) ?? null
          : typeof result.response === 'string' ? result.response : null;
      }
    }
    const code = await exited;
    if (signal.aborted) {
      if (request.signal?.aborted) request.signal.throwIfAborted();
      throw new Error('Antigravity 模型响应超时。');
    }
    if (code !== 0 || !answer?.trim()) throw cliFailure(diagnostic, '生成');
    return answer;
  } finally {
    reader.close();
    child.stdin.destroy();
    child.kill();
    await exited;
  }
}
