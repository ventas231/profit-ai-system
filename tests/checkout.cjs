const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const root = require('node:path').resolve(__dirname, '..');
let checks = 0;
function check(name, fn) { fn(); console.log('OK ' + name); checks++; }
const backend = vm.createContext({});
vm.runInContext(fs.readFileSync(root + '/google-apps-script/Registro.gs', 'utf8'), backend);
const props = {getProperty: () => 'fixture'};
function order(value='97.00',currency='USD',status='COMPLETED',captureStatus='COMPLETED',email='seller@example.invalid') {
  return {id:'ORDER-TEST',status,payer:{email_address:'payer@example.invalid'},purchase_units:[{custom_id:email,payments:{captures:[{status:captureStatus,amount:{value,currency_code:currency}}]}}]};
}
let current = order();
backend.ordenPayPal = () => current;
const verify = () => backend.verificarCompra('seller@example.invalid','ORDER-TEST',props);
for (const amount of ['97.00','497.00','2424.00']) check('backend acepta producto '+amount,()=>{ current=order(amount); assert.equal(verify().ok,true); });
for (const [name,o] of [
  ['orden pendiente',order('97.00','USD','APPROVED')],
  ['captura pendiente',order('97.00','USD','COMPLETED','PENDING')],
  ['precio incorrecto',order('1.00')],
  ['moneda incorrecta',order('97.00','MXN')],
  ['correo distinto',order('97.00','USD','COMPLETED','COMPLETED','other@example.invalid')]
]) check('backend rechaza '+name,()=>{current=o;assert.equal(verify().ok,false);});
check('correo de PayPal respalda pedidos anteriores sin custom_id',()=>{current=order();current.purchase_units[0].custom_id='';current.payer.email_address='seller@example.invalid';assert.equal(verify().ok,true);});
check('un pago invalido no escribe hoja ni historial',()=>{
 current=order('1.00');
 backend.LockService={getScriptLock:()=>({waitLock(){},releaseLock(){}})};
 backend.PropertiesService={getScriptProperties:()=>props};
 backend.SpreadsheetApp={getActiveSpreadsheet(){throw new Error('NO DEBE ESCRIBIR');}};
 backend.salida=x=>x;
 const token=vm.runInContext('TOKEN',backend);
 const r=backend.doPost({postData:{contents:JSON.stringify({token,email:'seller@example.invalid',accion:'evento',evento:'pago',pedido:'ORDER-TEST'})}});
 assert.equal(r.error,'no_cobrado');
});

async function ui(response, rejected=false, failCapture=false) {
 const events=[],nodes={};let options,requestEmail,notified=0;
 for(const id of ['paypal-n1','pago-aviso','correo-pago-form','correo-pago','reintentar-acceso']) nodes[id]={hidden:false,value:'',addEventListener(type,fn){this[type]=fn;},reportValidity(){return true;}};
 const ctx={location:{href:''},document:{getElementById:id=>nodes[id],createElement:()=>({}),head:{appendChild:s=>s.onload()}},window:{CONFIG:{MONTO_PAGO:'97',MONEDA:'USD',NIVEL_PAGO:'1',PAYPAL_CLIENT_ID:'fixture'},fbq:(...a)=>events.push(a),ProfitAI:{correo:()=>requestEmail||'',correoParaPago:email=>requestEmail=email,confirmarPago:async()=>{notified++;if(rejected)throw new Error('no_cobrado');return response;}},paypal:{Buttons:o=>{options=o;return{render(){}};}}}};
 vm.runInNewContext(fs.readFileSync(root+'/assets/paypal.js','utf8'),ctx);
 assert.equal(options,undefined); // PayPal no carga antes de confirmar el correo.
 nodes['correo-pago'].value='seller@example.invalid';
 nodes['correo-pago-form'].submit({preventDefault(){}});
 let created;
 options.createOrder({}, {order:{create:body=>created=body}});
 assert.equal(created.purchase_units[0].custom_id,'seller@example.invalid');
 await options.onApprove({orderID:'ORDER-TEST'},{order:{capture:async()=>{if(failCapture)throw new Error('network');return {id:'ORDER-TEST',status:'COMPLETED'};}}});
 return {events,nodes,ctx,notified};
}
(async()=>{
 let r=await ui({pago_confirmado:true,acceso:'enviado'});assert.equal(r.events.length,1);assert.match(r.ctx.location.href,/gracias.html/);checks++;console.log('OK correo explicito, pago y entrega confirmados');
 r=await ui({pago_confirmado:true,acceso:'error_plataforma'});assert.equal(r.events.length,1);assert.equal(r.ctx.location.href,'');assert.equal(r.nodes['reintentar-acceso'].hidden,false);checks++;console.log('OK pago real con entrega pendiente no muestra exito');
 r=await ui(null,true);assert.equal(r.events.length,0);assert.equal(r.ctx.location.href,'');checks++;console.log('OK rechazo del backend no mide compra');
 r=await ui({pago_confirmado:true,acceso:'ya_enviado'},false,true);assert.equal(r.events.length,1);assert.match(r.ctx.location.href,/gracias/);checks++;console.log('OK respuesta perdida se recupera con el mismo pedido sin nuevo cobro');
 const app=fs.readFileSync(root+'/assets/app.js','utf8');assert.ok(!app.includes('meta("Purchase"'));checks++;console.log('OK gracias no dispara Purchase por parametro URL');
 console.log(checks+' comprobaciones; sin red, pagos ni correos reales.');
})().catch(e=>{console.error(e);process.exitCode=1;});
