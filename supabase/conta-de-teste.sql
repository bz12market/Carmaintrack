-- CONTA DE TESTE (acesso completo, sem pagar no Stripe)
--
-- 0) Antes de tudo, corre o supabase/schema.sql mais recente no SQL Editor
--    (todo o ficheiro). Sem isso, este script avisa e não faz nada.
-- 1) Supabase → Authentication → Users → "Add user" → "Create new user":
--    escreve o email e a palavra-passe e deixa "Auto Confirm User" ligado.
-- 2) Muda o email na linha marcada abaixo e corre este script no SQL Editor.
-- 3) Entra em <endereço da app>/entrar com esse email e palavra-passe.
--    A oficina é criada no primeiro acesso.
--
-- Fica com a subscrição "active" (plano mensal, válida 1 ano) e com o extra
-- "lembretes automáticos por SMS" ativo, para poderes ver todas as opções.
-- (Enviar SMS a sério continua a precisar das variáveis TWILIO_*. O botão
-- "Gerir subscrição e faturas" não funciona: esta conta não tem cliente no Stripe.)
-- Pode ser corrido várias vezes.

do $$
declare
  v_email text := 'o-teu-email@exemplo.pt'; -- <<< MUDA AQUI
  v_id uuid;
begin
  -- A base de dados tem de estar atualizada (colunas do extra, equipa, etc.).
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'subscriptions' and column_name = 'addon_status'
  ) or to_regclass('public.workshop_members') is null or to_regprocedure('public.my_subscription()') is null then
    raise exception 'A base de dados ainda não está atualizada. Corre primeiro o ficheiro supabase/schema.sql (todo) no SQL Editor e depois este script outra vez.';
  end if;

  select id into v_id from auth.users where lower(email) = lower(trim(v_email));
  if v_id is null then
    raise exception 'Não há nenhum utilizador com o email %. Cria-o primeiro em Authentication → Users → Add user.', v_email;
  end if;

  insert into subscriptions (user_id, status, plan, current_period_end, addon_status, addon_period_end)
  values (v_id, 'active', 'mensal', now() + interval '1 year', 'active', now() + interval '1 year')
  on conflict (user_id) do update set
    status = 'active',
    plan = 'mensal',
    current_period_end = excluded.current_period_end,
    cancel_at_period_end = false,
    addon_status = 'active',
    addon_period_end = excluded.addon_period_end,
    updated_at = now();

  raise notice 'Conta de teste pronta: %', v_email;
end $$;

-- Para tirar o acesso mais tarde:
--   delete from subscriptions where user_id = (select id from auth.users where email = 'o-teu-email@exemplo.pt');
