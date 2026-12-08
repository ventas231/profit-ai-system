// Confirma el correo antes de abrir PayPal y la entrega antes de mostrar gracias.
(function () {
  var C = window.CONFIG || {};
  var box = document.getElementById("paypal-n1");
  var aviso = document.getElementById("pago-aviso");
  var form = document.getElementById("correo-pago-form");
  var input = document.getElementById("correo-pago");
  var reintentar = document.getElementById("reintentar-acceso");
  if (!box || !form || !input || !reintentar) return;
  var msg = function (t) { aviso.textContent = t; aviso.hidden = false; };
  var pedido = "", verificando = false, medido = false, cargado = false;
  input.value = (window.ProfitAI && window.ProfitAI.correo()) || "";

  function verificar() {
    if (!pedido || verificando) return Promise.resolve();
    verificando = true;
    reintentar.hidden = true;
    msg("Estamos verificando tu pago y preparando tu acceso. No vuelvas a pagar.");
    return window.ProfitAI.confirmarPago(pedido).then(function (respuesta) {
      if (!respuesta || respuesta.pago_confirmado !== true) throw new Error("sin_confirmacion");
      if (!medido) {
        try {
          if (window.fbq) {
            window.fbq("track", "Purchase", { value: parseFloat(C.MONTO_PAGO), currency: C.MONEDA, content_name: C.PRODUCTO_PAGO }, { eventID: pedido });
            medido = true;
          }
        } catch (e) {}
      }
      if (respuesta.acceso !== "enviado" && respuesta.acceso !== "ya_enviado") {
        throw new Error("acceso_pendiente");
      }
      location.href = "gracias.html?nivel=" + encodeURIComponent(C.NIVEL_PAGO || "2") + "&pedido=" + encodeURIComponent(pedido);
    }).catch(function () {
      msg("Tu pedido " + pedido + " necesita verificación. No vuelvas a pagar. Pulsa «Verificar mi pago y acceso» o escríbenos por WhatsApp con este número.");
      reintentar.hidden = false;
    }).finally(function () { verificando = false; });
  }
  reintentar.addEventListener("click", verificar);

  function cargar() {
    var s = document.createElement("script");
    s.src = "https://www.paypal.com/sdk/js?client-id=" + encodeURIComponent(C.PAYPAL_CLIENT_ID) + "&currency=" + encodeURIComponent(C.MONEDA) + "&intent=capture&components=buttons";
    s.onerror = function () {
      cargado = false;
      form.hidden = false;
      msg("No se pudo cargar PayPal. Confirma de nuevo tu correo para reintentar o escríbenos por WhatsApp.");
    };
    s.onload = function () {
      window.paypal.Buttons({
        style: { layout: "vertical", color: "gold", shape: "rect", label: "pay" },
        createOrder: function (d, actions) {
          return actions.order.create({ purchase_units: [{ description: C.PRODUCTO_PAGO || "Profit AI System", custom_id: window.ProfitAI.correo(), amount: { currency_code: C.MONEDA, value: C.MONTO_PAGO } }] });
        },
        onApprove: function (d, actions) {
          pedido = d.orderID || "";
          box.hidden = true; // No ofrecer un segundo cobro si la respuesta se pierde.
          return actions.order.capture().then(function (o) {
            if (o && o.id) pedido = o.id;
            // El backend valida estado, monto, moneda y destinatario directamente en PayPal.
            return verificar();
          }).catch(function () { return verificar(); });
        },
        onError: function () {
          msg("No pudimos confirmar el estado del pago. Revisa PayPal antes de volver a pagar o escríbenos por WhatsApp.");
        }
      }).render("#paypal-n1");
    };
    document.head.appendChild(s);
  }
  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (cargado) return;
    if (!form.reportValidity()) return;
    if (!C.MONTO_PAGO || !C.PAYPAL_CLIENT_ID || !window.ProfitAI) { msg("No pudimos preparar el pago. Escríbenos por WhatsApp."); return; }
    if (C.MODO_PRUEBA && C.PAYPAL_MODO === "live") { msg("Pago en vivo bloqueado mientras el sitio esté en modo prueba."); return; }
    if (C.PAYPAL_HOSTED_BUTTON_ID) { msg("Este método necesita verificación de entrega. Escríbenos por WhatsApp."); return; }
    try { window.ProfitAI.correoParaPago(input.value); }
    catch (e) { msg("Revisa el correo donde quieres recibir tu acceso."); return; }
    form.hidden = true;
    aviso.hidden = true;
    cargado = true;
    cargar();
  });
})();
