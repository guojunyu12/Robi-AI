import { ArrowUp, Play, Square, WandSparkles } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';

import type {
  AppSettings,
  GameProvider,
  ModelOption,
  ProjectRecord,
} from '../../shared/contracts';
import { AssetRequirement } from './AssetRequirement';
import { AntigravityModelNotice, GameProviderPicker, useGameModels } from './GameProviderPicker';

interface ComposerProps {
  project: ProjectRecord;
  models: readonly ModelOption[];
  settings: AppSettings;
  imageGenerationAvailable: boolean;
  codexDisabled?: boolean;
  settingsOpen?: boolean;
  onAntigravitySettings?: () => void;
  onRun: (
    prompt: string,
    model: string | null,
    effort: string | null,
    provider: GameProvider,
  ) => Promise<void>;
  onStop: () => Promise<void>;
}

export type ComposerActionMode = 'send' | 'stop' | 'resume';

interface QueuedRun {
  projectId: string;
  prompt: string;
  model: string | null;
  effort: string | null;
  provider: GameProvider;
}

export function composerActionMode(
  running: boolean,
  prompt: string,
  resumable: boolean,
): ComposerActionMode {
  if (prompt.trim()) return 'send';
  if (running) return 'stop';
  return resumable ? 'resume' : 'send';
}

export function Composer({
  project,
  models,
  settings,
  imageGenerationAvailable,
  codexDisabled = false,
  settingsOpen = false,
  onAntigravitySettings,
  onRun,
  onStop,
}: ComposerProps) {
  const [prompt, setPrompt] = useState('');
  const selection = useGameModels(models, settings, settingsOpen, project);
  const { provider, activeModel, effort } = selection;
  const runBlocked = provider === 'codex' ? codexDisabled : !activeModel || selection.unsupported;
  const [queuedRun, setQueuedRun] = useState<QueuedRun | null>(null);
  const queuedRunRef = useRef(false);
  const running = project.status === 'running';
  const threadId = provider === (project.provider ?? 'codex') ? project.threadId : null;
  const resumable = Boolean(threadId) || project.status === 'stopped'
    || (provider === 'antigravity' && project.status !== 'draft');
  const actionMode = composerActionMode(running, prompt, resumable);

  useEffect(() => {
    setPrompt('');
    setQueuedRun(null);
    queuedRunRef.current = false;
  }, [project.id]);

  useEffect(() => {
    if (running || runBlocked || !queuedRun || queuedRunRef.current) return;
    if (queuedRun.projectId !== project.id) {
      setQueuedRun(null);
      return;
    }
    const nextRun = queuedRun;
    queuedRunRef.current = true;
    void onRun(nextRun.prompt, nextRun.model, nextRun.effort, nextRun.provider)
      .then(() => {
        setQueuedRun((current) => (current === nextRun ? null : current));
      })
      .catch(() => {
        setPrompt((current) => current || nextRun.prompt);
        setQueuedRun((current) => (current === nextRun ? null : current));
      })
      .finally(() => {
        queuedRunRef.current = false;
      });
  }, [runBlocked, onRun, project.id, queuedRun, running]);

  async function submit() {
    if (runBlocked || !activeModel) return;
    if (running) {
      const nextPrompt = prompt.trim();
      if (!nextPrompt) return;
      setQueuedRun((current) => ({
        projectId: project.id,
        prompt: current?.projectId === project.id
          ? `${current.prompt}\n\n${nextPrompt}`
          : nextPrompt,
        model: activeModel?.model ?? null,
        effort: effort || null,
        provider,
      }));
      setPrompt('');
      return;
    }
    const nextPrompt = prompt.trim()
      || (project.status === 'draft' ? project.idea : '继续完成并验证当前游戏。');
    try {
      await onRun(nextPrompt, activeModel.model, effort || null, provider);
      setPrompt('');
    } catch {
      // The application shows the host error. Keep the prompt available for a retry.
    }
  }

  return (
    <section
      className={`composer${running ? ' is-running' : ''}`}
      aria-label={resumable ? '继续制作' : '开始制作'}
    >
      <div className="composer-body">
        <div className="composer-context">
          <span>
            <WandSparkles size={13} />
            {resumable ? '继续制作' : '开始制作'}
          </span>
          <span title={threadId ?? undefined}>
            {running
              ? (queuedRun ? '下一条要求已排队' : '正在制作，可先输入下一条要求')
              : '⌘ / Ctrl + Enter 发送'}
          </span>
        </div>
        <textarea
          value={prompt}
          rows={2}
          disabled={runBlocked}
          aria-label="给 Agent 的制作指令"
          placeholder={
            resumable
              ? '想改哪里？例如，让敌人移动得慢一点…'
              : '描述你希望制作的游戏，或直接使用项目创意启动…'
          }
          onChange={(event) => {
            setPrompt(event.target.value);
          }}
          onKeyDown={(event) => {
            if (
              (event.metaKey || event.ctrlKey) &&
              event.key === 'Enter' &&
              !runBlocked
            ) {
              event.preventDefault();
              void submit();
            }
          }}
        />
        <AntigravityModelNotice selection={selection} onSettings={onAntigravitySettings} />
        <div className="composer-toolbar">
          {provider === 'codex' ? <AssetRequirement variant="chip" imageGenerationAvailable={imageGenerationAvailable} /> : null}
          <div className="composer-controls">
            <GameProviderPicker
              value={provider}
              onChange={selection.setProvider}
              disabled={running || Boolean(queuedRun)}
              godotProject={project.engine === 'godot'}
            />
            <label title={activeModel?.description ?? '模型'}>
              <span className="sr-only">模型</span>
              <select
                aria-label="模型"
                value={activeModel?.model ?? ''}
                disabled={running || selection.models.length === 0}
                onChange={(event) => selection.setModel(event.target.value)}
              >
                {selection.models.length === 0 ? <option value="">暂无可用模型</option> : null}
                {selection.models.map((item) => (
                  <option value={item.model} key={item.id}>
                    {item.displayName}
                  </option>
                ))}
              </select>
            </label>
            {(provider === 'codex' || Boolean(activeModel?.efforts.length)) && <label className="effort-control">
              <span className="sr-only">推理强度</span>
              <select
                aria-label="推理强度"
                value={effort}
                disabled={running || !activeModel?.efforts.length}
                onChange={(event) => selection.setEffort(event.target.value)}
              >
                {(activeModel?.efforts ?? [settings.defaultEffort]).map((item) => (
                  <option value={item} key={item}>
                    {item.toUpperCase()}
                  </option>
                ))}
              </select>
            </label>}
            {actionMode === 'stop' ? (
              <button
                className="composer-action is-stop"
                type="button"
                aria-label="暂停当前制作"
                title="暂停当前制作"
                onClick={() => {
                  if (queuedRun?.projectId === project.id) {
                    setPrompt((current) => current || queuedRun.prompt);
                  }
                  setQueuedRun(null);
                  void onStop();
                }}
              >
                <Square size={11} fill="currentColor" />
              </button>
            ) : actionMode === 'resume' ? (
              <button
                className="composer-action is-resume"
                type="button"
                aria-label="继续制作"
                title="继续制作"
                disabled={runBlocked || !activeModel}
                onClick={() => void submit()}
              >
                <Play size={13} fill="currentColor" />
              </button>
            ) : (
              <button
                className="composer-action is-send"
                type="button"
                aria-label="发送制作要求"
                title="发送制作要求（⌘/Ctrl + Enter）"
                disabled={runBlocked || !activeModel}
                onClick={() => void submit()}
              >
                <ArrowUp size={17} strokeWidth={2.4} />
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
