import './style.css';
import { readLibrary, request, errorText } from '../../lib/api';
import { cleanTitle } from '../../lib/gemini';
import { KEY, route } from '../../lib/model';

const project = document.querySelector<HTMLSelectElement>('#project')!;
const save = document.querySelector<HTMLButtonElement>('#save')!;
const name = document.querySelector<HTMLInputElement>('#name')!;
const form = document.querySelector<HTMLFormElement>('#create')!;
const chat = document.querySelector<HTMLElement>('#chat')!;
const status = document.querySelector<HTMLElement>('#status')!;
const activeTab = async () => (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
async function current() {
  const tab = await activeTab();
  const url = route(tab?.url || '')?.chat;
  if (!url || tab?.id == null) return null;
  // Tab metadata also works when Gemini has changed the sidebar markup.
  const info = await chrome.tabs.sendMessage(tab.id,{kind:'metadata'}).catch(() => null);
  return {url, title: (info?.url === url && info.title) || cleanTitle(tab.title || '')};
}
let displayed = '';
async function refresh(preferredName?: string) {
  const [data, currentChat] = await Promise.all([readLibrary(), current()]);
  const selected = data.projects.find(p => p.name === preferredName)?.id || project.value;
  project.replaceChildren(...data.projects.map(p => new Option(p.name,p.id)));
  if (data.projects.some(p => p.id === selected)) project.value = selected;
  if (!project.length) project.add(new Option('Create a project below',''));
  project.disabled = !data.projects.length;
  if (!data.projects.length) document.querySelector('details')!.open = true;
  displayed = currentChat?.url || '';
  chat.textContent = currentChat ? currentChat.title || 'Current Gemini conversation' : 'Open a Gemini conversation to add it to a project.';
  save.disabled = !displayed || !project.value;
}
save.onclick = async () => {
  save.disabled = true;
  try {
    const target = project.value;
    const item = await current();
    if (!item || item.url !== displayed) throw Error('The active conversation changed. Check the title and try again.');
    status.textContent = await request({kind:'save',project:target,...item});
  } catch (error) { status.textContent = errorText(error); }
  finally { await refresh().catch(e => {status.textContent = errorText(e);}); }
};
form.onsubmit = async event => {
  event.preventDefault();
  try {
    const value = name.value.trim();
    status.textContent = await request({kind:'create',name:value});
    name.value = ''; document.querySelector('details')!.open = false;
    await refresh(value);
  } catch (error) { status.textContent = errorText(error); }
};
const sync = () => { void refresh().catch(e => {status.textContent = errorText(e);}); };
chrome.storage.onChanged.addListener((changes, area) => { if (area === 'local' && changes[KEY]) sync(); });
sync();
