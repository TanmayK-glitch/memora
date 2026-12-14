import { route } from './model';

export const sidebarSelector = 'side-navigation-content, bard-sidenav, mat-sidenav, [role="navigation"], nav, aside';
export function sidebar(): HTMLElement | null {
  for (const element of document.querySelectorAll<HTMLElement>(sidebarSelector)) {
    if (element.querySelector('[data-test-id*="new-chat"], [data-test-id="conversation"], a[href*="/app"], [aria-label*="New chat" i]'))
      return element.querySelector<HTMLElement>('side-navigation-content') || element;
  }
  return document.querySelector('side-navigation-content');
}
export function conversationTitle(url: string) {
  const id = route(url)?.id;
  if (!id) return '';
  for (const link of document.querySelectorAll<HTMLAnchorElement>('a[href*="/app/"]')) {
    if (route(link.href)?.id === id) {
      const title = (link.querySelector('.conversation-title') || link).textContent?.trim();
      if (title) return title;
    }
  }
  const heading = document.querySelector('[data-test-id="conversation-title"], .conversation-title-container h1');
  if (heading?.textContent?.trim()) return heading.textContent.trim();
  return cleanTitle(document.title);
}
export function cleanTitle(text: string) {
  const title = text.replace(/[\u200e\u200f]/g, '').replace(/\s*[-–—|]\s*(?:Google )?Gemini$/i, '').trim();
  return /^(?:Google )?Gemini(?: Apps)?$/i.test(title) ? '' : title;
}

// A launch belongs to this document only. User navigation, history traversal,
// and pagehide invalidate it even when Gemini keeps the same composer alive.
export function trackDraft(project: string, save: (project: string, url: string, title: string) => Promise<void>, status: (text: string) => void, onStop: () => void) {
  const initial = route(location.href);
  if (!initial || initial.chat) return;
  const controller = new AbortController();
  const opts = { capture: true, signal: controller.signal };
  let sentAt = 0;
  let previousChats = new Set<string | undefined>();
  let sentText = '';
  let candidate = '';
  const normalize = (s: string) => s.replace(/\s+/g, ' ').trim();
  const stop = () => { controller.abort(); clearInterval(timer); onStop(); };
  const cancel = () => { stop(); status('Automatic filing canceled. You can still add the current chat.'); };
  const editorSelector = 'rich-textarea [contenteditable=true], [contenteditable=true][role=textbox], .ql-editor[contenteditable=true], textarea';
  function markSend() {
    const editor = document.querySelector<HTMLElement>(editorSelector);
    const text = normalize(editor instanceof HTMLTextAreaElement ? editor.value : editor?.innerText || '');
    if (!text || location.pathname.replace(/\/$/, '') !== new URL(initial!.draft).pathname) return;
    sentAt = Date.now();
    sentText = text;
    previousChats = new Set(Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href*="/app/"]'), a => route(a.href)?.id));
  }
  function clicked(event: Event) {
    const el = event.target;
    if (!(el instanceof Element) || !event.isTrusted) return;
    const control = el.closest('button,a,[role=button]');
    const label = [control?.getAttribute('aria-label'), control?.getAttribute('data-test-id'), control?.getAttribute('mattooltip')].join(' ');
    if (control && /\bsend(?:[ -](?:message|prompt|button))?\b/i.test(label) && !control.matches(':disabled,[aria-disabled=true]')) markSend();
    else if (event.composedPath().some(node => node instanceof Element && node.matches('a[href], [data-test-id="conversation"]')) || /new[ -]chat/i.test(label)) cancel();
  }
  document.addEventListener('click', clicked, opts);
  document.addEventListener('keydown', event => {
    if (event.isTrusted && event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.target instanceof Element && event.target.closest(editorSelector)) markSend();
  }, opts);
  window.addEventListener('popstate', cancel, opts);
  window.addEventListener('pagehide', stop, opts);
  function check() {
    const current = route(location.href);
    if (!current || current.draft !== initial!.draft || (sentAt && Date.now() - sentAt > 120000)) return cancel();
    if (!current.chat) { if (candidate) cancel(); return; }
    if (!sentAt || previousChats.has(current.id) || (candidate && candidate !== current.chat)) return cancel();
    candidate = current.chat;
    const firstTurn = document.querySelector('user-query .query-text, user-query, [data-message-author-role="user"]');
    // Verify the user's submitted text against the rendered first turn. Ambiguous
    // transitions (including UI changes) stay available for explicit saving.
    if (!firstTurn || !normalize(firstTurn.textContent || '').includes(sentText)) return;
    const title = conversationTitle(current.chat);
    if (!title && Date.now() - sentAt < 5000) return;
    stop();
    void save(project, current.chat, title);
  }
  const timer = window.setInterval(check, 160);
  status('This draft will be filed after your first message.');
}
