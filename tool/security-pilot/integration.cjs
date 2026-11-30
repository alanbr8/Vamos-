// Requires the ephemeral local vamos_test database initialized by test/integration.cjs.
const assert=require('node:assert/strict');
const {DataSource}=require('typeorm');
const {JwtService}=require('@nestjs/jwt');
const {randomUUID,randomBytes,createHash}=require('node:crypto');
const {AuthService}=require('../dist/auth.service');
const {JwtAuthGuard}=require('../dist/jwt-auth.guard');
const {CommunitiesService}=require('../dist/communities.service');
const {SessionSecurity1796035200000}=require('../dist/session-security.migration');
const url=new URL(process.env.TEST_DATABASE_URL||'');
assert(['127.0.0.1','localhost'].includes(url.hostname)&&url.pathname==='/vamos_test','Only the ephemeral local vamos_test database is allowed');
const db=new DataSource({type:'postgres',url:url.toString(),synchronize:false});
(async()=>{
 await db.initialize();
 const migration=new SessionSecurity1796035200000();
 await migration.up(db);await migration.up(db);
 const [driver,man,woman,outsider]=[randomUUID(),randomUUID(),randomUUID(),randomUUID()];
 for(const [id,gender] of [[driver,'FEMALE'],[man,'MALE'],[woman,'FEMALE'],[outsider,'FEMALE']])await db.query(`INSERT INTO users(id,first_name,last_name,email,phone,password_hash,gender) VALUES($1,'Synthetic','Security',$2,$3,'not-a-login-password',$4)`,[id,id+'@example.invalid',id.slice(0,20),gender]);
 const jwt=new JwtService({secret:randomBytes(32).toString('hex'),signOptions:{expiresIn:'7d'}});
 const guard=new JwtAuthGuard(jwt,db),auth=new AuthService(db,jwt);
 const context=token=>({switchToHttp:()=>({getRequest:()=>({headers:{authorization:'Bearer '+token}})})});
 const before=await jwt.signAsync({sub:man,sv:0}),legacy=await jwt.signAsync({sub:man});
 assert.equal(await guard.canActivate(context(before)),true);
 const reset=randomBytes(32).toString('hex');
 await db.query(`INSERT INTO password_reset_tokens(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '30 minutes')`,[man,createHash('sha256').update(reset).digest('hex')]);
 await auth.resetPassword({token:reset,password:'Synthetic-strong-password-2026!'});
 await assert.rejects(guard.canActivate(context(before)));
 await assert.rejects(guard.canActivate(context(legacy)));
 const logged=await auth.login({email:man+'@example.invalid',password:'Synthetic-strong-password-2026!'});
 assert.equal(await guard.canActivate(context(logged.accessToken)),true);
 const [group]=await db.query(`INSERT INTO communities(owner_id,name,category,invite_code,approval_status) VALUES($1,'Synthetic Security','COMPANY',$2,'APPROVED') RETURNING id`,[driver,randomBytes(12).toString('hex')]);
 for(const id of [driver,man,woman])await db.query(`INSERT INTO community_members(community_id,user_id,status,role) VALUES($1,$2,'APPROVED',$3)`,[group.id,id,id===driver?'ADMIN':'MEMBER']);
 const [vehicle]=await db.query(`INSERT INTO vehicles(owner_id,brand,model,year,color,license_plate,passenger_seats,verification_status) VALUES($1,'Test','Synthetic',2024,'green',$2,3,'VERIFIED') RETURNING id`,[driver,randomBytes(5).toString('hex')]);
 const trips=[];
 for(const exclusive of [false,true]){
  const [trip]=await db.query(`INSERT INTO trips(driver_id,vehicle_id,origin_label,origin,destination_label,destination,route,departure_at,available_seats,contribution,meeting_code,community_id,preferences)
  VALUES($1,$2,'Test A',ST_GeogFromText('POINT(-63.18 -17.78)'),'Test B',ST_GeogFromText('POINT(-63.18 -17.70)'),ST_GeogFromText('LINESTRING(-63.18 -17.78,-63.18 -17.70)'),now()+interval '2 hours',3,0,'0000',$3,$4) RETURNING id`,[driver,vehicle.id,group.id,{womenOnly:exclusive}]);trips.push(trip.id);
 }
 const communities=new CommunitiesService(db);
 const men=await communities.trips(man,group.id),women=await communities.trips(woman,group.id);
 assert.deepEqual(men.map(t=>t.id),[trips[0]]);assert.equal(women.length,2);
 assert.equal(women.find(t=>t.id===trips[1]).womenOnly,true);
 await assert.rejects(communities.trips(outsider,group.id));
 console.log('PASS: real PostgreSQL session revocation, legacy token revocation, login after reset, women-only visibility and community isolation.');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{if(db.isInitialized)await db.destroy();});
