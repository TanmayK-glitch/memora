import { KEY, library, type Library, type Edit } from './model';
export type Request = Edit | {kind: 'start'; project: string} | {kind: 'claim'}
  | {kind: 'save-turns'; project: string; chat: string; turns: Array<{userText: string; geminiText: string}>};
export async function request<T = string>(action: Request): Promise<T> {
  const reply = await chrome.runtime.sendMessage(action);
  if (!reply?.ok) throw Error(reply?.error || 'Memora could not finish. Refresh this tab and try again.');
  return reply.value;
}
export async function readLibrary(): Promise<Library> {
  return library((await chrome.storage.local.get(KEY))[KEY]);
}
export const errorText = (error: unknown) => error instanceof Error ? error.message : String(error);
