"""Rehearse pg_dump, pg_restore, both candidates and concurrent writes without a DSN."""
from pathlib import Path
from tempfile import TemporaryDirectory
import os
import subprocess as sp
import time

ROOT = Path(__file__).resolve().parents[2]
A, B, SITE, STOCK, MOVE1, MOVE2 = [f'00000000-0000-4000-8000-{i:012d}' for i in range(1,7)]
TABLES = """chantiers clients devis_docs factures factures_client stocks materiaux mouvements
bl_items ct_docs conducteur_pins notes_chantier employees time_entries activity_log""".split()
EXTRA = 'company_users bp_v2_prospects bp_v2_alert_settings bp_v2_alert_runs'.split()
PSQL = ['psql','-X','-qAt','-v','ON_ERROR_STOP=1','-v','VERBOSITY=verbose']


def run(*args, sql=None, error=None):
    p = sp.run(args, env=env, input=sql, text=True, capture_output=True, timeout=40)
    if error:
        if not p.returncode or error not in p.stderr:
            raise RuntimeError(f'Expected {error}, received {p.stderr}')
    elif p.returncode:
        raise RuntimeError(p.stderr)
    return p.stdout.strip()


def query(sql, db='restored', error=None):
    return run(*PSQL, '-d', db, sql=sql, error=error)


def actor(user):
    return f"set test.identity='{user}'; set role authenticated;"


def race(first, second, expected):
    # Hold the first transaction open until the other backend actually waits on it.
    with sp.Popen([*PSQL,'-d','restored'], env=env, text=True, stdin=sp.PIPE,
                  stdout=sp.PIPE, stderr=sp.PIPE) as writer:
        writer.stdin.write(f"begin; {actor(A)} {first}\n\\echo READY\n")
        writer.stdin.flush()
        for line in writer.stdout:
            if line.strip() == 'READY':
                break
        else:
            raise RuntimeError(writer.stderr.read())
        with sp.Popen([*PSQL,'-d','restored','-c',actor(A)+second],
                      env=dict(env, PGAPPNAME='bp_competitor'), text=True,
                      stdout=sp.PIPE, stderr=sp.PIPE) as other:
            try:
                for _ in range(80):
                    if query("select 1 from pg_stat_activity where application_name='bp_competitor' and wait_event_type='Lock'") == '1':
                        break
                    if other.poll() is not None:
                        raise RuntimeError(other.stderr.read())
                    time.sleep(.025)
                else:
                    raise RuntimeError('No concurrent lock observed')
            finally:
                _, err = writer.communicate('commit;\n',timeout=10)
            if writer.returncode:
                raise RuntimeError(err)
            _, err = other.communicate(timeout=10)
            if other.returncode == 0 or expected not in err:
                raise RuntimeError(f'Expected {expected}, received {err}')
    print('Concurrent write blocked as expected', expected)


def exercise(root):
    for db in ('original','restored'):
        run('createdb',db)
    setup = ''.join(f'create table {t}(id uuid primary key default gen_random_uuid(),user_id uuid not null,marker text); alter table {t} enable row level security;' for t in TABLES+EXTRA)
    setup += (ROOT/'tests/database/base.sql').read_text()
    setup += ''.join(f'grant select,insert,update,delete on {t} to authenticated; create policy fixture on {t} to authenticated using(true) with check(true);' for t in TABLES)
    query(setup,'original')
    for name in ('01_membership_guard','02_ai_metering','03_billing_events','05_expiry_private_photos'):
        query((ROOT/f'supabase/integral/{name}.sql').read_text(),'original')
    query(f"""
      insert into auth.users values ('{A}'),('{B}');
      insert into settings(user_id,plan,subscription_status) values ('{A}','integral','active'),('{B}','integral','active');
      insert into chantiers(id,user_id,nom) values ('{SITE}','{A}','Fixture');
      insert into stocks(id,user_id,libelle,qte,unite,prix_achat) values ('{STOCK}','{A}','Enduit',8,'kg',3);
      insert into factures_client(user_id,numero) values ('{A}','OLD'),('{B}','OLD');
      insert into bl_items(chantier_id,user_id,designation) values ('{SITE}','{A}','Historique');
    """,'original')
    dump = root/'fixture.dump'
    run('pg_dump','-Fc','-f',str(dump),'original')
    run('pg_restore','--single-transaction','--exit-on-error','-d','restored',str(dump))
    checks = ' union all '.join(f"select '{t}',md5(coalesce(string_agg(to_jsonb(x)::text,',' order by to_jsonb(x)::text),'')) from {t} x" for t in TABLES+['settings','auth.users','storage.buckets'])
    baseline = query(checks,'original')
    assert query(checks) == baseline
    print('Logical restore verified across 18 fixture tables')
    def migration(name, error=None):
        query((ROOT/f'supabase/excellence/{name}.sql').read_text(),error=error)
    invoice = lambda user,num: f"insert into factures_client(user_id,numero) values ('{user}','{num}');"
    query(invoice(A,' OLD '))
    migration('20261216_invoice_number','23505')
    assert query("select count(*) from factures_client") == '3'
    query("delete from factures_client where numero=' OLD '")
    assert query(checks) == baseline
    migration('20261216_invoice_number')
    migration('20261216_field')
    assert query(actor(B)+'select count(*) from stocks') == '0'
    assert query(actor(A)+'select count(*) from bl_items where pu is null and livre is null') == '1'
    race(invoice(A,'NEW'),invoice(A,' NEW '),'23505')
    query(actor(B)+invoice(B,'NEW'))
    move = lambda mid: f"select bp_move_stock('{STOCK}','{mid}',8,-3,'{SITE}','test',true);"
    race(move(MOVE1),move(MOVE2),'STOCK_CHANGED')
    query(actor(A)+f"delete from chantiers where id='{SITE}'",error='SITE_HAS_HISTORY')
    def verify():
        assert query("select qte from stocks") == '5'
        assert query("select count(*) from mouvements") == '1'
        assert query(f"select count(*) from bl_items where mouvement_id='{MOVE1}' and pu=3") == '1'
        assert query("select count(*) from factures_client") == '4'
    verify()
    migration('rollback_field')
    migration('rollback_invoice_number')
    verify()
    assert query("select count(*) from pg_proc where proname='bp_move_stock'") == '0'
    assert query("select to_regclass('public.bp_invoice_number_per_owner') is null") == 't'
    migration('20261216_invoice_number')
    migration('20261216_field')
    verify()
    assert query(checks,'original') == baseline
    print('Rollback, reapplication and unchanged source verified')


if __name__ == '__main__':
    if not __debug__:
        raise RuntimeError('Assertions required')
    with TemporaryDirectory(prefix='bp-pg-',dir='/tmp') as tmp:
        root = Path(tmp)
        env = {k:v for k,v in os.environ.items() if k in ('PATH','LD_LIBRARY_PATH')}
        env.update(PGHOST=tmp, PGUSER='postgres', PGOPTIONS='-c statement_timeout=15000', LC_ALL='C')
        data = str(root/'data')
        print(run('postgres','--version'))
        run('initdb','-D',data,'-U','postgres','--no-locale','-E','UTF8','--auth-local=trust','--auth-host=reject')
        run('pg_ctl','-D',data,'-l',str(root/'server.log'),'-o',f"-k {tmp} -c listen_addresses='' -c jit=off",'-w','start')
        try:
            exercise(root)
        finally:
            run('pg_ctl','-D',data,'-m','fast','-w','stop')
