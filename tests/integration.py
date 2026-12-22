from playwright.sync_api import sync_playwright
from pathlib import Path
import subprocess,json,os
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROME_BIN'),args=['--no-sandbox'])
 p=b.new_page()
 proc=subprocess.Popen(['node',str(root/'tests/simulation.js')],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
 def send(cmd):
  proc.stdin.write(cmd+'\n');proc.stdin.flush()
 try:
  p.wait_for_timeout(300)
  send('first')
  params=json.loads(proc.stdout.readline())['params']
  p.add_init_script('window.PalmSystem={launchParams:'+json.dumps(params)+',setWindowProperty(){},activate(){}}')
  p.goto((root/'app/index.html').as_uri())
  p.wait_for_timeout(150)
  send('burst')
  stats=json.loads(proc.stdout.readline())
  print(stats)
  assert stats==dict(direct=39,launch=1,miss=0)
  assert p.locator('#number').inner_text()=='60'
  p.evaluate("XMLHttpRequest.prototype.send=function(){}")
  send('last')
  assert json.loads(proc.stdout.readline())['params']['volume']==61
  print('PASS: channel and timeout fallback')
 finally:
  proc.kill();proc.wait();b.close()
