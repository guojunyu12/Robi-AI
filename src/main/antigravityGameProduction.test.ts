import { mkdtemp, mkdir, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runAntigravityGameProduction } from './antigravityGameProduction.js';
import { readGameplayPlaytestManifest } from './gameplayExperienceEvaluator.js';
import { verifyWebProductionBuild } from './webProductionBuild.js';

const dirs: string[] = [];
afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});
const original = '<html><canvas></canvas><script src="game.js"></script></html>';
async function setup() {
  const root = await mkdtemp(join(tmpdir(), 'noobi-antigravity-'));
  dirs.push(root);
  await Promise.all(['.noobi', 'dist', 'references/uploads'].map((name) => mkdir(join(root, name), { recursive: true })));
  await Promise.all([
    writeFile(join(root, 'index.html'), original), writeFile(join(root, 'dist/index.html'), '<p>prior release</p>'),
    writeFile(join(root, '.noobi/playtest.json'), '{"prior":true}'), writeFile(join(root, 'game.js'), '// Original moon crawler mechanics'),
    writeFile(join(root, 'references/uploads/brief.md'), 'Add violet craters'),
  ]);
  const options: Parameters<typeof runAntigravityGameProduction>[0] = {
    project: { root, name: 'Moon', idea: 'A lunar explorer', engine: 'web' },
    prompt: 'Improve movement', signal: new AbortController().signal, onStage: () => {},
    generate: vi.fn(async (prompt) => {
      if (prompt.startsWith('You are the read-only')) return 'Plan movement and restart.';
      if (prompt.startsWith('You are an independent')) return JSON.stringify({ pass: true, feedback: 'Looks good.' });
      return JSON.stringify({ javascript: "document.getElementById('game').getContext('2d').fillRect(4,4,50,50);" });
    }),
    validate: async () => {
      const result = await verifyWebProductionBuild(root);
      expect(result.detail).toBeTruthy();
      expect((await readGameplayPlaytestManifest(root)).entrypoint.path).toBe('dist/index.html');
      return { ok: result.ok, findings: result.ok ? [] : [result.detail] };
    },
  };
  return { options, root };
}

describe('Antigravity game production', () => {
  it('uses existing game code and references, archives the prior entry, builds and continues it', async () => {
    const { options, root } = await setup();
    await runAntigravityGameProduction(options);
    const built = await readFile(join(root, 'dist/index.html'), 'utf8');
    expect(built).toBe(await readFile(join(root, 'index.html'), 'utf8'));
    expect(built).toContain('fillRect');
    expect(vi.mocked(options.generate).mock.calls[1]![0]).toContain('Original moon crawler');
    expect(vi.mocked(options.generate).mock.calls[1]![0]).toContain('Add violet craters');
    const [run] = await readdir(join(root, '.noobi/antigravity-history'));
    expect(await readFile(join(root, '.noobi/antigravity-history', run!, 'index.html'), 'utf8')).toBe(original);
    expect(await readFile(join(root, 'game.js'), 'utf8')).toContain('moon crawler');
    await runAntigravityGameProduction(options);
    expect(vi.mocked(options.generate).mock.calls[4]![0]).toContain('fillRect');
  });
  it('requires an independent pass and actual build/playtest proof, rolls back every rejected candidate', async () => {
    const { options, root } = await setup();
    const validate = vi.fn(async () => ({ ok: false, findings: ['movement invisible'] }));
    await expect(runAntigravityGameProduction({ ...options, validate })).rejects.toThrow('movement invisible');
    expect(validate).toHaveBeenCalledTimes(4);
    expect(await readFile(join(root, 'index.html'), 'utf8')).toBe(original);
    expect(await readFile(join(root, 'dist/index.html'), 'utf8')).toBe('<p>prior release</p>');
    expect(await readFile(join(root, '.noobi/playtest.json'), 'utf8')).toBe('{"prior":true}');
  });
  it('preserves concurrent changes and refuses symlink inputs before sending data', async () => {
    const { options, root } = await setup();
    options.onStage = async (_, message) => {
      if (message.startsWith('已保留')) await writeFile(join(root, 'index.html'), 'Edited elsewhere');
    };
    await expect(runAntigravityGameProduction(options)).rejects.toThrow('变化');
    expect(await readFile(join(root, 'index.html'), 'utf8')).toBe('Edited elsewhere');
    await symlink(join(root, 'game.js'), join(root, 'references/uploads/hidden.txt'));
    vi.mocked(options.generate).mockClear();
    await expect(runAntigravityGameProduction(options)).rejects.toThrow('无法读取');
    expect(options.generate).not.toHaveBeenCalled();
  });
});
