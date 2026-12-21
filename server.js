// M/N (Maa Ka Nasta) - zero-dependency Node.js server (Node 22.13+), SQLite database, direct UPI payments.
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const {DatabaseSync}=require('node:sqlite');
const E=process.env,PORT=E.PORT||3000,UPI=E.UPI_ID||'yourname@bank',PASS=E.ADMIN_PASSWORD||'change-me',WA=String(E.WHATSAPP||'917766985325').replace(/\D/g,'');
if(E.NODE_ENV==='production'&&(!E.ADMIN_PASSWORD||E.ADMIN_PASSWORD.length<8||!E.UPI_ID||E.UPI_ID==='yourname@bank')){console.error('Production mode: set ADMIN_PASSWORD (8+ chars) and your real UPI_ID first.');process.exit(1)}
const DATA=E.DATA_DIR||path.join(__dirname,'data');fs.mkdirSync(DATA+'/uploads',{recursive:true});
const db=new DatabaseSync(DATA+'/shop.db');
db.exec(`create table if not exists products(id integer primary key autoincrement,name text,category text,description text,emoji text,image text,stock integer,featured integer,discount integer,p100 real,p250 real,p500 real,p1000 real);
create table if not exists orders(id integer primary key autoincrement,ref text unique,name text,mobile text,address text,items text,total real,status text,pay_status text,utr text,created text)`);
const tilkutProducts=[
 ['सफेद तिलकुट','Tilkut','हल्का, कुरकुरा और पारंपरिक सफेद तिलकुट।','🤍','/images/safed-tilkut.jpg',20000,1,0,0,100,200,400],
 ['काला तिलकुट','Tilkut','तिल के गहरे स्वाद वाला खास काला तिलकुट।','🖤','/images/kala-tilkut.jpg',20000,1,0,0,110,220,440],
 ['गुड़ वाला तिलकुट','Tilkut','गुड़ की मिठास के साथ देसी स्वाद।','🍯','/images/gud-tilkut.jpg',20000,1,0,0,100,200,400],
 ['चीनी वाला तिलकुट','Tilkut','चीनी की मिठास वाला पारंपरिक तिलकुट।','✨','/images/cheeni-tilkut.jpg',20000,1,0,0,95,190,380]
];
const insertTilkut=()=>{const ins=db.prepare('insert into products(name,category,description,emoji,image,stock,featured,discount,p100,p250,p500,p1000) values(?,?,?,?,?,?,?,?,?,?,?,?)');tilkutProducts.forEach(p=>ins.run(...p));};
const existing=db.prepare('select name from products order by id').all().map(x=>x.name);
const demoNames=['Kaju Masala Roast','Kaju Katli Bites','Elaichi Mathri','Elaichi Shakkarpara','Aloo Bhujia','Khatta Meetha Mixture','Methi Namak Para','Besan Chakli','Family Nasta Box','Festive Kaju Combo'];
if(existing.length===0) insertTilkut();
else if(existing.length===demoNames.length && demoNames.every(n=>existing.includes(n))){db.exec('delete from products');insertTilkut();}

try{db.exec("alter table products add column gallery text default '[]'")}catch{}
const G=(d,n)=>JSON.stringify(n.map(x=>'/images/gallery/'+d+'-'+x+'.jpg'));
[['सफेद तिलकुट','safed-tilkut',[1,2]],['काला तिलकुट','kala-tilkut',[1,2,3,4,5]],['गुड़ वाला तिलकुट','gud-tilkut',[1,2,3,4,5,6]],['चीनी वाला तिलकुट','cheeni-tilkut',[1,2,3]]].forEach(([n,d,k])=>db.prepare("update products set gallery=?,image=case when image is null or image='' then ? else image end where name=? and (gallery is null or gallery='' or gallery='[]')").run(G(d,k),'/images/'+d+'.jpg',n));
const tx=fn=>{db.exec('begin immediate');try{const v=fn();db.exec('commit');return v}catch(e){try{db.exec('rollback')}catch{}throw e}};
const WS=[250,500,1000],FLOW=['Awaiting Payment','Payment Verification Pending','Confirmed','Packed','Shipped','Delivered','Cancelled'];
const price=(p,w)=>{const b=p['p'+w];return b>0?Math.round(b*(100-p.discount)/100):0};
const SEC={'x-content-type-options':'nosniff','x-frame-options':'SAMEORIGIN','referrer-policy':'same-origin'};
const send=(r,c,o)=>{r.writeHead(c,{'content-type':'application/json','cache-control':'no-store',...SEC});r.end(JSON.stringify(o))};
const body=q=>new Promise(res=>{const b=[];let n=0;q.on('data',c=>{n+=c.length;if(n>8e6){q.destroy();return res({})}b.push(c)});q.on('end',()=>{try{res(JSON.parse(Buffer.concat(b)||'{}'))}catch{res({})}})});
const tokens=new Map(),fails=new Map(),TTL=12*3600e3,authed=q=>{const e=tokens.get(q.headers['x-token']);if(!e)return false;if(e<Date.now()){tokens.delete(q.headers['x-token']);return false}return true};
const ip=q=>(q.headers['x-forwarded-for']||q.socket.remoteAddress||'').split(',')[0].trim();
const nm=v=>{let d=String(v??'').replace(/\D/g,'');if(d.length>10&&d.startsWith('91'))d=d.slice(2);if(d.length===11&&d.startsWith('0'))d=d.slice(1);return d};
// unpaid orders hold stock: after 24h with no payment proof they are cancelled and the grams go back
const restore=o=>{for(const i of JSON.parse(o.items))db.prepare('update products set stock=stock+? where id=?').run(i.q*i.w,i.id)};
const expire=()=>{try{const old=new Date(Date.now()-24*3600e3).toISOString();tx(()=>{for(const o of db.prepare("select * from orders where status='Awaiting Payment' and utr='' and created<?").all(old)){restore(o);db.prepare("update orders set status='Cancelled' where ref=?").run(o.ref)}})}catch(e){console.error(e)}};
expire();setInterval(()=>{const t=Date.now();for(const[k,v]of tokens)if(v<t)tokens.delete(k);for(const[k,v]of fails)if(v.t<t)fails.delete(k);expire()},600e3).unref();
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml'};
const str=(v,n)=>String(v??'').trim().slice(0,n);
const out=o=>({ref:o.ref,name:o.name,mobile:o.mobile,address:o.address,items:JSON.parse(o.items),total:o.total,status:o.status,pay_status:o.pay_status,utr:o.utr,created:o.created,
 upi:`upi://pay?pa=${encodeURIComponent(UPI).replace(/%40/g,'@')}&pn=${encodeURIComponent('Maa Ka Nasta')}&am=${o.total.toFixed(2)}&cu=INR&tn=${encodeURIComponent('Order '+o.ref)}`});
const get=ref=>db.prepare('select * from orders where ref=?').get(ref);
async function api(q,r,u){
 const m=q.method,b=m==='POST'?await body(q):{};
 if(u==='/api/health')return send(r,200,{ok:1});
 if(u==='/api/config')return send(r,200,{upi:UPI,wa:WA,name:'M/N (Maa Ka Nasta)'});
 if(u==='/api/products')return send(r,200,db.prepare('select * from products order by id').all().map(p=>({...p,gallery:JSON.parse(p.gallery||'[]')})));
 if(u==='/api/orders'&&m==='POST'){
  const name=str(b.name,80),mobile=nm(b.mobile),address=str(b.address,400);
  if(!name||!/^[6-9]\d{9}$/.test(mobile)||address.length<10)return send(r,400,{error:'Enter your name, a valid 10-digit mobile number and full address.'});
  if(!Array.isArray(b.items)||!b.items.length)return send(r,400,{error:'Your cart is empty.'});
  let total=0;const items=[],need={};
  if(b.items.length>30)return send(r,400,{error:'Too many items in cart.'});
  for(const i of b.items){const p=db.prepare('select * from products where id=?').get(+i.id),w=+i.w,qty=+i.q;
   if(!p||!WS.includes(w)||!price(p,w)||!Number.isInteger(qty)||qty<1||qty>20)return send(r,400,{error:'Invalid item in cart.'});
   need[p.id]=(need[p.id]||0)+(qty*w);if(need[p.id]>p.stock)return send(r,400,{error:`Only ${(p.stock/1000).toFixed(2)} kg of ${p.name} left.`});
   const pr=price(p,w);total+=pr*qty;items.push({id:p.id,name:p.name,w,q:qty,price:pr})}
  const ref='MN'+Date.now().toString(36).toUpperCase()+crypto.randomBytes(2).toString('hex').toUpperCase();
  try{tx(()=>{for(const id in need){if(!db.prepare('update products set stock=stock-? where id=? and stock>=?').run(need[id],+id,need[id]).changes)throw new Error('STOCK')}
   db.prepare('insert into orders(ref,name,mobile,address,items,total,status,pay_status,utr,created) values(?,?,?,?,?,?,?,?,?,?)').run(ref,name,mobile,address,JSON.stringify(items),total,'Awaiting Payment','Unpaid','',new Date().toISOString())})}
  catch(e){if(e.message==='STOCK')return send(r,400,{error:'Sorry, this item just went out of stock. Please refresh the page.'});throw e}
  return send(r,200,out(get(ref)));}
 if(u==='/api/orders/pay'&&m==='POST'){ // customer submits UTR: never marks as paid
  const o=get(str(b.ref,30)),utr=str(b.utr,30);
  if(!o||o.mobile!==nm(b.mobile))return send(r,404,{error:'Order not found.'});
  if(!/^[A-Za-z0-9]{8,30}$/.test(utr))return send(r,400,{error:'Enter the UPI transaction ID / UTR from your payment app.'});
  if(o.pay_status==='Verified'||o.status==='Cancelled')return send(r,400,{error:'This order can no longer accept payment details.'});
  if(db.prepare('select 1 from orders where utr=? and ref!=?').get(utr.toUpperCase(),o.ref))return send(r,400,{error:'This transaction ID is already used on another order. Please check it.'});
  db.prepare("update orders set utr=?,status='Payment Verification Pending',pay_status='Pending Verification' where ref=?").run(utr.toUpperCase(),o.ref);
  return send(r,200,out(get(o.ref)));}
 if(u==='/api/track'&&m==='POST'){
  const mobile=nm(b.mobile),refs=(Array.isArray(b.refs)?b.refs:[]).slice(0,50).map(x=>str(x,30));
  return send(r,200,refs.map(get).filter(o=>o&&o.mobile===mobile).map(out).reverse());}
 if(u==='/api/admin/login'&&m==='POST'){
  const k=ip(q),f=fails.get(k);if(f&&f.n>=5&&f.t>Date.now())return send(r,429,{error:'Too many attempts. Try again in 15 minutes.'});
  const h=x=>crypto.createHash('sha256').update(x).digest();
  if(!crypto.timingSafeEqual(h(str(b.password,100)),h(PASS))){fails.set(k,{n:(f&&f.t>Date.now()?f.n:0)+1,t:Date.now()+900e3});return send(r,401,{error:'Wrong password.'})}
  fails.delete(k);const t=crypto.randomBytes(24).toString('hex');tokens.set(t,Date.now()+TTL);return send(r,200,{token:t});}
 if(u.startsWith('/api/admin/')){
  if(!authed(q))return send(r,401,{error:'Please log in.'});
  if(u==='/api/admin/logout'){tokens.delete(q.headers['x-token']);return send(r,200,{ok:1})}
  if(u==='/api/admin/orders')return send(r,200,db.prepare('select * from orders order by id desc').all().map(out));
  if(u==='/api/admin/verify'){const o=get(str(b.ref,30));if(!o)return send(r,404,{error:'No such order.'});
   if(o.status==='Cancelled')return send(r,400,{error:'This order is cancelled.'});
   if(o.pay_status!=='Pending Verification')return send(r,400,{error:'No payment proof is waiting for this order.'});
   if(b.ok)db.prepare("update orders set pay_status='Verified',status='Confirmed' where ref=?").run(o.ref);
   else db.prepare("update orders set pay_status='Rejected',status='Awaiting Payment',utr='' where ref=?").run(o.ref);
   return send(r,200,out(get(o.ref)));}
  if(u==='/api/admin/status'){const o=get(str(b.ref,30)),s=str(b.status,40);
   if(!o||!FLOW.includes(s))return send(r,400,{error:'Invalid status.'});
   if(['Confirmed','Packed','Shipped','Delivered'].includes(s)&&o.pay_status!=='Verified')return send(r,400,{error:'Verify the payment first.'});
   if(o.status==='Cancelled')return send(r,400,{error:'A cancelled order cannot be changed.'});
   tx(()=>{if(s==='Cancelled')restore(o);db.prepare('update orders set status=? where ref=?').run(s,o.ref)});return send(r,200,out(get(o.ref)));}
  if(u==='/api/admin/product'){const n=x=>Math.max(0,+x||0);const v=[str(b.name,80),str(b.category,40),str(b.description,300),str(b.emoji,8),str(b.image,200),Math.floor(n(b.stock)),b.featured?1:0,Math.min(90,Math.floor(n(b.discount))),n(b.p100),n(b.p250),n(b.p500),n(b.p1000)];
   if(!v[0])return send(r,400,{error:'Product name is required.'});
   if(b.id)db.prepare('update products set name=?,category=?,description=?,emoji=?,image=?,stock=?,featured=?,discount=?,p100=?,p250=?,p500=?,p1000=? where id=?').run(...v,+b.id);
   else db.prepare('insert into products(name,category,description,emoji,image,stock,featured,discount,p100,p250,p500,p1000) values(?,?,?,?,?,?,?,?,?,?,?,?)').run(...v);
   return send(r,200,{ok:1});}
  if(u==='/api/admin/product/delete'){db.prepare('delete from products where id=?').run(+b.id);return send(r,200,{ok:1});}
  if(u==='/api/admin/upload'){const mt=/^data:image\/(png|jpeg|webp);base64,(.+)$/.exec(b.data||'');
   if(!mt)return send(r,400,{error:'Upload a PNG, JPG or WebP image.'});
   const f=crypto.randomBytes(8).toString('hex')+'.'+(mt[1]==='jpeg'?'jpg':mt[1]);fs.writeFileSync(DATA+'/uploads/'+f,Buffer.from(mt[2],'base64'));
   return send(r,200,{url:'/uploads/'+f});}}
 send(r,404,{error:'Not found'});}
http.createServer(async(q,r)=>{
 try{let u;try{u=decodeURIComponent(q.url.split('?')[0])}catch{r.writeHead(400);return r.end('Bad request')}
  if(u.includes('\0')){r.writeHead(400);return r.end('Bad request')}
  if(u.startsWith('/api/'))return await api(q,r,u);
  if(u==='/')u='/index.html';if(u==='/admin')u='/admin.html';
  const base=u.startsWith('/uploads/')?DATA:path.join(__dirname,'public'),f=path.normalize(path.join(base,u));
  if(!f.startsWith(base+path.sep)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end('Not found')}
  r.writeHead(200,{...SEC,'content-type':mime[path.extname(f)]||'application/octet-stream','cache-control':u.startsWith('/uploads/')?'public,max-age=604800':u.startsWith('/images/')?'public,max-age=86400':'no-cache'});fs.createReadStream(f).pipe(r);
 }catch(e){console.error(e);if(!r.headersSent)send(r,500,{error:'Server error'})}
}).listen(PORT,()=>console.log('M/N store running on http://localhost:'+PORT));
