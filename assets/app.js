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
  function hoja(accion, email, evento, pedido) {
    if (!C.HOJA_URL) return Promise.reject(new Error("HOJA_URL vacía"));
    var payload = JSON.stringify({
      token: C.HOJA_TOKEN, accion: accion, email: email, evento: evento || "", pedido: pedido || "",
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

  // ---- Entrar a la plataforma: formulario normal (POST) a la entrada directa, en la misma pestaña ----
  // La plataforma revisa que venga de este sitio; la trampa "sitio" va vacía (anti-bots).
  function entrarPlataforma(email) {
    if (!C.KIT_GRATIS_URL) { location.href = conAtribucion("sistema.html"); return; }
    var f = document.createElement("form");
    f.method = "POST"; f.action = C.KIT_GRATIS_URL; f.style.display = "none";
    [["correo", email], ["sitio", ""]].forEach(function (c) { var i = document.createElement("input"); i.type = "hidden"; i.name = c[0]; i.value = c[1]; f.appendChild(i); });
    document.body.appendChild(f);
    f.submit();
  }

  // Lead (Meta y ChatGPT Ads) una sola vez por correo, con la respuesta de la hoja.
  // Meta: solo correos nuevos en la hoja (corrección 2026-12-08). ChatGPT Ads: solo si la hoja confirmó y el correo es nuevo.
  var medirLead = function (email, respuesta) {
    var enLista = ("|" + ls.get("leads") + "|").indexOf("|" + email + "|") >= 0;
    if (!enLista && respuesta && respuesta.nuevo !== false) meta("Lead", { content_name: "Diagnóstico de Rentabilidad" });
    if (!enLista) marcarLead(email);
    if (respuesta && respuesta.ok && respuesta.nuevo !== false && !oaiYaEnviado(email)) {
      if (oai("measure", "lead_created", { type: "customer_action" })) oaiMarcar(email);   // si el píxel falló no se marca como medido
    }
  };
  var registrarHoja = function (email) {   // un intento y un reintento
    return hoja("registro", email).catch(function () {
      return new Promise(function (ok) { setTimeout(ok, 1200); }).then(function () { return hoja("registro", email); });
    });
  };

  // ---- Formulario de correo: guarda el correo en la hoja (que manda el correo con su enlace) y entra a la plataforma ----
  // No pasa por los niveles: los niveles los ve dentro de la plataforma. Si la hoja tarda o falla, entra igual
  // (máximo 4 s) y el registro queda "pendiente" para reintentarse en su siguiente visita.
  $$("[data-capture]").forEach(function (f) {
    var enviando = false;   // evita dobles envíos (doble clic o Enter repetido)
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      if (enviando) return;
      var email = f.querySelector("input[type=email]").value.trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return;
      enviando = true;
      var btn = f.querySelector("button");
      btn.disabled = true; btn.textContent = "Entrando a tu plataforma…";
      ls.set("correo", email); ls.set("pendiente", email); ss.set("visita", "1");
      var listo = false;
      var ir = function () { if (listo) return; listo = true; entrarPlataforma(email); };
      registrarHoja(email).then(function (r) {
        if (ls.get("pendiente") === email) ls.set("pendiente", "");
        medirLead(email, r);
        setTimeout(ir, 400);   // deja salir los píxeles antes de cambiar de página
      }).catch(ir);
      setTimeout(ir, 4000);
    });
  });

  // ---- Tu enlace de siempre (entrar.html, botón del correo): entra a la plataforma con su correo ----
  var formAcceso = document.querySelector("[data-acceso]");
  if (formAcceso) {
    var correoUrl = "";
    try { correoUrl = (new URLSearchParams(location.search).get("correo") || "").trim().toLowerCase(); } catch (e) {}
    var valido = function (x) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x); };
    var directo = valido(correoUrl) ? correoUrl : (valido(correo()) ? correo() : "");
    if (directo) { if (correoUrl) ls.set("correo", correoUrl); entrarPlataforma(directo); }
    else {
      var tit = document.querySelector("[data-acceso-titulo]"); if (tit) tit.textContent = "Entra a tu plataforma";
      formAcceso.hidden = false;
      formAcceso.addEventListener("submit", function (e) {
        e.preventDefault();
        var em = formAcceso.querySelector("input").value.trim().toLowerCase();
        if (!valido(em)) return;
        formAcceso.querySelector("button").disabled = true;
        ls.set("correo", em); entrarPlataforma(em);
      });
    }
  }

  // ---- Registro pendiente (la hoja falló al dejar el correo): se reintenta en su siguiente visita ----
  var pendiente = ls.get("pendiente");
  if (pendiente && pagina !== "entrar") {
    registrarHoja(pendiente).then(function (r) {
      if (ls.get("pendiente") === pendiente) ls.set("pendiente", "");
      medirLead(pendiente, r);
    }).catch(function () {});
  }
})();
