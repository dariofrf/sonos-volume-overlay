from pathlib import Path
from playwright.sync_api import sync_playwright
import os
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROME_BIN'),args=['--no-sandbox'])
 p=b.new_page(viewport=dict(width=1920,height=1080))
 p.add_init_script("""window.PalmServiceBridge=function(){this.cancel=function(){};this.call=function(){window.late=()=>this.onservicecallback(JSON.stringify({returnValue:true,stdoutString:JSON.stringify({ip:'192.0.2.10',design:'liquid',position:'right',duration:2000})+'\\nSONOS_OK'}));}}""")
 p.goto((Path(__file__).resolve().parents[1]/'app/index.html').as_uri())
 for d in ['minimal','mint','amber','classic','liquid']:
  p.focus('#design')
  p.keyboard.press('Enter')
  p.evaluate('window.late()')
  assert p.locator('#design').evaluate('e=>e.value')==d
  p.reload()
  p.evaluate('window.late()')
  assert p.locator('#design').evaluate('e=>e.value')==d
  p.evaluate("window.PalmSystem={launchParams:{volume:40}}")
  p.add_init_script("window.PalmSystem={launchParams:JSON.parse(sessionStorage.getItem('mock')||'{}')}")
  for payload in ['{"volume":40}','{"volume":39,"design":"liquid"}']:
   p.evaluate("v=>sessionStorage.setItem('mock',v)",payload)
   p.reload()
   assert d in p.locator('#overlay').get_attribute('class')
   assert p.locator('#overlay').is_visible()
  p.evaluate("sessionStorage.removeItem('mock')")
  p.reload()
 print('PASS: OK, delayed config, reload, old service and stale design for all 5 styles')
 b.close()
