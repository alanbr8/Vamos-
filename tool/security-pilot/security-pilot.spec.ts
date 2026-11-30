import { Test } from '@nestjs/testing';
import { INestApplication, UnauthorizedException, ValidationPipe } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { DataSource } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { ApiController } from './api.controller';
import { ApiService } from './api.service';
import { CommunitiesService } from './communities.service';
import { accountTracker } from './auth-throttle';

describe('Session revocation',()=>{
 const jwt=new JwtService({secret:'local-test-key-not-a-production-secret',signOptions:{expiresIn:'7d'}});
 const context=(token:string)=>({switchToHttp:()=>({getRequest:()=>({headers:{authorization:`Bearer ${token}`}})})}) as any;
 it('invalidates both legacy and new JWTs after a password reset',async()=>{
  let version=0;let hash='';
  const query=jest.fn(async(sql:string,params:any[])=>{
   if(sql.includes('SELECT id,user_id'))return [{id:'reset',userId:'user'}];
   if(sql.startsWith('UPDATE users SET password_hash')){hash=params[1];version++;return [];}
   if(sql.startsWith('UPDATE password_reset_tokens'))return [];
   if(sql.startsWith('SELECT id,session_version'))return [{id:'user',session_version:version}];
   return [];
  });
  const db={query,transaction:async(fn:Function)=>fn({query})} as never;
  const guard=new JwtAuthGuard(jwt,db);
  const legacy=await jwt.signAsync({sub:'user'}),prior=await jwt.signAsync({sub:'user',sv:0});
  await expect(guard.canActivate(context(legacy))).resolves.toBe(true);
  await new AuthService(db,jwt).resetPassword({token:'local-recovery-token-for-test-only',password:'New-local-password!'});
  expect(await bcrypt.compare('New-local-password!',hash)).toBe(true);
  await expect(guard.canActivate(context(legacy))).rejects.toBeInstanceOf(UnauthorizedException);
  await expect(guard.canActivate(context(prior))).rejects.toBeInstanceOf(UnauthorizedException);
  await expect(guard.canActivate(context(await jwt.signAsync({sub:'user',sv:1})))).resolves.toBe(true);
 });
 it('issues new administrator sessions for thirty minutes with the current version',async()=>{
  const user={id:'admin',role:'ADMIN',session_version:3,password_hash:await bcrypt.hash('Correct-password!',4)};
  const service=new AuthService({query:async()=>[user]} as never,jwt);
  const response=await service.login({email:'admin@example.invalid',password:'Correct-password!'});
  const claims=jwt.verify(response.accessToken);
  expect(claims.sv).toBe(3);expect(claims.exp-claims.iat).toBe(1800);
 });
 it.each([-1,'0',null])('rejects malformed session version %s',async sv=>{
  const db={query:jest.fn()} as never;
  await expect(new JwtAuthGuard(jwt,db).canActivate(context(await jwt.signAsync({sub:'user',sv})))).rejects.toBeInstanceOf(UnauthorizedException);
 });
});

describe('Authentication HTTP limits',()=>{
 let app:INestApplication;let base:string;let calls=0;
 beforeAll(async()=>{
  const module=await Test.createTestingModule({imports:[ThrottlerModule.forRoot([
   {name:'ip',ttl:60000,limit:60},
   {name:'account',ttl:60000,limit:8,getTracker:accountTracker},
  ])],controllers:[ApiController],providers:[ThrottlerGuard,{provide:ApiService,useValue:{}},{provide:AuthService,useValue:{login:async()=>{calls++;throw new UnauthorizedException();},requestPasswordReset:async()=>({message:'synthetic'})}}]}).overrideGuard(JwtAuthGuard).useValue({canActivate:()=>true}).compile();
  app=module.createNestApplication({logger:false});(app as any).useBodyParser('json',{limit:'2mb',inflate:false});app.useGlobalPipes(new ValidationPipe({whitelist:true,forbidNonWhitelisted:true,transform:true}));
  await app.listen(0,'127.0.0.1');base=await app.getUrl();
 });
 afterAll(async()=>{await app?.close();});
 const post=async(route:string,email:string)=>{const r=await fetch(base+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(route.includes('login')?{email,password:'Wrong-password!'}:{email})});await r.text();return r.status;};
 it('blocks the ninth login attempt even when the email case changes',async()=>{
  for(let i=0;i<8;i++)expect(await post('/auth/login',i%2?'CASE@example.invalid':'case@example.invalid')).toBe(401);
  expect(await post('/auth/login','case@example.invalid')).toBe(429);expect(calls).toBe(8);
  expect(await post('/auth/login','another@example.invalid')).toBe(401);
 });
 it('limits recovery without sending an email',async()=>{
  for(let i=0;i<3;i++)expect(await post('/auth/forgot-password','recover@example.invalid')).toBe(201);
  expect(await post('/auth/forgot-password','recover@example.invalid')).toBe(429);
 });
 it('rejects compressed JSON bodies before auth processing',async()=>{
  const {gzipSync}=await import('node:zlib');
  const r=await fetch(base+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json','Content-Encoding':'gzip'},body:gzipSync('{"email":"a@example.invalid","password":"secret"}')});
  // This application is configured like main.ts after initialization below.
  await r.text();expect(r.status).toBe(415);
 });
});

describe('Community visibility and exports',()=>{
 it('emits the same women-only condition in community listings',async()=>{
  const query=jest.fn().mockResolvedValueOnce([{allowed:true}]).mockResolvedValueOnce([]);
  await new CommunitiesService({query} as never).trips('viewer','community');
  const sql=query.mock.calls[1][0];
  expect(sql).toContain("viewer.gender='FEMALE'");expect(sql).toContain("u.gender='FEMALE'");
  expect(sql).toContain('AS "womenOnly"');
 });
 it.each(['=1+1','+1','-1','@SUM(A1)','  =1+1','＝1+1'])('neutralizes spreadsheet formula prefix %s',value=>{
  const js=readFileSync(resolve(__dirname,'../../admin/app.js'),'utf8').split('\n').find(l=>l.startsWith('function csvCell'))!;
  const result=runInNewContext(`${js};csvCell(input)`,{input:value});
  expect(result).toBe(`"\t${value}"`);
 });
 it('preserves ordinary CSV text and quotes',()=>{
  const js=readFileSync(resolve(__dirname,'../../admin/app.js'),'utf8').split('\n').find(l=>l.startsWith('function csvCell'))!;
  expect(runInNewContext(`${js};csvCell('Centro "A"')`)).toBe('"Centro ""A"""');
 });
});
