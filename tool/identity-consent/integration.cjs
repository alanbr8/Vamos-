// Real HTTP and PostGIS checks. Requires the local vamos_test database prepared by test/integration.cjs.
const assert=require('node:assert/strict');
const {randomUUID,randomBytes}=require('node:crypto');
const url=new URL(process.env.TEST_DATABASE_URL||'');
assert(['127.0.0.1','localhost'].includes(url.hostname)&&url.pathname==='/vamos_test','Only the ephemeral local vamos_test database is allowed');
process.env.DATABASE_URL=url.toString();process.env.JWT_SECRET=randomBytes(32).toString('hex');process.env.PUSH_ENABLED='false';
process.env.DOCUMENT_ENCRYPTION_KEY=randomBytes(32).toString('hex');
const {NestFactory}=require('@nestjs/core');
const {ValidationPipe}=require('@nestjs/common');
const {JwtService}=require('@nestjs/jwt');
const {DataSource}=require('typeorm');
const {AppModule}=require('../dist/app.module');
const {identityConsentSql}=require('../dist/identity-consent.migration');
const {approvePassenger}=require('./identity-fixtures.cjs');
(async()=>{
 const app=await NestFactory.create(AppModule,{logger:['error']});
 app.useGlobalPipes(new ValidationPipe({whitelist:true,forbidNonWhitelisted:true,transform:true}));
 await app.listen(0,'127.0.0.1');
 try{
  const db=app.get(DataSource),jwt=app.get(JwtService),base=await app.getUrl();
  await db.query(identityConsentSql);
  const call=async(method,path,token,body)=>{
   const response=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},body:body?JSON.stringify(body):undefined});
   return {status:response.status,body:await response.json().catch(()=>null)};
  };
  const register=async(gender,extra={})=>{
   const id=randomUUID();
   const result=await call('POST','/auth/register',null,{firstName:'Prueba',lastName:'Ficticia',email:`${id}@example.invalid`,phone:id.slice(0,20),password:'clave-ficticia-1',gender,...extra});
   return result;
  };
  const account=async(gender,extra)=>{const {status,body}=await register(gender,extra);assert.equal(status,201,JSON.stringify(body));return {id:body.user.id,token:body.accessToken};};

  // Consent: complete, legacy, partial and outdated.
  const legal={adultDeclaration:true,termsAccepted:true,privacyAccepted:true,locationConsent:true,legalVersion:'2026-10-15'};
  const driver=await account('FEMALE',legal),woman=await account('FEMALE'),man=await account('MALE');
  const profile=async user=>(await call('GET','/users/me',user.token)).body;
  assert.equal((await profile(driver)).legalAccepted,true);assert.equal((await profile(woman)).legalAccepted,false);
  assert.equal((await register('MALE',{...legal,privacyAccepted:undefined})).status,400);
  assert.equal((await register('MALE',{...legal,legalVersion:'2020-01-01'})).status,400);
  assert.equal((await call('POST','/users/me/legal-acceptance',woman.token,{...legal,termsAccepted:false})).status,400);
  assert.equal((await call('POST','/users/me/legal-acceptance',woman.token,legal)).status,201);
  const acceptance=async()=>(await db.query('SELECT terms_accepted_at,adult_declared_at,location_consent_at,privacy_version FROM users WHERE id=$1',[woman.id]))[0];
  const first=await acceptance();assert(first.terms_accepted_at&&first.adult_declared_at&&first.location_consent_at);assert.equal(first.privacy_version,'2026-10-15');
  await call('POST','/users/me/legal-acceptance',woman.token,legal);
  assert.deepEqual(await acceptance(),first,'La repetición conserva la fecha original');
  assert.equal((await profile(woman)).legalAccepted,true);

  // Admin confirmation.
  const adminId=randomUUID();
  await db.query(`INSERT INTO users(id,first_name,last_name,email,phone,password_hash,role) VALUES($1,'Admin','Ficticio',$2,$3,'x','ADMIN')`,[adminId,`${adminId}@example.invalid`,adminId.slice(0,20)]);
  const admin={id:adminId,token:await jwt.signAsync({sub:adminId,sv:0})};
  const confirm=(user,gender='FEMALE',by=admin)=>call('PATCH',`/admin/users/${user.id}/gender`,by.token,{gender});
  assert.equal((await confirm(woman)).status,400,'Sin documentos no se confirma');
  assert.equal((await confirm(woman,'FEMALE',man)).status,403,'Solo administración confirma');
  await approvePassenger(db,driver.id);
  assert.equal((await confirm(driver)).status,200);

  const [vehicle]=await db.query(`INSERT INTO vehicles(owner_id,brand,model,year,color,license_plate,passenger_seats,verification_status) VALUES($1,'Test','Demo',2024,'verde',$2,3,'VERIFIED') RETURNING id`,[driver.id,randomBytes(5).toString('hex')]);
  const [group]=await db.query(`INSERT INTO communities(owner_id,name,category,invite_code,approval_status) VALUES($1,'Demo Identidad','COMPANY',$2,'APPROVED') RETURNING id`,[driver.id,randomBytes(12).toString('hex')]);
  for(const user of [driver,woman,man])await db.query(`INSERT INTO community_members(community_id,user_id,status) VALUES($1,$2,'APPROVED')`,[group.id,user.id]);
  const lat0=-17.60,lat1=-17.50,lng=-63.30;
  const publish=async(womenOnly,community)=>(await db.query(`INSERT INTO trips(driver_id,vehicle_id,origin_label,origin,destination_label,destination,route,departure_at,available_seats,contribution,meeting_code,community_id,preferences)
   VALUES($1,$2,'Zona A',ST_SetSRID(ST_MakePoint($3,$4),4326)::geography,'Zona B',ST_SetSRID(ST_MakePoint($3,$5),4326)::geography,
   ST_SetSRID(ST_MakeLine(ST_MakePoint($3,$4),ST_MakePoint($3,$5)),4326)::geography,now()+interval '2 hours',3,0,'0000',$6,$7) RETURNING id`,[driver.id,vehicle.id,lng,lat0,lat1,community,{womenOnly}]))[0].id;
  const open=await publish(false,null),exclusive=await publish(true,null),shared=await publish(true,group.id);
  const criteria={originLat:lat0,originLng:lng,destinationLat:lat1,destinationLng:lng,departureFrom:new Date().toISOString(),departureTo:new Date(Date.now()+86400000).toISOString()};
  const search=(user,extra={})=>call('POST','/trips/search',user.token,{...criteria,...extra});
  const ids=async user=>(await search(user)).body.map(trip=>trip.id);
  const book=(user,tripId)=>call('POST','/bookings',user.token,{tripId,seats:1,meetingLat:-17.55,meetingLng:lng,passengerOriginLat:-17.58,passengerOriginLng:lng,passengerDestinationLat:-17.52,passengerDestinationLng:lng,passengerRoute:[[lng,-17.58],[lng,-17.52]]});

  // A declared but unconfirmed woman gets no women-only access through any route.
  assert.deepEqual(await ids(woman),[open]);
  assert.equal((await search(woman,{womenOnly:true})).status,403);
  assert.equal((await call('POST','/saved-searches',woman.token,{...criteria,womenOnly:true,originLabel:'A',destinationLabel:'B'})).status,403);
  assert.equal((await book(woman,exclusive)).status,403);
  assert.equal((await call('GET',`/communities/${group.id}/trips`,woman.token)).body.length,0);
  // Unverified passengers cannot book ordinary trips.
  assert.equal((await book(man,open)).status,403);

  // Approving documents alone allows ordinary bookings but not women-only ones.
  await approvePassenger(db,woman.id);await approvePassenger(db,man.id);
  assert.equal((await book(woman,exclusive)).status,403);
  assert.equal((await confirm(woman)).status,200);
  assert.equal((await profile(woman)).genderVerified,true);
  const listed=(await call('GET','/admin/users',admin.token)).body.find(user=>user.id===woman.id);
  assert.equal(listed.genderVerified,true);assert(listed.termsAcceptedAt);
  assert.equal((await db.query(`SELECT count(*)::int AS n FROM admin_audit_logs WHERE action='USER_GENDER_CONFIRMED' AND entity_id=$1`,[woman.id]))[0].n,1);
  assert.equal((await ids(woman)).length,3);assert.deepEqual(await ids(man),[open]);
  assert.equal((await book(man,exclusive)).status,403);

  // Exact ends stay hidden until the driver accepts.
  const metres=(lat,target)=>Math.abs(lat-target)*110600;
  const approximate=trip=>{
   for(const [value,target] of [[trip.originLat,lat0],[trip.destinationLat,lat1],[trip.route[0][1],lat0],[trip.route.at(-1)[1],lat1]])assert(metres(value,target)>250&&metres(value,target)<350,`${value} frente a ${target}`);
  };
  for(const trip of (await search(woman)).body)approximate(trip);
  approximate((await call('GET',`/communities/${group.id}/trips`,woman.token)).body.find(trip=>trip.id===shared));
  // A tight radius around the true origin must not reveal it either.
  assert.equal((await search(woman,{maxDistanceMeters:100})).body.length,0);
  const requested=await book(woman,exclusive);assert.equal(requested.status,201,JSON.stringify(requested.body));
  const mine=async()=>(await call('GET','/bookings/me',woman.token)).body.find(booking=>booking.id===requested.body.id);
  approximate(await mine());
  const seen=(await call('GET','/trips/me/driver',driver.token)).body.find(trip=>trip.id===exclusive);
  assert.equal(seen.originLat,lat0);assert.equal(seen.bookings[0].passengerVerified,true);
  // Identity that lapses between request and acceptance blocks the acceptance.
  await db.query("UPDATE verification_documents SET status='PENDING' WHERE owner_id=$1 AND kind='SELFIE'",[woman.id]);
  assert.equal((await call('PATCH',`/bookings/${requested.body.id}/accept`,driver.token,{})).status,403);
  await db.query("UPDATE verification_documents SET status='APPROVED' WHERE owner_id=$1",[woman.id]);
  const accepted=await call('PATCH',`/bookings/${requested.body.id}/accept`,driver.token,{});assert.equal(accepted.status,200,JSON.stringify(accepted.body));
  const exact=await mine();assert.equal(exact.originLat,lat0);assert.equal(exact.destinationLat,lat1);

  // A new selfie withdraws the confirmation.
  const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1sAAAAASUVORK5CYII=';
  assert.equal((await call('POST','/documents',woman.token,{kind:'SELFIE',base64:png,consent:true})).status,201);
  await db.query("UPDATE verification_documents SET status='APPROVED' WHERE owner_id=$1",[woman.id]);
  assert.equal((await profile(woman)).genderVerified,false);assert.equal((await search(woman,{womenOnly:true})).status,403);
  console.log('PASS: verified passengers, confirmed women-only access, approximate route ends and versioned consent.');
 }finally{await app.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
