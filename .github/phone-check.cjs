// Test only the static app on a temporary host with no accounts, codes or live data.
const assert = require('node:assert/strict');
const {webkit,chromium}=require('playwright');
const http=require('node:http'),fs=require('node:fs');
const types={html:'text/html',js:'application/javascript',css:'text/css',png:'image/png',svg:'image/svg+xml',webmanifest:'application/manifest+json'};
let disconnected=false;
const server=http.createServer((req,res)=>{
 if(disconnected){req.socket.destroy();return}
 res.setHeader('Cache-Control','no-store');
 const path=/^\/clay-lane-pigs\/([a-z0-9.-]*)$/.exec(req.url);
 const file=path&&(path[1]||'index.html');
 if(!file||!types[file.split('.').pop()]||!fs.existsSync(file))return res.writeHead(404).end();
 res.setHeader('Content-Type',types[file.split('.').pop()]);
 res.end(fs.readFileSync(file));
});
async function check(engine,width,height) {
 const browser=await engine.launch();
 try{
  const ctx=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,serviceWorkers:'allow'});
  const page=await ctx.newPage(), errors=[];
  page.setDefaultTimeout(9000);
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  const fits=async name=>{
   const result=await page.evaluate(()=>[document.documentElement.clientWidth,document.documentElement.scrollWidth]);
   assert.equal(result[0],width);assert.ok(result[1]<=width+1,name+' overflow '+result.join('/'));
   console.log(engine.name(),width,name,'OK');
  };
  const press=async name=>page.getByRole('button',{name,exact:true}).tap();
  await page.goto('http://127.0.0.1:'+server.address().port+'/clay-lane-pigs/');
  await page.getByText('Member sign-in').waitFor();
  await fits('Sign in');
  await page.waitForFunction(()=>!!navigator.serviceWorker?.controller);
  // Remove the host at the socket level. WebKit's synthetic offline mode
  // can prevent the navigation reaching the service worker at all.
  const cached=await page.evaluate(async()=> (await caches.match(location.href))?.status);
  assert.equal(cached,200);
  disconnected=true;
  server.closeAllConnections();
  if(engine===chromium)await ctx.setOffline(true);
  await page.reload({waitUntil:'domcontentloaded'});
  await press('Open practice farm');
  await page.getByText('0 of 4 checks complete').waitFor();
  await fits('Offline checklist');
  for(const name of ['Pigs fed','Water flowing','All 12 pigs seen','Fence working']){
   const box=page.getByRole('checkbox',{name,exact:true});
   await box.tap();await page.locator('[role=checkbox][aria-checked=true]').first().waitFor();
   assert.equal(await box.getAttribute('aria-checked'),'true');
  }
  await page.getByText('4 of 4 checks complete').waitFor();
  page.once('dialog',d=>d.accept());
  await press('Finish feed');await page.getByText('Feed logged',{exact:true}).waitFor();
  await fits('Finish visit');
  await press('Rota');await page.getByText('Feeding rota').waitFor();await fits('Rota');
  await press('Availability');await page.getByText('Usual days').waitFor();await fits('Calendar');
  await press('Care');await page.getByText('Pig care',{exact:true}).waitFor();await fits('Care');
  const content=()=>page.locator('main').innerText();
  const internalOnly=async()=>assert.doesNotMatch(await content(),/APHA|03000 200 301|Official guidance|notifiable disease|swine fever|foot and mouth/i);
  await internalOnly();
  assert.match(await content(),/Report concerns to the duty lead/);
  await press('Limping or unable to stand');await internalOnly();
  await press('Serious or unusual signs');await internalOnly();
  assert.match(await content(),/Call the duty lead immediately/);
  await fits('Urgent observations');
  await press('Duty lead contacts');
  await page.getByText(/Only the duty lead or someone they authorise/).waitFor();
  await internalOnly();await fits('Duty lead contacts');
  await press('Care');
  await press('Raise an issue');await page.getByText('Routine',{exact:true}).waitFor();await fits('Report');
  await internalOnly();
  await press('Urgent');await internalOnly();
  assert.match(await content(),/call the duty lead/i);
  await press('Cover');await press('Care');await press('Contacts');await internalOnly();
  await press('Lead');await press('Care');await press('Notifiable disease signs');
  await page.getByText(/must phone APHA immediately/).waitFor();await fits('Lead reporting advice');
  await press('Pigs');await page.getByText('Growth & feed').waitFor();await fits('Pig groups');
  await press('More');await press('Daily instructions');await page.getByText('Feeder notes').waitFor();await fits('Instructions');
  assert.deepEqual(errors,[]);
 }finally{disconnected=false;await browser.close()}
}
server.listen(0,'127.0.0.1',async()=>{
 try{
  for(const c of [[webkit,390,844],[chromium,360,800],[webkit,320,650]]){
   try{await check(...c)}catch(e){console.error(c[0].name(),c[1],e);process.exitCode=1}
  }
 }finally{server.close()}
});
