-- "Clínica São José" vira "clinica sao jose"
create function sem_acento(texto text) returns text language sql immutable as $$
    select lower(regexp_replace(normalize(texto, NFD), '[\u0300-\u036f]', '', 'g'))
$$;

-- Verdadeiro se todas as palavras procuradas aparecem no texto, em qualquer ordem
create function busca_em(texto text, procura text) returns boolean language sql immutable as $$
    select bool_and(position(palavra in sem_acento(texto)) > 0)
    from regexp_split_to_table(trim(sem_acento(procura)), '\s+') as palavra
$$;
