# Prompt para Claude no Chrome — Migração do modelo de cobrança misto

Acesse o Supabase SQL Editor do projeto **tqoiobbukxpaidndemac** e execute o conteúdo completo do arquivo `supabase/migrations/20261223100000_cobranca_mista.sql` que está no repositório.

O SQL faz o seguinte:
1. Adiciona 4 campos à tabela `resgate`: `tipo`, `faixa`, `valor_cobranca`, `simulado`
2. Adiciona campo `de_teste` à tabela `anunciante` e marca os seeds (sem `auth_user_id`) como de teste
3. Cria funções auxiliares `calcular_faixa()` e `valor_por_faixa()`
4. Reescreve `resgatar_cupom()` para calcular automaticamente tipo/faixa/valor/simulado a cada resgate

Confirme que rodou sem erro.
