from pathlib import Path
from playwright.sync_api import sync_playwright
import os
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROME_BIN'),args=['--no-sandbox'])
 p=b.new_page(viewport=dict(width=1920,height=1080))
 errors=[]
 p.on('pageerror',lambda e: errors.append(str(e)))
 p.add_init_script('window.PalmSystem={launchParams:{volume:32},setWindowProperty(){},activate(){}}')
 p.goto((Path(__file__).resolve().parents[1]/'app/index.html').as_uri())
 p.wait_for_timeout(200)
 o=p.locator('#overlay')
 r=o.bounding_box()
 assert r['x']>1700 and abs(r['y']+r['height']/2-540)<1
 assert p.locator('#number').inner_text()=='32'
 assert p.locator('#fill').evaluate('(e)=>Math.abs(e.getBoundingClientRect().top-e.parentNode.getBoundingClientRect().top-e.offsetHeight*.68)<1')
 p.evaluate('for(let i=0;i<=100;i++)window.webOSRelaunch({volume:i,sequence:String(i),position:"left"})')
 p.wait_for_timeout(100)
 assert o.bounding_box()['x']<60 and p.locator('#number').inner_text()=='100'
 assert p.locator('#fill').evaluate('(e)=>Math.abs(e.getBoundingClientRect().top-e.parentNode.getBoundingClientRect().top)<1')
 p.evaluate('window.webOSRelaunch({volume:32,mute:true,duration:1500})')
 assert p.locator('#cross').is_visible() and p.locator('#waves').evaluate("e=>getComputedStyle(e).display")=="none"
 p.wait_for_timeout(1800)
 assert o.evaluate('e=>getComputedStyle(e).opacity')=='0'
 p.evaluate('window.webOSRelaunch({volume:0})')
 assert p.locator('#cross').is_visible()
 p.evaluate('window.webOSRelaunch({volume:42})')
 p.wait_for_timeout(120)
 assert o.evaluate('e=>getComputedStyle(e).opacity')=='1' and p.locator('#waves').is_visible()
 assert not errors,errors
 print('PASS UI')
 b.close()
