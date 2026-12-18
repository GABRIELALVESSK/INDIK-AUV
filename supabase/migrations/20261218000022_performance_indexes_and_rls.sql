Revisão de segurança da otimização de performance que você acabou de fazer:

1. `unstable_cache` em `listCondominiums`: mostre o trecho e confirme que `organizationId` faz parte da CHAVE de cache (keyParts ou argumento da função), e não só da tag. Corrija se não fizer.
2. Informe qual client Supabase roda dentro do `unstable_cache` (não dá para usar cookies() lá). Se for service role/admin, a RLS é ignorada: confirme que o filtro por organization_id está explícito na query e que o valor vem da sessão validada, nunca de parâmetro da requisição.
3. Middleware com `getSession()`: confirme que TODA rota `app/api/*` e server action valida o usuário com `getUser()` (ou `getClaims()`), sem confiar no cookie. Se a versão instalada suportar `supabase.auth.getClaims()`, use-o no middleware no lugar de `getSession()`.
4. Escreva um teste Vitest provando que duas organizações diferentes não compartilham entradas do cache de condomínios, e que a invalidação por tag de uma empresa não afeta a outra.
5. Nas listagens com `.limit(500)`, exiba um aviso na UI quando o limite for atingido ("Exibindo os 500 mais recentes") ou implemente paginação.
6. Rode typecheck, lint e test e liste o que mudou.