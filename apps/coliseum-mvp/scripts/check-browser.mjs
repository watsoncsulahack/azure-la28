// Browser integration checks for a running local viewer.
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const base=process.env.VIEWER_URL??'http://127.0.0.1:8080';
const spec=JSON.parse(await readFile(new URL('../dist/data/venue.json',import.meta.url)));
const out=new URL('../../../work/hybrid/browser-results/',import.meta.url);await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const errors=[],checks={};
try{
 const page=await browser.newPage({viewport:{width:1280,height:900},deviceScaleFactor:1});page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base);await page.waitForFunction(()=>!!window.coliseumModel,{timeout:90000});
 assert.equal(await page.evaluate(()=>coliseumModel.representation),'hybrid');assert.equal(await page.evaluate(()=>coliseumModel.viewMode),'orbit');
 assert.equal(await page.evaluate(()=>coliseumModel.cameraType),'PerspectiveCamera');assert(await page.locator('#walk-controls').isHidden());
 const pos=await page.evaluate(()=>coliseumModel.orbitPosition);
 await page.mouse.move(700,460);await page.mouse.down();await page.mouse.move(840,510,{steps:12});await page.mouse.up();
 const rotated=await page.evaluate(()=>coliseumModel.orbitPosition);assert(Math.hypot(...pos.map((v,i)=>v-rotated[i]))>10);
 await page.locator('#reset-view').click();const reset=await page.evaluate(()=>coliseumModel.orbitPosition);
 for(const mode of ['native','reference','hybrid']){
  await page.selectOption('#geometry-select',mode);assert.equal(await page.evaluate(()=>coliseumModel.representation),mode);
  const now=await page.evaluate(()=>coliseumModel.orbitPosition);assert(Math.hypot(...reset.map((v,i)=>v-now[i]))<.01,'Geometry comparison must preserve camera');
 }
 checks.hybridDefaultAndOrbitRotationWithPosePreserved=true;
 await page.locator('#evidence-toggle').check();assert(await page.locator('#evidence-legend').isVisible());await page.screenshot({path:new URL('hybrid-evidence-orbit.png',out).pathname});
 await page.locator('#compare-open').click();assert.equal(await page.locator('#comparison-rows tr').count(),3);assert.equal(await page.locator('#comparison-record-rows tr').count(),3);await page.locator('[data-close=compare-dialog]').click();
 await page.locator('button[data-mode=first]').click();assert(await page.locator('#walk-controls').isVisible());
 const first=await page.evaluate(()=>coliseumModel.position);await page.locator('#viewport').focus();await page.keyboard.down('KeyW');
 try{await page.waitForFunction(([x,z])=>Math.hypot(coliseumModel.position[0]-x,coliseumModel.position[2]-z)>.5,[first[0],first[2]],{timeout:30000});}finally{await page.keyboard.up('KeyW');}
 await page.locator('button[data-mode=map]').click();assert.equal(await page.evaluate(()=>coliseumModel.cameraType),'OrthographicCamera');
 const zoom=await page.evaluate(()=>coliseumModel.mapZoom);await page.locator('#zoom-in').click();assert((await page.evaluate(()=>coliseumModel.mapZoom))>zoom);
 await page.locator('#help-open').click();const download=page.waitForEvent('download');await page.locator('#export-model').click();assert.equal((await download).suggestedFilename(),`coliseum-hybrid-${spec.viewerVersion}.glb`);await page.locator('[data-close=help-dialog]').click();
 checks.evidenceComparisonFirstPersonMapAndHybridDownload=true;await page.close();
 const mobile=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:1}),phone=await mobile.newPage();phone.on('pageerror',e=>errors.push(e.message));
 await phone.goto(base);await phone.waitForFunction(()=>!!window.coliseumModel,{timeout:90000});const cdp=await mobile.newCDPSession(phone),start=await phone.evaluate(()=>coliseumModel.orbitPosition);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:190,y:450,id:1}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:250,y:480,id:1}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 const finish=await phone.evaluate(()=>coliseumModel.orbitPosition);assert(Math.hypot(...start.map((v,i)=>v-finish[i]))>5);
 assert(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await phone.screenshot({path:new URL('mobile-hybrid-orbit.png',out).pathname});
 await phone.setViewportSize({width:844,height:390});await phone.screenshot({path:new URL('mobile-hybrid-landscape.png',out).pathname});
 checks.mobileOrbitTouchPortraitLandscape=true;await mobile.close();assert.deepEqual(errors,[]);
 await writeFile(new URL('../dist/data/browser-validation.json',import.meta.url),JSON.stringify({revision:spec.revision,viewerVersion:spec.viewerVersion,browser:browser.version(),checks,passed:true,scope:'Headless browser only; physical devices and absolute physical accuracy unverified.'},null,2)+'\n');
 console.log(JSON.stringify(checks));
}finally{await browser.close();}
