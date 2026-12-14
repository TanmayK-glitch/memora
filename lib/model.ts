export const KEY = 'memora.library';
export interface Project { id: string; name: string }
export interface Shortcut { url: string; title: string; project: string }
export interface ProjectMemory {
  project: string;
  chat: string;
  userText: string;
  geminiText: string;
  updatedAt: number;
}
export interface Library { version: 1; projects: Project[]; chats: Shortcut[]; memory?: ProjectMemory[] }
export type Edit =
  | { kind: 'create'; name: string }
  | { kind: 'rename'; project: string; name: string }
  | { kind: 'delete'; project: string }
  | { kind: 'save'; project: string; url: string; title: string }
  | { kind: 'move'; project: string; url: string; from: string }
  | { kind: 'remove'; project: string; url: string };

export function library(value?: unknown): Library {
  if (value === undefined) return { version: 1, projects: [], chats: [] };
  const data = value as Partial<Library> | null;
  if (data?.version !== 1 || !Array.isArray(data.projects) || !Array.isArray(data.chats)
    || !data.projects.every(p => typeof p?.id === 'string' && typeof p.name === 'string')
    || !data.chats.every(c => typeof c?.url === 'string' && route(c.url)?.chat === c.url && typeof c.title === 'string' && typeof c.project === 'string'))
    throw Error('This project library could not be read. Your saved data has been preserved.');
  data.memory ??= [];
  if (!Array.isArray(data.memory)) throw Error('Project memory could not be read. Your saved data has been preserved.');
  return data as Library;
}

export function route(raw: string) {
  const url = URL.parse(raw);
  if (url?.origin !== 'https://gemini.google.com' || url.username || url.password) return null;
  const match = /^(\/(?:u\/\d+\/)?app)(?:\/([a-f\d]+))?\/?$/i.exec(url.pathname);
  if (!match) return null;
  return { draft: url.origin + match[1], chat: match[2] ? url.origin + match[1] + '/' + match[2] : null, id: match[2] };
}

export function edit(data: Library, action: Edit): string {
  if (action.kind === 'create' || action.kind === 'rename') {
    const name = action.name.trim();
    if (!name || name.length > 80) throw Error('Enter a project name of 1 to 80 characters.');
    if (data.projects.some(p => p.name.toLowerCase() === name.toLowerCase() && (action.kind === 'create' || p.id !== action.project)))
      throw Error('A project already has that name.');
    if (action.kind === 'create') {
      data.projects.push({ id: crypto.randomUUID(), name });
      return 'Project created.';
    }
  }
  const project = data.projects.find(p => p.id === action.project);
  if (!project) throw Error('That project has been deleted.');
  switch (action.kind) {
    case 'rename':
      project.name = action.name.trim();
      return 'Project renamed.';
    case 'delete':
      data.projects = data.projects.filter(p => p !== project);
      data.chats = data.chats.filter(c => c.project !== project.id);
      data.memory = (data.memory || []).filter(entry => entry.project !== project.id);
      return 'Project deleted.';
    default: {
      const parsed = route(action.url);
      if (!parsed?.chat) throw Error('Open a saved Gemini conversation first.');
      const chat = data.chats.find(c => route(c.url)?.id === parsed.id);
      if (action.kind === 'save') {
        if (chat && chat.project !== project.id) throw Error('This chat is already in another project. Use Move to reassign it.');
        const title = action.title.trim().slice(0, 250);
        if (chat) {
          if (title) chat.title = title;
          return 'Already saved in ' + project.name + '.';
        }
        data.chats.push({ project: project.id, url: parsed.chat, title: title || 'Chat ' + parsed.id });
        return 'Saved to ' + project.name + '.';
      }
      if (!chat || chat.project !== (action.kind === 'move' ? action.from : action.project))
        throw Error('The shortcut changed in another tab.');
      if (action.kind === 'move') {
        for (const turn of data.memory || []) if (turn.chat === chat.url) turn.project = project.id;
        chat.project = project.id;
        return 'Moved to ' + project.name + '.';
      }
      data.memory = data.memory?.filter(turn => turn.chat !== chat.url);
      data.chats = data.chats.filter(c => c !== chat);
      return 'Shortcut removed.';
    }
  }
}
