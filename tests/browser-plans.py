from playwright.sync_api import sync_playwright
import os,subprocess,tempfile,time,json,urllib.request
base='http://127.0.0.1:19372'
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as api:
 server=subprocess.Popen(['node','server.js'],env={**os.environ,'PORT':'19372','NODE_ENV':'production','DATA_DIR':tmp+'/data','UPLOAD_DIR':tmp+'/uploads','PUBLIC_BASE_URL':base})
 try:
  time.sleep(2)
  b=api.chromium.launch(executable_path=os.getenv('CHROME_BIN') or None)
  r=b.new_context().request
  assert r.get(base+'/release.json').json()['version']=='0.1.164'
  assert r.get(base+'/release.json').json()['submissionsAvailable']==False
  assert r.post(base+'/api/auth/register',data={}).status==503
  routes=json.loads(subprocess.check_output(['node','-e',"const f=require('./public/tax-help-tool-finder');console.log(JSON.stringify([...new Set(['en','es'].flatMap(language=>f.listTools({language}).map(t=>t.href)))]))"]))
  for url in routes:
   res=r.get(base+url)
   assert res.status==200 and res.url==base+url,url
  print('PASS HTTP',len(routes),flush=True)
  for width,lang in [(320,'es/'),(375,''),(1366,'es/'),(1440,'')]:
   p=b.new_page(viewport={'width':width,'height':900})
   p.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base+'/') else r.abort())
   errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
   p.set_default_timeout(5500)
   p.goto(base+'/'+lang+'tax-help-tool-finder.html')
   p.wait_for_selector('#view-plan')
   p.wait_for_selector('.availability-note')
   for choice in ['en','es']:
    assert p.locator('[data-language-choice="'+choice+'"]').first.get_attribute('href')==('/es' if choice=='es' else '')+'/tax-help-tool-finder.html'
   assert p.evaluate('document.documentElement.scrollWidth')<=width
   assert not p.is_checked('#remember')
   p.click('#reset-tools')
   p.fill('#tax-tool-search','representacion acceso')
   assert p.locator('[data-add-tool]').count()==1
   p.click('[data-add-tool="authorization"]')
   p.click('[data-kit="0"]');p.click('[data-kit="0"]')
   assert p.locator('#tax-tool-plan li').count()==5
   p.click('[data-id="authorization"][data-op="down"]')
   p.click('#tax-tool-save')
   saved=p.evaluate("localStorage.getItem('jts-tax-help-tool-finder-v1')")
   assert 'representacion' not in saved and 'href' not in saved
   p.reload();p.click('#tax-tool-load')
   assert p.locator('#tax-tool-plan a').first.get_attribute('data-visit')=='notice-next'
   with p.expect_download() as download:p.click('#tax-tool-download')
   assert 'https://justicetaxsolutions.com/'+lang+'tax-representation' in download.value.path().read_text()
   p.check('#remember');p.click('#tax-tool-plan [data-visit="authorization"]')
   assert p.url.startswith(base+'/'+lang+'tax-representation')
   p.go_back();p.wait_for_selector('#recent-list a')
   p.uncheck('#remember')
   assert p.evaluate("localStorage.getItem('jts-recent-tools-v1')")==None
   p.once('dialog',lambda d:d.accept());p.click('#tax-tool-clear')
   assert p.evaluate("localStorage.getItem('jts-tax-help-tool-finder-v1')")==None
   p.click('#reset-tools');p.click('#more-tools')
   assert p.locator('[data-add-tool]').count()==35
   assert p.evaluate('document.documentElement.scrollWidth')<=width
   p.goto(base+'/taxpayer-action-center.html')
   assert p.locator('.tool-groups summary').count()==6
   for summary in p.locator('.tool-groups summary').all():summary.click()
   assert p.evaluate('document.documentElement.scrollWidth')<=width
   assert not errors,errors
   p.close();print('PASS browser',width,lang or 'en',flush=True)
  b.close()
 finally:
  server.terminate();server.wait()
