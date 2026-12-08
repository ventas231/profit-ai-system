const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(__dirname,'..');
function backend(status){
 const headers=['CORREO','DIA Y HORA','KIT ENVIADO','VISITAS','ULTIMA VISITA'];const cells=new Map();
 const sheet={getLastColumn:()=>headers.length,getLastRow:()=>1,getRange:(r,c)=>({getValues:()=>[headers],getValue:()=>cells.get(r+','+c)||'',getNote:()=>'',setValue(v){cells.set(r+','+c,v);return this;},setNote(){return this;}})};
 const ctx={LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},SpreadsheetApp:{getActiveSpreadsheet:()=>({getSheets:()=>[sheet]})},Utilities:{formatDate:()=> '07/12/2026 12:00'}};
 vm.createContext(ctx);vm.runInContext(fs.readFileSync(root+'/google-apps-script/Registro.gs','utf8'),ctx);
 ctx.asegurarColumnas=()=>{};ctx.buscarFila=()=>0;ctx.historial=()=>{};ctx.salida=x=>x;ctx.enviarKit=()=>status;
 const token=vm.runInContext('TOKEN',ctx);
 return {result:ctx.doPost({postData:{contents:JSON.stringify({token,accion:'registro',email:'test@example.invalid'})}}),cells};
}
async function frontend(response){
 const storage=new Map([['pais_correo','test@example.invalid'],['pais_pendiente','test@example.invalid']]);let note={hidden:true,textContent:''},events=[],alerts=[];
 const ls={getItem:k=>storage.get(k)||'',setItem:(k,v)=>storage.set(k,v)};
 const ctx={URLSearchParams,location:{search:''},localStorage:ls,sessionStorage:ls,setTimeout:f=>{f();return 1;},clearTimeout(){},window:{CONFIG:{HOJA_URL:'https://example.invalid',NOMBRE_N2:'fixture'},fbq:(...a)=>events.push(a)},document:{body:{dataset:{pagina:'sistema'},appendChild:e=>alerts.push(e)},querySelectorAll:()=>[],querySelector:s=>s==='.kit-nota'?note:null,getElementById:id=>id==='correo-destino'?{textContent:'',closest:()=>note}:null,createElement:()=>({setAttribute(){},querySelector:()=>({textContent:'',addEventListener(){}})})},fetch:async()=>({json:async()=>response})};
 ctx.fbq=ctx.window.fbq;
 vm.runInNewContext(fs.readFileSync(root+'/assets/app.js','utf8'),ctx);
 const before=note.textContent;
 await new Promise(resolve=>setImmediate(resolve));
 return {storage,note,events,alerts,before};
}
(async()=>{
 const missing=backend('sin_enlace');assert.equal(missing.result.ok,true);assert.equal(missing.result.kit,'sin_enlace');assert.equal(missing.cells.get('2,3'),undefined);
 for(const status of ['enviado','reciente']){const b=backend(status);assert.equal(b.result.ok,true);assert.equal(b.result.kit,status);}
 for(const response of [{ok:false,error:'red'},{ok:true,nuevo:true},{ok:true,nuevo:true,kit:'sin_enlace'}]){
  const f=await frontend(response);assert.ok(!f.before.includes('enviado'));assert.match(f.note.textContent,/No pudimos confirmar/);assert.equal(f.storage.get('pais_pendiente'),'test@example.invalid');assert.equal(f.events.filter(x=>x[1]==='Lead').length,response.ok?1:0);assert.equal(f.alerts.length,1);
 }
 const sent=await frontend({ok:true,kit:'enviado',nuevo:true});assert.match(sent.note.textContent,/Correo de acceso enviado/);assert.equal(sent.storage.get('pais_pendiente'),'');assert.equal(sent.events.filter(x=>x[1]==='Lead').length,1);
 console.log('7 escenarios de registro/entrega verificados: enlace ausente, envío nuevo, envío reciente, error de registro, fallo de entrega con lead guardado, backend anterior y éxito del recorrido frontend. Sin red ni correos.');
})().catch(e=>{console.error(e);process.exitCode=1;});
