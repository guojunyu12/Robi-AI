import { describe, expect, it } from 'vitest';

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PixelPageTransition } from './PixelPageTransition';
import {
  NOOBI_TRANSITION_SCENE_COUNT,
  noobiTransitionSceneIndex,
} from './noobiTransitionScenes';

describe('workspace transition', () => {
  it.each(['covering', 'revealing'] as const)('exposes the %s phase to the fade animation', (phase) => {
    const markup = renderToStaticMarkup(createElement(PixelPageTransition, {
      phase, runId: 3, direction: 'forward', onComplete: () => {},
    }));
    expect(markup).toContain('data-run-id="3"');
    expect(markup).toContain(`data-phase="${phase}"`);
    expect(markup).toContain('aria-hidden="true"');
  });
});

describe('Noobi transition scene rotation', () => {
  it('ships nine scenes and advances one scene per transition run', () => {
    expect(NOOBI_TRANSITION_SCENE_COUNT).toBe(9);
    expect(noobiTransitionSceneIndex(1)).toBe(0);
    expect(noobiTransitionSceneIndex(9)).toBe(8);
    expect(noobiTransitionSceneIndex(10)).toBe(0);
  });

  it('uses the first scene for an initial or invalid run id', () => {
    expect(noobiTransitionSceneIndex(0)).toBe(0);
    expect(noobiTransitionSceneIndex(Number.NaN)).toBe(0);
  });
});
