(()=>{
if(!window.FORNA_FIREBASE||!window.FornaBackend)return;
const be=FornaBackend(FORNA_FIREBASE),MAX=900000,OBJ=300000;
const local={save,saveStock,saveFichas,saveCots};
const cols={compras:{get:()=>data,put:l=>{data=l.sort((a,b)=>b.fecha.localeCompare(a.fecha));return local.save()}},
 stock:{get:()=>stock,put:l=>local.saveStock(l.sort((a,b)=>a.mod-b.mod))},
 fichas:{get:()=>fichas,put:l=>local.saveFichas(l)},
 cotizaciones:{get:()=>cots,put:l=>local.saveCots(l)}};
let user=null,stops=[],known={},ready={},cola=Promise.resolve();
const st=document.createElement('style');st.textContent='[data-del]{display:none}#sync{font-size:13px;margin-top:8px}#sync button{width:auto;min-height:36px;margin-left:8px;background:#E7D8B1;color:#14532D}';document.head.append(st);
const bar=document.createElement('div');bar.id='sync';bar.setAttribute('aria-live','polite');document.querySelector('header').append(bar);
function estado(texto,boton,fn){bar.textContent=texto;if(boton){const b=document.createElement('button');b.type='button';b.textContent=boton;b.onclick=fn;bar.append(b)}}
const entrar=()=>be.login().catch(()=>estado('No se pudo iniciar sesión.','Reintentar',entrar));
const fallo=()=>estado('Un cambio no se pudo sincronizar. Revisa tu cuenta y la conexión.','Salir',()=>be.logout());
const llave=r=>`${r.fname}:${r.file.size}`;
function limpio(r){const {file,por,...resto}=r;return JSON.stringify(resto)}
function enviar(col,r){
 const k=known[col].get(r.id),json=limpio(r);
 if(k&&(r.mod<k.mod||k.json===json))return;
 const o={json,mod:r.mod,creadoPor:k?.creadoPor||user.email,creado:k?.creado||Date.now(),modPor:user.email};
 known[col].set(r.id,o);r.por=o.creadoPor;
 be.set(col,r.id,o).catch(fallo)}
async function achicar(file){
 if(!file.type.startsWith('image/'))return file;
 try{const img=await createImageBitmap(file);let lado=1800,q=.8,out;
  for(let n=0;n<6;n++){const f=Math.min(1,lado/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=Math.round(img.width*f);c.height=Math.round(img.height*f);
   const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0,c.width,c.height);
   out=await new Promise(ok=>c.toBlob(ok,'image/jpeg',q));if(out.size<=OBJ)break;lado*=.85;q-=.05}
  return out}catch{return file}}
async function adjunto(r,col){
 if(!r.file||r.adjKey===llave(r))return false;
 const chico=await achicar(r.file);r.adjKey=llave(r);r.adj=chico.size<=MAX;
 if(r.adj){const k=known[col].get(r.id);
  be.setAdj(r.id,{bytes:new Uint8Array(await chico.arrayBuffer()),nombre:r.fname,tipo:chico.type||'application/octet-stream',mod:Date.now(),creadoPor:k?.adjPor||user.email,modPor:user.email}).catch(fallo)}
 else alert(`“${r.fname}” pesa demasiado para compartirlo. Queda solo en este teléfono.`);
 r.mod=Date.now();return true}
function push(){cola=cola.then(async()=>{if(!user)return;
 for(const col in cols){if(!ready[col])continue;let cambio=false;
  for(const r of cols[col].get()){if((col==='compras'||col==='cotizaciones')&&await adjunto(r,col))cambio=true;enviar(col,r)}
  if(cambio)await(col==='compras'?local.save():local.saveCots(cots))}}).catch(e=>{console.error(e);fallo()})}
function recibir(col,docs,fromCache){cola=cola.then(async()=>{
 const lista=[...cols[col].get()];let cambio=false;
 for(const d of docs){let r;try{r=JSON.parse(d.json)}catch{continue}
  known[col].set(d.id,{json:d.json,mod:d.mod,creadoPor:d.creadoPor,creado:d.creado});r.por=d.creadoPor;
  const i=lista.findIndex(x=>x.id===d.id),mio=lista[i];
  if(mio&&(mio.mod>d.mod||(limpio(mio)===d.json&&mio.por===r.por)))continue;
  if(mio?.file&&(!r.adjKey||r.adjKey===llave(mio)))r.file=mio.file;
  if(i<0)lista.push(r);else lista[i]=r;cambio=true}
 if(cambio)await cols[col].put(lista);
 const marca=`forna-sync-${user?.uid}-${col}`;let antes=false;try{antes=!!localStorage.getItem(marca)}catch{}
 if(!fromCache||antes){const primera=!ready[col];ready[col]=true;if(!fromCache){try{localStorage.setItem(marca,'1')}catch{}}if(primera)push()}
 if(user)estado((fromCache?'Sin conexión o conectando. Los cambios se envían al volver la señal. ':'Conectado y sincronizando. ')+user.email,'Salir',()=>be.logout())
 }).catch(e=>{console.error(e);fallo()})}
save=async()=>{const ok=await local.save();if(ok)push();return ok};
saveStock=async n=>{const ok=await local.saveStock(n);if(ok)push();return ok};
saveFichas=async n=>{const ok=await local.saveFichas(n);if(ok)push();return ok};
saveCots=async n=>{const ok=await local.saveCots(n);if(ok)push();return ok};
document.getElementById('cot-comp').addEventListener('click',async e=>{const id=e.target.dataset.ofAdj;if(!id)return;
 try{const a=await be.getAdj(id),r=cots.find(x=>x.id===id);if(!a||!r)throw 0;
  r.file=new Blob([a.bytes],{type:a.tipo});r.fname=a.tipo==='image/jpeg'?a.nombre.replace(/\.\w+$/,'')+'.jpg':a.nombre;r.adjKey=llave(r);
  known.cotizaciones.get(id)&&(r.mod=known.cotizaciones.get(id).mod);await local.saveCots(cots)}
 catch{alert('No pude traer el adjunto. Conéctate a internet, entra con tu cuenta e intenta de nuevo.')}});
document.getElementById('list').addEventListener('click',async e=>{const id=e.target.dataset.adj;if(!id)return;
 try{const a=await be.getAdj(id),r=data.find(x=>x.id===id);if(!a||!r)throw 0;
  r.file=new Blob([a.bytes],{type:a.tipo});r.fname=a.tipo==='image/jpeg'?a.nombre.replace(/\.\w+$/,'')+'.jpg':a.nombre;r.adjKey=llave(r);
  known.compras.get(id)&&(r.mod=known.compras.get(id).mod);await local.save()}
 catch{alert('No pude traer el adjunto. Conéctate a internet, entra con tu cuenta e intenta de nuevo.')}});
estado('Cargando sincronización…');
const arrancar=()=>be.onAuth(u=>{stops.forEach(f=>f());stops=[];user=u;ready={};for(const c in cols)known[c]=new Map();
 if(!u){estado('Sin sincronizar.','Entrar con Google',entrar);return}
 estado('Conectando… '+u.email);
 for(const c in cols)stops.push(be.listen(c,(d,f)=>recibir(c,d,f),()=>estado('Esa cuenta no tiene acceso.','Salir',()=>be.logout())))});
const espera=setInterval(()=>{if(window.fornaListo){clearInterval(espera);arrancar()}},50);
})();
