# Identidad, Solo mujeres y consentimientos

- API y panel: `python3 tool/identity-consent/apply.py proyecto`, después de `security-pilot`.
- App: `python3 tool/identity-consent/apply.py proyecto --app`, después de `women-mode`, `security-sofia` y el crédito INGENIX.

Se integra en los builds API, Web y Android, y en la verificación de GitHub. `women-mode/verify.cjs` comprueba el comportamiento anterior: ejecútalo antes de aplicar esta capa.

## Comportamiento

- **Pasajeros verificados.** Para solicitar un viaje se necesita carnet (frente y reverso), selfie y foto de perfil aprobados. Se comprueba al solicitar y otra vez cuando el conductor acepta. El conductor ve si cada pasajero está verificado.
- **Solo mujeres.** Declarar Mujer ya no basta. Operaciones compara el dato con el carnet y la selfie aprobados y lo confirma en Usuarios. Queda registrado en Auditoría. Si se reemplaza el carnet o la selfie, hay que confirmarlo de nuevo.
- **Puntos aproximados.** Las búsquedas, comunidades y solicitudes pendientes muestran la ruta sin sus extremos (hasta 300 m, máximo 25 % de la ruta por lado). El punto exacto aparece cuando el conductor acepta. Las coincidencias usan la misma ruta recortada, para que repetir búsquedas no revele el punto real. El nombre del lugar que escribe el conductor sigue visible; la app le pide no poner el número de su casa.
- **Consentimientos.** Se guardan versión y fecha de términos y privacidad, y fecha de ubicación y mayoría de edad. Las cuentas anteriores los aceptan al abrir la app. La versión vigente está en `legal.ts` (`LEGAL_VERSION`) y `legal_screen.dart` (`versionId`): deben cambiar juntas.

## Compatibilidad y despliegue

- La APK 1.10.1 sigue funcionando. No envía consentimientos, así que sus registros quedan sin aceptación hasta que la persona use la web o la APK 1.11.0. El servidor no bloquea esas cuentas.
- Despliega primero la API y después la web y la APK 1.11.0: la API anterior rechaza los campos nuevos del registro.
- Ninguna cuenta queda confirmada automáticamente. Los viajes Solo mujeres publicados dejan de verse hasta que Operaciones confirme a la conductora y a la pasajera.

## Base de datos

Al arrancar la API, TypeORM ejecuta una migración aditiva en `vamos_feature_migrations`: agrega columnas nullable en `users` y tres funciones SQL. No borra ni reclasifica datos.

## Validación

En `backend`: `npm run build` y `npm test -- --runInBand`. Contra una base local y efímera `vamos_test`, en este orden:

```sh
node test/integration.cjs
node test/security-pilot.cjs
node test/identity-consent.cjs
```

En `vamos_app`: `flutter analyze` y `flutter test`.
