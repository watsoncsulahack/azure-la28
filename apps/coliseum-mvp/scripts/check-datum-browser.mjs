// Focused browser smoke check; run against the local HTTP viewer.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const output=new URL('../dist/data/browser-validation.json',import.meta.url);
const spec=JSON.parse(await readFile(new URL('../dist/data/venue.json',import.meta.url)));
const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const page=await browser.newPage({viewport:{width:640,height:550}}),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const wait={timeout:15000,polling:250};
  await page.goto(process.env.VIEWER_URL??'http://127.0.0.1:8080',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>!!window.coliseumModel,undefined,wait);
  const click=id=>page.evaluate(id=>document.getElementById(id).click(),id);
  const change=(id,value)=>page.evaluate(([id,value])=>{
    const input=document.getElementById(id);input.value=value;input.dispatchEvent(new Event('change',{bubbles:true}));
  },[id,value]);
  const overlay=shown=>page.waitForFunction(shown=>document.getElementById('datum-labels').hidden!==shown,shown,wait);
  assert.equal(await page.evaluate(()=>coliseumModel.representation),'hybrid');
  await click('help-open');
  assert.match(await page.locator('#datum-points').textContent(),/Midfield turf: −12.38 m/);
  assert.match(await page.locator('#datum-points').textContent(),/exterior wall top: \+21.73 m/);
  await click('datum-view');await overlay(true);
  assert.equal(await page.locator('#datum-labels span').count(),4);
  await change('geometry-select','native');await overlay(false);
  assert(await page.locator('#datum-view').isDisabled());
  await change('geometry-select','reference');await overlay(true);
  assert.match(await page.locator('#datum-points').textContent(),/Midfield turf: −12.37 m/);
  await click('help-open');await change('seating-section','300A');
  assert.match(await page.locator('#seating-section-status').textContent(),/Rows 1–14 ·/);
  await click('seating-focus');assert.equal(await page.locator('#location-name').textContent(),'Section 300A');
  const download=page.waitForEvent('download');await click('help-open');await click('export-model');
  assert.equal((await download).suggestedFilename(),`coliseum-reference-${spec.viewerVersion}.glb`);
  assert.deepEqual(errors,[]);
  const report={viewerVersion:spec.viewerVersion,browser:browser.version(),passed:true,
    checks:{architecturalDatumOverlay:true,unchangedNativeFrameUI:true,section300AInspection:true,referenceGLBDownload:true},
    scope:'Focused headless Chromium browser smoke test with DOM input; not the full touch, layout or screenshot suite.'};
  await writeFile(output,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
}finally{await browser.close();}
