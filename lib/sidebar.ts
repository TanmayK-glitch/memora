import type { Library, Project, Shortcut } from './model';
import { route } from './model';
import { request, errorText } from './api';
import { conversationTitle } from './gemini';
import css from './sidebar.css?inline';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', cls = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = cls;
  return node;
}
export function makeSidebar() {
  const host = el('div');
  host.id = 'memora-projects';
  const shadow = host.attachShadow({mode:'open'});
  const style = el('style', css);
  const section = el('section');
  section.setAttribute('aria-label', 'Memora projects');
  const header = el('header'), list = el('div', '', 'library'), notice = el('div');
  notice.setAttribute('role', 'status');
  const status = (message: string) => { notice.textContent = message; };
  type Task = () => unknown;
  function button(label: string, task: Task, accessible = label) {
    const item = el('button', label);
    item.type = 'button';
    item.title = accessible;
    item.setAttribute('aria-label', accessible);
    item.onclick = () => { Promise.resolve().then(task).catch(e => status(errorText(e))); };
    return item;
  }
  let data: Library = {version:1, projects:[], chats:[]};
  const expanded = new Set<string>();
  let editing = '';
  const toggle = (key: string) => { editing = editing === key ? '' : key; render(); };
  function nameForm(project?: Project) {
    const form = el('form'), input = el('input');
    input.setAttribute('aria-label','Project name');
    input.placeholder = 'Project name'; input.required = true; input.maxLength = 80;
    input.value = project?.name || '';
    const submit = el('button', project ? 'Save' : 'Create');
    form.append(input, submit, button('Cancel', () => toggle(editing)));
    form.onsubmit = async e => {
      e.preventDefault(); submit.disabled = true;
      try {
        status(await request(project ? { kind:'rename', project:project.id, name:input.value } : {kind:'create', name:input.value}));
        editing = ''; render();
      } catch (err) { status(errorText(err)); submit.disabled = false; }
    };
    requestAnimationFrame(() => input.focus());
    return form;
  }
  async function done(job: Promise<string>) {
    status(await job); editing = ''; render();
  }
  function shortcut(chat: Shortcut) {
    const row = el('div'), line = el('div','','line'), a = el('a', chat.title);
    a.href = chat.url; a.title = chat.title;
    line.append(a, button('⋯', () => toggle(chat.url), 'Options for ' + chat.title));
    row.append(line);
    if (editing === chat.url) {
      const actions = el('div','','actions');
      const others = data.projects.filter(p => p.id !== chat.project);
      if (others.length) {
        const select = el('select');
        select.setAttribute('aria-label','Destination project');
        for (const p of others) select.add(new Option(p.name,p.id));
        actions.append(select, button('Move', () => done(request({ kind:'move', project:select.value, from:chat.project, url:chat.url }))));
      }
      actions.append(button('Remove shortcut', () => done(request({kind:'remove', project:chat.project, url:chat.url}))));
      row.append(actions);
    }
    return row;
  }
  function folder(project: Project) {
    const block = el('div','','project'), line = el('div','','line');
    const open = expanded.has(project.id);
    const chats = data.chats.filter(c => c.project === project.id);
    const expand = button('', () => { if (open) expanded.delete(project.id); else expanded.add(project.id); render(); }, project.name);
    expand.className = 'folder'; expand.setAttribute('aria-expanded',String(open));
    expand.append(el('span',open ? '▾' : '▸'), el('span',project.name), el('small',String(chats.length),'count'));
    line.append(expand, button('⋯',() => toggle(project.id),'Options for ' + project.name)); block.append(line);
    if (editing === project.id) {
      const actions = el('div','','actions');
      actions.append(button('Rename',() => toggle('rename'+project.id)), button('Delete',() => toggle('delete'+project.id)));
      block.append(actions);
    }
    if (editing === 'rename'+project.id) block.append(nameForm(project));
    if (editing === 'delete'+project.id) {
      block.append(el('p','Delete this project and its ' + chats.length + ' shortcut(s)? Gemini keeps the conversations.','confirm'),
        button('Delete project',() => done(request({kind:'delete', project:project.id}))), button('Cancel',() => toggle(editing)));
    }
    if (open) {
      const content = el('div','','contents'), actions = el('div','','actions');
      actions.append(button('New chat',async () => { await request({kind:'start',project:project.id}); status('Opened a new project tab.'); }),
        button('Add current chat', async () => {
          const url = route(location.href)?.chat;
          if (!url) throw Error('Send a message or open an existing conversation first.');
          status(await request({kind:'save',project:project.id,url,title:conversationTitle(url)}));
        }));
      content.append(actions, ...chats.map(shortcut)); block.append(content);
    }
    return block;
  }
  function render() {
    list.replaceChildren();
    if (editing === 'new') list.append(nameForm());
    if (!data.projects.length && editing !== 'new') list.append(el('p','Create a project to save chats.','hint'));
    list.append(...data.projects.map(folder));
  }
  header.append(el('h2','Projects'),button('+',() => toggle('new'),'Create project'));
  section.append(header,list,notice); shadow.append(style,section);
  return {host, status, update(value: Library) { data = value; render(); }};
}
