import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  FileText,
  Gamepad2,
  ImagePlus,
  Menu,
  Moon,
  Paperclip,
  PanelsTopLeft,
  Settings,
  PencilLine,
  LoaderCircle,
  Sun,
  X,
} from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
} from 'react';

import type {
  AppSettings,
  GameProvider,
  ModelOption,
  ProjectRecord,
  RuntimeStatus,
} from '../../shared/contracts';
import studioHero from '../assets/robi-studio-hero.webp';
import { formatRelative, PROJECT_STATUS_LABELS } from '../ui';
import { ModelPicker } from './ModelPicker';
import { AntigravityModelNotice, GameProviderPicker, useGameModels } from './GameProviderPicker';
import { ProjectIconImage } from './ProjectIcon';
import { RotatingIdeaInput } from './RotatingIdeaInput';
import './home-gallery.css';

const GAME_IDEAS = [
  {
    id: 'cloud-glider',
    title: '云海滑翔',
    summary: '驾驶橙色滑翔机，穿过层层云雾收集风环。',
    cover: new URL('../assets/robi-covers/cloud-glider.webp', import.meta.url).href,
    prompt: '我想做一个轻快的飞行游戏。玩家驾驶橙色滑翔机在云海里穿行，用方向键控制高度和方向，连续穿过风环获得加分。让气流和云层慢慢变化，完成航程后可以再飞一次，挑战自己的纪录。',
  },
  {
    id: 'deep-sea',
    title: '深海寻光',
    summary: '开着小潜艇，跟随水母的微光探索海底。',
    cover: new URL('../assets/robi-covers/deep-sea.webp', import.meta.url).href,
    prompt: '我想做一个宁静的深海探索游戏。玩家开着一艘小潜艇，在海底洞穴中找寻发光水母，用灯光记录不同颜色的水母。避开岩壁，在氧气用完前回到基地，带回自己的海洋图鉴。',
  },
  {
    id: 'moon-courier',
    title: '月面快递',
    summary: '驾驶月球车越过陨石坑，把包裹送到月球站。',
    cover: new URL('../assets/robi-covers/moon-courier.webp', import.meta.url).href,
    prompt: '做一个低重力快递游戏。玩家开着月球车，在起伏的月面运送包裹，用加速、刹车和平衡车身越过陨石坑。把货物完好送到下一个月球站，结算用时和包裹完好率。',
  },
] as const;

type IdeaKey = (typeof GAME_IDEAS)[number]['id'] | 'custom';
interface IdeaDraft {
  idea?: string;
  attachments?: File[];
}

const IMAGE_ACCEPT = '.png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp';
const FILE_ACCEPT = '.pdf,.md,.txt,.json,.csv,.wav,.mp3,.ogg,.glb';
const SUPPORTED_ATTACHMENT = /\.(?:png|jpe?g|webp|pdf|md|txt|json|csv|wav|mp3|ogg|glb)$/iu;
const MAX_HOME_ATTACHMENTS = 20;

export interface HomeLaunchInput {
  idea: string;
  provider: GameProvider;
  model: string | null;
  effort: string | null;
  attachments: readonly File[];
}

export interface HomeNavigation {
  destination: 'gallery' | 'custom';
}

interface HomeDashboardProps {
  runtime: RuntimeStatus;
  settings: AppSettings;
  projects: readonly ProjectRecord[];
  models: readonly ModelOption[];
  imageGenerationAvailable: boolean;
  busy: boolean;
  settingsOpen: boolean;
  navigation: HomeNavigation;
  onLaunch: (input: HomeLaunchInput) => Promise<void>;
  onOpenProject: (project: ProjectRecord) => void;
  onOpenRail: () => void;
  onOpenSettings: (section?: 'account' | 'antigravity' | 'environment' | 'media') => void;
  onToggleTheme: () => void;
}

export function HomeDashboard({
  runtime,
  settings,
  projects,
  models,
  imageGenerationAvailable,
  busy,
  settingsOpen,
  navigation,
  onLaunch,
  onOpenProject,
  onOpenRail,
  onOpenSettings,
  onToggleTheme,
}: HomeDashboardProps) {
  const [editing, setEditing] = useState<IdeaKey | null>(null);
  const [drafts, setDrafts] = useState<Partial<Record<IdeaKey, IdeaDraft>>>({});
  const picked = GAME_IDEAS.find((item) => item.id === editing);
  const draft = editing ? drafts[editing] : undefined;
  const idea = draft?.idea ?? picked?.prompt ?? '';
  const attachments = draft?.attachments ?? [];
  const recentProjects = [...projects].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 6);
  const [attachmentNotice, setAttachmentNotice] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const ideaInputRef = useRef<HTMLTextAreaElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const selection = useGameModels(models, settings, settingsOpen);
  const { provider, activeModel, effort } = selection;
  const codex = provider === 'codex';
  const runtimeReady = codex ? runtime.state === 'ready' && Boolean(runtime.account) : Boolean(activeModel);
  const launchReady = runtimeReady && (!codex || imageGenerationAvailable) && idea.trim().length > 0 && !busy;

  useEffect(() => {
    setEditing(navigation.destination === 'custom' ? 'custom' : null);
    setAttachmentNotice('');
    setDragActive(false);
    dragDepth.current = 0;
  }, [navigation]);

  useEffect(() => {
    scrollRef.current?.scrollTo(0, 0);
    if (editing) ideaInputRef.current?.focus({ preventScroll: true });
  }, [editing, navigation]);

  function changeDraft(changes: IdeaDraft) {
    if (!editing) return;
    setDrafts((current) => ({ ...current, [editing]: { ...current[editing], ...changes } }));
  }

  function selectIdea(key: IdeaKey | null) {
    if (!key && editing) {
      const trigger = editing === 'custom' ? '[data-action="custom-idea"]' : `[data-idea="${editing}"]`;
      window.requestAnimationFrame(() => scrollRef.current?.querySelector<HTMLButtonElement>(trigger)?.focus());
    }
    setEditing(key);
    setAttachmentNotice('');
    setDragActive(false);
    dragDepth.current = 0;
  }

  async function submit() {
    if (!launchReady) return;
    await onLaunch({
      idea: idea.trim(),
      provider,
      model: activeModel?.model ?? null,
      effort: effort || null,
      attachments,
    });
  }

  function addAttachments(files: readonly File[]) {
    if (busy || files.length === 0) return;
    const supported = files.filter((file) => SUPPORTED_ATTACHMENT.test(file.name));
    const unsupportedCount = files.length - supported.length;
    const known = new Set(attachments.map(attachmentKey));
    const added: File[] = [];
    for (const file of supported) {
      if (attachments.length + added.length >= MAX_HOME_ATTACHMENTS) break;
      const key = attachmentKey(file);
      if (known.has(key)) continue;
      known.add(key);
      added.push(file);
    }
    if (added.length > 0) changeDraft({ attachments: [...attachments, ...added] });
    const messages = [
      added.length > 0 ? `已添加 ${added.length} 个附件` : '',
      unsupportedCount > 0 ? `忽略 ${unsupportedCount} 个不支持的文件` : '',
      attachments.length + supported.length > MAX_HOME_ATTACHMENTS ? `最多 ${MAX_HOME_ATTACHMENTS} 个` : '',
    ].filter(Boolean);
    setAttachmentNotice(messages.join('；'));
  }

  function removeAttachment(file: File) {
    const key = attachmentKey(file);
    changeDraft({ attachments: attachments.filter((item) => attachmentKey(item) !== key) });
    setAttachmentNotice('');
  }

  function handleDragEnter(event: DragEvent<HTMLDivElement>) {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    dragDepth.current += 1;
    setDragActive(true);
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDragActive(false);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    dragDepth.current = 0;
    setDragActive(false);
    addAttachments(Array.from(event.dataTransfer.files));
  }

  function handlePromptKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter' && launchReady) {
      event.preventDefault();
      void submit();
    }
  }

  return (
    <section className="home-dashboard robi-gallery">
      <header className="gallery-bar">
        <button className="home-mobile-menu" type="button" aria-label="打开导航" onClick={onOpenRail}>
          <Menu size={19} />
        </button>
        <span className="gallery-bar-title"><PanelsTopLeft size={17} aria-hidden="true" />{editing ? '新建游戏' : '创作空间'}</span>
        <div className="gallery-bar-actions">
          <button type="button" aria-label="切换主题" title="切换主题" onClick={onToggleTheme}>
            {settings.theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button type="button" aria-label="设置" title="设置" onClick={() => onOpenSettings()}>
            <Settings size={18} />
          </button>
        </div>
      </header>

      <div className="gallery-scroll" ref={scrollRef}>
        <div className="gallery-content">
          {!editing ? (
            <>
              <section className="gallery-ideas" aria-labelledby="home-title">
                <div className="gallery-intro">
                  <img className="gallery-hero-art" src={studioHero} alt="" />
                  <div className="gallery-hero-copy">
                    <div className="gallery-wordmark" aria-hidden="true">ROBI AI</div>
                    <h1 id="home-title">挑一个游戏，改成自己的</h1>
                    <p>选一个喜欢的点子，再改玩法、角色或目标。</p>
                    <button className="gallery-secondary" type="button" data-action="custom-idea" onClick={() => selectIdea('custom')}>
                      <PencilLine size={16} /> 自己写个点子
                    </button>
                  </div>
                </div>
                <h2 className="gallery-section-title">游戏点子</h2>
                <div className="gallery-cards">
                  {GAME_IDEAS.map((item) => (
                    <button type="button" key={item.id} data-idea={item.id} className="gallery-card"
                      aria-label={`改编游戏点子：${item.title}`} onClick={() => selectIdea(item.id)}>
                      <span className="gallery-card-art"><img src={item.cover} alt="" /></span>
                      <span className="gallery-card-copy">
                        <span className="gallery-card-line"><strong>{item.title}</strong><span className="gallery-card-arrow"><ArrowUpRight size={16} /></span></span>
                        <span className="gallery-card-summary">{item.summary}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </section>
              <section className="gallery-recent" aria-labelledby="recent-projects-title">
                <h2 id="recent-projects-title" className="gallery-section-title">最近的游戏</h2>
                {projects.length > 0 ? (
                  <div className="gallery-projects">
                    {recentProjects.map((project) => (
                      <button key={project.id} data-project-id={project.id} type="button" className="gallery-project"
                        onClick={() => onOpenProject(project)}>
                        <span className="gallery-project-icon">{project.icon
                          ? <ProjectIconImage project={project} className="project-icon-img" /> : <Gamepad2 size={21} />}</span>
                        <span className="gallery-project-copy">
                          <strong className="gallery-project-name">{project.name}</strong>
                          <small>{project.engine === 'godot' ? 'Godot 4' : '网页游戏'}</small>
                        </span>
                        <span className="gallery-project-status"><i className={`status-dot status-${project.status}`} />{PROJECT_STATUS_LABELS[project.status]}</span>
                        <time dateTime={project.updatedAt}>{formatRelative(project.updatedAt)}</time>
                        <ChevronRight size={16} />
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="gallery-project-empty">
                    <span className="gallery-project-icon"><Gamepad2 size={21} /></span>
                    <p>还没有游戏。开始制作后，可以在这里继续。</p>
                  </div>
                )}
              </section>
            </>
          ) : (
            <section className="gallery-editor" aria-labelledby="editor-title">
              <button className="gallery-back" type="button" disabled={busy} onClick={() => selectIdea(null)}>
                <ArrowLeft size={16} /> 返回游戏点子
              </button>
              <div className="gallery-edit-heading">
                {picked ? <img src={picked.cover} alt="" /> : null}
                <div>
                  <h1 id="editor-title">{picked ? picked.title : '写下你的游戏点子'}</h1>
                  <p>{picked ? '这个点子已经填好了。改成你喜欢的玩法，然后开始制作。' : '想让玩家扮演谁，做些什么？先用几句话说说看。'}</p>
                </div>
              </div>
              <div className={`gallery-compose${dragActive ? ' is-dragging' : ''}`}
                onDragEnter={handleDragEnter}
                onDragOver={(event) => {
                  if (!event.dataTransfer.types.includes('Files')) return;
                  event.preventDefault();
                  event.dataTransfer.dropEffect = 'copy';
                }}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
              >
                <label className="gallery-field-label" htmlFor="gallery-idea-input">游戏创意</label>
                <input
                  ref={imageInputRef}
                  className="sr-only"
                  type="file"
                  accept={IMAGE_ACCEPT}
                  multiple
                  tabIndex={-1}
                  onChange={(event) => {
                    addAttachments(Array.from(event.target.files ?? []));
                    event.target.value = '';
                  }}
                />
                <input
                  ref={fileInputRef}
                  className="sr-only"
                  type="file"
                  accept={FILE_ACCEPT}
                  multiple
                  tabIndex={-1}
                  onChange={(event) => {
                    addAttachments(Array.from(event.target.files ?? []));
                    event.target.value = '';
                  }}
                />
                <RotatingIdeaInput
                  ref={ideaInputRef}
                  id="gallery-idea-input"
                  aria-label="游戏创意"
                  value={idea}
                  busy={busy}
                  onChange={(event) => changeDraft({ idea: event.target.value })}
                  onKeyDown={handlePromptKeyDown}
                />
                {attachments.length > 0 ? (
                  <div className="home-attachment-list" aria-label="已添加的参考附件">
                    {attachments.map((file) => (
                      <div className="home-attachment" key={attachmentKey(file)}>
                        <AttachmentPreview file={file} />
                        <span>
                          <strong title={file.name}>{file.name}</strong>
                          <small>{formatFileSize(file.size)}</small>
                        </span>
                        <button
                          type="button"
                          aria-label={`移除 ${file.name}`}
                          disabled={busy}
                          onClick={() => removeAttachment(file)}
                        >
                          <X size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : null}
                {attachmentNotice ? <div className="home-attachment-notice" role="status">{attachmentNotice}</div> : null}
                <div className="gallery-attachments">
                  <button type="button" disabled={busy} onClick={() => imageInputRef.current?.click()}>
                    <ImagePlus size={16} /> 添加图片
                  </button>
                  <button type="button" disabled={busy} onClick={() => fileInputRef.current?.click()}>
                    <Paperclip size={16} /> 添加文件
                  </button>
                </div>
                <div className="gallery-launch-row">
                  <div className="gallery-model-controls">
                    <GameProviderPicker value={provider} onChange={selection.setProvider} disabled={busy} />
                    <ModelPicker
                      models={selection.models}
                      value={activeModel?.model ?? ''}
                      effort={effort}
                      defaultModel={codex ? settings.defaultModel : null}
                      defaultEffort={codex ? settings.defaultEffort : activeModel?.defaultEffort}
                      disabled={busy}
                      onChange={selection.setModel}
                      onEffortChange={selection.setEffort}
                    />
                  </div>
                  <button className="gallery-start" data-action="start-game" type="button" disabled={!launchReady}
                    onClick={() => void submit()}>
                    {busy ? <><LoaderCircle className="spin" size={16} /> 正在创建</> : <>开始制作 <ArrowRight size={16} /></>}
                  </button>
                </div>
                {codex && (!runtimeReady || !imageGenerationAvailable) ? (
                  <div className="gallery-gate" role="status">
                    <span>{!runtimeReady ? '连接 Codex 账户后即可开始。' : 'Codex 需要可用的图像服务才能开始制作。'}</span>
                    <button type="button" onClick={() => onOpenSettings(!runtimeReady ? 'account' : 'media')}>
                      {!runtimeReady ? '账户设置' : '图像设置'} <ArrowRight size={13} />
                    </button>
                  </div>
                ) : null}
                <AntigravityModelNotice selection={selection} onSettings={() => onOpenSettings('antigravity')} />
                {dragActive ? (
                  <div className="home-attachment-drop" role="status">
                    <Paperclip size={22} />
                    <strong>松开即可添加到游戏需求</strong>
                    <span>支持图片、PDF、文本、音频和 GLB</span>
                  </div>
                ) : null}
              </div>
            </section>
          )}
        </div>
      </div>
    </section>
  );
}

function AttachmentPreview({ file }: { file: File }) {
  const [url, setUrl] = useState('');
  const image = /^image\//iu.test(file.type) || /\.(?:png|jpe?g|webp)$/iu.test(file.name);

  useEffect(() => {
    if (!image) {
      setUrl('');
      return undefined;
    }
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file, image]);

  return url ? <img src={url} alt="" /> : <span><FileText size={15} /></span>;
}

function attachmentKey(file: File): string {
  return `${file.name}\u0000${file.size}\u0000${file.lastModified}`;
}

function formatFileSize(size: number): string {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.ceil(size / 1024)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}
