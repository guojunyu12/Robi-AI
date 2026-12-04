import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import type { AppSettings, ModelOption, ProjectRecord } from '../../shared/contracts';
import { Composer, composerActionMode } from './Composer';

const project = {
  id: 'project-1',
  name: '测试游戏',
  idea: '制作一个游戏',
  root: '/tmp/project-1',
  createdAt: new Date(0).toISOString(),
  updatedAt: new Date(0).toISOString(),
  status: 'running',
  stage: 'code',
  engine: 'web',
  targetFrameRate: 60,
  noobiPackOverrideId: null,
  noobiCrewOverride: null,
  model: 'gpt-5.6-sol',
  threadId: '01a05d3b-5555-79f0-8551-6f6a0fc27ddf',
  toolsetVersion: 8,
  activeTurnId: 'turn-1',
  lastError: null,
} as ProjectRecord;

const models = [{
  id: 'gpt-5.6-sol',
  model: 'gpt-5.6-sol',
  displayName: 'GPT-5.6-Sol',
  description: '游戏制作模型',
  isDefault: true,
  defaultEffort: 'medium',
  efforts: ['medium', 'high'],
}] satisfies ModelOption[];

const settings = {
  defaultModel: 'gpt-5.6-sol',
  defaultEffort: 'medium',
} as AppSettings;

describe('Composer', () => {
  it('uses stop, send, and resume states without an intermediate loading state', () => {
    expect(composerActionMode(true, '', true)).toBe('stop');
    expect(composerActionMode(true, '降低敌人速度', true)).toBe('send');
    expect(composerActionMode(false, '', true)).toBe('resume');
    expect(composerActionMode(false, '', false)).toBe('send');
  });

  it('stays compact and editable while the current game generation is running', () => {
    const markup = renderToStaticMarkup(createElement(Composer, {
      project,
      models,
      settings,
      imageGenerationAvailable: true,
      onRun: vi.fn(),
      onStop: vi.fn(),
    }));

    expect(markup).toContain('asset-requirement is-chip');
    expect(markup).toContain('aria-label="暂停当前制作"');
    expect(markup).toContain('正在制作，可先输入下一条要求');
    expect(markup.match(/<textarea[^>]*disabled/gu)).toBeNull();
  });

  it('shows resume after a newly created game is stopped before a thread id exists', () => {
    const markup = renderToStaticMarkup(createElement(Composer, {
      project: { ...project, status: 'stopped', threadId: null, activeTurnId: null },
      models,
      settings,
      imageGenerationAvailable: true,
      onRun: vi.fn(),
      onStop: vi.fn(),
    }));

    expect(markup).toContain('aria-label="继续制作"');
    expect(markup).not.toContain('aria-label="发送制作要求"');
  });

  it('lets idle projects select a listed Codex model and effort while production is blocked', () => {
    const markup = renderToStaticMarkup(createElement(Composer, {
      project: { ...project, status: 'draft', threadId: null }, models, settings,
      imageGenerationAvailable: false, codexDisabled: true, onRun: vi.fn(), onStop: vi.fn(),
    }));
    expect(markup).toMatch(/<select aria-label="模型">/u);
    expect(markup).toMatch(/<select aria-label="推理强度">/u);
    expect(markup).toMatch(/<button[^>]+aria-label="发送制作要求"[^>]*disabled/u);
  });

  it('keeps a saved Antigravity project separate from Codex while loading its own catalog', () => {
    const markup = renderToStaticMarkup(createElement(Composer, {
      project: { ...project, provider: 'antigravity', model: 'gemini-example', status: 'completed', threadId: null },
      models, settings, codexDisabled: true, imageGenerationAvailable: false,
      onRun: vi.fn(), onStop: vi.fn(),
    }));
    expect(markup).toContain('value="antigravity" selected');
    expect(markup).toContain('正在读取 Antigravity 模型');
    expect(markup).toContain('aria-label="继续制作"');
    expect(markup).not.toContain(models[0].displayName);
    expect(markup).not.toContain('图片生成受阻');
  });

  it('preserves Codex for existing Godot projects and explains the alternate engine limit', () => {
    const markup = renderToStaticMarkup(createElement(Composer, {
      project: { ...project, engine: 'godot', status: 'draft' }, models, settings,
      imageGenerationAvailable: true, onRun: vi.fn(), onStop: vi.fn(),
    }));
    expect(markup).toContain('value="codex" selected');
    expect(markup).toMatch(/<option[^>]*disabled[^>]*>Antigravity（仅 Web）/u);
  });
});
