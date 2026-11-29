"""L02-J: actual Follow camera at sampled curve poses, forward/reverse and STOP.
Local page-only auth fixture; no production configuration changes.
"""
import base64, json, math, os
from pathlib import Path
from playwright.sync_api import sync_playwright

OUT=Path(os.environ.get('SERIEN_EVIDENCE','docs/rolling-stock/evidence/L02-J/browser'))
OUT.mkdir(parents=True,exist_ok=True)
BASE=os.environ.get('SERIEN_URL','http://127.0.0.1:8027/')

def run_case(browser,scenario):
    # Route-based auth fixture must run outside a service worker: a controlling
    # worker serves the real auth module without invoking page.route.
    page=browser.new_page(viewport={'width':1280,'height':900},device_scale_factor=1,service_workers='block')
    errors=[];responses=[];audioWarnings=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('console',lambda m: (audioWarnings if 'AudioContext encountered an error from the audio device' in m.text else errors).append(m.text) if m.type=='error' else None)
    page.on('response',lambda r: responses.append({'status':r.status,'url':r.url}) if r.status>=400 else None)
    page.route('**/auth-gate.js*',lambda route:route.fulfill(
        content_type='text/javascript',
        body="document.body.classList.remove('auth-locked');document.getElementById('authGate').hidden=true;await import('./dist/game.js');"
    ))
    page.goto(BASE+'?scenario='+scenario+'&diagnostics=1',wait_until='domcontentloaded',timeout=120000)
    page.wait_for_function('window.__serienDiagnostics!==undefined',timeout=150000)
    # Keep rendering real frames, but advance physics only through diagnostics.
    # Matching a callback name is unreliable in the minified production bundle.
    page.locator('#pause').click()
    before=page.evaluate("()=>__serienDiagnostics.snapshot().stock.map(x=>x.modelKey)")
    assert before==['br01-engine'],before
    page.evaluate("()=>{document.getElementById('quality').value='low';document.getElementById('quality').dispatchEvent(new Event('change'));}")
    page.locator('.top').get_by_role('button',name='Menu',exact=True).click()
    page.locator('#dlg #trainManagement').click()
    page.locator('dialog.trainManagement [data-view="catalog"]').click()
    assert page.locator('dialog.trainManagement .managementModel[data-model-id="native-big-boy"]').count()==1
    page.locator('dialog.trainManagement [data-view="layout"]').click()
    page.wait_for_selector('dialog.trainManagement button[data-model-id="native-big-boy"]',timeout=30000)
    page.locator('dialog.trainManagement button[data-model-id="native-big-boy"]').click()
    page.wait_for_function("__serienDiagnostics.snapshot().stock.some(t=>t.modelKey==='big-boy')",timeout=90000)
    state=page.evaluate("""()=>({stock:__serienDiagnostics.snapshot().stock.map(t=>({
      id:t.id,modelKey:t.modelKey,wheels:t.animation?.wheels??[],speed:t.speed,
      front:t.vehicles[0].couplers.front.x,back:t.vehicles[0].couplers.back.x
    })),railway:__serienDiagnostics.railwayState().occupied.length})""")
    assert len(state['stock'])==2,state
    loco=state['stock'][1]
    assert loco['modelKey']=='big-boy',loco
    assert len(loco['wheels'])==19,loco
    assert loco['front']==128 and loco['back']==-132,loco
    assert state['railway']>0,state
    page.locator('dialog.trainManagement [data-close]').click()
    page.locator('#dlg').get_by_role('button',name='Close',exact=True).click()
    selected=page.evaluate('__serienDiagnostics.snapshot().consoles.active')
    assert selected==loco['id'],(selected,loco['id'])
    read_loco="()=>__serienDiagnostics.snapshot().stock.find(x=>x.modelKey==='big-boy')"
    original=page.evaluate(read_loco)
    thumbnail=page.evaluate('id=>__serienDiagnostics.captureThumbnail(id)',loco['id'])
    (OUT/(scenario+'-thumbnail.png')).write_bytes(base64.b64decode(thumbnail.pop('dataURL').split(',',1)[1]))
    page.evaluate("()=>{const c=document.getElementById('cameraView');c.value='follow';c.dispatchEvent(new Event('change'));}")
    page.wait_for_function("__serienDiagnostics.snapshot().camera.preset==='follow'")
    measurements=[]
    edge='T0' if scenario=='legacy' else 'V06-P006'
    for direction in [1,-1]:
        rows=[]
        for i in range(41):
            station=60+(i if direction==1 else 40-i)*.25
            page.evaluate("p=>__serienDiagnostics.placeTrain(...p)",[loco['id'],edge,station,direction])
            page.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
            camera=page.evaluate("()=>__serienDiagnostics.snapshot().camera")
            eye,target=camera['position'],camera['target']
            yaw=math.atan2(eye[0]-target[0],eye[2]-target[2])-math.atan2(-260,210)
            rows.append({'station':station,'yaw':yaw,'camera':camera})
        maximum=max(abs(math.atan2(math.sin(b['yaw']-a['yaw']),math.cos(b['yaw']-a['yaw'])))*180/math.pi for a,b in zip(rows,rows[1:]))
        assert maximum<.12,(scenario,maximum)
        before=page.evaluate("()=>__serienDiagnostics.snapshot().camera")
        page.wait_for_timeout(250)
        after=page.evaluate("()=>__serienDiagnostics.snapshot().camera")
        assert before['position']==after['position'] and before['target']==after['target']
        measurements.append({'direction':direction,'maximumDegreesPerQuarterMm':maximum,'samples':rows,'stopStable':True})
    page.screenshot(path=str(OUT/(scenario+'-follow.png')))
    assert not errors,errors
    assert not responses,responses
    result={'scenario':scenario,'measurements':measurements,'errors':errors,'httpErrors':responses}
    (OUT/(scenario+'-follow.json')).write_text(json.dumps(result,indent=2)+'\n')
    print(scenario+' Follow PASS',flush=True)
    page.close()
    return result
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'),headless=True)
 results=[run_case(browser,s) for s in ['legacy','v06']]
 (OUT/'browser.json').write_text(json.dumps(results,indent=2)+'\n');browser.close()
