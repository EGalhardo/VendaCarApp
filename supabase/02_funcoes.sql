-- =====================================================================
-- VendaCar App · funcoes de acesso (RPC) — correr DEPOIS de 01_estrutura.sql
-- O app chama estas funcoes com a chave publishable. Nenhuma tabela esta
-- exposta diretamente: e a funcao que decide o que se escreve.
-- =====================================================================

-- registar um dispositivo novo (cria a loja dele)
create or replace function public.vendacar_registar(
  p_device text, p_nome text default null, p_plataforma text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_loja uuid; v_disp text;
begin
  if p_device is null or length(p_device) < 20 then
    raise exception 'device invalido';
  end if;

  select loja_id into v_loja from vendacar_dispositivos where device_id = p_device;
  if v_loja is null then
    insert into vendacar_lojas (nome) values ('A minha loja') returning id into v_loja;
    insert into vendacar_dispositivos (device_id, loja_id, nome, plataforma)
      values (p_device, v_loja, p_nome, p_plataforma);
    insert into vendacar_dados (device_id, loja_id) values (p_device, v_loja);
  else
    update vendacar_dispositivos
       set ultimo_visto = now(),
           nome = coalesce(p_nome, nome),
           plataforma = coalesce(p_plataforma, plataforma)
     where device_id = p_device;
  end if;

  return jsonb_build_object('ok', true, 'loja_id', v_loja, 'device_id', p_device);
end $$;

-- guardar (envia o retrato completo; devolve a versao nova)
create or replace function public.vendacar_guardar(
  p_device text, p_carros jsonb, p_orcamentos jsonb, p_loja jsonb
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_loja uuid; v_versao int; v_quando timestamptz;
begin
  select loja_id into v_loja from vendacar_dispositivos where device_id = p_device;
  if v_loja is null then raise exception 'dispositivo nao registado'; end if;

  update vendacar_dados
     set carros = coalesce(p_carros, '[]'::jsonb),
         orcamentos = coalesce(p_orcamentos, '[]'::jsonb),
         loja = coalesce(p_loja, '{}'::jsonb),
         alterado_em = now(),
         versao = versao + 1
   where device_id = p_device
  returning versao, alterado_em into v_versao, v_quando;

  insert into vendacar_versoes (device_id, loja_id, carros, orcamentos, loja)
    values (p_device, v_loja, p_carros, p_orcamentos, p_loja);

  return jsonb_build_object('ok', true, 'versao', v_versao, 'alterado_em', v_quando);
end $$;

-- ler o que esta na nuvem
create or replace function public.vendacar_ler(p_device text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r vendacar_dados;
begin
  select * into r from vendacar_dados where device_id = p_device;
  if r.device_id is null then return jsonb_build_object('ok', false); end if;
  return jsonb_build_object('ok', true, 'carros', r.carros, 'orcamentos', r.orcamentos,
                            'loja', r.loja, 'versao', r.versao, 'alterado_em', r.alterado_em);
end $$;

-- ultimas versoes (para restaurar no futuro)
create or replace function public.vendacar_historico(p_device text, p_limite int default 10)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  select coalesce(jsonb_agg(v), '[]'::jsonb) into r from (
    select id, criado_em, carros, orcamentos, loja
      from vendacar_versoes where device_id = p_device
     order by criado_em desc limit greatest(1, least(p_limite, 50))
  ) v;
  return jsonb_build_object('ok', true, 'versoes', r);
end $$;

-- so estas funcoes ficam acessiveis a chave publica do app
revoke all on function public.vendacar_registar(text,text,text)  from public;
revoke all on function public.vendacar_guardar(text,jsonb,jsonb,jsonb) from public;
revoke all on function public.vendacar_ler(text) from public;
revoke all on function public.vendacar_historico(text,int) from public;

grant execute on function public.vendacar_registar(text,text,text)      to anon, authenticated;
grant execute on function public.vendacar_guardar(text,jsonb,jsonb,jsonb) to anon, authenticated;
grant execute on function public.vendacar_ler(text)                     to anon, authenticated;
grant execute on function public.vendacar_historico(text,int)           to anon, authenticated;
