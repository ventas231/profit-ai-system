# Confirmar entrega del diagnóstico y pagos — borrador

Base: main 5e5c5106e9f3c34a79f30b69077fa6483823b1f0. No publicada.

Al entrar directamente desde email, el comprador podía pagar sin correo local y el navegador no avisaba al sistema de entrega. La hoja marcaba PAGO antes de verificar el cobro. El navegador ignoraba errores de entrega y enviaba Purchase incluso con un estado pendiente; gracias.html también lo enviaba solo por recibir pedido en la URL.

Ahora se confirma el correo antes de abrir PayPal. El servidor valida orden y captura COMPLETED, importe/moneda del producto y correo vinculado al pedido antes de escribir PAGO. La entrega es idempotente por pedido. El navegador espera confirmación del servidor: mide el pago real aun si falla la entrega, pero solo lleva a gracias cuando acceso es enviado/ya_enviado. Ante fallo, permite verificar el mismo pedido sin iniciar otro cobro. Un timeout de 25 segundos muestra la recuperación sin afirmar que no hubo cargo.

El registro gratuito también separa el correo guardado del acceso enviado. El backend devuelve el estado de enviarKit; el cliente conserva el evento Lead para el registro confirmado y solo anuncia envío cuando el resultado es enviado/reciente. Un fallo conserva el reintento y evita decir que el correo va en camino. Esto no prueba recepción en bandeja de entrada. La revisión de la hoja el 7-dic encontró marca de envío en los18 registros nuevos del1–7dic: el fallo corregido es un caso posible del código, no una caída general de envío demostrada.

## Verificación realizada

`node tests/checkout.cjs`: 15 comprobaciones aisladas sin red, pagos ni emails. Cubren los 3 niveles, estados de orden y captura, monto, moneda, correo, escritura de hoja ante rechazo, recuperación de respuesta perdida, entrega fallida y eliminación de Purchase basado en URL.
`node tests/diagnostico.cjs`: 7 escenarios adicionales de registro/entrega con el backend y app.js reales en un entorno aislado. Incluyen enlace ausente, backend anterior, registro guardado con entrega fallida y éxito. Sintaxis JS comprobada. Vista local a 390 × 844 inspeccionada y formulario vacío rechazado por navegador. No equivale a una prueba con PayPal sandbox ni a comprobar la versión desplegada de Apps Script.

## Antes de activar

1. Confirmar qué versión de Registro.gs está desplegada en el endpoint de config.js; el repositorio no prueba el despliegue de Apps Script.
2. Probar con cuenta y credenciales PayPal sandbox en copia aislada: 3 niveles, correo directo/navegador sin almacenamiento, respuesta perdida, entrega fallida y reintento. Usar solo correos de prueba autorizados. No cargar datos de clientes.
3. Publicar primero el backend validado, manteniendo la URL de despliegue, luego el frontend. El cliente requiere pago_confirmado:true para compra y kit enviado/reciente para afirmar entrega gratis; un backend antiguo dejará al comprador en verificación y no debe combinarse con este frontend.
4. Verificar un recorrido controlado y las métricas después de publicar, con autorización explícita de Gerardo. No se ha solicitado aún porque faltan comprobaciones de integración.

## Límites

No se ha verificado si existe un webhook PayPal independiente. El flujo sigue dependiendo del retorno del comprador: cerrar el navegador antes de la notificación necesita cobertura de servidor/webhook. No se declara entrega garantizada ni cinco ventas logradas.
No cambia precios, ofertas, presupuestos, lista de emails ni campañas.

Referencia de estados PayPal: https://developer.paypal.com/sdk/orders/v2/definitions/capture/
