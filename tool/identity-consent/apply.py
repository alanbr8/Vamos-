"""Require verified passengers, confirmed women-only access and recorded legal consent.

Usage: apply.py <project> [--app]
Without --app it patches the API and the admin panel, after security-pilot.
With --app it patches the Flutter app, after women-mode, security-sofia and the INGENIX credit.
"""
from pathlib import Path
import re
import shutil
import sys

root=Path(sys.argv[1]);source=Path(__file__).resolve().parent

def edit(path,old,new,count=1):
    text=path.read_text()
    if text.count(old)<count:raise SystemExit(f'Missing identity-consent anchor in {path.name}: {old[:90]}')
    path.write_text(text.replace(old,new) if count>1 else text.replace(old,new,1))

def patch_api():
    src=root/'backend/src'
    if (src/'identity-consent.migration.ts').exists():return
    module=src/'app.module.ts'
    edit(module,"import { Module }","import { IdentityConsent1798416000000 } from './identity-consent.migration';\nimport { Module }")
    edit(module,'SessionSecurity1796035200000]','SessionSecurity1796035200000, IdentityConsent1798416000000]')
    edit(src/'api.controller.ts',"version: '1.10.2'","version: '1.11.0'")
    for name in ['package.json','package-lock.json']:
        edit(root/'backend'/name,'"version": "1.10.2"','"version": "1.11.0"')

    api=src/'api.service.ts'
    edit(api,"import { randomInt }","import { LEGAL_VERSION, LegalAcceptanceDto, acceptedLegalVersion, legalAcceptedSql } from './legal';\nimport { randomInt }")

    # 1. Verified passengers, both when requesting and when the driver accepts.
    select='''driver.gender AS "driverGender",passenger.gender AS "passengerGender"'''
    edit(api,select,'''CASE WHEN vamos_confirmed_woman(driver.id) THEN 'FEMALE' END AS "driverGender",
        CASE WHEN vamos_confirmed_woman(passenger.id) THEN 'FEMALE' END AS "passengerGender",vamos_passenger_ready(passenger.id) AS "passengerReady"''',2)
    edit(api,'      requireWomenBooking(access,access.passengerGender,dto.seats);','''      requireWomenBooking(access,access.passengerGender,dto.seats);
      if (access.passengerReady !== true) throw new ForbiddenException('Para solicitar un viaje necesitas carnet, selfie y foto de perfil aprobados por Vamos!!. Envíalos o consulta su estado en Mi perfil.');''')
    edit(api,"          throw new BadRequestException('La solicitud ya no puede aceptarse');\n        }",'''          throw new BadRequestException('La solicitud ya no puede aceptarse');
        }
        if (access.passengerReady !== true) throw new ForbiddenException('Este pasajero todavía no tiene carnet, selfie y foto de perfil aprobados. Podrás aceptarlo cuando Operaciones los apruebe.');''')
    edit(api,"'passenger',u.first_name,","'passenger',u.first_name,'passengerVerified',vamos_passenger_ready(b.passenger_id),")

    # 2. Women-only access uses the confirmed value everywhere.
    edit(api,"SELECT id,gender FROM users WHERE id=$1 FOR UPDATE","SELECT id,CASE WHEN vamos_confirmed_woman(id) THEN \\'FEMALE\\' END AS gender FROM users WHERE id=$1 FOR UPDATE")
    edit(api,"SELECT gender FROM users WHERE id=$1',[userId]","SELECT CASE WHEN vamos_confirmed_woman(id) THEN \\'FEMALE\\' END AS gender FROM users WHERE id=$1',[userId]",2)
    edit(api,"EXISTS(SELECT 1 FROM users passenger WHERE passenger.id=$8 AND passenger.gender='FEMALE')",'vamos_confirmed_woman($8)')
    edit(api,"EXISTS(SELECT 1 FROM users passenger WHERE passenger.id=s.user_id AND passenger.gender='FEMALE')",'vamos_confirmed_woman(s.user_id)',2)
    edit(api,"u.gender='FEMALE'",'vamos_confirmed_woman(u.id)',4)
    communities=src/'communities.service.ts'
    edit(communities,"u.gender='FEMALE' AND EXISTS(SELECT 1 FROM users viewer WHERE viewer.id=$2 AND viewer.gender='FEMALE')",'vamos_confirmed_woman(u.id) AND vamos_confirmed_woman($2)')
    edit(src/'women-policy.ts',"'Para usar Solo mujeres debes tener Mujer registrado en tu perfil. Completa el dato en Mi perfil o contacta a soporte para corregirlo.'","'Para usar Solo mujeres, Operaciones debe confirmar el dato Mujer con tu carnet y selfie aprobados. Consulta el estado en Mi perfil.'")
    # A replaced identity card or selfie needs a new confirmation.
    edit(src/'documents.service.ts',"UPDATE users SET identity_verified=false WHERE id=$1","UPDATE users SET identity_verified=false,gender_verified_at=NULL,gender_verified_by=NULL WHERE id=$1")

    # 2b. Exact ends of a route are only revealed to accepted passengers. Matching uses the
    # public route too; otherwise repeated searches could locate the hidden ends.
    points={
        '''ST_AsGeoJSON(t.route::geometry)::json->'coordinates' AS "route"''':'''ST_AsGeoJSON(pub.route::geometry)::json->'coordinates' AS "route"''',
        '''ST_Y(t.origin::geometry) AS "originLat",ST_X(t.origin::geometry) AS "originLng"''':'''ST_Y(ST_StartPoint(pub.route::geometry)) AS "originLat",ST_X(ST_StartPoint(pub.route::geometry)) AS "originLng"''',
        '''ST_Y(t.destination::geometry) AS "destinationLat",ST_X(t.destination::geometry) AS "destinationLng"''':'''ST_Y(ST_EndPoint(pub.route::geometry)) AS "destinationLat",ST_X(ST_EndPoint(pub.route::geometry)) AS "destinationLng"''',
    }
    def section(path,start,end,changes):
        text=path.read_text();a=text.index(start);b=text.index(end,a);part=text[a:b]
        for old,new in changes:
            if old not in part:raise SystemExit(f'Missing identity-consent anchor in {start}: {old[:90]}')
            part=part.replace(old,new)
        path.write_text(text[:a]+part+text[b:])
    lateral=' CROSS JOIN LATERAL (SELECT vamos_public_route(t.route) AS route) pub'
    section(api,'  async search(','  async saveSearch(',[*points.items(),
        ('JOIN vehicles v ON v.id=t.vehicle_id','JOIN vehicles v ON v.id=t.vehicle_id'+lateral),
        ('ST_Distance(t.route,','ST_Distance(pub.route,'),
        ('ST_LineLocatePoint(t.route::geometry','ST_LineLocatePoint(pub.route::geometry'),
        # The indexed condition stays as a prefilter; it is implied by the public one.
        ('AND ST_DWithin(t.route,ST_SetSRID(ST_MakePoint($1,$2),4326)::geography,$7)','AND ST_DWithin(t.route,ST_SetSRID(ST_MakePoint($1,$2),4326)::geography,$7) AND ST_DWithin(pub.route,ST_SetSRID(ST_MakePoint($1,$2),4326)::geography,$7)'),
        ('AND ST_DWithin(t.route,ST_SetSRID(ST_MakePoint($3,$4),4326)::geography,$7)','AND ST_DWithin(t.route,ST_SetSRID(ST_MakePoint($3,$4),4326)::geography,$7) AND ST_DWithin(pub.route,ST_SetSRID(ST_MakePoint($3,$4),4326)::geography,$7)')])
    section(api,'  async matchSavedSearches(','  async createBooking(',[
        ('JOIN vehicles v ON v.id=t.vehicle_id','JOIN vehicles v ON v.id=t.vehicle_id'+lateral),
        ('ST_LineLocatePoint(t.route::geometry','ST_LineLocatePoint(pub.route::geometry'),
        ("AND ST_DWithin(t.route,p.origin::geography,(s.criteria->>'maxDistanceMeters')::float8)","AND ST_DWithin(t.route,p.origin::geography,(s.criteria->>'maxDistanceMeters')::float8) AND ST_DWithin(pub.route,p.origin::geography,(s.criteria->>'maxDistanceMeters')::float8)"),
        ("AND ST_DWithin(t.route,p.destination::geography,(s.criteria->>'maxDistanceMeters')::float8)","AND ST_DWithin(t.route,p.destination::geography,(s.criteria->>'maxDistanceMeters')::float8) AND ST_DWithin(pub.route,p.destination::geography,(s.criteria->>'maxDistanceMeters')::float8)")])
    section(api,'  passengerBookings(','  async departTrip(',[*points.items(),
        ('       WHERE b.passenger_id=$1',"       CROSS JOIN LATERAL (SELECT CASE WHEN b.status IN ('ACCEPTED','COMPLETED') THEN t.route ELSE vamos_public_route(t.route) END AS route) pub\n       WHERE b.passenger_id=$1")])
    section(communities,' async trips(user:','@Controller(',[
        ('''ST_AsGeoJSON(t.route::geometry)::json->'coordinates' AS route''','''ST_AsGeoJSON(pub.route::geometry)::json->'coordinates' AS route'''),
        *list(points.items())[1:],
        ('JOIN vehicles v ON v.id=t.vehicle_id','JOIN vehicles v ON v.id=t.vehicle_id'+lateral)])

    # 2c. Operations confirms the declared value against the approved identity card.
    admin=src/'admin.service.ts'
    edit(src/'admin.controller.ts','AdminUserNameDto, ','AdminUserNameDto, ProfileGenderDto, ')
    edit(src/'admin.controller.ts',"  @Get('users/:id/driver-trips')","""  @Patch('users/:id/gender') userGender(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ProfileGenderDto) {
    return this.admin.confirmUserGender(req.userId, id, dto.gender);
  }
  @Get('users/:id/driver-trips')""")
    edit(src/'admin.controller.ts','Param, Patch,','Param, ParseUUIDPipe, Patch,')
    edit(admin,'  tripLedger() {',(source/'confirm-gender.ts').read_text()+'\n  tripLedger() {')
    edit(admin,'u.status,u.role,u.identity_verified AS "identityVerified",','''u.status,u.role,vamos_identity_ready(u.id,(now() AT TIME ZONE 'America/La_Paz')::date) AS "identityVerified",
      u.gender,(u.gender_verified_at IS NOT NULL) AS "genderVerified",u.terms_version AS "termsVersion",u.terms_accepted_at AS "termsAcceptedAt",''')
    # Accounts waiting for a confirmation stay visible beyond the 100 most recent ones.
    edit(admin,'      ORDER BY u.created_at DESC,u.id LIMIT 100','''      ORDER BY (u.gender='FEMALE' AND u.gender_verified_at IS NULL AND u.status='ACTIVE'
        AND vamos_identity_ready(u.id,(now() AT TIME ZONE 'America/La_Paz')::date)) DESC NULLS LAST,u.created_at DESC,u.id LIMIT 100''')

    # 3. Versioned consent. Optional at registration so the published 1.10.1 app keeps working.
    dtos=src/'dtos.ts'
    edit(dtos,'export class RegisterDto {','''export class RegisterDto {
  @IsOptional() @Equals(true) adultDeclaration?: boolean;
  @IsOptional() @Equals(true) termsAccepted?: boolean;
  @IsOptional() @Equals(true) privacyAccepted?: boolean;
  @IsOptional() @Equals(true) locationConsent?: boolean;
  @IsOptional() @IsString() @MaxLength(20) legalVersion?: string;''')
    edit(dtos,'import { IsArray,','import { Equals, IsArray,')
    auth=src/'auth.service.ts'
    edit(auth,"import { ForgotPasswordDto,","import { acceptedLegalVersion } from './legal';\nimport { ForgotPasswordDto,")
    edit(auth,'  async register(dto: RegisterDto) {','  async register(dto: RegisterDto) {\n    const legalVersion = acceptedLegalVersion(dto);')
    edit(auth,'password_hash,usage_mode,gender)','password_hash,usage_mode,gender,\n          terms_version,terms_accepted_at,privacy_version,privacy_accepted_at,location_consent_at,adult_declared_at)')
    accepted='CASE WHEN $8::text IS NOT NULL THEN now() END'
    edit(auth,'VALUES($1,$2,lower($3),$4,$5,$6,$7)',f'VALUES($1,$2,lower($3),$4,$5,$6,$7,$8::text,{accepted},$8::text,{accepted},{accepted},{accepted})')
    edit(auth,"dto.gender??null],","dto.gender??null,legalVersion],")
    edit(api,'u.id,u.gender,u.usage_mode AS "usageMode"','''u.id,u.gender,(u.gender_verified_at IS NOT NULL AND vamos_identity_ready(u.id,(now() AT TIME ZONE 'America/La_Paz')::date)) AS "genderVerified",
       ${legalAcceptedSql('u','$2')} AS "legalAccepted",u.usage_mode AS "usageMode"''')
    edit(api,'WHERE u.id=$1 GROUP BY u.id`, [userId]);','WHERE u.id=$1 GROUP BY u.id`, [userId,LEGAL_VERSION]);')
    edit(api,'  async setGender(',(source/'accept-legal.ts').read_text()+'\n  async setGender(')
    controller=src/'api.controller.ts'
    edit(controller,"import { AuthRequest,","import { LegalAcceptanceDto } from './legal';\nimport { AuthRequest,")
    edit(controller,"  @UseGuards(JwtAuthGuard) @Get('users/me')","  @UseGuards(JwtAuthGuard) @Post('users/me/legal-acceptance') acceptLegal(@Req() req: AuthRequest,@Body() dto: LegalAcceptanceDto) { return this.api.acceptLegal(req.userId,dto); }\n  @UseGuards(JwtAuthGuard) @Get('users/me')")

    panel=root/'admin/app.js'
    edit(panel,"USER_NAME_CHANGED:'Corrección de nombre',","USER_NAME_CHANGED:'Corrección de nombre',USER_GENDER_CONFIRMED:'Confirmación Hombre/Mujer',")
    edit(panel,"    actions.append(button('Editar nombre'","    name.append(node('small',genderText(user)),node('small',user.termsAcceptedAt?`Términos ${user.termsVersion}: ${userDate(user.termsAcceptedAt)}`:'Términos: sin aceptación registrada'));\n    actions.append(...genderActions(user));\n    actions.append(button('Editar nombre'")
    with panel.open('a') as stream:stream.write((source/'admin-gender.js').read_text())

    # Fresh databases used by the integration checks.
    migration=(source/'identity-consent.migration.ts').read_text()
    sql=re.search(r'identityConsentSql = `(.*?)`;',migration,re.S).group(1)
    with (root/'database/init.sql').open('a') as stream:stream.write(sql)
    patch_api_tests()
    for name in ['legal.ts','identity-consent.spec.ts','identity-consent.migration.ts']:shutil.copyfile(source/name,src/name)

def patch_api_tests():
    """Earlier suites use unverified passengers; give them the approvals now required."""
    tests=root/'backend/test'
    shutil.copyfile(source/'fixtures.cjs',tests/'identity-fixtures.cjs')
    shutil.copyfile(source/'integration.cjs',tests/'identity-consent.cjs')
    edit(tests/'integration.cjs','  const pendingEdit = await api.createBooking(',"  for(const id of [passenger,other])await require('./identity-fixtures.cjs').approvePassenger(db,id);\n  const pendingEdit = await api.createBooking(")
    # A pending request shows approximate ends; acceptance reveals the exact ones.
    edit(tests/'integration.cjs','  assert.equal(passengerPoint.originLat,tripData.originLat);assert.equal(passengerPoint.destinationLng,tripData.destinationLng);',
        "  assert.notEqual(passengerPoint.originLat,tripData.originLat);assert(Math.abs(passengerPoint.originLat-tripData.originLat)<0.004);")
    edit(tests/'integration.cjs',"  await api.bookingAction(driver,pendingEdit.id,'accept');","""  await api.bookingAction(driver,pendingEdit.id,'accept');
  const acceptedPoint=(await api.passengerBookings(passenger)).find(b=>b.id===pendingEdit.id);
  assert.equal(acceptedPoint.originLat,tripData.originLat);assert.equal(acceptedPoint.destinationLng,tripData.destinationLng);""")
    edit(root/'backend/src/security-pilot.spec.ts','''expect(sql).toContain("viewer.gender='FEMALE'");expect(sql).toContain("u.gender='FEMALE'");''','''expect(sql).toContain('vamos_confirmed_woman(u.id) AND vamos_confirmed_woman($2)');''')
    edit(tests/'security-pilot.cjs',' const communities=new CommunitiesService(db);'," for(const id of [driver,woman])await require('./identity-fixtures.cjs').confirmWoman(db,id);\n const communities=new CommunitiesService(db);")

def patch_app():
    app=root/'vamos_app/lib'
    if (app/'screens/legal/legal_screen.dart').exists():return
    (app/'screens/legal').mkdir(parents=True)
    for name in ['legal_screen.dart','legal_acceptance_screen.dart','legal_consents.dart']:shutil.copyfile(source/name,app/'screens/legal'/name)
    shutil.copyfile(source/'identity_consent_test.dart',root/'vamos_app/test/identity_consent_test.dart')
    pubspec=root/'vamos_app/pubspec.yaml'
    pubspec.write_text(re.sub(r'^version:.*$','version: 1.11.0+41',pubspec.read_text(),flags=re.M))

    client=app/'services/api_client.dart'
    edit(client,'    String? gender,\n',"    String? gender,\n    required String legalVersion,\n")
    edit(client,"        if (gender != null) 'gender': gender,","""        if (gender != null) 'gender': gender,
        'adultDeclaration': true,
        'termsAccepted': true,
        'privacyAccepted': true,
        'locationConsent': true,
        'legalVersion': legalVersion,""")
    edit(client,'  Future<Map<String, dynamic>> setGender(',"""  Future<Map<String, dynamic>> acceptLegal(String legalVersion) => _request('POST', '/users/me/legal-acceptance', body: {
    'adultDeclaration': true, 'termsAccepted': true, 'privacyAccepted': true, 'locationConsent': true, 'legalVersion': legalVersion});

  Future<Map<String, dynamic>> setGender(""")

    register=app/'screens/auth/register_screen.dart'
    edit(register,"import '../verification/verification_screen.dart';","import '../legal/legal_consents.dart';\nimport '../legal/legal_screen.dart';\nimport '../verification/verification_screen.dart';")
    edit(register,'  bool _acceptedTerms = false;','  bool _legalComplete = false;')
    edit(register,'    if (!_acceptedTerms) {','    if (!_legalComplete) {')
    edit(register,"const SnackBar(content: Text('Debes aceptar los términos y condiciones'))","const SnackBar(content: Text('Completa todas las declaraciones y consentimientos obligatorios'))")
    edit(register,'        gender: _gender,','        gender: _gender,\n        legalVersion: LegalScreen.versionId,')
    text=register.read_text()
    text,changed=re.subn(r"              CheckboxListTile\(.*?\n              \),\n","              LegalConsents(enabled: !_loading, onChanged: (complete) => setState(() => _legalComplete = complete)),\n",text,count=1,flags=re.S)
    if changed!=1:raise SystemExit('Missing registration consent checkbox')
    register.write_text(text)
    edit(register,'Es una declaración de la persona y no una verificación adicional de identidad.','Operaciones lo confirmará con tu carnet y selfie antes de habilitarla.')

    home=app/'screens/home/home_screen.dart'
    edit(home,"import '../communities/communities_screen.dart';","import '../communities/communities_screen.dart';\nimport '../legal/legal_acceptance_screen.dart';")
    edit(home,'    loadUnread();\n    timer','    loadUnread();\n    WidgetsBinding.instance.addPostFrameCallback((_) => requestLegalAcceptance(context));\n    timer')

    profile=app/'screens/profile/profile_screen.dart'
    edit(profile,"import '../payments/payment_screen.dart';","import '../legal/legal_screen.dart';\nimport '../payments/payment_screen.dart';")
    edit(profile,"'Dato declarado. Para corregirlo, contacta a soporte.'","profile['genderVerified']==true ? 'Confirmado por Operaciones' : 'Pendiente de confirmación con tu carnet y selfie. Para corregirlo, contacta a soporte.'")
    edit(profile,"      ListTile(leading: const Icon(Icons.emergency)","""      ListTile(
        leading: const Icon(Icons.gavel_outlined),
        title: const Text('Términos y privacidad'),
        subtitle: const Text('Consulta la versión vigente'),
        trailing: const Icon(Icons.chevron_right),
        onTap: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => const LegalScreen())),
      ),
      ListTile(leading: const Icon(Icons.emergency)""")

    switcher=app/'widgets/women_only_switch.dart'
    edit(switcher,'  String? gender;','  String? gender;\n  bool verified = false;')
    edit(switcher,"gender=profile['gender']?.toString();","gender=profile['gender']?.toString();verified=profile['genderVerified']==true;")
    edit(switcher,": gender=='FEMALE'\n",": gender=='FEMALE' && !verified ? 'Operaciones debe confirmar este dato con tu carnet y selfie aprobados.' : gender=='FEMALE'\n")
    edit(switcher,"error==null && gender=='FEMALE' ?","error==null && gender=='FEMALE' && verified ?")
    edit(switcher,'Se utiliza el dato declarado en el perfil; no equivale a una verificación adicional de identidad.','Operaciones confirmó este dato con el carnet y la selfie de cada participante.')

    trips=app/'screens/trips/my_trips_screen.dart'
    edit(trips,"                    subtitle: Text('${booking['seats']} asiento(s)'),","                    subtitle: Text('${booking['seats']} asiento(s)${booking['passengerVerified']==true ? ' · Identidad verificada' : booking['passengerVerified']==false ? ' · Identidad sin verificar' : ''}'),")
    edit(trips,'        TripPointsMap(data:booking,passengers:[booking]),',"        if(status=='PENDING')const Text('La partida y el destino del conductor son aproximados hasta que acepte tu solicitud.'),\n        TripPointsMap(data:booking,passengers:[booking]),")
    search=app/'screens/trips/search_trip_screen.dart'
    edit(search,'          TripPointsMap(data:mapData),',"          TripPointsMap(data:mapData),\n          const Text('Por seguridad, la partida y el destino son aproximados. Verás los puntos exactos cuando el conductor acepte tu solicitud.'),")
    edit(search,"title:const Text('Me bajo en el destino final del conductor'),","title:const Text('Me bajo cerca del destino final del conductor'),")
    publish=app/'screens/trips/publish_trip_screen.dart'
    edit(publish,"          labelText: 'Dirección',\n","          labelText: 'Zona o avenida',\n          helperText: 'Lo verán otras personas antes de reservar. No escribas el número de tu casa.',\n          helperMaxLines: 2,\n")

patch_app() if '--app' in sys.argv[2:] else patch_api()
