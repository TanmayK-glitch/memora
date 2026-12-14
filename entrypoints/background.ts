import { KEY, edit, route } from '../lib/model';
import { readLibrary, errorText, type Request } from '../lib/api';

export default defineBackground(() => {
  // Keep writes and draft claims in order across every tab and popup.
  let queue = Promise.resolve();
  function ordered<T>(job: () => Promise<T>) {
    const result = queue.then(job);
    queue = result.then(() => {}, () => {});
    return result;
  }
  const draftKey = (id: number) => 'draft.' + id;
  async function pendingDraft(key: string) {
    return (await chrome.storage.session.get(key))[key] as {draft: string; project: string} | undefined;
  }
  async function handle(action: Request, sender: chrome.runtime.MessageSender) {
    const id = sender.tab?.id;
    if (action.kind === 'claim') {
      if (id == null || sender.frameId !== 0) return null;
      const key = draftKey(id);
      const pending = await pendingDraft(key);
      await chrome.storage.session.remove(key);
      const current = route(sender.url || '');
      return current && !current.chat && pending?.draft === current.draft ? pending.project : null;
    }
    const data = await readLibrary();
    if (action.kind === 'start') {
      const current = route(sender.tab?.url || sender.url || '');
      if (!current || !data.projects.some(p => p.id === action.project)) throw Error('Open Gemini and select an existing project.');
      const tab = await chrome.tabs.create({ url: current.draft });
      if (tab.id == null) throw Error('Could not open a project tab.');
      await chrome.storage.session.set({ [draftKey(tab.id)]: { draft: current.draft, project: action.project } });
      return;
    }
    if (action.kind === 'save-turns') {
      const current = route(sender.tab?.url || sender.url || '');
      if (!current?.chat || current.id !== route(action.chat)?.id ||
          !data.chats.some(chat => chat.url === current.chat && chat.project === action.project)) return;
      const now = Date.now();
      const entries = (data.memory || []).filter(entry => entry.project !== action.project || entry.chat !== current.chat);
      const turns = action.turns.slice(-80).map(turn => ({
        project: action.project,
        chat: current.chat!,
        userText: turn.userText.slice(0, 8000),
        geminiText: turn.geminiText.slice(0, 16000),
        updatedAt: now,
      }));
      data.memory = [...entries, ...turns].slice(-1200);
      await chrome.storage.local.set({ [KEY]: data });
      return;
    }
    const status = edit(data, action);
    await chrome.storage.local.set({ [KEY]: data });
    return status;
  }
  chrome.runtime.onMessage.addListener((action, sender, respond) => {
    if (sender.id !== chrome.runtime.id) return;
    ordered(() => handle(action, sender)).then(
      value => respond({ ok: true, value }),
      error => respond({ ok: false, error: errorText(error) }),
    );
    return true;
  });
  chrome.tabs.onRemoved.addListener(id => { void ordered(() => chrome.storage.session.remove(draftKey(id))); });
  // Cancel an unclaimed launch if its first navigation diverts (e.g. sign-in).
  chrome.tabs.onUpdated.addListener((id, change) => {
    if (!change.url) return;
    const next = route(change.url);
    void ordered(async () => {
      const key = draftKey(id);
      const pending = await pendingDraft(key);
      if (pending && (next?.chat || next?.draft !== pending.draft)) await chrome.storage.session.remove(key);
    });
  });
});
