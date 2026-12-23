// Embeds of JPerm's OLL video, starting at one case's segment.

import { VIDEO_ID, type OllCase } from '../data/cases.ts';
import { shortcutHint } from './device.ts';
import { h, icon, phoneHiddenLabel } from './dom.ts';

const EMBED_ORIGIN = 'https://www.youtube-nocookie.com';

export function videoUrl(ollCase: OllCase): string {
  return `https://www.youtube.com/watch?v=${VIDEO_ID}&t=${ollCase.videoStart}s`;
}

// The case shown by each embed, so the embed can be rebuilt when the connection comes back.
const embedCases = new WeakMap<Element, OllCase>();

// The case's video, or a message in its place while offline.
export function videoEmbed(ollCase: OllCase, autoplay = false): HTMLElement {
  const embed = h('div', { class: 'video' }, videoContent(ollCase, autoplay));
  embedCases.set(embed, ollCase);
  return embed;
}

function videoContent(ollCase: OllCase, autoplay = false): HTMLElement {
  return navigator.onLine ? videoIframe(ollCase, autoplay) : h('div', { class: 'video-unavailable' }, 'Video unavailable offline');
}

// Swaps the embeds on the page between the video and the offline message.
function updateEmbeds(): void {
  for (const embed of document.querySelectorAll('.video')) {
    const ollCase = embedCases.get(embed);
    if (ollCase) {
      embed.replaceChildren(videoContent(ollCase));
    }
  }
}

window.addEventListener('online', updateEmbeds);
window.addEventListener('offline', updateEmbeds);

function videoIframe(ollCase: OllCase, autoplay: boolean): HTMLIFrameElement {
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
  const iframe = h('iframe', {
    src: `${EMBED_ORIGIN}/embed/${VIDEO_ID}?${parameters}`,
    title: `JPerm OLL ${ollCase.number}`,
    allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen',
    allowfullscreen: true,
    loading: 'lazy',
  }) as HTMLIFrameElement;
  iframe.addEventListener('load', () => connectPlayer(iframe));
  return iframe;
}

// The embeds whose player has answered this page, which means that it accepts commands.
const readyPlayers = new WeakSet<HTMLIFrameElement>();

function sendToPlayer(iframe: HTMLIFrameElement, message: Record<string, unknown>): void {
  iframe.contentWindow?.postMessage(JSON.stringify(message), EMBED_ORIGIN);
}

function sendCommand(iframe: HTMLIFrameElement, func: string, args: unknown[] = []): void {
  sendToPlayer(iframe, { event: 'command', func, args });
}

// Asks the player to answer this page. The player can start listening for messages some time after
// the iframe loads, so the request repeats until the player answers.
function connectPlayer(iframe: HTMLIFrameElement): void {
  readyPlayers.delete(iframe);
  const requestAnswer = () => {
    if (readyPlayers.has(iframe) || !iframe.isConnected) {
      window.clearInterval(timer);
      return;
    }
    sendToPlayer(iframe, { event: 'listening', id: VIDEO_ID, channel: 'widget' });
  };
  const timer = window.setInterval(requestAnswer, 250);
  requestAnswer();
}

function isPlayingMessage(data: unknown): boolean {
  try {
    // YouTube's player state 1 means playing.
    return JSON.parse(String(data))?.info?.playerState === 1;
  } catch {
    return false;
  }
}

// Each embed's iframe fires a bubbling `clipplaying` event whenever its video starts playing,
// including when the user starts it with YouTube's own controls.
window.addEventListener('message', (event) => {
  if (event.origin !== EMBED_ORIGIN) {
    return;
  }
  for (const iframe of document.querySelectorAll<HTMLIFrameElement>('.video iframe')) {
    if (iframe.contentWindow === event.source) {
      readyPlayers.add(iframe);
      if (isPlayingMessage(event.data)) {
        iframe.dispatchEvent(new Event('clipplaying', { bubbles: true }));
      }
    }
  }
});

// Plays the clip of the embed inside the container from its start. Seeking keeps the loaded player
// and its buffered video, so it is much faster than loading a new iframe.
export function replayVideo(container: HTMLElement, ollCase: OllCase): void {
  const iframe = container.querySelector<HTMLIFrameElement>('.video iframe');
  if (!iframe) {
    return;
  }
  if (readyPlayers.has(iframe)) {
    sendCommand(iframe, 'seekTo', [ollCase.videoStart, true]);
    sendCommand(iframe, 'playVideo');
  } else {
    // A player that has not answered ignores commands, but a new iframe with autoplay still works.
    iframe.parentElement?.replaceWith(videoEmbed(ollCase, true));
  }
}

export function formatVideoTime(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

// Pauses every video embed on the page, using the player's postMessage API.
function pauseAllVideos(): void {
  for (const iframe of document.querySelectorAll<HTMLIFrameElement>('.video iframe')) {
    sendCommand(iframe, 'pauseVideo');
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
  const closeButton = h('button', { class: 'video-modal-close', 'aria-label': `Close video${shortcutHint('Escape')}`, title: `Close${shortcutHint('Escape')}`, onclick: () => close() }, '✕');
  const replayClip = () => replayVideo(modal, ollCase);
  const replayButton = h('button', { class: 'video-modal-replay', onclick: replayClip }, icon('replay'), phoneHiddenLabel(`Replay clip${shortcutHint('c')}`));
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
      videoEmbed(ollCase, true),
    ),
  );
  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('blur', onWindowBlur);
  document.body.append(modal);
  closeButton.focus();
}
