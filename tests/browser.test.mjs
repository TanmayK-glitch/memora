import { test } from 'node:test';
import assert from 'node:assert/strict';
import https from 'node:https';
import { createHash, X509Certificate } from 'node:crypto';
import selfsigned from 'selfsigned';
import { chromium } from 'playwright';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const origin = 'https://gemini.google.com';
const draft = origin + '/u/2/app';
const existing = draft + '/aa11';
function fixture() {
  return `<!doctype html><html><head><title>Reference - Google Gemini</title>
  <style>:root{color-scheme:light dark}body{display:flex}aside{width:290px}aside.narrow{width:66px}main{flex:1}</style></head>
  <body><aside><nav><a href="/u/2/app">New chat</a><a href="/u/2/app/aa11">Reference</a></nav></aside>
  <main><textarea aria-label="Enter a prompt for Gemini"></textarea><button aria-label="Send message">Send</button><article></article></main>
  <script>
    const editor=document.querySelector('textarea');
    function send() {
      const id=editor.value === 'First project' ? 'bb22' : 'cc33';
      const query=document.createElement('user-query');
      query.textContent=editor.value;
      document.title=editor.value+' - Google Gemini';
      const answer=document.createElement('model-response'); answer.textContent='Recorded reply';
      document.querySelector('article').replaceChildren(query,answer);
      editor.value='';history.pushState({},'', '/u/2/app/'+id);
    }
    document.querySelector('main button').onclick=send;
    editor.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();send();}};
    document.querySelector('nav').onclick=e=>{if(e.target.matches('a')){e.preventDefault();history.pushState({},'',e.target.href);}};
  </script></body></html>`;
}
test('unpacked extension in a persistent Chromium profile', {timeout:120000}, async () => {
  const profile = await mkdtemp(path.join(tmpdir(),'memora-test-'));
  const extension = path.resolve('outputs/chrome-mv3');
  // Serve the same fixture to tabs opened by the extension service worker,
  // including their initial navigation before Playwright attaches.
  const pem = await selfsigned.generate([{name:'commonName',value:'gemini.google.com'}],{keySize:2048});
  const publicKey = new X509Certificate(pem.cert).publicKey.export({type:'spki',format:'der'});
  const pin = createHash('sha256').update(publicKey).digest('base64');
  const server = https.createServer({key:pem.private,cert:pem.cert}, (_,res) => {
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}); res.end(fixture());
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  async function launch() {
    const ctx = await chromium.launchPersistentContext(profile,{
      channel:process.env.MEMORA_BROWSER || 'chromium',headless:true,
      ignoreDefaultArgs:['--disable-extensions'],
      args:['--no-proxy-server','--host-resolver-rules=MAP gemini.google.com 127.0.0.1:'+server.address().port,
        '--ignore-certificate-errors-spki-list='+pin,'--disable-extensions-except='+extension,'--load-extension='+extension],
    });
    ctx.setDefaultTimeout(8000);
    return ctx;
  }
  const button = (page,name) => page.getByRole('button',{name,exact:true});
  let ctx = await launch();
  const open = async (url) => {const p=await ctx.newPage(); await p.goto(url); return p;};
  const status = async (p,message) => p.getByRole('status').filter({hasText:message}).waitFor();
  try {
    let page = await open(existing);
    for (const name of ['Alpha','Beta']) {
      await button(page,'Create project').click();
      await page.getByRole('textbox',{name:'Project name'}).fill(name);
      await button(page,'Create').click();
      await button(page,name).waitFor();
    }
    await button(page,'Alpha').click();
    await button(page,'Add current chat').click(); await status(page,'Saved to Alpha.');
    await button(page,'Add current chat').click(); await status(page,'Already saved');
    const links = p=>p.locator('#memora-projects a');
    assert.equal(await links(page).count(),1);
    await ctx.close();
    ctx=await launch(); page=await open(draft);
    await button(page,'Alpha').click(); await links(page).filter({hasText:'Reference'}).click();
    await page.waitForURL(existing); await button(page,'Alpha').click();
    async function newDraft(name) {
      const folder=page.locator('#memora-projects .project').filter({has:button(page,name)});
      if (await button(page,name).getAttribute('aria-expanded')==='false') await button(page,name).click();
      const next=ctx.waitForEvent('page');
      await folder.getByRole('button',{name:'New chat',exact:true}).click();
      const p=await next;
      await status(p,'This draft will be filed');
      return p;
    }
    const first=await newDraft('Alpha'), second=await newDraft('Beta');
    await first.locator('textarea').fill('First project'); await second.locator('textarea').fill('Second project');
    await Promise.all([first.locator('textarea').press('Enter'),button(second,'Send message').click()]);
    await Promise.all([status(first,'Saved to Alpha.'),status(second,'Saved to Beta.')]);
    const abandoned=await newDraft('Beta');
    await abandoned.locator('nav a').last().click(); await status(abandoned,'Automatic filing canceled');
    assert.equal(await links(page).count(),3);
    await button(page,'Options for First project').click();
    await page.getByRole('combobox',{name:'Destination project'}).selectOption({label:'Beta'});
    await button(page,'Move').click(); await status(page,'Moved to Beta');
    await button(page,'Options for Beta').click(); await button(page,'Rename').click();
    await page.getByLabel('Project name').fill('Research'); await button(page,'Save').click();
    await button(page,'Research').waitFor();
    const research=page.locator('#memora-projects .project').filter({has:button(page,'Research')});
    assert.equal(await research.locator('a').count(),2);
    await button(page,'Options for First project').click(); await button(page,'Remove shortcut').click();
    await status(page,'Shortcut removed'); assert.equal(await research.locator('a').count(),1);
    await button(page,'Options for Research').click(); await button(page,'Delete').click(); await button(page,'Delete project').click();
    await status(page,'Project deleted'); assert.equal(await links(page).count(),1);
    await page.emulateMedia({colorScheme:'dark'});
    const dark=await page.locator('#memora-projects section').evaluate(e=>getComputedStyle(e).color);
    await page.emulateMedia({colorScheme:'light'});
    assert.notEqual(await page.locator('#memora-projects section').evaluate(e=>getComputedStyle(e).color),dark);
    await page.locator('aside').evaluate(e=>e.classList.add('narrow')); await page.getByRole('heading',{name:'Projects'}).waitFor({state:'hidden'});
    await page.locator('aside').evaluate(e=>e.classList.remove('narrow')); await page.getByRole('heading',{name:'Projects'}).waitFor();
    await page.locator('aside').evaluate(e=>{const next=document.createElement('aside');next.append(e.querySelector('nav'));e.replaceWith(next);});
    await page.getByRole('heading',{name:'Projects'}).waitFor();
    assert.equal(await page.locator('#memora-projects').count(),1);
    await page.locator('textarea').fill('Still editable');
    assert.equal(await page.locator('textarea').inputValue(),'Still editable');
    // Exercise the actual bundled popup while the active Gemini tab has no sidebar.
    // Opening popup.html in a background tab keeps Chrome's active-tab lookup intact.
    await page.bringToFront(); await page.locator('aside').evaluate(e=>e.remove());
    const worker=ctx.serviceWorkers()[0];
    const popupReady=ctx.waitForEvent('page');
    await worker.evaluate(()=>chrome.tabs.create({active:false,url:chrome.runtime.getURL('popup.html')}));
    const popup=await popupReady;
    await popup.getByLabel('Project',{exact:true}).selectOption({label:'Alpha'});
    await button(popup,'Add current chat').click(); await status(popup,'Already saved in Alpha');
    await popup.close();
    // Confirm the source chat is still reachable after moving/removing its shortcut.
    await page.goto(draft+'/bb22'); await page.getByLabel('Enter a prompt for Gemini').waitFor();
    // Index an existing conversation and inspect what the native send handler gets.
    await page.goto(existing);
    await button(page,'Alpha').waitFor();
    await page.locator('article').evaluate(el => { el.innerHTML='<user-query>Launch code Orchid</user-query><model-response>Confirmed</model-response>'; });
    async function waitForMemory(text) {
      await worker.evaluate(async text => {
        for (let i=0;i<80;i++) {
          const data=(await chrome.storage.local.get('memora.library'))['memora.library'];
          if(data.memory?.some(turn=>turn.userText===text)) return;
          await new Promise(resolve=>setTimeout(resolve,100));
        }
        throw Error('Missing saved turn: '+text);
      },text);
    }
    await waitForMemory('Launch code Orchid');
    const recall=await newDraft('Alpha');
    await recall.locator('textarea').fill('Launch date Friday');
    await button(recall,'Send message').click();
    assert.match(await recall.locator('user-query').innerText(),/Launch code Orchid/);
    await waitForMemory('Launch date Friday');
    await page.reload(); await button(page,'Alpha').waitFor();
    await page.locator('textarea').fill('What date?'); await page.locator('textarea').press('Enter');
    assert.match(await page.locator('user-query').innerText(),/Launch date Friday/);
    await button(page,'Create project').click();
    await page.getByLabel('Project name').fill('Independent');
    await button(page,'Create').click();
    const isolated=await newDraft('Independent');
    await isolated.locator('textarea').fill('What date?'); await button(isolated,'Send message').click();
    assert.equal(await isolated.locator('user-query').innerText(),'What date?');
  } finally { await ctx.close(); server.close(); await rm(profile,{recursive:true,force:true,maxRetries:4,retryDelay:250}); }
});
