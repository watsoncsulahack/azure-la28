import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const base=process.env.VIEWER_URL??'http://127.0.0.1:8080';
const out=new URL('../../../work/mvp03/browser-results/',import.meta.url);await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),
  args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const results={browser:browser.version(),environment:'Headless Chromium, software WebGL; no physical-phone or hardware performance acceptance.',checks:{}};
try{
  const errors=[],page=await browser.newPage({viewport:{width:1280,height:900},deviceScaleFactor:1});
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base);await page.waitForFunction(()=>!!window.coliseumModel,{timeout:90000});
  assert.equal(await page.evaluate(()=>coliseumModel.representation),'native');
  assert.equal(await page.evaluate(()=>coliseumModel.report.physicalAcceptance.status),'NOT_VALIDATED');
  assert(await page.evaluate(()=>coliseumModel.report.checks.every(c=>c.pass)));
  assert(await page.locator('.tower-places').isHidden());
  results.checks.nativeDefaultAndHonestStatus=true;
  const before=await page.evaluate(()=>coliseumModel.position);
  await page.locator('#viewport').focus();await page.keyboard.down('KeyW');
  try{await page.waitForFunction(([x,z])=>Math.hypot(coliseumModel.position[0]-x,coliseumModel.position[2]-z)>1,[before[0],before[2]],{timeout:30000});}finally{await page.keyboard.up('KeyW');}
  results.checks.nativeKeyboardMovement=true;
  await page.locator('[data-mode=map]').click();
  assert.equal(await page.evaluate(()=>coliseumModel.cameraType),'OrthographicCamera');
  const initialZoom=await page.evaluate(()=>coliseumModel.mapZoom);await page.locator('#zoom-in').click();
  assert((await page.evaluate(()=>coliseumModel.mapZoom))>initialZoom);
  const zoomed=await page.evaluate(()=>coliseumModel.mapZoom);
  await page.locator('#gis-button').click();assert.equal(await page.evaluate(()=>coliseumModel.mapZoom),zoomed,'Unrelated controls must not reset the view');
  results.checks.mapZoomPersistsAcrossUnrelatedControls=true;await page.locator('#reset-view').click();
  await page.screenshot({path:new URL('native-map.png',out).pathname});
  await page.locator('#help-open').click();await page.locator('#scan-toggle').check();
  assert(await page.locator('#seats-toggle').isDisabled());
  await page.locator('[data-close=help-dialog]').click();
  const gis=await page.locator('#gis-button').getAttribute('aria-pressed');await page.locator('#gis-button').click();assert.notEqual(await page.locator('#gis-button').getAttribute('aria-pressed'),gis);
  for(const key of ['field','lower','upper','west','peristyle','grounds']){
    await page.locator('#places-open').click();await page.locator(`[data-place=${key}]`).click();
    await page.waitForFunction(()=>!document.querySelector('#places-dialog').open,{timeout:15000});
    assert((await page.evaluate(()=>coliseumModel.position)).every(Number.isFinite));
  }
  results.checks.nativeBookmarksAndLayerControls=true;
  await page.locator('#reset-view').click();await page.screenshot({path:new URL('native-first-person.png',out).pathname});
  await page.locator('#geometry-select').selectOption('reference');
  assert.equal(await page.evaluate(()=>coliseumModel.representation),'reference');
  assert(await page.evaluate(()=>coliseumModel.report.checks.every(c=>c.pass)));
  await page.locator('#help-open').click();assert(await page.locator('#scan-toggle').isDisabled());
  const download=page.waitForEvent('download');await page.locator('#export-model').click();
  assert.equal((await download).suggestedFilename(),'coliseum-reference-0.3.0.glb');
  await page.locator('[data-close=help-dialog]').click();
  await page.locator('[data-mode=map]').click();await page.screenshot({path:new URL('reference-map.png',out).pathname});
  await page.locator('#geometry-select').selectOption('native');await page.locator('#help-open').click();
  const nativeDownload=page.waitForEvent('download');await page.locator('#export-model').click();assert.equal((await nativeDownload).suggestedFilename(),'coliseum-0.3.0.glb');
  await page.locator('[data-close=help-dialog]').click();
  results.checks.representationSwitchAndCurrentDownloads=true;
  assert.deepEqual(errors,[]);await page.close();

  const mobile=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true});
  const phone=await mobile.newPage();phone.on('pageerror',e=>errors.push(e.message));
  await phone.goto(base);await phone.waitForFunction(()=>!!window.coliseumModel,{timeout:90000});
  // Dispatch actual CDP touch events for independent joystick + look contacts.
  const cdp=await mobile.newCDPSession(phone),joystick=await phone.locator('#joystick').boundingBox();
  const jx=joystick.x+joystick.width/2,jy=joystick.y+joystick.height/2;
  const start=await phone.evaluate(()=>coliseumModel.position),look=await phone.evaluate(()=>coliseumModel.look);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:jx,y:jy,id:1}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:jx,y:jy,id:1},{x:255,y:465,id:2}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:jx,y:jy-35,id:1},{x:300,y:450,id:2}]});
  try{await phone.waitForFunction(([x,z])=>Math.hypot(coliseumModel.position[0]-x,coliseumModel.position[2]-z)>.5,[start[0],start[2]],{timeout:30000});}
  finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
  assert.notEqual((await phone.evaluate(()=>coliseumModel.look)).yaw,look.yaw,'Second contact must change the look direction independently');
  await phone.locator('[data-mode=map]').tap();
  assert.equal(await phone.evaluate(()=>coliseumModel.cameraType),'OrthographicCamera');
  await phone.screenshot({path:new URL('mobile-map.png',out).pathname});
  assert(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await phone.setViewportSize({width:844,height:390});await phone.screenshot({path:new URL('mobile-landscape.png',out).pathname});
  results.checks.mobileTwoContactMoveAndLookPortraitLandscape=true;await mobile.close();

  // Optional context failure must not take down the source-backed viewer.
  const noGIS=await browser.newPage({viewport:{width:800,height:600}});
  await noGIS.route('**/data/geospatial-evidence.json*',route=>route.fulfill({status:404,body:'Missing'}));
  await noGIS.goto(base);await noGIS.waitForFunction(()=>!!window.coliseumModel,{timeout:90000});
  assert.equal(await noGIS.evaluate(()=>coliseumModel.representation),'native');assert(await noGIS.locator('#gis-button').isDisabled());await noGIS.close();
  // A source integrity error must produce an explicitly labelled reference fallback.
  const fallback=await browser.newPage({viewport:{width:800,height:600}});
  await fallback.route('**/data/native-heights.i16',route=>route.fulfill({status:200,body:'Corrupted'}));
  await fallback.goto(base);await fallback.waitForFunction(()=>!!window.coliseumModel,{timeout:90000});
  assert.equal(await fallback.evaluate(()=>coliseumModel.representation),'reference');
  assert.match(await fallback.locator('#geometry-status').textContent(),/LiDAR failed to load/);
  await fallback.selectOption('#geometry-select','native');assert.equal(await fallback.evaluate(()=>coliseumModel.representation),'reference');
  results.checks.optionalGISFailureAndCorruptNativeFallback=true;await fallback.close();assert.deepEqual(errors,[]);
  results.passed=true;
}finally{await browser.close();}
await writeFile(new URL('../dist/data/browser-validation.json',import.meta.url),JSON.stringify(results,null,2)+'\n');
console.log(JSON.stringify(results,null,2));
