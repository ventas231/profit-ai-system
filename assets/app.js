(function () {
  var C = window.CONFIG || {};
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var ls = {
    get: function (k) { try { return localStorage.getItem("pais_" + k) || ""; } catch (e) { return ""; } },
    set: function (k, v) { try { localStorage.setItem("pais_" + k, v); } catch (e) {} }
  };
  var correoPago = "";
  var correo = function () { return correoPago || ls.get("correo"); };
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
  var meta = function (ev, datos, opciones) { try { if (window.fbq) fbq("track", ev, datos || {}, opciones || {}); } catch (e) {} };
  if (pagina === "sistema") meta("ViewContent", { content_name: "Niveles Profit AI System" });
  if (pagina === "pago") meta("InitiateCheckout", { value: valorPago, currency: "USD", content_name: C.PRODUCTO_PAGO });

  // Lead una sola vez por correo en este navegador (corrección 2026-11-09, pendiente #135):
  // si la persona vuelve a meter el mismo correo, la hoja no crea fila nueva y Meta tampoco debe contar otro Lead.
  // Quien se registró antes de este cambio ya tiene su correo guardado: ese Lead ya se mandó.
  var leadYaEnviado = function (email) { return correo() === email || ("|" + ls.get("leads") + "|").indexOf("|" + email + "|") >= 0; };
  var marcarLead = function (email) { var l = ls.get("leads"); ls.set("leads", l ? l + "|" + email : email); };

  // ChatGPT Ads: "lead_created" solo cuando la hoja confirmó que guardó el correo y solo para registros nuevos.
  // Si la hoja dice nuevo:false (el correo ya existía), no se manda. Si no lo dice, se evita repetir por navegador.
  // oai() devuelve true solo si el píxel existe y la llamada no lanzó error (antes las excepciones se ocultaban y se marcaba igual).
  var oai = function () { try { if (!window.oaiq) return false; window.oaiq.apply(window, arguments); return true; } catch (e) { return false; } };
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
  window.ProfitAI = {
    palomita: palomita, correo: correo,
    correoParaPago: function (email) {
      email = String(email || "").trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("correo");
      correoPago = email; // También funciona si el navegador bloquea localStorage.
      ls.set("correo", email);
      var destinoPago = document.getElementById("correo-destino");
      if (destinoPago) destinoPago.textContent = "a " + email;
    },
    confirmarPago: function (pedido) {
      if (!correo() || !pedido) return Promise.reject(new Error("Falta correo o pedido"));
      return new Promise(function (resolve, reject) {
        var limite = setTimeout(function () { reject(new Error("confirmacion_pendiente")); }, 25000);
        hoja("evento", correo(), "pago", pedido).then(function (respuesta) {
          clearTimeout(limite); resolve(respuesta);
        }, function (error) { clearTimeout(limite); reject(error); });
      });
    }
  };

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
    if (nota) {
      nota.hidden = false;
      nota.textContent = ls.get("pendiente")
        ? "Estamos preparando el correo de acceso a tu diagnóstico…"
        : "Si ya solicitaste tu diagnóstico, busca el correo de acceso y revisa Spam o Promociones.";
    }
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

  // ---- Registro pendiente: se manda a la hoja en la página a la que llegó (un intento y un reintento) ----
  // Con la respuesta de la hoja se miden Meta (Lead) y ChatGPT Ads (lead_created: solo si la hoja confirmó y el correo es nuevo).
  var pendiente = ls.get("pendiente");
  if (pendiente) {
    var avisoReg = null;
    var registrar = function () {
      if (avisoReg && avisoReg.parentNode) avisoReg.parentNode.removeChild(avisoReg);
      avisoReg = null;
      hoja("registro", pendiente).catch(function () {
        return new Promise(function (ok) { setTimeout(ok, 1200); }).then(function () { return hoja("registro", pendiente); });
      }).then(function (respuesta) {
        var enLista = ("|" + ls.get("leads") + "|").indexOf("|" + pendiente + "|") >= 0;
        if (!enLista) { meta("Lead", { content_name: "Diagnóstico de Rentabilidad" }); marcarLead(pendiente); }
        if (respuesta && respuesta.ok && respuesta.nuevo !== false && !oaiYaEnviado(pendiente)) {
          if (oai("measure", "lead_created", { type: "customer_action" })) oaiMarcar(pendiente);   // si el píxel falló no se marca como medido
        }
        if (!respuesta || (respuesta.kit !== "enviado" && respuesta.kit !== "reciente")) throw new Error("kit_no_confirmado");
        var avisoKit = document.querySelector(".kit-nota");
        if (avisoKit) {
          avisoKit.hidden = false;
          avisoKit.textContent = "Correo de acceso enviado a " + pendiente + ". Ábrelo para registrarte gratis en la plataforma. Si no aparece, revisa Spam o Promociones.";
        }
        if (ls.get("pendiente") === pendiente) ls.set("pendiente", "");
      }).catch(function () {   // No confirmar entrega sin respuesta del servidor; conservar pendiente para reintentar.
        var avisoKit = document.querySelector(".kit-nota");
        if (avisoKit) { avisoKit.hidden = false; avisoKit.textContent = "No pudimos confirmar el envío de tu acceso gratis. Reintenta o escríbenos por WhatsApp."; }
        avisoReg = document.createElement("div");
        avisoReg.className = "aviso-registro"; avisoReg.setAttribute("role", "alert");
        avisoReg.innerHTML = '<span>No pudimos confirmar el envío a <b></b>. Reintenta o escríbenos por WhatsApp.</span><button type="button" class="btn btn-glow">Reintentar</button>';
        avisoReg.querySelector("b").textContent = pendiente;
        avisoReg.querySelector("button").addEventListener("click", registrar);
        document.body.appendChild(avisoReg);
      });
    };
    registrar();
  }
})();
