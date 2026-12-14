import { makeSidebar } from '../lib/sidebar';
import { conversationTitle, sidebar, trackDraft } from '../lib/gemini';
import { KEY, library, route } from '../lib/model';
import { request, readLibrary, errorText } from '../lib/api';

export default defineContentScript({
  matches: ['https://gemini.google.com/*'],
  main(ctx) {
    const view = makeSidebar();
    function mount() {
      if (view.host.isConnected) return;
      const container = sidebar();
      if (!container) return;
      const history = container.querySelector('conversations-list, [data-test-id="conversation-list"], infinite-scroller');
      if (history?.parentElement && history !== container) history.before(view.host);
      else container.prepend(view.host);
    }
    let frame = 0;
    const observer = new MutationObserver(() => {
      if (!view.host.isConnected && !frame) frame = requestAnimationFrame(() => { frame = 0; mount(); });
    });
    mount();
    observer.observe(document.documentElement, { childList:true, subtree:true });
    const changes = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'local' && changes[KEY]) {
        try { view.update(library(changes[KEY].newValue)); } catch (error) { view.status(errorText(error)); }
      }
    };
    chrome.storage.onChanged.addListener(changes);
    const metadata = (message: {kind: string}, _: chrome.runtime.MessageSender, reply: (v: unknown) => void) => {
      if (message.kind === 'metadata') reply({ url: route(location.href)?.chat, title: conversationTitle(location.href) });
    };
    chrome.runtime.onMessage.addListener(metadata);
    void readLibrary().then(view.update).catch(e => view.status(errorText(e)));
    void request<string | null>({kind:'claim'}).then(project => {
      if (!project) return;
      trackDraft(project, async (project, url, title) => {
        try { view.status(await request({kind:'save', project, url, title})); }
        catch (error) { view.status(errorText(error)); }
      }, view.status);
    }).catch(e => view.status(errorText(e)));
    ctx.onInvalidated(() => {
      observer.disconnect(); cancelAnimationFrame(frame); view.host.remove();
      chrome.storage.onChanged.removeListener(changes);
      chrome.runtime.onMessage.removeListener(metadata);
    });
  },
});
