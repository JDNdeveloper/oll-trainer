// Embeds of JPerm's OLL video, starting at one case's segment.

import { VIDEO_ID, type OllCase } from '../data/cases.ts';
import { h, icon } from './dom.ts';

const EMBED_ORIGIN = 'https://www.youtube-nocookie.com';

export function videoUrl(ollCase: OllCase): string {
  return `https://www.youtube.com/watch?v=${VIDEO_ID}&t=${ollCase.videoStart}s`;
}

export function videoEmbed(ollCase: OllCase, autoplay = false): HTMLElement {
  const parameters = new URLSearchParams({
    start: String(ollCase.videoStart),
    end: String(ollCase.videoEnd),
    rel: '0',
    playsinline: '1',
    // Hides video annotations, which cover the alg text.
    iv_load_policy: '3',
    // Lets the page send player commands, such as pausing, with postMessage.
    enablejsapi: '1',
  });
  if (autoplay) {
    parameters.set('autoplay', '1');
  }
  return h(
    'div',
    { class: 'video' },
    h('iframe', {
      src: `${EMBED_ORIGIN}/embed/${VIDEO_ID}?${parameters}`,
      title: `JPerm OLL ${ollCase.number}`,
      allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen',
      allowfullscreen: true,
      loading: 'lazy',
    }),
  );
}

export function formatVideoTime(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

// Pauses every video embed on the page, using the player's postMessage API.
function pauseAllVideos(): void {
  for (const iframe of document.querySelectorAll<HTMLIFrameElement>('.video iframe')) {
    iframe.contentWindow?.postMessage(JSON.stringify({ event: 'command', func: 'pauseVideo', args: [] }), EMBED_ORIGIN);
  }
}

export function isVideoModalOpen(): boolean {
  return document.querySelector('.video-modal') !== null;
}

// Opens the case's video in a large overlay. Escape, the close button or a click outside closes it.
export function openVideoModal(ollCase: OllCase, caption?: string): void {
  document.querySelector('.video-modal')?.remove();
  // The smaller embed behind the overlay keeps playing otherwise, so both videos would play at once.
  pauseAllVideos();
  const close = () => {
    modal.remove();
    window.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('blur', onWindowBlur);
  };
  // Clicking the video moves keyboard focus into YouTube's iframe, and key presses there never
  // reach this page. Taking focus back right away keeps Escape working. The click itself still
  // reaches the video, so its controls keep working.
  const onWindowBlur = () => {
    window.setTimeout(() => {
      if (document.activeElement?.tagName === 'IFRAME' && modal.isConnected) {
        closeButton.focus();
      }
    }, 0);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      // The overlay can be open during a solve, and the trainer's own Escape shortcut would fail it.
      event.stopPropagation();
      close();
    } else if ((event.key === 'c' || event.key === 'C') && !event.metaKey && !event.ctrlKey && !event.altKey) {
      event.preventDefault();
      // The capture listener runs before the page's own shortcuts, and stopping the event keeps a
      // page from also acting on it.
      event.stopPropagation();
      if (!event.repeat) {
        replayClip();
      }
    }
  };
  const closeButton = h('button', { class: 'video-modal-close', 'aria-label': 'Close video (Escape)', title: 'Close (Escape)', onclick: () => close() }, '✕');
  let embed = videoEmbed(ollCase, true);
  // A new iframe starts back at the case's timestamp, and autoplay restarts it right away.
  const replayClip = () => {
    const replacement = videoEmbed(ollCase, true);
    embed.replaceWith(replacement);
    embed = replacement;
  };
  const replayButton = h('button', { class: 'video-modal-replay', onclick: replayClip }, icon('replay'), 'Replay clip (C)');
  const modal = h(
    'div',
    {
      class: 'video-modal',
      role: 'dialog',
      'aria-modal': 'true',
      onclick: (event: Event) => {
        if (event.target === modal) {
          close();
        }
      },
    },
    h(
      'div',
      { class: 'video-modal-content' },
      h(
        'div',
        { class: 'video-modal-header' },
        h('span', { class: 'video-modal-title' }, `OLL ${ollCase.number}`),
        caption ? h('span', { class: 'video-modal-caption' }, caption) : null,
        replayButton,
        closeButton,
      ),
      embed,
    ),
  );
  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('blur', onWindowBlur);
  document.body.append(modal);
  closeButton.focus();
}
