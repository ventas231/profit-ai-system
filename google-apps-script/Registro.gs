/**
 * Profit AI System · registro de correos y palomitas en la hoja.
 * Se instala DENTRO de la hoja: Extensiones › Apps Script › pega este código.
 *
 * Columnas que lee (fila 1, sin importar mayúsculas ni acentos):
 *   CORREO | DÍA Y HORA | DESCARGO LA SKILL | CHECK OUT
 * Columnas opcionales: si las agregas en la fila 1, también se llenan solas:
 *   VIO NIVELES | WHATSAPP | VIO VIDEO | PAGÓ | AGENDÓ CITA | ACCESO ENVIADO | ORIGEN
 * KIT ENVIADO se agrega sola: palomita cuando se le mandó el correo con su acceso gratis al Diagnóstico (la nota guarda cada envío).
 * VISITAS y ÚLTIMA VISITA se agregan solas al final de la fila 1 si no existen:
 *   cuentan cuántas veces entró cada correo (al registrarse y cada vez que regresa).
 * Pestaña HISTORIAL (se crea sola): una fila por cada cosa que hace cada correo, con fecha y hora.
 *
 * Correo de bienvenida (Nivel 1 US$97, Nivel 2 US$497 o Nivel 3 US$2,424): al llegar el evento "pago" con su número de
 * pedido, el script confirma con PayPal que el pedido está cobrado por el monto
 * correcto y manda el correo (archivo Correo.html de este mismo proyecto).
 * Sin las llaves de PayPal en Propiedades del script NO manda nada: así nadie
 * recibe los agentes solo por abrir la página de gracias.
 */
const TOKEN = 'pais-12d1daaf47289fbf';          // la misma clave que HOJA_TOKEN en config.js
const ZONA = 'America/Mexico_City';
const FORMATO = 'dd/MM/yyyy HH:mm';

// evento que manda la página → encabezado de la columna
const COLUMNAS = {
  descargo_skill: 'DESCARGO LA SKILL',
  checkout: 'CHECK OUT',
  vio_niveles: 'VIO NIVELES',
  whatsapp: 'WHATSAPP',
  vio_video: 'VIO VIDEO',
  pago: 'PAGO',
  agendo_cita: 'AGENDO CITA',
};

// ---- Correo de bienvenida después del pago ----
// Enlaces que van en los botones del correo.
const ACCESO = {
  WHATSAPP: 'https://wa.me/522223288421',   // dudas por WhatsApp
};
// ---- Correo gratis: un solo botón al registro en la plataforma (Diagnóstico de Rentabilidad) ----
// Se manda cada vez que alguien deja su correo; se salta si ese correo lo recibió hace menos de 5 minutos.
// El botón "Crear mi cuenta" lleva el enlace de registro del curso gratis en la plataforma. Ese enlace lleva una clave:
// va en Propiedades del script como DIAGNOSTICO_REGISTRO_URL, nunca aquí (este archivo es público en GitHub).
// Sin esa propiedad el correo no se manda.
const KIT = {
  LINK_SIGUIENTE: 'https://profitaisystem.gerardovilla.mx/sistema.html#niveles',   // botón "Ver los niveles": los 3 niveles
};
// Lo que se vende por PayPal, según el monto cobrado. curso = slug del curso en la plataforma de cursos.
// Los montos deben ser los mismos que N1_MONTO, N2_MONTO y N3_MONTO en assets/config.js del sitio.
const MONEDA = 'USD';
const PRODUCTOS = {
  // El Kit se entrega con el enlace de registro de su curso en la plataforma. El enlace lleva una clave:
  // va en Propiedades del script como KIT_REGISTRO_URL, nunca aquí (este archivo es público en GitHub).
  '97.00': { nivel: 'Nivel 1', nombre: 'Kit de Utilidad: El de Merca + El del Almacén', precio: 'US$97', registro: 'KIT_REGISTRO_URL',
    agentes: 'El de Merca (PPC) · El del Almacén (Inventario)',
    extra: '' },
  '497.00': { nivel: 'Nivel 2', nombre: 'Profit AI System completo', precio: 'US$497', curso: 'profit-ai-system',
    agentes: 'Diagnóstico de Rentabilidad · El de Merca · El de Nuevos Clientes · El Estratega · El de Contenido · La de Diseño · El del Almacén',
    extra: '' },
  // Nivel 3: pago directo. Mismo curso que el Nivel 2; además llega un aviso [NIVEL 3] a cursos@ para arrancar la implementación.
  '2424.00': { nivel: 'Nivel 3', nombre: 'Profit AI System · Lo hacemos juntos', precio: 'US$2,424', curso: 'profit-ai-system', avisar: true,
    agentes: 'Diagnóstico de Rentabilidad · El de Merca · El de Nuevos Clientes · El Estratega · El de Contenido · La de Diseño · El del Almacén',
    extra: 'En menos de 24 horas hábiles nos ponemos en contacto contigo para arrancar tu implementación y tu Cerebro.' },
};
function productoDe(monto) { return monto && monto.currency_code === MONEDA ? PRODUCTOS[monto.value] || null : null; }
// ---- Plataforma de cursos (cursos.gerardovilla.mx) ----
// Con PLATAFORMA_URL y PLATAFORMA_SECRETO en Propiedades del script, el pago da de alta al alumno en la
// plataforma y el correo lleva su enlace para crear contraseña. Son obligatorias: sin ellas no se manda el correo
// y llega un aviso [REVISAR] a cursos@. El secreto es el mismo ALTA_SECRETO de la plataforma.
// Textos del bloque "Tu acceso" del correo, según de dónde sale el enlace.
const TEXTOS_ACCESO = {
  nuevo: { titulo: 'Crea tu contraseña y entra', texto: 'Con este botón creas tu contraseña y entras a tu curso. El enlace vale 7 días y se usa una sola vez; si vence, en la página de entrada elige «Olvidé mi contraseña».', boton: 'Crear mi contraseña' },
  registro: { titulo: 'Crea tu cuenta y entra a tu Kit', texto: 'Regístrate con este mismo correo.', boton: 'Crear mi cuenta' },
  existente: { titulo: 'Ya está en tu cuenta', texto: 'Entra con tu correo y la contraseña que ya tienes.', boton: 'Entrar a mi curso' },
};
const REMITENTE = 'Profit AI System';
// El correo sale de la cuenta que instala este script (Ejecutar como: Yo).
// Instálalo con cursos@summaproducts.com para que salga de ahí y quede en sus Enviados.
const RESPONDER_A = 'cursos@summaproducts.com';
// Llaves de PayPal: NO van aquí (este archivo es público en GitHub).
// Apps Script › Configuración del proyecto › Propiedades del script:
//   PAYPAL_CLIENT_ID, PAYPAL_SECRET y PAYPAL_MODO ("live" o "sandbox").

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const d = JSON.parse(e.postData.contents || '{}');
    if (d.token !== TOKEN) return salida({ ok: false, error: 'token' });
    const email = String(d.email || '').trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return salida({ ok: false, error: 'correo' });

    const libro = SpreadsheetApp.getActiveSpreadsheet();
    const hoja = libro.getSheets()[0];
    asegurarColumnas(hoja, ['VISITAS', 'ÚLTIMA VISITA', 'KIT ENVIADO']);
    const enc = hoja.getRange(1, 1, 1, hoja.getLastColumn()).getValues()[0].map(normaliza);
    const col = (nombre) => enc.indexOf(normaliza(nombre)) + 1;
    const cCorreo = col('CORREO');
    if (!cCorreo) return salida({ ok: false, error: 'falta columna CORREO' });

    const ahora = Utilities.formatDate(new Date(), ZONA, FORMATO);
    const crearFila = () => {          // primera vez: se crea la fila con día y hora
      const f = hoja.getLastRow() + 1;
      hoja.getRange(f, cCorreo).setValue(email);
      if (col('DIA Y HORA')) hoja.getRange(f, col('DIA Y HORA')).setValue(ahora);
      const origen = [d.utm_source, d.utm_campaign, d.utm_content].filter(String).join(' · ');
      if (col('ORIGEN') && origen) hoja.getRange(f, col('ORIGEN')).setValue(origen);
      return f;
    };
    const marcarKit = (f, kit) => {    // la nota guarda cada envío
      if (kit === 'enviado' && col('KIT ENVIADO')) {
        const c = hoja.getRange(f, col('KIT ENVIADO'));
        c.setValue('✔').setNote([c.getNote(), ahora].filter(String).join('\n'));
      }
    };

    // «Corregir mi correo»: cambia el correo en la MISMA fila (no cuenta otro registro ni duplica el contacto)
    // y manda el enlace de acceso al correo nuevo. Solo cambia filas creadas en los últimos 7 días.
    if (d.accion === 'corregir') {
      const anterior = String(d.anterior || '').trim().toLowerCase();
      let fila = buscarFila(hoja, cCorreo, email);
      let nuevo = false;
      if (!fila) {
        let filaAnt = anterior && anterior !== email ? buscarFila(hoja, cCorreo, anterior) : 0;
        if (filaAnt && !(col('DIA Y HORA') && Date.now() - fechaCelda(hoja.getRange(filaAnt, col('DIA Y HORA')).getValue()) < 7 * 24 * 3600 * 1000)) filaAnt = 0;
        if (filaAnt) {
          fila = filaAnt;
          const c = hoja.getRange(fila, cCorreo);
          c.setValue(email).setNote([c.getNote(), 'Corregido de ' + anterior + ' · ' + ahora].filter(String).join('\n'));
        } else {
          fila = crearFila();
          nuevo = true;
        }
      }
      historial(libro, ahora, email, 'corregir', d.pagina);
      const kit = enviarKit(email);
      marcarKit(fila, kit);
      return salida({ ok: true, fila: fila, nuevo: nuevo, kit: kit });
    }

    let fila = buscarFila(hoja, cCorreo, email);
    const esNuevo = !fila;             // para que la página sepa si es un registro nuevo (ChatGPT Ads: lead_created)
    if (!fila) fila = crearFila();

    historial(libro, ahora, email, d.accion === 'evento' ? d.evento : d.accion, d.pagina);

    if (d.accion === 'registro' || d.accion === 'visita') {   // cada entrada suma una visita
      const cVis = col('VISITAS');
      if (cVis) { const c = hoja.getRange(fila, cVis); c.setValue((Number(c.getValue()) || 0) + 1); }
      if (col('ULTIMA VISITA')) hoja.getRange(fila, col('ULTIMA VISITA')).setValue(ahora);
    }
    if (d.accion === 'registro' || d.accion === 'reenviar') {   // reenviar = «Reintentar» de la página: no suma visita
      const kit = enviarKit(email);
      marcarKit(fila, kit);
      return salida({ ok: true, fila: fila, nuevo: esNuevo, kit: kit });
    }

    if (d.accion === 'evento' && COLUMNAS[d.evento] && col(COLUMNAS[d.evento])) {
      const celda = hoja.getRange(fila, col(COLUMNAS[d.evento]));
      if (!celda.getValue()) {         // la palomita se pone una sola vez, con su fecha en la nota
        celda.setValue('✔').setNote(ahora);
      }
    }
    if (d.accion === 'evento' && d.evento === 'pago' && d.pedido) {
      const envio = enviarAcceso(email, String(d.pedido));
      if (envio === 'enviado') {
        const nota = 'Acceso enviado ' + ahora + ' · pedido ' + d.pedido;
        if (col('ACCESO ENVIADO')) hoja.getRange(fila, col('ACCESO ENVIADO')).setValue('✔').setNote(nota);
        else if (col('PAGO')) hoja.getRange(fila, col('PAGO')).setValue('✔').setNote(nota);   // sin esa columna, queda en la nota de PAGO
      }
      return salida({ ok: true, fila: fila, acceso: envio });
    }
    return salida({ ok: true, fila: fila, nuevo: esNuevo });
  } catch (err) {
    return salida({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

// Confirma el pedido con PayPal y manda el correo una sola vez por pedido.
// Devuelve: enviado | ya_enviado | sin_llaves | sin_enlaces | sin_plataforma | no_cobrado | error_paypal | error_plataforma
function enviarAcceso(email, pedido) {
  const props = PropertiesService.getScriptProperties();
  const clave = 'acceso_' + pedido;
  if (props.getProperty(clave)) return 'ya_enviado';
  if (!props.getProperty('PAYPAL_CLIENT_ID') || !props.getProperty('PAYPAL_SECRET')) return 'sin_llaves';

  const orden = ordenPayPal(pedido, props);
  if (!orden) return 'error_paypal';
  const unidad = (orden.purchase_units || [])[0] || {};
  const cobro = ((unidad.payments || {}).captures || [])[0] || {};
  const monto = cobro.amount || unidad.amount || {};
  const prod = productoDe(monto);
  const cobrado = orden.status === 'COMPLETED' && cobro.status === 'COMPLETED' && !!prod;
  if (!cobrado) return 'no_cobrado';

  let acceso;
  if (prod.registro) {               // Kit: enlace de registro a su curso
    const enlace = props.getProperty(prod.registro);
    if (!enlace) { avisarFallo(email, pedido, props); return 'sin_enlaces'; }
    acceso = { enlace: enlace, modo: 'registro' };
  } else if (props.getProperty('PLATAFORMA_URL') && props.getProperty('PLATAFORMA_SECRETO')) {
    const alta = altaPlataforma(email, pedido, monto, props, prod.curso);
    if (!alta) {                     // no se marca como enviado: el reintento o reintentarAcceso() lo vuelve a intentar
      avisarFallo(email, pedido, props);
      return 'error_plataforma';
    }
    acceso = { enlace: alta.enlace, modo: alta.nuevo ? 'nuevo' : 'existente' };
  } else {                           // sin la plataforma configurada no hay acceso que mandar
    avisarFallo(email, pedido, props);
    return 'sin_plataforma';
  }

  const html = armarCorreo(email, pedido, acceso, prod);
  const pagador = ((orden.payer || {}).email_address || '').toLowerCase();
  const para = pagador && pagador !== email ? email + ',' + pagador : email;
  MailApp.sendEmail({ to: para, name: REMITENTE, replyTo: RESPONDER_A, subject: 'Tu acceso a ' + prod.nombre + ' · ' + prod.nivel, htmlBody: html,
    body: 'Tu acceso a ' + prod.nombre + '. ' + TEXTOS_ACCESO[acceso.modo].titulo + ' (' + prod.agentes + '): ' + acceso.enlace + ' · ¿Dudas? WhatsApp: ' + ACCESO.WHATSAPP });
  props.setProperty(clave, new Date().toISOString());
  if (prod.avisar) {                 // Nivel 3: aviso al equipo con los datos de contacto que dio en PayPal
    const pg = orden.payer || {}, nom = pg.name || {};
    const nombre = [nom.given_name, nom.surname].filter(String).join(' ');
    const tel = ((pg.phone || {}).phone_number || {}).national_number || '';
    MailApp.sendEmail({ to: RESPONDER_A, name: REMITENTE, subject: '[NIVEL 3] Pago recibido · ' + (nombre || email),
      body: 'Nuevo cliente del Nivel 3 (' + prod.nombre + ', ' + prod.precio + ').\n\n'
        + 'Nombre: ' + (nombre || 'no lo dio') + '\nCorreo del registro: ' + email + '\nCorreo de PayPal: ' + (pagador || 'el mismo')
        + '\nTeléfono: ' + (tel || 'no lo dio en PayPal') + '\nPedido de PayPal: ' + pedido + '\n\n'
        + 'Ya tiene acceso a la plataforma. Contáctalo en menos de 24 horas hábiles para arrancar su implementación y su Cerebro.' });
  }
  return 'enviado';
}

// Da de alta al alumno en la plataforma. Devuelve { enlace, nuevo } o null si falló.
function altaPlataforma(email, pedido, monto, props, curso) {
  try {
    const r = UrlFetchApp.fetch(props.getProperty('PLATAFORMA_URL').replace(/\/$/, '') + '/api/alta', {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { Authorization: 'Bearer ' + props.getProperty('PLATAFORMA_SECRETO') },
      payload: JSON.stringify({ correo: email, pedido: pedido, curso: curso, monto: monto.value || '', moneda: monto.currency_code || '' }) });
    const j = JSON.parse(r.getContentText() || '{}');
    if (r.getResponseCode() !== 200 || !j.ok || !j.enlace) { Logger.log('Alta falló (' + r.getResponseCode() + '): ' + (j.error || '')); return null; }
    return { enlace: j.enlace, nuevo: !!j.nuevo };
  } catch (err) {
    Logger.log('Alta falló: ' + err);
    return null;
  }
}

// Avisa a cursos@ una sola vez por pedido que alguien pagó y no se le pudo dar acceso.
function avisarFallo(email, pedido, props) {
  const clave = 'fallo_' + pedido;
  if (props.getProperty(clave)) return;
  MailApp.sendEmail({ to: RESPONDER_A, name: REMITENTE, subject: '[REVISAR] Pago sin acceso · pedido ' + pedido,
    body: 'El pedido ' + pedido + ' de ' + email + ' está cobrado en PayPal, pero la plataforma de cursos no lo dio de alta.\n'
      + 'Revisa la plataforma y después, en este Apps Script, corre reintentarAcceso() con ese correo y pedido.' });
  props.setProperty(clave, new Date().toISOString());
}

/** Pase del Kit al sistema completo (US$400 por WhatsApp, dentro de 14 días desde la compra del Kit).
 *  Después de comprobar la compra del Kit y cobrar la diferencia: pon el correo y la referencia del cobro y dale Ejecutar.
 *  Lo da de alta en el curso del sistema completo y le manda el correo de bienvenida del Nivel 2. */
function darAccesoNivel2() {
  const email = 'correo@ejemplo.com';   // ← correo con el que compró el Kit
  const pedido = 'PEDIDO';              // ← número de cobro de PayPal de los US$400
  const props = PropertiesService.getScriptProperties();
  const prod = PRODUCTOS['497.00'];
  const alta = altaPlataforma(email.trim().toLowerCase(), pedido, { value: '400.00', currency_code: MONEDA }, props, prod.curso);
  if (!alta) { Logger.log('ERROR: la plataforma no dio de alta. Revisa y vuelve a intentar.'); return; }
  const acceso = { enlace: alta.enlace, modo: alta.nuevo ? 'nuevo' : 'existente' };
  MailApp.sendEmail({ to: email, name: REMITENTE, replyTo: RESPONDER_A, subject: 'Tu acceso a ' + prod.nombre + ' · ' + prod.nivel,
    htmlBody: armarCorreo(email, pedido, acceso, prod) });
  Logger.log('OK: acceso al sistema completo enviado a ' + email);
}

/** Reintento manual después de un aviso [REVISAR]: pon el correo y el pedido y dale Ejecutar. */
function reintentarAcceso() {
  const email = 'correo@ejemplo.com';   // ← correo del aviso
  const pedido = 'PEDIDO';              // ← número de pedido del aviso
  Logger.log(enviarAcceso(email.trim().toLowerCase(), pedido));
}

/** Prueba sin PayPal: da de alta TU correo de prueba en la plataforma y te manda el correo de bienvenida.
 *  Cambia el correo de abajo por uno tuyo (nunca de un cliente) y dale Ejecutar. */
const MONTO_PRUEBA = '497.00';   // ← '97.00' Kit (Nivel 1), '497.00' sistema completo (Nivel 2), '2424.00' Lo hacemos juntos (Nivel 3)
function pruebaAlta() {
  const correo = 'TU_CORREO_DE_PRUEBA@gmail.com';   // ← pon aquí tu correo de prueba
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('PLATAFORMA_URL') || !props.getProperty('PLATAFORMA_SECRETO')) {
    Logger.log('FALTA: PLATAFORMA_URL o PLATAFORMA_SECRETO en Propiedades del script.'); return;
  }
  const pedido = 'PRUEBA-' + Date.now();
  const prod = PRODUCTOS[MONTO_PRUEBA];
  if (prod.registro) {               // Kit: no hay alta, solo el correo con el enlace de registro
    const enlace = props.getProperty(prod.registro);
    if (!enlace) { Logger.log('FALTA: ' + prod.registro + ' en Propiedades del script.'); return; }
    MailApp.sendEmail({ to: correo, name: REMITENTE, subject: '[PRUEBA] Tu acceso a ' + prod.nombre + ' · ' + prod.nivel,
      htmlBody: armarCorreo(correo, pedido, { enlace: enlace, modo: 'registro' }, prod) });
    Logger.log('OK: correo de bienvenida del Kit enviado a ' + correo); return;
  }
  const alta = altaPlataforma(correo.trim().toLowerCase(), pedido, { value: '0.00', currency_code: 'USD' }, props, prod.curso);
  if (!alta) { Logger.log('ERROR: la plataforma no dio de alta. Revisa la clave y la dirección (el motivo está arriba).'); return; }
  const acceso = { enlace: alta.enlace, modo: alta.nuevo ? 'nuevo' : 'existente' };
  MailApp.sendEmail({ to: correo, name: REMITENTE, subject: '[PRUEBA] Tu acceso a ' + prod.nombre + ' · ' + prod.nivel, htmlBody: armarCorreo(correo, pedido, acceso, prod) });
  Logger.log('OK: cuenta ' + (alta.nuevo ? 'nueva' : 'que ya existía') + ' en la plataforma y correo de bienvenida enviado a ' + correo);
}

// Manda el acceso gratis (Diagnóstico de Rentabilidad en la plataforma) cada vez que la persona deja su correo.
// Solo evita duplicados seguidos (menos de 5 minutos, p. ej. doble clic). Devuelve: enviado | reciente | sin_enlace | error
// La página muestra «Enviamos tu enlace» solo con enviado o reciente; con sin_enlace o error ofrece reintentar.
const ASUNTO_KIT = 'Regístrate aquí: tu Diagnóstico de Rentabilidad gratis';
function enviarKit(email) {
  const props = PropertiesService.getScriptProperties();
  const clave = 'kit_' + email;
  const ultimo = Date.parse(props.getProperty(clave) || '') || 0;
  if (Date.now() - ultimo < 5 * 60 * 1000) return 'reciente';
  const registro = props.getProperty('DIAGNOSTICO_REGISTRO_URL');
  if (!registro) { Logger.log('FALTA: DIAGNOSTICO_REGISTRO_URL en Propiedades del script. No se mandó el correo a ' + email); return 'sin_enlace'; }
  try {
    MailApp.sendEmail({ to: email, name: REMITENTE, replyTo: RESPONDER_A, subject: ASUNTO_KIT, htmlBody: armarKit(registro),
      body: 'Regístrate aquí con este mismo correo y entra a tu Diagnóstico de Rentabilidad: ' + registro });
  } catch (err) {
    Logger.log('No se pudo mandar el acceso gratis a ' + email + ': ' + err);
    return 'error';
  }
  props.setProperty(clave, new Date().toISOString());
  return 'enviado';
}

function armarKit(registro) {
  let html = HtmlService.createHtmlOutputFromFile('Kit').getContent();
  Object.keys(KIT).forEach(function (k) { html = html.replace(new RegExp('{{' + k + '}}', 'g'), KIT[k]); });
  return html.replace(/{{LINK_REGISTRO}}/g, registro || '#');
}

// Prueba: te manda el correo gratis a ti (no queda marcado como enviado).
function pruebaKit() {
  const yo = Session.getActiveUser().getEmail();
  const registro = PropertiesService.getScriptProperties().getProperty('DIAGNOSTICO_REGISTRO_URL');
  if (!registro) { Logger.log('FALTA: DIAGNOSTICO_REGISTRO_URL en Propiedades del script.'); return; }
  MailApp.sendEmail({ to: yo, name: REMITENTE, subject: '[PRUEBA] ' + ASUNTO_KIT, htmlBody: armarKit(registro) });
  Logger.log('Correo gratis enviado a ' + yo);
}

function armarCorreo(email, pedido, acceso, prod) {
  acceso = acceso || { enlace: (PropertiesService.getScriptProperties().getProperty('PLATAFORMA_URL') || '#'), modo: 'existente' };   // solo para pruebaCorreo
  prod = prod || PRODUCTOS['497.00'];
  const t = TEXTOS_ACCESO[acceso.modo];
  const extra = prod.extra ? '<p style="margin:20px 0 0;font-size:14px;line-height:1.6;color:#b3bfd2;"><b style="color:#ff9900;">' + prod.extra + '</b></p>' : '';
  return HtmlService.createHtmlOutputFromFile('Correo').getContent()
    .replace(/{{NIVEL}}/g, prod.nivel.toUpperCase())
    .replace(/{{PRODUCTO}}/g, prod.nombre)
    .replace(/{{PRECIO}}/g, prod.precio)
    .replace(/{{AGENTES}}/g, prod.agentes)
    .replace(/{{EXTRA}}/g, extra)
    .replace(/{{CORREO}}/g, email)
    .replace(/{{PEDIDO}}/g, pedido)
    .replace(/{{ACCESO_TITULO}}/g, t.titulo)
    .replace(/{{ACCESO_TEXTO}}/g, t.texto)
    .replace(/{{ACCESO_BOTON}}/g, t.boton)
    .replace(/{{LINK_CURSO}}/g, acceso.enlace || '#')
    .replace(/{{ENTRAR_DESPUES}}/g, entrarDespues())
    .replace(/{{WHATSAPP}}/g, ACCESO.WHATSAPP);
}

// Recuadro "Para entrar después": la dirección fija de la plataforma, para que el alumno la guarde.
function entrarDespues() {
  const url = (PropertiesService.getScriptProperties().getProperty('PLATAFORMA_URL') || '').replace(/\/$/, '');
  if (!url) return '';
  return '<div style="margin-top:18px;padding:14px 16px;background:#0f1b2d;border:1px solid #24375a;border-radius:12px;font-size:14px;line-height:1.6;color:#b3bfd2;">'
    + '<b style="color:#f2f5fa;">Para entrar después:</b> guarda este enlace. Ahí pones tu correo y tu contraseña y entras directo a tu plataforma.<br>'
    + '<a href="' + url + '" style="color:#ff9900;font-weight:800;word-break:break-all;">' + url.replace(/^https?:\/\//, '') + '</a></div>';
}

function ordenPayPal(pedido, props) {
  const base = props.getProperty('PAYPAL_MODO') === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';
  const auth = Utilities.base64Encode(props.getProperty('PAYPAL_CLIENT_ID') + ':' + props.getProperty('PAYPAL_SECRET'));
  const t = UrlFetchApp.fetch(base + '/v1/oauth2/token', {
    method: 'post', headers: { Authorization: 'Basic ' + auth }, payload: { grant_type: 'client_credentials' }, muteHttpExceptions: true });
  if (t.getResponseCode() !== 200) return null;
  const token = JSON.parse(t.getContentText()).access_token;
  const r = UrlFetchApp.fetch(base + '/v2/checkout/orders/' + encodeURIComponent(pedido), {
    headers: { Authorization: 'Bearer ' + token }, muteHttpExceptions: true });
  return r.getResponseCode() === 200 ? JSON.parse(r.getContentText()) : null;
}

/** Prueba del correo: en el editor elige "pruebaCorreo" y dale Ejecutar. Te llega a ti, sin pasar por PayPal. */
function pruebaCorreo() {
  const yo = Session.getActiveUser().getEmail();
  const prod = PRODUCTOS[MONTO_PRUEBA];
  const html = armarCorreo(yo, 'PRUEBA-0000', null, prod);
  MailApp.sendEmail({ to: yo, name: REMITENTE, subject: '[PRUEBA] Tu acceso a ' + prod.nombre + ' · ' + prod.nivel, htmlBody: html });
  Logger.log('Correo de prueba enviado a ' + yo);
}

// Agrega al final de la fila 1 las columnas que falten (no mueve ni renombra las que ya existen).
function asegurarColumnas(hoja, nombres) {
  const enc = hoja.getRange(1, 1, 1, hoja.getLastColumn()).getValues()[0].map(normaliza);
  nombres.forEach(function (n) {
    if (enc.indexOf(normaliza(n)) === -1) { hoja.getRange(1, hoja.getLastColumn() + 1).setValue(n); enc.push(normaliza(n)); }
  });
}

// Una fila por cada cosa que hace cada correo, para ver cuántas veces regresa y qué hace.
function historial(libro, ahora, email, que, pagina) {
  let h = libro.getSheetByName('HISTORIAL');
  if (!h) { h = libro.insertSheet('HISTORIAL'); h.appendRow(['DÍA Y HORA', 'CORREO', 'QUÉ HIZO', 'PÁGINA']); h.setFrozenRows(1); }
  const nombres = { registro: 'Dejó su correo', reenviar: 'Pidió reenviar su enlace', corregir: 'Corrigió su correo', visita: 'Regresó a la página', descargo_skill: 'Descargó el kit', checkout: 'Fue al pago',
    vio_niveles: 'Vio los niveles', whatsapp: 'Abrió WhatsApp', vio_video: 'Vio el video', pago: 'Pagó', agendo_cita: 'Agendó cita' };
  h.appendRow([ahora, email, nombres[que] || que, pagina || '']);
}

// Fecha de la celda DÍA Y HORA (fecha de la hoja o texto dd/MM/yyyy HH:mm) en milisegundos; 0 si no se entiende.
function fechaCelda(v) {
  if (v instanceof Date) return v.getTime();
  const m = String(v || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/);
  return m ? new Date(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0)).getTime() : 0;
}

function buscarFila(hoja, columna, email) {
  const n = hoja.getLastRow();
  if (n < 2) return 0;
  const valores = hoja.getRange(2, columna, n - 1, 1).getValues();
  for (let i = 0; i < valores.length; i++) {
    if (String(valores[i][0]).trim().toLowerCase() === email) return i + 2;
  }
  return 0;
}

function normaliza(t) {
  return String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toUpperCase();
}

function salida(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** Prueba manual: en el editor de Apps Script elige "prueba" y dale Ejecutar. */
function prueba() {
  const r = doPost({ postData: { contents: JSON.stringify({ token: TOKEN, accion: 'registro', email: 'prueba@example.com' }) } });
  Logger.log(r.getContent());
  const r2 = doPost({ postData: { contents: JSON.stringify({ token: TOKEN, accion: 'evento', evento: 'descargo_skill', email: 'prueba@example.com' }) } });
  Logger.log(r2.getContent());
}
