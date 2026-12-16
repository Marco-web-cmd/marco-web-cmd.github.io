import {PGlite} from '@electric-sql/pglite';
import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const db=new PGlite();
const sql=path=>db.exec(readFileSync(new URL(path,import.meta.url),'utf8'));
const query=async (statement,params=[])=>(await db.query(statement,params)).rows;
const tables=['chantiers','clients','devis_docs','factures','factures_client','stocks','materiaux','mouvements',
  'bl_items','ct_docs','conducteur_pins','notes_chantier','employees','time_entries','activity_log'];
const sensitive=['employees','factures','factures_client','devis_docs','activity_log'];
const [A,B,admin,member,viewer]=[1,2,3,4,5].map(i=>'00000000-0000-4000-8000-00000000000'+i);
const auth=async id=>{
  await db.exec('reset role');
  await query("select set_config('test.identity',$1,false)",[id]);
  await db.exec('set role authenticated');
};
const denied=action=>assert.rejects(action,{code:'42501'});
const numberMigration='../../supabase/excellence/20261216_invoice_number.sql';
before(async()=>{
  for(const name of [...tables,'company_users','bp_v2_prospects','bp_v2_alert_settings','bp_v2_alert_runs']){
    await db.exec(`create table ${name}(id uuid primary key default gen_random_uuid(),user_id uuid not null,marker text);
      alter table ${name} enable row level security;`);
  }
  await sql('base.sql');
  // Deliberately permissive baseline isolates the effect of the real restrictive rules.
  for(const name of tables)await db.exec(`grant select,insert,update,delete on ${name} to authenticated;
    create policy fixture on ${name} to authenticated using(true) with check(true);`);
  for(const file of ['01_membership_guard','02_ai_metering','03_billing_events','05_expiry_private_photos'])
    await sql('../../supabase/integral/'+file+'.sql');
  await sql('../../migrations/refonte-product-links.sql');
  await sql('../../migrations/refonte-quote-client-identity.sql');
  await sql(numberMigration);
  await sql('../../supabase/excellence/20261216_field.sql');
  for(const id of [A,B,admin,member,viewer])await query('insert into auth.users values ($1)',[id]);
  for(const id of [A,B])await query("insert into settings values($1,'integral','active',current_date+30,'fixture',null)",[id]);
  for(const [id,role] of [[admin,'admin'],[member,'member'],[viewer,'viewer']])
    await query("insert into team_members(owner_id,member_user_id,status,role,member_email) values($1,$2,'active',$3,$4)",[A,id,role,role+'@example.test']);
});
after(async()=>db.close());
for (const name of tables)test(name+' · CRUD A/B, admin, member, viewer and ownership changes',async()=>{
  await db.exec('reset role');
  await query(`insert into ${name}(user_id,marker) values ($1,'ref'),($2,'ref')`,[A,B]);
  for(const id of [A,B,admin,member,viewer]){
    const own=id===B?B:A,other=own===A?B:A;
    const read=[A,B,admin].includes(id)||!sensitive.includes(name);
    const write=read&&id!==viewer;
    await auth(id);
    assert.deepEqual(await query(`select user_id from ${name} where marker='ref'`),read?[{user_id:own}]:[]);
    for(const user of [own,other]){
      const allowed=write&&user===own;
      const insert=()=>query(`insert into ${name}(user_id,marker) values ($1,'new') returning id`,[user]);
      if(allowed)assert.equal((await insert()).length,1);else await denied(insert);
      const change=await query(`update ${name} set marker='ref' where marker='ref' and user_id=$1 returning id`,[user]);
      assert.equal(change.length,Number(allowed));
      if(allowed)await denied(()=>query(`update ${name} set user_id=$1 where marker='ref'`,[other]));
      const deleted=await query(`delete from ${name} where user_id=$1 and marker=$2 returning id`,[user,allowed?'new':'ref']);
      assert.equal(deleted.length,Number(allowed));
    }
  }
});
test('private photos · path, team and read-only rights',async()=>{
  const path='v2/'+A+'/test.jpg';
  await auth(member);
  await query("insert into storage.objects(bucket_id,name) values('photos',$1)",[path]);
  for(const id of [B,viewer]){
    await auth(id);
    assert.equal((await query('select * from storage.objects')).length,Number(id===viewer));
    await denied(()=>query("insert into storage.objects(bucket_id,name) values('photos',$1)",[path]));
    assert.equal((await query('delete from storage.objects returning id')).length,0);
  }
  await auth(A);
  await denied(()=>query("update storage.objects set name='invalid'"));
  assert.equal((await query('delete from storage.objects returning id')).length,1);
});
test('client + quote + site RPC · cent rounding, rollback, tenant link',async()=>{
  await auth(A);
  const payload={client:'Client test',client_selection:'new',numero:'D-01',lignes:[{desc:'Peinture',qte:1.005,pu:10}],tva_pct:10};
  const create=data=>query('select bp_create_quote($1::jsonb) as result',[JSON.stringify(data)]);
  const [{result:{devis,chantier,client}}]=await create(payload);
  assert.equal(devis.total_ht,10.05);assert.equal(devis.total_tva,1.01);assert.equal(chantier.devis,11.06);
  assert.equal(devis.client_id,client.id);assert.equal(chantier.client_id,client.id);
  await assert.rejects(()=>create(payload),/existe déjà/);
  await auth(B);
  await assert.rejects(()=>create({...payload,client_selection:'selected',client_id:client.id}),/correspond/);
  assert.equal((await query("select * from chantiers where nom='Client test'")).length,0);
});
test('invoice number · uniqueness per owner, rollback and reapply',async()=>{
  for(const id of [A,B]){
    await auth(id);
    const insert=n=>query('insert into factures_client(user_id,numero) values($1,$2)',[id,n]);
    await insert('F-01');
    await assert.rejects(()=>insert(' F-01 '),{code:'23505'});
  }
  await db.exec('reset role');
  await sql('../../supabase/excellence/rollback_invoice_number.sql');
  assert.equal((await query("select to_regclass('bp_invoice_number_per_owner') as idx"))[0].idx,null);
  await sql(numberMigration);
});
test('AI reservations · shared cap, viewer refusal, settlement once, service role only',async()=>{
  await auth(member);
  const reserve=id=>query('select bp_ai_reserve($1,10000) as r',[id]).then(rows=>rows[0].r);
  await denied(()=>reserve(member));
  await db.exec('set role service_role');
  assert.equal((await reserve(viewer)).reason,'membership');
  const booking=await reserve(member);
  assert.equal(booking.remaining_micro,5990000);
  assert.equal((await reserve(A)).remaining_micro,5980000);
  for(const expected of [true,false])assert.equal((await query("select bp_ai_settle($1,500,'completed',10,5) as done",[booking.id]))[0].done,expected);
});
test('field orders · new columns, team access and deletion of an empty site only',async()=>{
  await auth(A);
  const site=async()=> (await query("insert into chantiers(user_id,nom) values ($1,'Rénovation') returning id",[A]))[0].id;
  const empty=await site(),used=await site(),hidden=await site();
  await query("insert into time_entries(user_id,chantier_id) values ($1,$2)",[A,hidden]);
  await auth(member);
  await query("insert into bl_items(user_id,chantier_id,type,reference,pu,livre) values ($1,$2,'commande','REF',4.01,false)",[A,used]);
  assert.equal((await query("delete from chantiers where id=$1 returning id",[empty])).length,1);
  for(const id of [used,hidden]){
    await assert.rejects(()=>query("delete from chantiers where id=$1",[id]),{code:'23503'});
  }
  assert.equal((await query("select * from bl_items where chantier_id=$1",[used])).length,1);
  await auth(B);
  assert.equal((await query("select * from bl_items where chantier_id=$1",[used])).length,0);
});
test('stock · atomic ticket, stale version, duplicate movement, precision, A/B and rollback',async()=>{
  await auth(A);
  const [{id:stock}]=await query("insert into stocks(user_id,libelle,qte,unite,prix_achat) values ($1,'Peinture',8,'L',2.50) returning id",[A]);
  const [{id:site}]=await query("insert into chantiers(user_id,nom) values ($1,'Peinture test') returning id",[A]);
  const move=(expected,delta,id=crypto.randomUUID(),ticket=true,project=site)=>query(
    "select bp_move_stock($1,$2,$3,$4,$5,'essai',$6) as result",[stock,id,expected,delta,project,ticket]);
  await auth(B);
  const [{id:other}]=await query("insert into chantiers(user_id,nom) values ($1,'Autre') returning id",[B]);
  await assert.rejects(()=>move(8,-1));
  await auth(viewer);await assert.rejects(()=>move(8,-1));
  await auth(member);
  await assert.rejects(()=>move(8,-1,undefined,true,other),/INVALID_SITE/);
  const key=crypto.randomUUID();
  const [{result:{stock:s,movement:m,ticket:t}}]=await move(8,-2.125,key);
  assert.equal(s.qte,5.875);assert.equal(m.qte,2.125);assert.equal(t.mouvement_id,m.id);assert.equal(t.pu,2.5);
  assert.equal(t.user_id,A);assert.equal(t.created_by,member);
  await assert.rejects(()=>move(8,-1),/STOCK_CHANGED/);
  await assert.rejects(()=>move(5.875,-1,key),{code:'23505'});
  await assert.rejects(()=>move(5.875,-6),/INSUFFICIENT_STOCK/);
  await assert.rejects(()=>move(5.875,-0.0001),/INVALID_MOVEMENT/);
  const conflict=crypto.randomUUID();
  await query('insert into bl_items(id,user_id) values($1,$2)',[conflict,A]);
  await assert.rejects(()=>move(5.875,-2,conflict),{code:'23505'});
  assert.equal((await query("select * from mouvements where id=$1",[conflict])).length,0);
  const [delivery]=await move(5.875,2.125,undefined,false,null);
  assert.equal(delivery.result.stock.qte,8);
  assert.equal(delivery.result.ticket,null);
  await db.exec('reset role');
  await sql('../../supabase/excellence/rollback_field.sql');
  assert.equal((await query("select * from bl_items where mouvement_id=$1",[key])).length,1);
  assert.equal((await query("select * from pg_proc where proname='bp_move_stock'")).length,0);
  await sql('../../supabase/excellence/20261216_field.sql');
});
test('billing events · trial, expiry, failure, renewal, replay and cancellation retain data',async()=>{
  await db.exec('reset role');
  await query("update settings set subscription_status='trial',trial_ends_at=current_date where user_id=$1",[B]);
  await auth(B);
  await query("insert into stocks(user_id,marker) values($1,'keep')",[B]);
  const event=(active,at)=>query("select bp_integral_billing_apply($1,'fixture','sub-test',$2,$3,$4)",[B,active,'test-'+at,at]);
  await denied(()=>event(true,10));
  await db.exec('reset role');
  await query('update settings set trial_ends_at=current_date-1 where user_id=$1',[B]);
  for(const [active,at,writable] of [[false,0,false],[true,10,true],[false,20,false],[true,30,true],[false,20,true],[false,25,true],[false,40,false]]){
    if(at){await db.exec('set role service_role');await event(active,at);}
    await auth(B);
    assert.equal((await query("select * from stocks where marker='keep'")).length,1);
    assert.equal((await query("update stocks set marker='keep' where marker='keep' returning id")).length,Number(writable));
  }
});
