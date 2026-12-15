(function () {
  var C = window.CONFIG || {};
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var ls = {
    get: function (k) { try { return localStorage.getItem("pais_" + k) || ""; } catch (e) { return ""; } },
    set: function (k, v) { try { localStorage.setItem("pais_" + k, v); } catch (e) {} }
  };
  var correo = function () { return ls.get("correo"); };
  var pagina = document.body.dataset.pagina || "";
  // ---- Promocion con fechas (config.js, PROMO_N1): sin PROMO_N1 no hace nada. Si se vuelve a usar, el Apps Script también debe aceptar ese monto ----
  var P = C.PROMO_N1, ahoraMs = Date.now();
  var promo = !!(P && P.monto && ahoraMs >= Date.parse(P.inicio) && ahoraMs < Date.parse(P.fin));
  var precioLista = C.PRECIO_N1, precioListaN2 = C.PRECIO_N2;
  if (promo) { C.PRECIO_N1 = P.precio; C.N1_MONTO = P.monto; if (P.precio_n2) C.PRECIO_N2 = P.precio_n2; }   // paypal.js lee N1_MONTO despues de este archivo
  // ---- Lo que se paga: pago.html?nivel=1 (Kit), 2 (sistema completo, también sin nivel) o 3 (Lo hacemos juntos) ----
  var nivelPago = (function () { try { var n = new URLSearchParams(location.search).get("nivel"); return n === "1" || n === "3" ? n : "2"; } catch (e) { return "2"; } })();
  var PAGOS = {
    "1": { monto: C.N1_MONTO, precio: C.PRECIO_N1, producto: C.NOMBRE_N1 + " · Nivel 1" },
    "2": { monto: C.N2_MONTO, precio: C.PRECIO_N2, producto: C.NOMBRE_N2 + " · Nivel 2" },
    "3": { monto: C.N3_MONTO, precio: C.PRECIO_N3, producto: C.NOMBRE_N3 + " · Nivel 3" }
  };
  C.NIVEL_PAGO = nivelPago;
  C.MONTO_PAGO = PAGOS[nivelPago].monto;   // paypal.js lo lee después de este archivo
  C.PRODUCTO_PAGO = PAGOS[nivelPago].producto;
  C.PRECIO_PAGO = PAGOS[nivelPago].precio;
  var valorPago = parseFloat(C.MONTO_PAGO) || 0;
  // Meta Pixel: eventos de conversión (si el píxel cargó)
  // La copia de servidor la hace "API de conversiones con Meta" y Meta ya la deduplica (100% con identificador de evento).
  var meta = function (ev, datos, opciones) { try { if (window.fbq && !window.PAIS_PRUEBA) fbq("track", ev, datos || {}, opciones || {}); } catch (e) {} };
  if (pagina === "sistema") meta("ViewContent", { content_name: "Niveles Profit AI System" });
  if (pagina === "pago") meta("InitiateCheckout", { value: valorPago, currency: "USD", content_name: C.PRODUCTO_PAGO });
  if (pagina === "gracias") { var ped = new URLSearchParams(location.search).get("pedido"); if (ped) meta("Purchase", { value: valorPago, currency: "USD", content_name: C.PRODUCTO_PAGO }, { eventID: ped }); }

  // Lead una sola vez por correo en este navegador (corrección 2026-11-09, pendiente #135):
  // si la persona vuelve a meter el mismo correo, la hoja no crea fila nueva y Meta tampoco debe contar otro Lead.
  // Quien se registró antes de este cambio ya tiene su correo guardado: ese Lead ya se mandó.
  var leadYaEnviado = function (email) { return correo() === email || ("|" + ls.get("leads") + "|").indexOf("|" + email + "|") >= 0; };
  var marcarLead = function (email) { var l = ls.get("leads"); ls.set("leads", l ? l + "|" + email : email); };

  // ChatGPT Ads: "lead_created" solo cuando la hoja confirmó que guardó el correo y solo para registros nuevos.
  // Si la hoja dice nuevo:false (el correo ya existía), no se manda. Si no lo dice, se evita repetir por navegador.
  // oai() devuelve true solo si el píxel existe y la llamada no lanzó error (antes las excepciones se ocultaban y se marcaba igual).
  var oai = function () { try { if (!window.oaiq || window.PAIS_PRUEBA) return false; window.oaiq.apply(window, arguments); return true; } catch (e) { return false; } };
  var oaiYaEnviado = function (email) { return ("|" + ls.get("oai_leads") + "|").indexOf("|" + email + "|") >= 0; };
  var oaiMarcar = function (email) { var l = ls.get("oai_leads"); ls.set("oai_leads", l ? l + "|" + email : email); };
  // Parámetros de atribución que viajan al siguiente paso (UTM, oppref de ChatGPT, fbclid, gclid).
  var ATRIB = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "oppref", "fbclid", "gclid"];
  var conAtribucion = function (destino) {
    try {
      var q = new URLSearchParams(location.search), out = new URLSearchParams();
      ATRIB.forEach(function (k) { if (q.get(k)) out.set(k, q.get(k)); });
      var t = out.toString();
      return t ? destino + (destino.indexOf("?") < 0 ? "?" : "&") + t : destino;
    } catch (e) { return destino; }
  };

  // ---- UTM de la primera visita ----
  try {
    var q = new URLSearchParams(location.search);
    ["utm_source", "utm_medium", "utm_campaign", "utm_content", "fbclid", "oppref"].forEach(function (k) { if (q.get(k)) ls.set(k, q.get(k)); });
  } catch (e) {}

  // ---- Textos y enlaces desde config.js ----
  // pago.html y gracias.html: muestra solo los bloques del nivel que se está pagando
  $$("[data-nivel]").forEach(function (el) { el.hidden = el.dataset.nivel.split(" ").indexOf(nivelPago) < 0; });
  $$("[data-cfg]").forEach(function (el) { var v = C[el.dataset.cfg]; if (v) el.textContent = v; });
  if (promo) {
    var cuentas = [];
    $$('[data-cfg="PRECIO_N1"]' + (P.precio_n2 ? ', [data-cfg="PRECIO_N2"]' : '')).forEach(function (el) {
      var lista = el.dataset.cfg === "PRECIO_N2" ? precioListaN2 : precioLista;
      if (el.dataset.cfg === "PRECIO_N2") { var pk = el.closest(".pack"); if (pk) pk.classList.add("con-promo"); }
      var tag = document.createElement("span"); tag.className = "promo-precio";
      tag.innerHTML = '<b class="promo-pill">\ud83d\udd25 ' + P.nombre + ' \u00b7 -' + P.descuento + '</b> <s>' + lista + '</s>';
      el.parentNode.insertBefore(tag, el);
      var c = document.createElement("span"); c.className = "promo-cuenta";
      c.innerHTML = (P.cierre || "Termina pronto") + ' \u00b7 quedan <b></b>';
      el.parentNode.insertBefore(c, el.nextSibling);
      cuentas.push(c.querySelector("b"));
    });
    // Sticker en las tarjetas con promocion (Nivel 1, Nivel 2) y en la caja de pago
    $$(".pack.hl, .pack.con-promo, .pago-promo").forEach(function (box) {
      var st = document.createElement("div"); st.className = "promo-sticker"; st.setAttribute("aria-hidden", "true");
      st.innerHTML = P.logo ? '<img src="' + encodeURI(P.logo) + '" alt=""><b class="promo-sticker-pct">-' + P.descuento + '</b>' : '<span>Buen<br>Fin</span><b>-' + P.descuento + '</b>';
      box.appendChild(st);
    });
    var finMs = Date.parse(P.fin), dos = function (n) { return (n < 10 ? "0" : "") + n; };
    var tic = function () {
      var r = Math.max(0, Math.floor((finMs - Date.now()) / 1000));
      var t = Math.floor(r / 86400) + "d " + dos(Math.floor(r % 86400 / 3600)) + "h " + dos(Math.floor(r % 3600 / 60)) + "m " + dos(r % 60) + "s";
      cuentas.forEach(function (b) { b.textContent = t; });
      if (r === 0) location.reload();   // al terminar, la página vuelve al precio normal
    };
    tic(); setInterval(tic, 1000);
  }
  $$("[data-href]").forEach(function (el) {
    var k = el.dataset.href;
    var v = k === "CORREO_MAILTO" ? "mailto:" + C.CORREO : C[k];
    if (v) {
      el.href = v;
      if (/^https?:/.test(v)) { el.target = "_blank"; el.rel = "noopener"; }
      else if (/^descargas\//.test(v)) el.setAttribute("download", v.split("/").pop());
    }
    else { el.addEventListener("click", function (e) { e.preventDefault(); }); el.setAttribute("aria-disabled", "true"); el.title = "Disponible muy pronto"; }
  });

  // ---- Registro en la hoja de Google (CORREOS YA VENDEN EN AMAZON) ----
  // Devuelve una promesa que se cumple solo si la hoja confirmó { ok: true }.
  function hoja(accion, email, evento, pedido, anterior) {
    if (!C.HOJA_URL) return Promise.reject(new Error("HOJA_URL vacía"));
    var payload = JSON.stringify({
      token: C.HOJA_TOKEN, accion: accion, email: email, evento: evento || "", pedido: pedido || "", anterior: anterior || "",
      pagina: pagina, utm_source: ls.get("utm_source"), utm_campaign: ls.get("utm_campaign"), utm_content: ls.get("utm_content")
    });
    return fetch(C.HOJA_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: payload, keepalive: true })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (!j || !j.ok) throw new Error((j && j.error) || "sin ok"); return j; });
  }
  // Palomita: se intenta dos veces; no detiene la navegación.
  // "pedido" solo viaja con el evento de pago: con él la hoja confirma el cobro en PayPal y manda el correo de bienvenida.
  function palomita(evento, pedido) {
    var email = correo();
    if (!email) return;
    hoja("evento", email, evento, pedido).catch(function () { setTimeout(function () { hoja("evento", email, evento, pedido).catch(function () {}); }, 1500); });
  }
  window.ProfitAI = { palomita: palomita, correo: correo };

  // ---- Cada visita cuenta: si ya dejó su correo antes, se registra cada vez que regresa (una vez por visita) ----
  var ss = {
    get: function (k) { try { return sessionStorage.getItem("pais_" + k) || ""; } catch (e) { return ""; } },
    set: function (k, v) { try { sessionStorage.setItem("pais_" + k, v); } catch (e) {} }
  };
  if (correo() && !ss.get("visita")) { ss.set("visita", "1"); hoja("visita", correo()).catch(function () {}); }

  // ---- Pago: muestra a qué correo le llega su acceso ----
  var destino = document.getElementById("correo-destino");
  if (destino && correo()) {
    var nota = destino.closest(".kit-nota");
    destino.textContent = nota ? "a " + correo() : "a " + correo() + ", el correo que pusiste al registrarte";
    if (nota) nota.hidden = false;
  }

  // ---- Eventos de cada página ----
  if (pagina === "sistema") {
    var niveles = document.getElementById("niveles");
    if (niveles && "IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { palomita("vio_niveles"); io.disconnect(); } }, { threshold: 0.2 });
      io.observe(niveles);
    }
  }
  $$("[data-evento]").forEach(function (el) { el.addEventListener("click", function () { palomita(el.dataset.evento); }); });
  // Después de descargar, lleva al siguiente paso (deja que la descarga arranque primero).
  $$("[data-siguiente]").forEach(function (el) {
    el.addEventListener("click", function () {
      if (el.getAttribute("aria-disabled") === "true") return;
      setTimeout(function () { location.href = el.dataset.siguiente; }, 1500);
    });
  });
  // Al descargar el kit, baja al video y lo reproduce (la descarga sigue sola).
  $$("[data-ir-video]").forEach(function (el) {
    el.addEventListener("click", function () {
      if (el.getAttribute("aria-disabled") === "true") return;
      setTimeout(function () {
        var destino = document.querySelector(el.dataset.irVideo);
        if (destino) destino.scrollIntoView({ behavior: "smooth", block: "start" });
        var vid = document.querySelector(".video video");
        if (vid) { vid.muted = false; vid.play().catch(function () { vid.muted = true; vid.play().catch(function () {}); }); }
      }, 600);
    });
  });
  $$('[data-href="WHATSAPP_URL"]').forEach(function (el) { el.addEventListener("click", function () { palomita("whatsapp"); }); });

  // ---- Videos ----
  $$("[data-video]").forEach(function (v) {
    var url = C[v.dataset.video];
    if (!url) return;
    if (/\.mp4$/i.test(url)) {   // video propio: arranca solo y con sonido (voz de Gerardo)
      v.innerHTML = '<video src="' + encodeURI(url) + '" poster="' + encodeURI(url.replace(/\.mp4$/i, ".jpg")) + '" autoplay playsinline controls preload="auto" style="width:100%;height:100%;border-radius:inherit;background:#000" aria-label="' + (v.getAttribute("aria-label") || "Video") + '"></video>' +
        '<button type="button" class="sonido" hidden>🔊 Activar sonido</button>';
      v.style.padding = "0";
      var vid = v.querySelector("video"), btnSon = v.querySelector(".sonido");
      var conSonido = function () { vid.muted = false; vid.volume = 1; btnSon.hidden = true; vid.play().catch(function () {}); quitar(); };
      var quitar = function () { ["pointerdown", "keydown", "touchstart"].forEach(function (t) { document.removeEventListener(t, conSonido, true); }); };
      btnSon.addEventListener("click", function (e) { e.stopPropagation(); conSonido(); });
      vid.muted = false;
      vid.play().catch(function () {
        // El navegador no deja arrancar con sonido sin un toque: arranca sin sonido y el primer toque en la página lo activa.
        vid.muted = true; btnSon.hidden = false;
        vid.play().catch(function () {});
        ["pointerdown", "keydown", "touchstart"].forEach(function (t) { document.addEventListener(t, conSonido, true); });
      });
      vid.addEventListener("volumechange", function () { if (!vid.muted) btnSon.hidden = true; });
      return;
    }
    if (/youtube|youtu\.be|vimeo/.test(url) && !/autoplay=/.test(url)) url += (url.indexOf("?") < 0 ? "?" : "&") + "autoplay=1";   // que arranque solo
    v.innerHTML = '<iframe src="' + encodeURI(url) + '" style="width:100%;height:100%;border:0;border-radius:inherit" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen title="' + (v.getAttribute("aria-label") || "Video") + '"></iframe>';
    v.style.padding = "0";
    if (v.dataset.eventoVideo) {
      window.addEventListener("blur", function marca() {
        if (document.activeElement && document.activeElement.tagName === "IFRAME") { palomita(v.dataset.eventoVideo); window.removeEventListener("blur", marca); }
      });
    }
  });

  // ---- Formulario de correo: pasa de inmediato a los niveles ----
  // Al enviar, el correo se guarda en este navegador como "pendiente" y la persona pasa al instante a sistema.html.
  // El registro en la hoja (que también manda el correo con su acceso) se hace en la página siguiente, sin hacerla esperar.
  $$("[data-capture]").forEach(function (f) {
    var enviando = false;   // evita dobles envíos (doble clic o Enter repetido)
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      if (enviando) return;
      var email = f.querySelector("input[type=email]").value.trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return;
      enviando = true;
      var btn = f.querySelector("button");
      btn.disabled = true; btn.textContent = "¡Listo! Entrando…";
      ls.set("correo", email); ls.set("pendiente", email); ss.set("visita", "1");
      location.href = conAtribucion("sistema.html");
    });
  });

  // ---- Panel de acceso (sistema.html, arriba de los niveles) ----
  // Dice a qué correo se mandó el enlace SOLO cuando la hoja confirmó el envío (kit: enviado o reciente).
  // Si falla: lo dice y deja reintentar. «Corregir mi correo» cambia el correo en la misma fila de la hoja
  // (accion "corregir": no cuenta otro registro ni duplica el contacto) y manda un enlace nuevo.
  // Estado guardado en este navegador: acceso_estado = enviando | enviado | fallo; acceso_fila = "1" si la hoja ya tiene la fila.
  var panel = document.getElementById("acceso");
  var esc = function (t) { return String(t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var kitAceptado = function (r) { return !!(r && r.ok && (r.kit === "enviado" || r.kit === "reciente" || r.kit === undefined)); };   // undefined = Apps Script anterior (ok ya implica envío)

  // Sugerencia si el dominio parece mal escrito (nunca se cambia solo).
  var DOMINIOS = ["gmail.com", "hotmail.com", "outlook.com", "yahoo.com", "icloud.com", "yahoo.com.mx", "hotmail.es", "live.com.mx", "outlook.es"];
  var VALIDOS = DOMINIOS.concat(["mail.com", "gmx.com", "email.com", "aol.com", "live.com", "me.com", "msn.com", "yahoo.es", "outlook.com.mx", "hotmail.com.mx", "prodigy.net.mx", "protonmail.com", "proton.me", "googlemail.com"]);
  var distancia = function (a, b) {   // Damerau-Levenshtein (gmial → gmail = 1)
    var d = [], i, j;
    for (i = 0; i <= a.length; i++) { d[i] = [i]; }
    for (j = 0; j <= b.length; j++) d[0][j] = j;
    for (i = 1; i <= a.length; i++) for (j = 1; j <= b.length; j++) {
      var c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[a.length][b.length];
  };
  var sugerencia = function (email) {
    var at = email.lastIndexOf("@"); if (at < 1) return "";
    var usuario = email.slice(0, at), dom = email.slice(at + 1);
    if (VALIDOS.indexOf(dom) >= 0) return "";
    var mejor = "", min = 9;
    DOMINIOS.forEach(function (x) { var n = distancia(dom, x); if (n < min) { min = n; mejor = x; } });
    if (mejor && min <= (mejor.length >= 9 ? 2 : 1)) return usuario + "@" + mejor;
    var tld = dom.replace(/\.(con|cmo|ocm|vom|xom|comm|cpm|coom)$/, ".com").replace(/\.com\.(mz|mc|xm)$/, ".com.mx");
    return tld !== dom ? usuario + "@" + tld : "";
  };

  var ayudaWA = C.WHATSAPP_URL ? C.WHATSAPP_URL + "?text=" + encodeURIComponent("Hola, dejé mi correo para el Diagnóstico gratis de Profit AI System y no me llegó el enlace de acceso. ¿Me ayudan?") : "";   // sin el correo de la persona

  var pintar = function (estado, mostrar) {   // mostrar: correo que se está enviando (al corregir, antes de confirmarlo)
    if (!panel) return;
    var email = mostrar || correo();
    if (!email) { panel.hidden = true; return; }
    if (!mostrar) ls.set("acceso_estado", estado);
    var sug = estado !== "enviando" ? sugerencia(email) : "";
    var msg = {
      enviando: '<p class="acceso-msg">📩 Enviando tu enlace de acceso a <b>' + esc(email) + '</b>…</p>',
      enviado: '<p class="acceso-msg">📩 Enviamos tu enlace de acceso a <b>' + esc(email) + '</b></p>' +
        '<p class="acceso-sub">Ábrelo para crear tu contraseña en Profit AI System y entrar a tu diagnóstico gratis. Si no lo ves en unos minutos, revisa Spam o Promociones.</p>',
      fallo: '<p class="acceso-msg acceso-error">No pudimos enviar tu enlace a <b>' + esc(email) + '</b>.</p>' +
        '<p class="acceso-sub">Vuelve a intentarlo en un momento.</p>'
    }[estado];
    panel.innerHTML = '<div role="status" aria-live="polite">' + msg + '</div>' +
      (sug ? '<p class="acceso-sug">¿Quisiste decir <b>' + esc(sug) + '</b>? <button type="button" class="acceso-link" data-usar>Sí, corregir a este correo</button></p>' : '') +
      '<div class="acceso-acciones">' +
        (estado === "fallo" ? '<button type="button" class="btn btn-glow" data-reintentar>Reintentar</button>' : '') +
        (estado !== "enviando" ? '<button type="button" class="acceso-link" data-corregir>Corregir mi correo</button>' : '') +
        (estado !== "enviando" && ayudaWA ? '<a class="acceso-link" data-wa href="' + esc(ayudaWA) + '" target="_blank" rel="noopener">No me llegó el correo. Ayúdenme por WhatsApp</a>' : '') +
      '</div>' +
      '<form class="acceso-form" hidden novalidate><label for="acceso-nuevo">Tu correo correcto</label>' +
        '<div class="row"><input id="acceso-nuevo" type="email" autocomplete="email" required><button type="submit" class="btn btn-glow">Enviar nuevo enlace</button></div>' +
        '<p class="acceso-sug" data-sug-form hidden></p><p class="acceso-sub acceso-error" data-error-form hidden></p>' +
        '<button type="button" class="acceso-link" data-cancelar>Cancelar</button></form>' +
      '<div class="acceso-demo">' +
        (C.DEMO_DIAGNOSTICO_URL ? '<a class="btn ghost" href="' + esc(C.DEMO_DIAGNOSTICO_URL) + '" target="_blank" rel="noopener">Ver un ejemplo del diagnóstico</a>' +
          '<p class="acceso-sub">Aquí te mostramos un SKU como ejemplo. El diagnóstico puede analizar varios productos y variantes.</p>' : '') +
        (C.CITA_URL ? '<p class="acceso-sub">¿Quieres que revisemos un SKU contigo? <a class="acceso-link" data-cita href="' + esc(C.CITA_URL) + '" target="_blank" rel="noopener">Agenda una llamada</a></p>' : '') +
      '</div>';
    panel.hidden = false;
    var q = function (sel) { return panel.querySelector(sel); };
    var form = q(".acceso-form"), input = q("#acceso-nuevo");
    if (q("[data-reintentar]")) q("[data-reintentar]").addEventListener("click", reintentar);
    if (q("[data-wa]")) q("[data-wa]").addEventListener("click", function () { palomita("whatsapp"); });
    if (q("[data-cita]")) q("[data-cita]").addEventListener("click", function () { palomita("agendo_cita"); });
    if (q("[data-usar]")) q("[data-usar]").addEventListener("click", function () { corregir(sug); });
    if (q("[data-corregir]")) q("[data-corregir]").addEventListener("click", function () {
      form.hidden = false; input.value = email; input.focus(); input.select();
    });
    q("[data-cancelar]").addEventListener("click", function () { form.hidden = true; });
    var avisado = "";   // el dominio raro se avisa una vez; si vuelve a enviar igual, se respeta lo que escribió
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var nuevo = input.value.trim().toLowerCase(), err = q("[data-error-form]"), sf = q("[data-sug-form]");
      err.hidden = true;
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(nuevo)) { err.textContent = "Escribe un correo válido."; err.hidden = false; return; }
      var s2 = sugerencia(nuevo);
      if (s2 && avisado !== nuevo) {
        avisado = nuevo;
        sf.innerHTML = '¿Quisiste decir <b>' + esc(s2) + '</b>? <button type="button" class="acceso-link">Usar este</button> · o vuelve a tocar «Enviar nuevo enlace» si tu correo está bien.';
        sf.querySelector("button").addEventListener("click", function () { input.value = s2; sf.hidden = true; input.focus(); });
        sf.hidden = false; return;
      }
      corregir(nuevo);
    });
  };

  // Lead (Meta y ChatGPT Ads) una sola vez por persona: con la respuesta de la hoja.
  var medirLead = function (email, respuesta) {
    var enLista = ("|" + ls.get("leads") + "|").indexOf("|" + email + "|") >= 0;
    // Lead de Meta solo para correos nuevos en la hoja (corrección 2026-12-08): si la hoja dice nuevo:false no se cuenta otro Lead.
    if (!enLista && respuesta && respuesta.nuevo !== false) meta("Lead", { content_name: "Diagnóstico de Rentabilidad" });
    if (!enLista) marcarLead(email);
    if (respuesta && respuesta.ok && respuesta.nuevo !== false && !oaiYaEnviado(email)) {
      if (oai("measure", "lead_created", { type: "customer_action" })) oaiMarcar(email);   // si el píxel falló no se marca como medido
    }
  };
  var conReintento = function (fn) {
    return fn().catch(function () { return new Promise(function (ok) { setTimeout(ok, 1200); }).then(fn); });
  };

  var enCurso = false;
  // Registro pendiente: se manda a la hoja en la página a la que llegó (un intento y un reintento).
  var registrar = function () {
    var pendiente = ls.get("pendiente");
    if (!pendiente || enCurso) return;
    enCurso = true; pintar("enviando"); quitarAviso();
    conReintento(function () { return hoja("registro", pendiente); }).then(function (r) {
      enCurso = false;
      if (ls.get("pendiente") === pendiente) ls.set("pendiente", "");
      ls.set("acceso_fila", "1");
      medirLead(pendiente, r);
      pintar(kitAceptado(r) ? "enviado" : "fallo");
    }).catch(function () { enCurso = false; pintar("fallo"); avisoSinPanel(pendiente); });   // el correo sigue pendiente
  };
  // «Reintentar»: si la hoja ya tiene la fila, solo reenvía (no suma visita); si no, vuelve a registrar.
  var porCorregir = "";   // corrección que no llegó a la hoja: «Reintentar» la vuelve a mandar
  var reintentar = function () {
    if (porCorregir) return corregir(porCorregir);
    if (ls.get("pendiente")) return registrar();
    var email = correo();
    if (!email || enCurso) return;
    enCurso = true; pintar("enviando");
    conReintento(function () { return hoja("reenviar", email); }).then(function (r) {
      enCurso = false; pintar(kitAceptado(r) ? "enviado" : "fallo");
    }).catch(function () { enCurso = false; pintar("fallo"); });
  };
  // «Corregir mi correo»: misma fila en la hoja, enlace nuevo al correo correcto, sin otro Lead.
  var corregir = function (nuevo) {
    var anterior = correo();
    if (!nuevo || enCurso) return;
    if (nuevo === anterior) return reintentar();
    var yaContado = ("|" + ls.get("leads") + "|").indexOf("|" + anterior + "|") >= 0 && !ls.get("pendiente");
    enCurso = true; pintar("enviando", nuevo);
    conReintento(function () { return hoja("corregir", nuevo, "", "", anterior); }).then(function (r) {
      enCurso = false; porCorregir = "";
      ls.set("correo", nuevo); ls.set("pendiente", ""); ls.set("acceso_fila", "1");   // el correo cambia solo cuando la hoja lo confirmó
      if (yaContado) marcarLead(nuevo);              // la persona ya contó como Lead con el correo mal escrito
      else medirLead(nuevo, r);                      // su primer registro nunca llegó a la hoja: este es su registro
      if (yaContado && !oaiYaEnviado(nuevo) && oaiYaEnviado(anterior)) oaiMarcar(nuevo);
      pintar(kitAceptado(r) ? "enviado" : "fallo");
    }).catch(function () {
      enCurso = false; porCorregir = nuevo;          // no se guardó: sigue el correo anterior y deja reintentar
      pintar("fallo", nuevo);
      var f = panel.querySelector(".acceso-form"), err = panel.querySelector("[data-error-form]");
      f.hidden = false; panel.querySelector("#acceso-nuevo").value = nuevo;
      err.textContent = "No pudimos guardar tu correo nuevo. Revisa tu conexión y vuelve a intentarlo."; err.hidden = false;
    });
  };

  // Páginas sin panel: aviso abajo con botón para reintentar (como antes).
  var avisoReg = null;
  var quitarAviso = function () { if (avisoReg && avisoReg.parentNode) avisoReg.parentNode.removeChild(avisoReg); avisoReg = null; };
  var avisoSinPanel = function (email) {
    if (panel) return;
    avisoReg = document.createElement("div");
    avisoReg.className = "aviso-registro"; avisoReg.setAttribute("role", "alert");
    avisoReg.innerHTML = '<span>No pudimos registrar <b></b>. Revisa tu conexión.</span><button type="button" class="btn btn-glow">Reintentar</button>';
    avisoReg.querySelector("b").textContent = email;
    avisoReg.querySelector("button").addEventListener("click", registrar);
    document.body.appendChild(avisoReg);
  };

  if (ls.get("pendiente")) registrar();
  else if (panel && correo()) {
    var est = ls.get("acceso_estado");
    pintar(!est || est === "enviado" ? "enviado" : "fallo");   // sin estado = se registró antes de este cambio; "enviando" que quedó a medias = reintentar
  }
})();
