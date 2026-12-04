import React, { useEffect, useState } from 'react';
import type { AppSettings, GameProvider, ModelOption, ProjectRecord } from '../../shared/contracts';
import { toMessage } from '../ui';

export function useGameModels(
  codexModels: readonly ModelOption[],
  settings: AppSettings,
  settingsOpen: boolean,
  project?: ProjectRecord,
) {
  const initialProvider = project?.provider ?? 'codex';
  const [provider, setProvider] = useState<GameProvider>(initialProvider);
  const [choices, setChoices] = useState<Partial<Record<GameProvider, string>>>(
    project?.model ? { [initialProvider]: project.model } : {},
  );
  const [strengths, setStrengths] = useState<Partial<Record<GameProvider, string>>>({});
  const [antigravity, setAntigravity] = useState<{ models: ModelOption[]; error?: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const unsupported = provider === 'antigravity' && project?.engine === 'godot';
  const savedModel = project?.model;
  useEffect(() => {
    if (project?.status !== 'running') return;
    setProvider(initialProvider);
    if (savedModel) {
      setChoices((current) => current[initialProvider] === savedModel
        ? current : { ...current, [initialProvider]: savedModel });
    }
  }, [initialProvider, project?.status, savedModel]);

  useEffect(() => {
    setAntigravity(null);
    if (provider !== 'antigravity' || settingsOpen || unsupported) return;
    let active = true;
    void window.noobi.listAntigravityModels().then((models) => {
      if (active) setAntigravity({ models, error: models.length ? undefined : '当前 Antigravity 账户没有可用模型。' });
    }).catch((reason) => {
      if (active) setAntigravity({ models: [], error: toMessage(reason) });
    });
    return () => { active = false; };
  }, [provider, attempt, settingsOpen, unsupported]);

  const codex = provider === 'codex';
  const models = codex ? codexModels : antigravity?.models ?? [];
  const preferred = choices[provider] ?? (codex ? settings.defaultModel : null);
  const activeModel = models.find((item) => item.model === preferred)
    ?? models.find((item) => item.isDefault) ?? models[0] ?? null;
  const preferredEffort = strengths[provider] ?? (codex ? settings.defaultEffort : '');
  const effort = activeModel?.efforts.length
    ? (activeModel.efforts.includes(preferredEffort) ? preferredEffort : activeModel.defaultEffort)
    : '';
  return {
    provider, setProvider, models, activeModel, effort, unsupported,
    setModel: (model: string) => setChoices((current) => ({ ...current, [provider]: model })),
    setEffort: (value: string) => setStrengths((current) => ({ ...current, [provider]: value })),
    loading: !codex && !antigravity && !unsupported,
    error: codex ? undefined : antigravity?.error,
    retry: () => setAttempt((current) => current + 1),
  };
}

export function GameProviderPicker({ value, onChange, disabled, godotProject }: {
  value: GameProvider;
  onChange: (value: GameProvider) => void;
  disabled?: boolean;
  godotProject?: boolean;
}) {
  return (
    <label className="game-provider-picker">
      <span className="sr-only">制作服务</span>
      <select aria-label="制作服务" value={value} disabled={disabled} onChange={(event) => {
        onChange(event.target.value === 'antigravity' ? 'antigravity' : 'codex');
      }}>
        <option value="codex">Codex</option>
        <option value="antigravity" disabled={godotProject}>Antigravity{godotProject ? '（仅 Web）' : ''}</option>
      </select>
    </label>
  );
}

export function AntigravityModelNotice({ selection, onSettings }: {
  selection: ReturnType<typeof useGameModels>;
  onSettings?: () => void;
}) {
  if (selection.provider !== 'antigravity') return null;
  if (selection.unsupported) return <p className="provider-notice" role="status">此项目使用 Godot，请选择 Codex 继续制作。</p>;
  if (selection.loading) return <p className="provider-notice" role="status">正在读取 Antigravity 模型…</p>;
  if (!selection.error) return null;
  return (
    <div className="provider-notice" role="status">
      <span>{selection.error}</span>
      {onSettings ? <button type="button" onClick={onSettings}>账户设置</button> : null}
      <button type="button" onClick={selection.retry}>重试</button>
    </div>
  );
}
