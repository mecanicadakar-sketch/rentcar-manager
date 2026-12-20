export const PLACEHOLDERS = [
  'agencia_nombre', 'agencia_ruc', 'agencia_direccion', 'agencia_telefono', 'representante', 'ciudad', 'fecha_hoy',
  'cliente_nombre', 'cliente_cedula', 'cliente_licencia', 'cliente_licencia_vence', 'cliente_telefono', 'cliente_domicilio',
  'vehiculo', 'matricula', 'chasis', 'color', 'fecha_entrega', 'fecha_devolucion', 'dias', 'precio_total', 'garantia', 'numero', 'km_incluidos', 'precio_km_extra'
];

/** Plantilla por defecto. Editable en Configuración. Conviene que la revise un abogado antes de usarla. */
export const DEFAULT_CONTRATO = `# CONTRATO DE ALQUILER DE VEHÍCULO Nº {{numero}}

En la ciudad de {{ciudad}}, a {{fecha_hoy}}, entre {{agencia_nombre}} (RUC {{agencia_ruc}}), con domicilio en {{agencia_direccion}}, en adelante "EL ARRENDADOR", y {{cliente_nombre}}, con cédula de identidad Nº {{cliente_cedula}} y licencia de conducir Nº {{cliente_licencia}}, con domicilio en {{cliente_domicilio}}, en adelante "EL ARRENDATARIO", se celebra el presente contrato de alquiler de vehículo, sujeto a las siguientes cláusulas:

PRIMERA – OBJETO: EL ARRENDADOR entrega en alquiler a EL ARRENDATARIO el vehículo {{vehiculo}}, matrícula {{matricula}}, color {{color}}, chasis {{chasis}}, en buen estado de funcionamiento, conforme a la inspección de entrega firmada por ambas partes.

SEGUNDA – PLAZO: El alquiler comienza el {{fecha_entrega}} y finaliza el {{fecha_devolucion}} ({{dias}} día/s). La devolución fuera del plazo generará el cobro de días adicionales a la tarifa vigente.

TERCERA – PRECIO Y FORMA DE PAGO: El precio total del alquiler es de {{precio_total}}. Los pagos se registrarán en el sistema de la agencia y el saldo deberá cancelarse conforme a lo pactado.

CUARTA – DEPÓSITO DE GARANTÍA: EL ARRENDATARIO deja en garantía la suma de {{garantia}}, que será devuelta al finalizar el alquiler, una vez verificado el estado del vehículo, descontando daños, multas, combustible faltante o cualquier otro gasto imputable a EL ARRENDATARIO.

QUINTA – USO DEL VEHÍCULO: El vehículo será conducido únicamente por EL ARRENDATARIO o por conductores autorizados por escrito, con licencia vigente. Queda prohibido subalquilarlo, usarlo en competencias, para transporte de carga o pasajeros con fines comerciales, o conducirlo bajo efectos del alcohol o de sustancias.

SEXTA – COMBUSTIBLE Y KILOMETRAJE: El vehículo se entrega con el nivel de combustible indicado en la inspección y deberá devolverse con el mismo nivel. El kilometraje de salida y de entrada se registrará en la inspección digital.

SÉPTIMA – RESPONSABILIDAD: EL ARRENDATARIO responde por multas, infracciones de tránsito, peajes, daños y pérdidas ocurridas durante el alquiler, en la medida no cubierta por el seguro. En caso de accidente, robo o avería deberá avisar de inmediato a EL ARRENDADOR y realizar la denuncia correspondiente.

OCTAVA – MANTENIMIENTO: EL ARRENDATARIO deberá controlar niveles de aceite, agua y presión de neumáticos y notificar cualquier falla. No podrá realizar reparaciones sin autorización escrita de EL ARRENDADOR.

NOVENA – JURISDICCIÓN: Para cualquier controversia las partes se someten a la jurisdicción de los tribunales de {{ciudad}}, renunciando a cualquier otro fuero.

En prueba de conformidad, se firman dos ejemplares de un mismo tenor.`;
