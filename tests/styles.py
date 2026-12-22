from pathlib import Path
from playwright.sync_api import sync_playwright
import os,json,subprocess,tempfile
root=Path(__file__).resolve().parents[1]
save=next(x for x in (root/'app/runtime/control.sh').read_text().splitlines() if 'node -e' in x).split("'")[1]
with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
 b=pw.chromium.launch(executable_path=os.getenv('CHROME_BIN'),args=['--no-sandbox'])
 p=b.new_page(viewport=dict(width=1920,height=1080))
 p.add_init_script("""window.PalmServiceBridge=function(){this.cancel=function(){};this.call=function(k,q){window.cmd=JSON.parse(q).command;this.onservicecallback(JSON.stringify({returnValue:true,stdoutString:'SONOS_OK'}));}}""")
 p.goto((root/'app/index.html').as_uri())
 p.click("#duration");p.click("#duration");p.click("#duration")
 p.fill('#ip','192.0.2.10')
 p.focus('#design')
 for d in ['liquid','minimal','mint','amber','classic']:
  assert p.locator('#design').evaluate("e=>e.value")==d
  assert p.locator('#stage #overlay').is_visible()
  p.click('#start')
  p.focus('#design')
  p.keyboard.press('ArrowRight')
 for d in ['liquid','minimal','mint','amber','classic']:
  p.focus('#design')
  p.click('#enable')
  cfg=Path(tmp)/'config'
  subprocess.run(['node','-e',save,str(root/'app/runtime/sonos.js'),'192.0.2.10','2000','right','false',str(cfg),d],check=True)
  c=json.loads(cfg.read_text())
  assert c['design']==d
  p.click('#test')
  p.wait_for_timeout(160)
  assert d in p.locator('#overlay').get_attribute('class')
  assert p.locator('#number').is_visible()
  assert p.locator('#ring').is_visible()==(d=='amber')
  p.wait_for_selector('#design',timeout=4000)
  assert p.locator('#design').evaluate("e=>e.value")==d
  p.keyboard.press('ArrowRight')
 p.keyboard.press('ArrowLeft')
 assert p.locator('#design').evaluate("e=>e.value")=='classic'
 if os.getenv('PREVIEW'):p.screenshot(path='/tmp/settings.png')
 print('PASS: five styles, left/right, preview, save and read settings')
 b.close()
