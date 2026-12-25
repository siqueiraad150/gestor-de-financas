-- generate_from é sempre calculado pelo trigger private.validate_recurrence (o cliente não tem
-- grant nessa coluna). O default só torna a coluna opcional no insert da API/tipos gerados.
alter table public.recurrences alter column generate_from set default current_date;

-- ROLLBACK: alter table public.recurrences alter column generate_from drop default;
