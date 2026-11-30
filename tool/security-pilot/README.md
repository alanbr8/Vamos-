# Seguridad adicional del piloto - API 1.10.2

Aplicar después de `security-sofia/apply.py`, antes de `npm ci`:

```sh
python3 tool/security-pilot/apply.py proyecto
```

`render-api-build.sh`, Docker y la verificación de API incluyen este paso.
La APK publicada 1.10.1 mantiene su firma y su configuración de seguridad.
Estas correcciones se aplican en el servidor y en el panel administrativo.

## Controles

- La migración automática agrega `users.session_version`, sin eliminar datos.
  Los JWT anteriores representan la versión cero. Recuperar una contraseña o
  cambiar el estado de una cuenta incrementa la versión e invalida sus JWT
  anteriores. Los inicios de sesión administrativos nuevos vencen en 30 minutos.
- Se limita el acceso por IP y por cuenta normalizada. Las claves del limitador
  contienen un hash del correo, sin retenerlo en texto.
  Login: 60 peticiones/IP/minuto y 8 por cuenta/minuto. Registro: 30/IP/minuto
  y 3/cuenta/15 minutos. Recuperación: 20/IP/minuto y 3/cuenta/15 minutos.
  Restablecimiento: 30/IP/minuto y 15/minuto por dirección cuando no hay correo.
  Al exceder el límite se devuelve HTTP 429 con `Retry-After`.
- En Render se confía únicamente en el proxy más cercano (`trust proxy = 1`).
  Fuera de Render no se interpretan cabeceras de proxy como direcciones fiables.
- La consulta de viajes de comunidades respeta la restricción Solo mujeres;
  se mantienen las restricciones al reservar y aceptar pasajeros.
- El CSV para lectura humana neutraliza prefijos de fórmulas. La tabulación
  añadida es parte del dato; consumidores automáticos deben tenerlo en cuenta.
- Se actualiza el lockfile. TypeORM permanece en la serie 0.3 y su dependencia
  `glob` usa la versión corregida 14.0.2 o posterior de la misma serie.
- Los cuerpos JSON comprimidos se rechazan (HTTP 415); los clientes oficiales
  envían JSON sin compresión. Se conserva el límite de 2 MB y HSTS.

## Validación

```sh
cd proyecto/backend
npm ci --include=dev
npm run build
npm test -- --runInBand
npm audit --omit=dev --audit-level=moderate
# Únicamente en PostgreSQL/PostGIS local y efímero vamos_test:
node test/integration.cjs
node test/security-pilot.cjs
```

El workflow `security-pilot.yml` ejecuta estos controles. El segundo test de
integración comprueba revocación real de JWT tras restablecer una contraseña,
compatibilidad de JWT anteriores, login posterior y visibilidad entre miembros
de una comunidad con diferentes perfiles.

El almacenamiento del limitador está en memoria por instancia. Antes de añadir
réplicas debe migrarse a almacenamiento compartido (por ejemplo Redis). Un
reinicio restablece los contadores. MFA administrativo, revisión de permisos de
cuentas de infraestructura y auditoría de accesos reales siguen siendo mejoras
operativas recomendadas; no se afirma que haya ocurrido una filtración.
