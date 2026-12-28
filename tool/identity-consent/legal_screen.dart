import 'package:flutter/material.dart';

enum LegalSection { terms, privacy }

class LegalScreen extends StatelessWidget {
  const LegalScreen({super.key, this.initialSection = LegalSection.terms});
  final LegalSection initialSection;
  static const version = '15 de octubre de 2026';
  /// Debe coincidir con LEGAL_VERSION en la API.
  static const versionId = '2026-10-15';

  @override
  Widget build(BuildContext context) => DefaultTabController(
    length: 2,
    initialIndex: initialSection == LegalSection.terms ? 0 : 1,
    child: Scaffold(
      appBar: AppBar(
        title: const Text('Información legal'),
        bottom: const TabBar(tabs:[Tab(text:'Términos'),Tab(text:'Privacidad')]),
      ),
      body: const TabBarView(children:[_Terms(),_Privacy()]),
    ),
  );
}

class _LegalBody extends StatelessWidget {
  const _LegalBody({required this.children});
  final List<Widget> children;
  @override
  Widget build(BuildContext context)=>ListView(padding:const EdgeInsets.all(22),children:[
    const Text('Versión vigente: ${LegalScreen.version}',style:TextStyle(fontWeight:FontWeight.bold)),
    const SizedBox(height:14),...children,
    const SizedBox(height:22),
    const Text('Contacto para consultas, corrección de datos o solicitudes de cuenta: soporte oficial RespondeYa disponible en Vamos!!.',style:TextStyle(fontWeight:FontWeight.w600)),
  ]);
}

class _Terms extends StatelessWidget {
  const _Terms();
  @override
  Widget build(BuildContext context)=>const _LegalBody(children:[
    _Title('Términos y Condiciones de Uso'),
    _Section('1. Naturaleza del servicio','Vamos!! es una plataforma tecnológica que facilita el contacto entre personas particulares que coinciden en rutas y desean compartir asientos y gastos razonables de combustible y peajes. Vamos!! no presta servicios de taxi, radiomóvil o transporte público, no fija una tarifa comercial ni mantiene relación laboral con conductores o pasajeros.'),
    _Section('2. Requisitos de las personas usuarias','Para registrarse se debe declarar tener 18 años o más, proporcionar información real y mantener segura la cuenta. La identidad puede ser revisada mediante carnet, selfie y foto de perfil. Las comunidades cerradas pueden exigir información adicional vinculada a la institución o grupo.'),
    _Section('3. Obligaciones del conductor y SOAT','Para ofrecer viajes se requiere identidad y foto de perfil aprobadas, licencia de conducir vigente, vehículo registrado y verificado, fotografías del vehículo y SOAT vigente. El conductor debe respetar las normas de tránsito, la capacidad del vehículo y no conducir bajo influencia de alcohol, drogas o medicamentos que comprometan la conducción.'),
    _Section('4. Obligaciones del pasajero','El pasajero debe tener identidad y foto aprobadas, proporcionar datos reales, acordar un Punto Vamos! y punto de bajada, mantener un trato respetuoso, presentarse puntualmente y pagar únicamente el aporte informado para compartir gastos. No puede exigir desvíos o condiciones no aceptadas por el conductor.'),
    _Section('5. Reservas, cancelaciones y ausencias','Una solicitud solo queda confirmada cuando el conductor la acepta. Conductores y pasajeros deben informar las cancelaciones y su motivo. Las ausencias, cancelaciones reiteradas, fraude, acoso o uso peligroso pueden generar advertencia, suspensión temporal o bloqueo definitivo, con revisión por Operaciones.'),
    _Section('6. Seguridad','El código de encuentro ayuda a confirmar que pasajero y conductor corresponden a la reserva. Las funciones de ubicación, alerta y SOS son herramientas de apoyo y no sustituyen a la Policía, emergencias médicas, SOAT u otros servicios oficiales.'),
    _Section('7. Aportes y pagos','Los aportes corresponden al reparto de gastos del recorrido. El pago puede realizarse en efectivo o por QR cuando las partes lo acuerden. Vamos!! no almacena credenciales bancarias ni garantiza transacciones realizadas fuera de la aplicación.'),
    _Section('8. Suspensión, bloqueo y eliminación','Operaciones puede suspender o bloquear una cuenta por información falsa, riesgo para otras personas, fraude, acoso, incumplimiento reiterado o requerimiento legal. La persona puede solicitar revisión o eliminación mediante RespondeYa. La eliminación estará sujeta a conservar, bloquear o anonimizar los registros que deban mantenerse para seguridad, auditoría, atención de reclamos o bitácora regulatoria.'),
    _Section('9. Disponibilidad y responsabilidad','La plataforma se ofrece según disponibilidad y puede verse afectada por conectividad, GPS, mapas o proveedores externos. Cada participante conserva la responsabilidad sobre su conducta, vehículo, decisiones y cumplimiento de la normativa.'),
    _Section('10. Ley aplicable','Estos términos se interpretan conforme a las leyes del Estado Plurinacional de Bolivia. Las consultas o reclamos deben presentarse primero mediante el canal oficial de soporte.'),
  ]);
}

class _Privacy extends StatelessWidget {
  const _Privacy();
  @override
  Widget build(BuildContext context)=>const _LegalBody(children:[
    _Title('Política de Privacidad'),
    _Section('1. Datos tratados','Vamos!! puede tratar nombre, apellido, correo, teléfono, carnet, selfie, foto de perfil, licencia, datos y fotografías del vehículo, SOAT, comunidades, rutas, Punto Vamos!, punto de bajada, ubicación durante el viaje, reservas, mensajes, calificaciones, incidentes, dispositivo de notificaciones y QR de cobro cuando sea proporcionado.'),
    _Section('2. Finalidades','Los datos se utilizan para crear y proteger la cuenta, verificar identidad y vehículo, buscar y coordinar viajes, mostrar información necesaria a los participantes, enviar alertas, prevenir fraude, resolver incidentes, mantener la bitácora de recorridos y cumplir obligaciones legales o regulatorias.'),
    _Section('3. Ubicación','La ubicación se utiliza para seleccionar puntos, calcular rutas y, cuando el usuario activa el seguimiento, compartir el avance del viaje y generar alertas de aproximación. El seguimiento no debe permanecer activo fuera del viaje. Los permisos pueden desactivarse desde el dispositivo, aunque algunas funciones dejarán de operar.'),
    _Section('4. Documentos y fotografías','Los documentos de verificación se almacenan cifrados y están disponibles para la cuenta titular y personal autorizado de Operaciones. No se muestran a otros usuarios. Solo la foto de perfil aprobada y la foto visible del vehículo se muestran en los viajes.'),
    _Section('5. Personas destinatarias y proveedores','Los datos necesarios pueden ser visibles para conductor, pasajero o administradores según el flujo. Vamos!! utiliza proveedores de infraestructura, base de datos, notificaciones, correo, mapas, rutas y soporte —como Render, Neon, Firebase, Resend, OpenRouteService y WhatsApp cuando el usuario decide abrir RespondeYa— bajo las condiciones aplicables de cada servicio. Los datos no se venden.'),
    _Section('6. Conservación','Los datos de cuenta se conservan mientras esté activa. Los documentos se mantienen mientras sean necesarios para la verificación o hasta su eliminación autorizada. Viajes, aceptaciones, incidentes y auditorías pueden conservarse por el plazo necesario para seguridad, reclamos y obligaciones regulatorias. Los datos que ya no deban mantenerse serán eliminados o anonimizados.'),
    _Section('7. Seguridad','Se aplican controles de acceso, cifrado de documentos, sesiones autenticadas y auditoría administrativa. Ningún sistema es infalible; ante un incidente relevante se adoptarán medidas de contención y comunicación conforme corresponda.'),
    _Section('8. Derechos y solicitudes','La persona puede solicitar acceso, corrección, actualización, oposición o eliminación de sus datos mediante el soporte oficial. Algunas solicitudes pueden requerir confirmar identidad y ciertos registros pueden mantenerse bloqueados o anonimizados por seguridad, atención de reclamos u obligación legal.'),
    _Section('9. Menores de edad','Vamos!! está destinado exclusivamente a personas de 18 años o más. Una cuenta identificada como perteneciente a una persona menor será bloqueada y revisada.'),
    _Section('10. Cambios','Cuando exista un cambio material se publicará una nueva versión y podrá solicitarse una aceptación renovada antes de continuar usando funciones que requieran el nuevo consentimiento.'),
  ]);
}

class _Title extends StatelessWidget {
  const _Title(this.text); final String text;
  @override Widget build(BuildContext context)=>Padding(padding:const EdgeInsets.only(bottom:8),child:Text(text,style:Theme.of(context).textTheme.headlineSmall));
}
class _Section extends StatelessWidget {
  const _Section(this.title,this.body); final String title,body;
  @override Widget build(BuildContext context)=>Padding(padding:const EdgeInsets.only(bottom:18),child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[Text(title,style:Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight:FontWeight.bold)),const SizedBox(height:5),Text(body)]));
}
