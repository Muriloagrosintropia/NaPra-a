# NaPraça — Documentação Completa do Sistema

## Visão geral

**NaPraça** é uma plataforma de cupons de desconto comunitária que conecta comércios e prestadores de serviço locais aos moradores de suas comunidades. O primeiro piloto acontece em Serra Grande, Uruçuca-BA.

A proposta é simples: comerciantes cadastram seus produtos/serviços com descontos exclusivos; moradores da comunidade geram cupons e resgatam presencialmente nas lojas, fortalecendo a economia local.

**URL de produção:** https://napraca-psi.vercel.app

**Repositório:** https://github.com/Muriloagrosintropia/NaPra-a

---

## Stack tecnológica

| Camada | Tecnologia |
|--------|-----------|
| Frontend | Next.js 16.5.3 (App Router), TypeScript, Tailwind CSS |
| Backend / banco | Supabase (PostgreSQL com RLS, Auth, Storage) |
| Autenticação | Supabase Auth (email + senha) |
| Deploy | Vercel (auto-deploy via push no main) |
| Segurança | Row Level Security (RLS), security definer functions, bcrypt para PINs |

---

## Perfis de usuário

### 1. Visitante (não autenticado)
- Acessa a landing page pública (`/`)
- Navega pelos perfis das lojas (`/loja/[id]`)
- Vê produtos, preços, descontos e avaliações
- Não pode gerar cupons (redirecionado ao login)
- Pode acessar a página "Quero anunciar" (`/anunciar`)

### 2. Cliente (autenticado)
- Faz login/registro com email e senha (`/login`)
- Completa cadastro com nome, telefone e comunidade (`/cadastro`)
- Navega pelas lojas com busca e filtro por categoria (`/lojas`)
- Gera cupons na página da loja (1 cupom por loja por mês)
- Visualiza seus cupons ativos com contagem regressiva (`/cupons`)
- Resgata cupons na loja com código + PIN do comerciante (`/resgatar`)
- Avalia a experiência após o resgate (1-5 estrelas + comentário)
- Copia código do cupom com um clique

### 3. Anunciante / Comerciante (autenticado, com estabelecimento)
- Pode se cadastrar via self-service (`/anunciar/cadastro`)
- Ou ser cadastrado por um administrador via SQL
- Acessa painel com métricas do negócio (`/painel`)
- Gerencia produtos e serviços com preços e descontos individuais (`/painel/produtos`)
- Pode ter múltiplos estabelecimentos na mesma conta (período de teste)
- Recebe um PIN de 4 dígitos para validar resgates
- Pode ser marcado como "destaque" (publicidade paga)

---

## Funcionalidades detalhadas

### Landing page pública (`/`)
- Hero com chamada para ação
- Seção "Como funciona" (3 passos)
- Carrossel de parceiros em destaque (1 card por vez, rotação automática a cada 20s, arraste manual, bolinhas indicadoras)
- Campo de busca livre (nome, categoria, descrição)
- Filtro por categorias (chips horizontais com scroll)
- Grid de todos os parceiros
- Botão "Quero anunciar" no header e antes do footer
- Botão "Entrar" no header

### Página de lojas autenticada (`/lojas`)
- Mesmo layout da landing, com navegação autenticada
- Campo de busca + filtro por categorias
- Carrossel de destaques
- Cards das lojas ordenados por nota média (melhores primeiro)
- Clique no card abre perfil da loja

### Perfil da loja (`/loja/[id]`)
- Nome, categoria, descrição, endereço, telefone, Instagram
- Nota média e total de avaliações
- Lista de produtos/serviços com:
  - Nome e descrição
  - Preço original
  - Badge de desconto individual (ex: "10% OFF")
  - Preço com cupom calculado
  - Botão "Gerar cupom"
- Ao gerar cupom: mostra código com botão de copiar
- Avaliações dos clientes (últimas 20)
- Funciona para visitantes (botão redireciona ao login) e clientes logados

### Meus cupons (`/cupons`)
- Lista de cupons do cliente, mais recentes primeiro
- Para cada cupom: nome do produto, preço, desconto, preço com cupom
- Código com botão de copiar
- Contagem regressiva até expiração (72h)
- Status visual (emitido, resgatado, expirado)
- Auto-refresh da contagem a cada minuto

### Resgatar cupom (`/resgatar`)
- Formulário em 2 passos:
  1. Código do cupom (digitado pelo cliente)
  2. PIN da loja (4 dígitos, fornecido pelo comerciante)
- Após resgate bem-sucedido:
  - Resumo financeiro (preço original, desconto, valor final)
  - Formulário de avaliação (1-5 estrelas + comentário opcional)
  - Seção "Conheça também" com outros parceiros em destaque
  - Botão "Resgatar outro cupom" para limpar e recomeçar

### Painel do anunciante (`/painel`)
- Seletor de estabelecimento (dropdown, quando há múltiplos)
- Cards de métricas:
  - Cupons emitidos no mês
  - Cupons resgatados no mês
  - Taxa de conversão
- Resumo financeiro:
  - Valor total movimentado
  - Desconto total concedido
- Nota média e total de avaliações
- Histórico mensal

### Gestão de produtos (`/painel/produtos`)
- Seletor de estabelecimento
- Lista de produtos ativos com preço e desconto
- Botão de remover produto
- Formulário para adicionar produto:
  - Nome (obrigatório)
  - Descrição
  - Preço em R$
  - Desconto individual (1% a 50%)

### Self-service para anunciantes (`/anunciar`)
- Página informativa com:
  - Como funciona a plataforma
  - Planos e preços (3 meses grátis, depois R$ 49,90/mês)
  - Regras da plataforma
  - CTA "Quero anunciar no NaPraça"
- Formulário de cadastro multi-etapa (`/anunciar/cadastro`):
  1. Criação de conta (email + senha)
  2. Dados do negócio (nome, categoria, descrição, telefone, Instagram, endereço)
  3. Aceite dos termos
  - Exibe PIN ao final do cadastro

---

## Categorias de negócios

10 categorias com ~5 perfis iniciais cada (50 total):

1. Alimentação
2. Arte e Cultura
3. Bem-Estar e Terapias
4. Beleza e Estética
5. Educação e Cursos
6. Esportes
7. Moda e Artesanato
8. Natureza e Ecoturismo
9. Saúde
10. Turismo e Hospedagem

---

## Modelo de dados (principais tabelas)

| Tabela | Função |
|--------|--------|
| `comunidade` | Comunidades atendidas (Serra Grande é a primeira) |
| `anunciante` | Comerciantes/prestadores com perfil, contato, nota, plano |
| `anunciante_produto` | Produtos/serviços com preço e desconto individual |
| `anunciante_foto` | Fotos do estabelecimento |
| `anunciante_pin` | PIN hasheado (bcrypt) para validação de resgate |
| `tentativa_pin` | Rate limiting de tentativas de PIN |
| `cliente` | Perfil do cliente (nome, telefone, comunidade) |
| `cupom` | Cupons emitidos (código, produto, preço, status, validade 72h) |
| `resgate` | Registros de resgate vinculados a cupom |
| `avaliacao` | Notas e comentários pós-resgate |

### Campos importantes do anunciante
- `auth_user_id` — vínculo com Supabase Auth (permite self-service)
- `plano` — trial / pago
- `teste_inicio` — data de início do trial de 3 meses
- `destaque` — boolean para publicidade paga
- `nota_media` / `total_avaliacoes` — atualizados via trigger
- `percentual_desconto` — desconto padrão (sobrescrito pelo produto)

### Campos importantes do cupom
- `codigo` — 10 caracteres alfanuméricos, único
- `produto_id`, `produto_nome`, `produto_preco` — snapshot do produto no momento da emissão
- `emitido_em` — controla validade de 72h
- `status` — emitido / resgatado / expirado

---

## Regras de negócio

1. **1 cupom por loja por mês** — cliente não pode gerar outro cupom para o mesmo anunciante no mesmo mês
2. **Validade de 72h** — cupom expira 72 horas após emissão
3. **Desconto por produto** — cada produto tem seu percentual (1-50%), sobrescrevendo o desconto padrão da loja
4. **Resgate com PIN** — apenas código + PIN de 4 dígitos (o cliente digita na frente do comerciante)
5. **Rate limiting de PIN** — máximo de tentativas por período para evitar força bruta
6. **Avaliação pós-resgate** — opcional, 1-5 estrelas + comentário
7. **Nota média automática** — trigger no banco atualiza nota do anunciante
8. **Trial de 3 meses** — anunciante começa grátis, depois paga R$ 49,90/mês
9. **Múltiplos estabelecimentos** — permitido durante período de teste

---

## Segurança

- **Row Level Security (RLS)** em todas as tabelas
- **Security definer functions** para operações críticas:
  - `emitir_cupom()` — validações de limite mensal, 72h, snapshot do produto
  - `resgatar_cupom()` — validação de código + PIN com bcrypt
  - `avaliar_resgate()` — só permite avaliar resgate próprio
  - `cadastrar_anunciante()` — cria anunciante vinculado ao auth user
  - `dashboard_anunciante()` — retorna métricas apenas do próprio anunciante
- **PINs hasheados** com pgcrypto/bcrypt (nunca armazenados em texto plano)
- **Middleware Next.js** protege rotas autenticadas
- **Trigger de proteção** impede alteração de campos sensíveis do cliente

---

## Fluxo do usuário

### Cliente
```
Landing page → Login/Registro → Completar cadastro
→ Navegar lojas (busca/filtro) → Abrir perfil da loja
→ Escolher produto → Gerar cupom → Copiar código
→ Ir à loja → Resgatar (código + PIN) → Avaliar
```

### Anunciante (self-service)
```
Landing page → "Quero anunciar" → Ler planos/regras
→ Cadastrar conta + dados do negócio → Receber PIN
→ Login → Painel (métricas) → Gerenciar produtos
→ Validar cupons dos clientes com PIN
```

---

## Navegação

| Rota | Acesso | Descrição |
|------|--------|-----------|
| `/` | Público | Landing page |
| `/loja/[id]` | Público | Perfil do anunciante |
| `/anunciar` | Público | Info para anunciantes |
| `/anunciar/cadastro` | Público | Cadastro self-service |
| `/login` | Público | Login/registro |
| `/cadastro` | Autenticado | Completar perfil de cliente |
| `/lojas` | Autenticado | Lista de lojas com busca/filtro |
| `/cupons` | Autenticado | Meus cupons |
| `/resgatar` | Autenticado | Resgatar cupom |
| `/painel` | Autenticado (anunciante) | Dashboard do anunciante |
| `/painel/produtos` | Autenticado (anunciante) | Gestão de produtos |

---

## Identidade visual

- **Nome:** NaPraça (Na em preto, Praça em verde #39d353)
- **Tagline:** "cupons de sua comunidade"
- **Cores principais:** verde fluorescente (#39d353), marrom (#4a2c14), preto
- **Tipografia:** Inter (Google Fonts)
- **Estilo:** clean, mobile-first, natureza e comunidade

---

## Infraestrutura

- **Frontend:** Vercel (deploy automático via push em `main`)
- **Backend:** Supabase (projeto `tqoiobbukxpaidndemac`)
- **Domínio atual:** napraca-psi.vercel.app
- **Banco:** PostgreSQL 15 (Supabase)
- **Storage:** Supabase Storage (logos, fotos — preparado, ainda não em uso ativo)

---

## Estado atual (23/12/2026)

- Plataforma funcional em produção no Vercel
- ~50 estabelecimentos cadastrados (seed) em 10 categorias
- Self-service para anunciantes funcionando
- Todos os PINs definidos como `0000` para período de teste
- Múltiplos estabelecimentos por conta habilitados
- Sistema pronto para testes com usuários reais em Serra Grande

---

## Pontos para avaliação e melhoria

### UX/UI
- Não há upload de logo/fotos funcionando (campos existem, interface não implementada)
- Sem dark mode
- Sem PWA / notificações push
- Sem compartilhamento de cupom via WhatsApp

### Funcionalidades pendentes
- Painel administrativo (gerenciar comunidades, anunciantes, métricas globais)
- Controle de expiração de trial (3 meses) com bloqueio automático
- Cobrança / integração com pagamento (Stripe, Pix)
- Notificações (email ou push) quando cupom vai expirar
- Histórico de cupons expirados
- Upload de logo e fotos do estabelecimento
- Edição de perfil do anunciante pelo painel

### Segurança / escalabilidade
- Trocar PINs de teste (0000) por PINs reais antes do lançamento
- Implementar rate limiting mais robusto
- Adicionar logs de auditoria
- HTTPS com domínio próprio
- Backup automatizado do banco

### Negócio
- Validar modelo de precificação (R$ 49,90/mês)
- Definir processo de onboarding presencial para comerciantes
- Plano de marketing para lançamento em Serra Grande
- Métricas de sucesso (cupons resgatados/mês, taxa de conversão, NPS)
- Estratégia para expansão para outras comunidades
