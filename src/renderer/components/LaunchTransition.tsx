import React from 'react';

export type LaunchTransitionPhase = 'running' | 'leaving';

interface LaunchTransitionProps {
  phase: LaunchTransitionPhase;
}

export function LaunchTransition({ phase }: LaunchTransitionProps) {
  return (
    <div
      className={`launch-transition is-${phase}`}
      role="status"
      aria-live="polite"
      aria-label="正在进入游戏制作工作台"
    >
      <strong>正在打开制作工作台…</strong>
    </div>
  );
}
