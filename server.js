require('dotenv').config();
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { neon } = require('@neondatabase/serverless');

const PORT = process.env.PORT || 3000;
const DATABASE_URL = process.env.DATABASE_URL;
const OWNER_API_KEY = process.env.OWNER_API_KEY || 'change-this-strong-password';
const CLIENT_API_KEY = process.env.CLIENT_API_KEY || 'WCP-CLIENT-KEY-CHANGE-ME';
const ONLINE_SECONDS = Number(process.env.ONLINE_SECONDS || 180);
if (!DATABASE_URL) console.warn('DATABASE_URL is missing. Put Neon connection string in .env / Render Environment.');
const sql = neon(DATABASE_URL || 'postgresql://missing');

function json(res, code, obj){
  res.writeHead(code, {'Content-Type':'application/json; charset=utf-8','Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Content-Type, X-API-Key','Access-Control-Allow-Methods':'GET,POST,OPTIONS'});
  res.end(JSON.stringify(obj));
}
function html(res, body){ res.writeHead(200, {'Content-Type':'text/html; charset=utf-8'}); res.end(body); }
function admin(req){ return (req.headers['x-api-key'] || '') === OWNER_API_KEY; }
function clientOk(req){ const k=req.headers['x-api-key']||''; return k===CLIENT_API_KEY || k===OWNER_API_KEY || !CLIENT_API_KEY; }
async function body(req){ return new Promise((ok,bad)=>{let d=''; req.on('data',c=>{d+=c;if(d.length>1024*1024)req.destroy()}); req.on('end',()=>{try{ok(d?JSON.parse(d):{})}catch(e){bad(e)}}); req.on('error',bad);}); }
function b64u(buf){ return Buffer.from(buf).toString('base64').replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_'); }
function privateKey(){
  if(process.env.PRIVATE_KEY_PEM) return process.env.PRIVATE_KEY_PEM.replace(/\\n/g,'\n');
  const p=path.join(__dirname,'private_key.pem');
  return fs.readFileSync(p,'utf8');
}
function makeLicense(payload){
  const payloadBytes = Buffer.from(JSON.stringify(payload),'utf8');
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(payloadBytes); signer.end();
  const sig = signer.sign(privateKey());
  return 'WCP1.' + b64u(payloadBytes) + '.' + b64u(sig);
}
async function init(){
  await sql`CREATE TABLE IF NOT EXISTS licenses (id TEXT PRIMARY KEY, customer TEXT NOT NULL DEFAULT '', hwid TEXT NOT NULL DEFAULT '', license_key TEXT NOT NULL, issued_utc TIMESTAMPTZ NOT NULL DEFAULT now(), expiry_utc TIMESTAMPTZ, perpetual BOOLEAN NOT NULL DEFAULT false, status TEXT NOT NULL DEFAULT 'active', notes TEXT NOT NULL DEFAULT '')`;
  await sql`CREATE TABLE IF NOT EXISTS devices (hwid TEXT PRIMARY KEY, license_id TEXT NOT NULL DEFAULT '', computer TEXT NOT NULL DEFAULT '', app_user TEXT NOT NULL DEFAULT '', app TEXT NOT NULL DEFAULT '', last_seen TIMESTAMPTZ NOT NULL DEFAULT now(), first_seen TIMESTAMPTZ NOT NULL DEFAULT now(), status TEXT NOT NULL DEFAULT 'active')`;
}
function parseLicenseId(s){
  try{ if(!s || !String(s).startsWith('WCP1.')) return ''; const p=String(s).split('.')[1].replace(/-/g,'+').replace(/_/g,'/'); const obj=JSON.parse(Buffer.from(p,'base64').toString('utf8')); return obj.LicenseId || ''; }catch{return '';}
}
const page = '<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>پنل آنلاین لایسنس WeddingCardPro</title><style>\nbody{margin:0;font-family:Tahoma,Segoe UI,Arial;background:#f3f6fb;color:#172033}.wrap{display:flex;min-height:100vh}.side{width:250px;background:linear-gradient(180deg,#102a56,#0b1833);color:white;padding:22px}.side h2{font-size:20px;margin:0 0 22px}.side button{display:block;width:100%;margin:8px 0;padding:12px;border:0;border-radius:12px;background:#1f4f96;color:#fff;cursor:pointer}.main{flex:1;padding:25px}.card{background:#fff;border-radius:18px;box-shadow:0 8px 25px #0001;padding:18px;margin-bottom:18px}.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}.stat{background:#f7faff;border:1px solid #e4ebf7;border-radius:16px;padding:16px}.stat b{font-size:28px;color:#0e4ca4}input,select,textarea{width:100%;box-sizing:border-box;padding:12px;border:1px solid #ccd6e6;border-radius:12px;margin:6px 0 12px}button.primary{background:#1677ff;color:#fff;border:0;border-radius:12px;padding:12px 18px;cursor:pointer}button.danger{background:#e23b3b;color:#fff;border:0;border-radius:10px;padding:8px 10px}button.ok{background:#169b62;color:#fff;border:0;border-radius:10px;padding:8px 10px}table{width:100%;border-collapse:collapse;background:white}th,td{border-bottom:1px solid #edf1f7;padding:10px;text-align:right;font-size:13px}th{background:#f6f8fc}.pill{padding:4px 8px;border-radius:999px;font-size:12px}.green{background:#e8fff4;color:#087443}.red{background:#ffecec;color:#a71919}.gray{background:#eef2f7;color:#445}code{direction:ltr;display:block;white-space:nowrap;overflow:auto;max-width:420px}.hide{display:none}.login{max-width:440px;margin:80px auto}.small{font-size:12px;color:#65738a}</style></head><body><div id="login" class="login card"><h2>ورود به پنل مالک</h2><p class="small">کلید OWNER_API_KEY را وارد کن.</p><input id="key" placeholder="کلید مدیریت"><button class="primary" onclick="saveKey()">ورود</button></div><div id="app" class="wrap hide"><div class="side"><h2>پنل لایسنس</h2><button onclick="show(\'dash\')">داشبورد</button><button onclick="show(\'new\')">ساخت سریال کی</button><button onclick="show(\'licenses\')">سریال\u200cکلیدها</button><button onclick="show(\'devices\')">کاربران/کمپیوترها</button><button onclick="localStorage.removeItem(\'k\');location.reload()">خروج</button></div><main class="main"><section id="dash" class="card"><h2>داشبورد</h2><div class="grid"><div class="stat">کل سریال\u200cها<br><b id="sLic">0</b></div><div class="stat">فعال<br><b id="sAct">0</b></div><div class="stat">کل کاربران<br><b id="sDev">0</b></div><div class="stat">آنلاین<br><b id="sOn">0</b></div></div></section><section id="new" class="card hide"><h2>ساخت سریال کی جدید</h2><label>نام مشتری</label><input id="customer" placeholder="مثلا Ali"><label>HWID کمپیوتر مشتری</label><input id="hwid" placeholder="از صفحه فعال\u200cسازی برنامه کپی شود"><label>مدت</label><select id="duration"><option value="30">۱ ماهه</option><option value="90">۳ ماهه</option><option value="180">۶ ماهه</option><option value="365">۱ ساله</option><option value="permanent">دایمی</option></select><label>یادداشت</label><textarea id="notes"></textarea><button class="primary" onclick="createLic()">بساز</button><textarea id="out" rows="4" readonly placeholder="سریال اینجا نمایش می\u200cشود"></textarea></section><section id="licenses" class="card hide"><h2>سریال\u200cکلیدها</h2><div id="licTable"></div></section><section id="devices" class="card hide"><h2>کاربران/کمپیوترها</h2><div id="devTable"></div></section></main></div><script>\nfunction esc(v){return String(v||\'\').replace(/[&<>"\']/g,function(c){return {\'&\':\'&amp;\',\'<\':\'&lt;\',\'>\':\'&gt;\',\'"\':\'&quot;\',"\'":\'&#39;\'}[c]})}\nfunction k(){return localStorage.getItem(\'k\')||\'\'}\nfunction saveKey(){localStorage.setItem(\'k\',document.getElementById(\'key\').value.trim());location.reload()}\nif(k()){document.getElementById(\'login\').classList.add(\'hide\');document.getElementById(\'app\').classList.remove(\'hide\'); refresh()}\nasync function api(url,opt){opt=opt||{};opt.headers=Object.assign({\'Content-Type\':\'application/json\',\'X-API-Key\':k()},opt.headers||{});let r=await fetch(url,opt); if(r.status==401){alert(\'کلید مدیریت غلط است\');localStorage.removeItem(\'k\');location.reload()} return r.json()}\nfunction show(id){[\'dash\',\'new\',\'licenses\',\'devices\'].forEach(function(x){document.getElementById(x).classList.add(\'hide\')});document.getElementById(id).classList.remove(\'hide\');refresh()}\nasync function refresh(){let d=await api(\'/api/dashboard\');document.getElementById(\'sLic\').textContent=d.licenses;document.getElementById(\'sAct\').textContent=d.active;document.getElementById(\'sDev\').textContent=d.devices;document.getElementById(\'sOn\').textContent=d.online;loadLic();loadDev()}\nasync function createLic(){let b={customer:customer.value,hwid:hwid.value,duration:duration.value,notes:notes.value};let r=await api(\'/api/licenses\',{method:\'POST\',body:JSON.stringify(b)}); if(r.ok){out.value=r.license_key; if(navigator.clipboard)navigator.clipboard.writeText(r.license_key); alert(\'سریال ساخته شد و کپی شد\');refresh()}else alert(r.error||\'خطا\')}\nasync function loadLic(){let r=await api(\'/api/licenses\'); let h=\'<table><tr><th>وضعیت</th><th>مشتری</th><th>HWID</th><th>انقضا</th><th>License ID</th><th>سریال</th><th>عمل</th></tr>\'; (r.items||[]).forEach(function(x){h+=\'<tr><td><span class="pill \'+(x.status===\'active\'?\'green\':\'red\')+\'">\'+(x.status===\'active\'?\'فعال\':\'غیرفعال\')+\'</span></td><td>\'+esc(x.customer)+\'</td><td>\'+esc(x.hwid)+\'</td><td>\'+(x.perpetual?\'دایمی\':esc(x.expiry_utc))+\'</td><td>\'+esc(x.id)+\'</td><td><code>\'+esc(x.license_key)+\'</code></td><td><button class="\'+(x.status===\'active\'?\'danger\':\'ok\')+\'" onclick="toggleLic(\\\'\'+esc(x.id)+\'\\\')">\'+(x.status===\'active\'?\'غیرفعال\':\'فعال\')+\'</button></td></tr>\'}); document.getElementById(\'licTable\').innerHTML=h+\'</table>\'}\nasync function toggleLic(id){await api(\'/api/licenses/\'+id+\'/toggle\',{method:\'POST\'});refresh()}\nasync function loadDev(){let r=await api(\'/api/devices\'); let h=\'<table><tr><th>آنلاین</th><th>کمپیوتر</th><th>یوزر</th><th>HWID</th><th>لایسنس</th><th>آخرین اتصال</th></tr>\'; (r.items||[]).forEach(function(x){h+=\'<tr><td><span class="pill \'+(x.online?\'green\':\'gray\')+\'">\'+(x.online?\'آنلاین\':\'آفلاین\')+\'</span></td><td>\'+esc(x.computer)+\'</td><td>\'+esc(x.app_user)+\'</td><td>\'+esc(x.hwid)+\'</td><td>\'+esc(x.license_id)+\'</td><td>\'+esc(x.last_seen)+\'</td></tr>\'}); document.getElementById(\'devTable\').innerHTML=h+\'</table>\'}\nsetInterval(function(){if(k())refresh()},30000)\n</script></body></html>';

http.createServer(async (req,res)=>{
  try{
    if(req.method==='OPTIONS') return json(res,200,{ok:true});
    const u = new URL(req.url, 'http://localhost');
    if(req.method==='GET' && u.pathname==='/') return html(res,page);
    if(req.method==='GET' && u.pathname==='/health') return json(res,200,{ok:true});

    if(req.method==='GET' && u.pathname==='/api/license/check'){
      const licenseId = u.searchParams.get('licenseId') || '';
      const hwid = u.searchParams.get('hwid') || '';
      const rows = await sql`SELECT * FROM licenses WHERE id=${licenseId} LIMIT 1`;
      if(!rows.length) return res.end('NOT_FOUND');
      const l=rows[0];
      if(l.hwid && hwid && l.hwid.toLowerCase()!==hwid.toLowerCase()) return res.end('INVALID_HWID');
      if(l.status!=='active') return res.end('DISABLED');
      if(!l.perpetual && l.expiry_utc && new Date(l.expiry_utc).getTime() < Date.now()) return res.end('EXPIRED');
      await sql`INSERT INTO devices(hwid, license_id, last_seen) VALUES(${hwid}, ${licenseId}, now()) ON CONFLICT(hwid) DO UPDATE SET license_id=${licenseId}, last_seen=now()`;
      return res.end('ACTIVE');
    }

    if(req.method==='POST' && u.pathname==='/api/heartbeat'){
      if(!clientOk(req)) return json(res,401,{ok:false,error:'bad api key'});
      const b = await body(req); const hwid=String(b.hwid||'').trim(); if(!hwid) return json(res,400,{ok:false,error:'missing hwid'});
      const lid = parseLicenseId(b.license) || String(b.licenseId||'');
      await sql`INSERT INTO devices(hwid, license_id, computer, app_user, app, last_seen) VALUES(${hwid}, ${lid}, ${String(b.computer||'')}, ${String(b.user||'')}, ${String(b.app||'')}, now()) ON CONFLICT(hwid) DO UPDATE SET license_id=COALESCE(NULLIF(${lid},''), devices.license_id), computer=${String(b.computer||'')}, app_user=${String(b.user||'')}, app=${String(b.app||'')}, last_seen=now()`;
      return json(res,200,{ok:true});
    }

    if(!admin(req)) return json(res,401,{ok:false,error:'bad api key'});
    if(req.method==='GET' && u.pathname==='/api/dashboard'){
      const a=await sql`SELECT COUNT(*)::int total, COUNT(*) FILTER (WHERE status='active')::int active FROM licenses`;
      const d=await sql`SELECT COUNT(*)::int total, COUNT(*) FILTER (WHERE last_seen > now() - (${ONLINE_SECONDS} || ' seconds')::interval)::int online FROM devices`;
      return json(res,200,{licenses:a[0].total, active:a[0].active, devices:d[0].total, online:d[0].online});
    }
    if(req.method==='GET' && u.pathname==='/api/licenses'){
      const items=await sql`SELECT id, customer, hwid, license_key, issued_utc, expiry_utc, perpetual, status, notes FROM licenses ORDER BY issued_utc DESC LIMIT 500`;
      return json(res,200,{ok:true,items});
    }
    if(req.method==='POST' && u.pathname==='/api/licenses'){
      const b=await body(req); const hwid=String(b.hwid||'').trim(); if(!hwid) return json(res,400,{ok:false,error:'HWID ضروری است'});
      const now=new Date(); const permanent=b.duration==='permanent'; const days=Number(b.duration||30); const exp= permanent ? new Date('9999-12-31T23:59:59Z') : new Date(now.getTime()+days*86400000);
      const id='WCP-'+crypto.randomUUID().replace(/-/g,'').slice(0,16).toUpperCase();
      const payload={LicenseId:id, Customer:String(b.customer||'Customer'), Hwid:hwid, IssuedUtc:now.toISOString(), ExpiryUtc:exp.toISOString(), Perpetual:permanent};
      const license=makeLicense(payload);
      await sql`INSERT INTO licenses(id, customer, hwid, license_key, issued_utc, expiry_utc, perpetual, status, notes) VALUES(${id}, ${payload.Customer}, ${hwid}, ${license}, ${now.toISOString()}, ${exp.toISOString()}, ${permanent}, 'active', ${String(b.notes||'')})`;
      return json(res,200,{ok:true,id,license_key:license});
    }
    const m=u.pathname.match(/^\/api\/licenses\/([^/]+)\/toggle$/);
    if(req.method==='POST' && m){
      const id=decodeURIComponent(m[1]);
      await sql`UPDATE licenses SET status=CASE WHEN status='active' THEN 'disabled' ELSE 'active' END WHERE id=${id}`;
      return json(res,200,{ok:true});
    }
    if(req.method==='GET' && u.pathname==='/api/devices'){
      const items=await sql`SELECT hwid, license_id, computer, app_user, app, last_seen, first_seen, (last_seen > now() - (${ONLINE_SECONDS} || ' seconds')::interval) AS online FROM devices ORDER BY last_seen DESC LIMIT 500`;
      return json(res,200,{ok:true,items});
    }
    json(res,404,{ok:false,error:'not found'});
  }catch(e){ console.error(e); json(res,500,{ok:false,error:e.message}); }
}).listen(PORT, async()=>{ await init().catch(e=>console.error('DB init error:',e.message)); console.log('WeddingCardPro License Panel running on port '+PORT); });
