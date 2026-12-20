from playwright.sync_api import sync_playwright
import os,subprocess,tempfile,time,json
from pathlib import Path
base='http://127.0.0.1:19378'
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as api:
 server=subprocess.Popen(['node','server.js'],env={**os.environ,'PORT':'19378','NODE_ENV':'production','DATA_DIR':tmp+'/data','UPLOAD_DIR':tmp+'/uploads','PUBLIC_BASE_URL':base,'JTS_CHAT_ENABLED':'false'})
 try:
  time.sleep(2)
  b=api.chromium.launch(executable_path=os.getenv('CHROME_BIN') or None)
  for w,h,path in [(1366,595,'/'),(390,844,'/'),(320,720,'/es/'),(1280,800,'/es/')]:
   p=b.new_page(viewport={'width':w,'height':h});p.set_default_timeout(4500)
   errors=[];posts=[]
   p.on('pageerror',lambda e:errors.append(str(e)))
   p.on('request',lambda r:posts.append(r.url) if r.method=='POST' else None)
   p.goto(base+path);p.wait_for_selector('#chat-send');p.wait_for_selector('#documents article')
   assert p.evaluate('document.documentElement.scrollWidth')<=w
   rect=p.locator('#chat-send').bounding_box()
   if w>1000:assert rect['y']+rect['height']<=h
   p.screenshot(path=f'/tmp/home-{w}.png')
   before=p.evaluate("JSON.stringify(localStorage)")
   p.click('#prior-review summary')
   for item in ['correction','missing','notice']:p.check('#prior-'+item)
   assert p.locator('#prior-next p').count()==3
   assert ('aviso' if '/es/' in path else 'notice') in p.locator('#prior-next p').first.inner_text()
   assert p.evaluate('document.documentElement.scrollWidth')<=w
   p.click('#prior-clear');assert p.locator('#prior-next p').count()==0
   p.click('#prior-open');assert p.locator('#plan .task').count()==4
   assert p.evaluate("JSON.stringify(localStorage)")==before and not posts
   p.click('#prior-human');assert p.is_visible('#choices')
   p.click('#show-services')
   p.click('.humanlink')
   for scope in ['full','review']:
    for meeting in ['online','office']:
     p.check('input[value="'+scope+'"]');p.check('input[value="'+meeting+'"]')
     assert p.is_hidden('#book')
   with p.expect_download() as pref:p.click('#save-preferences')
   assert 'New York' in pref.value.path().read_text() or 'Nueva York' in pref.value.path().read_text()
   p.click('#show-services')
   p.evaluate('scrollTo(0,0)')
   p.fill('#chat-message','x'*3500);assert p.inner_text('#chat-count').startswith('0 ')
   for text in ['My notice','Refund','declaración']:
    p.fill('#chat-message',text);p.click('#chat-send')
   assert p.locator('.msg').count()==6
   if w==1366:
    p.screenshot(path='/tmp/conversation.png')
    p.click('#chat-history');p.fill('#chat-pass','synthetic passphrase')
    with p.expect_download() as dl:p.click('#chat-export')
    file=Path(tmp)/'history.jts';dl.value.save_as(file)
    assert 'My notice' not in file.read_text()
    p.once('dialog',lambda d:d.accept());p.click('#chat-clear')
    p.click('#chat-history');p.fill('#chat-pass','wrong passphrase')
    p.set_input_files('#chat-import',file);p.wait_for_function("document.querySelector('#chat-history-result').textContent.length>1")
    assert p.locator('.msg').count()==0
    p.fill('#chat-pass','synthetic passphrase');p.set_input_files('#chat-import',file);p.wait_for_selector('.msg')
    assert p.locator('.msg').count()==6
    p.set_input_files('#chat-pick',[{'name':str(i)+'.png','mimeType':'image/png','buffer':Path('public/favicon-32.png').read_bytes()} for i in range(51)])
    p.wait_for_function("document.querySelectorAll('.filebar').length===50")
    with p.expect_download() as dl:p.click('#chat-inventory')
    assert len(json.loads(dl.value.path().read_text())['items'])==50
   p.click('[data-topic="notice"]');p.locator('.task input').first.check();p.click('#plan .primary')
   p.reload();p.click('#resume');assert p.locator('.task input').first.is_checked()
   p.fill('#query','9465');assert p.locator('#documents article').count()>=1
   assert not errors,errors
   assert not posts,posts
   print('PASS conversation, local planning, privacy',w,flush=True);p.close()
  p=b.new_page();p.set_default_timeout(7500)
  p.route('**/api/planning-chat/status',lambda r:r.fulfill(json={'enabled':True,'attachments':True}))
  calls=[]
  def mock(r):
   calls.append(len(r.request.post_data_buffer))
   r.fulfill(json={'reply':'Synthetic reply'})
  p.route('**/api/planning-chat',mock)
  p.goto(base+'/');p.wait_for_selector('#chat-consent')
  pdf=Path(tmp)/'multi.pdf'
  subprocess.run(['node','-e',"const {PDFDocument}=require('pdf-lib');(async()=>{const d=await PDFDocument.create();for(let i=0;i<17;i++)d.addPage();require('fs').writeFileSync(process.argv[1],await d.save())})();",str(pdf)],check=True)
  p.set_input_files('#chat-pick',[pdf,Path('public/favicon-32.png')]);p.wait_for_function("document.querySelectorAll('.filebar').length===2")
  p.fill('#chat-message','Review these samples');p.click('#chat-send');assert not calls
  p.check('#chat-consent');p.check('#chat-fileconsent');p.click('#chat-send')
  p.wait_for_function("document.querySelectorAll('.msg.assistant').length===4")
  assert len(calls)==4
  p.fill('#chat-message','Next question');p.click('#chat-send');p.wait_for_function("document.querySelectorAll('.msg.assistant').length===5")
  assert len(calls)==5
  p.route('**/api/planning-chat',lambda r:r.fulfill(status=502,json={'code':'provider'}))
  p.fill('#chat-message','Interrupted');p.click('#chat-send');p.wait_for_selector('.msg.system');assert p.input_value('#chat-message')=='Interrupted'
  print('PASS mocked AI 17 pages in 3 batches, photo, follow-up, failure recovery')
  b.close()
 finally:
  server.terminate();server.wait()
