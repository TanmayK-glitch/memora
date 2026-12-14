import { test } from 'node:test';
import assert from 'node:assert/strict';
import { edit, library, route } from '../lib/model.ts';

test('one assignment per conversation, including the account-qualified URL', () => {
  const data = library();
  for (const name of ['A','B']) edit(data,{kind:'create',name});
  const [a,b] = data.projects;
  const url = 'https://gemini.google.com/u/2/app/aaa123';
  const add = {kind:'save',project:a.id,url:url+'?pageId=none',title:'One'};
  edit(data,add);
  edit(data,{...add,url:'https://gemini.google.com/app/aaa123'});
  assert.deepEqual(data.chats,[{url,project:a.id,title:'One'}]);
  assert.throws(() => edit(data,{...add,project:b.id}));
  edit(data,{kind:'move',from:a.id,project:b.id,url});
  assert.throws(() => edit(data,{kind:'remove',project:a.id,url}));
  edit(data,{kind:'rename',project:b.id,name:'Renamed'});
  assert.equal(data.chats[0].project,b.id);
  edit(data,{kind:'delete',project:b.id});
  assert.deepEqual(data.chats,[]);
});

test('rejects foreign links, unsupported storage and blank project names', () => {
  for (const url of ['https://example.com/app/aaa','https://gemini.google.com/share/aaa','https://gemini.google.com/app/settings'])
    assert.equal(route(url),null);
  assert.equal(route('https://gemini.google.com/u/2/app/?pageId=none').chat,null);
  assert.throws(() => library({version:2,projects:[],chats:[]}));
  assert.throws(() => edit(library(),{kind:'create',name:' '}));
});
