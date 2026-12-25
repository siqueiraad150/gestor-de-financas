-- Padrões só para o insert não precisar enviar os campos do plano (o trigger validate_goal
-- sempre os recalcula; o usuário nem tem permissão de gravá-los).
alter table public.goals
  alter column plan_start_month set default date_trunc('month', current_date)::date,
  alter column plan_total_cents set default 0;

-- Rollback:
-- alter table public.goals alter column plan_start_month drop default, alter column plan_total_cents drop default;
