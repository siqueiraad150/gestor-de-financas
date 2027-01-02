# Gestor Financeiro — README

> Nome do produto: **a definir**  
> Tipo: aplicação SaaS web responsiva para gestão financeira pessoal e de MEI.  
> Idioma inicial: português do Brasil (pt-BR).

## 1. Visão do produto

O produto será um gestor financeiro que permite ao usuário organizar, em uma única conta, dois ambientes financeiros independentes:

- **Pessoal:** organização das finanças da pessoa física.
- **MEI:** gestão financeira e acompanhamento de informações úteis para a rotina do Microempreendedor Individual.

A experiência deve ser simples para quem não entende de contabilidade, mas confiável o suficiente para uso recorrente. O sistema deve priorizar clareza, consistência, segurança dos dados e facilidade para registrar e consultar movimentações.

O nome e a marca ainda não foram definidos. Não inventar nome definitivo, logotipo ou identidade final sem aprovação.

## 2. Objetivos principais

1. Reunir os ambientes pessoal e MEI em uma única conta de acesso.
2. Manter os dados, saldos, relatórios e categorias de cada ambiente separados.
3. Facilitar o registro de receitas, despesas, transferências e compromissos.
4. Oferecer dashboards e relatórios que ajudem o usuário a entender sua situação financeira.
5. No ambiente MEI, acompanhar faturamento bruto, recebimentos, despesas e obrigações, sem se apresentar como substituto de contador ou de sistemas oficiais.
6. Construir uma base segura, extensível e preparada para uma futura oferta SaaS por assinatura.

## 3. Princípios do produto

- **Separação real dos ambientes:** cada registro pertence a um ambiente (`workspace`).
- **Transparência financeira:** deixar claro o que é receita, despesa, transferência, estorno, saldo e resultado.
- **Sem duplicidade:** transferências entre contas não são receita nem despesa. Pagamento de fatura não pode duplicar compras já lançadas.
- **Confiabilidade:** valores monetários nunca devem usar ponto flutuante binário.
- **Segurança por padrão:** autorização no servidor e isolamento dos dados no banco.
- **Mobile-first responsivo:** uso confortável em computador, tablet e celular.
- **Acessibilidade:** navegação por teclado, foco visível, contraste e rótulos adequados.
- **Evolução incremental:** entregar módulos funcionais por etapas, sem construir telas falsas ou fluxos apenas decorativos.

## 4. Ambientes e módulos

### 4.1 Ambiente Pessoal

1. Dashboard
2. Movimentações
3. Contas a pagar
4. Contas e carteiras
5. Cartões de crédito
6. Planejamento e metas
7. Relatórios
8. Recorrências
9. Documentos
10. Configurações

### 4.2 Ambiente MEI

1. Dashboard
2. Movimentações
3. Recebimentos
4. Despesas
5. Contas a pagar
6. Clientes
7. Contas e caixas
8. Notas fiscais — controle e referência de documentos
9. Faturamento
10. Obrigações do MEI
11. Relatórios fiscais
12. Configurações

Os módulos podem ser entregues gradualmente. A presença de um item no planejamento não significa que ele já esteja implementado.

## 5. Fluxos essenciais

### 5.1 Primeiro acesso

1. Criar conta e autenticar.
2. Configurar dados básicos do perfil.
3. Escolher quais ambientes deseja ativar: Pessoal, MEI ou ambos.
4. Criar os respectivos workspaces.
5. Entrar no dashboard do ambiente escolhido.
6. Alternar entre ambientes por um seletor persistente na navegação.

### 5.2 Movimentação financeira

Uma movimentação deve considerar, conforme o tipo:

- tipo: receita, despesa ou transferência;
- descrição;
- valor;
- categoria;
- conta de origem/destino;
- data de competência ou ocorrência, conforme a regra do módulo;
- vencimento, quando aplicável;
- status: pendente, pago/recebido ou cancelado;
- observações;
- anexo opcional;
- origem do lançamento: manual, recorrência, importação ou integração.

### 5.3 Recebimentos MEI

Permitir registrar recebimentos por PIX, dinheiro, transferência e outros meios. O registro manual não deve ser tratado como confirmação bancária. Prever conciliação com extrato ou importação futura, e orientar o usuário a conferir o crédito efetivo na conta.

### 5.4 Cartão de crédito

- A compra deve ser registrada na data correta e vinculada ao cartão.
- A fatura agrupa compras e ajustes.
- O pagamento da fatura liquida a obrigação; não deve criar uma segunda despesa para as mesmas compras.
- Estornos, parcelamentos e compras canceladas precisam de regras próprias e testes.

### 5.5 Transferência entre ambientes

Se houver transferência entre Pessoal e MEI, ela deve gerar registros correspondentes nos dois ambientes, com vínculo entre eles, sem contabilizar receita ou despesa artificial. O fluxo deve deixar explícito que os ambientes continuam separados.

## 6. Regras importantes para o ambiente MEI

O sistema é uma ferramenta de organização e preparação de informações. Não deve afirmar que substitui contador, prefeitura, emissor oficial de NFS-e ou portal do governo.

- Diferenciar **faturamento/receita bruta** de lucro ou resultado.
- Não classificar automaticamente todo PIX recebido como receita: permitir identificar assinatura, venda/serviço, transferência própria, estorno, empréstimo ou outra origem.
- Não presumir que todo recebimento exige nota fiscal ou que nenhum recebimento exige. A regra depende da operação, do tomador, da atividade e das normas vigentes.
- Não codificar limites, prazos, regras fiscais ou obrigações anuais como constantes permanentes sem validação em fontes oficiais atualizadas.
- Permitir registrar dados de notas emitidas e anexar documentos, sem alegar emissão oficial se não houver integração autorizada.
- Manter histórico e permitir exportação dos dados para conferência.
- A elegibilidade da atividade/CNAE para MEI deve ser confirmada pelo usuário com orientação adequada; o sistema não deve validar isso por suposição.

## 7. Arquitetura técnica proposta

A stack abaixo é uma direção inicial, não uma autorização para substituir a tecnologia já existente. Antes de instalar dependências ou reestruturar o projeto, verificar o repositório atual.

- Frontend: React + TypeScript.
- Estilização: Tailwind CSS.
- Componentes: shadcn/ui, com personalização por tokens próprios.
- Primitivos acessíveis: Radix UI quando necessário.
- Animações: CSS para efeitos simples; Motion para interações React mais elaboradas.
- Ícones: Lucide React.
- Gráficos: Recharts ou solução já adotada no repositório.
- Backend sugerido: Supabase (PostgreSQL, Auth, Storage) ou backend existente.
- Banco: PostgreSQL.
- Hospedagem: definir conforme arquitetura e ambiente atual.

### 7.1 Entidades iniciais

- `users`
- `profiles`
- `workspaces`
- `workspace_members`
- `business_profiles`
- `accounts`
- `categories`
- `transactions`
- `transfers`
- `recurrences`
- `credit_cards`
- `card_transactions`
- `invoices` (faturas de cartão)
- `customers`
- `subscriptions` (assinaturas cobradas pelo negócio do usuário, se aplicável)
- `payments`
- `service_invoices`
- `tax_obligations`
- `monthly_revenue_reports`
- `attachments`
- `audit_logs`

A modelagem deve ser refinada antes das migrations. Nem toda entidade precisa entrar no MVP.

### 7.2 Regras de dados

- Todo dado financeiro deve estar vinculado a `workspace_id`.
- Usar UUIDs ou identificadores seguros.
- Valores monetários em centavos (`BIGINT`) ou `NUMERIC` com precisão definida; nunca `float`/`double` para dinheiro.
- Definir política de datas, timezone e datas de competência/vencimento.
- Aplicar Row Level Security (RLS) no banco quando suportado.
- Validar autorização também no backend/servidor; RLS não substitui validação de regras de negócio.
- Não confiar em `user_id`, `workspace_id`, valor ou status enviados pelo cliente sem validar permissão e consistência.
- Preferir exclusão lógica para registros financeiros e manter trilha de auditoria.
- Não armazenar dados sensíveis desnecessários.
- Anexos devem ter controle de acesso e URLs temporárias quando aplicável.

## 8. Direção visual

A identidade definitiva ainda será aprovada. A direção inicial é moderna, tecnológica, minimalista e profissional, evitando o visual genérico de dashboards gerados automaticamente.

Paleta de referência inicial (ajustável):
- Azul-marinho: `#102A43` — confiança e estrutura.
- Verde: `#16876C` — receitas e estados positivos.
- Fundo claro: `#F2F5F8`.
- Branco: `#FFFFFF`.
- Vermelho: `#E45B5B` — erros e alertas relevantes.

### Princípios visuais

- Hierarquia tipográfica forte e consistente.
- Espaçamento intencional e alinhamento rigoroso.
- Tabelas e listas financeiras legíveis, sem excesso de cards.
- Números alinhados e fáceis de comparar.
- Gráficos com legenda, contexto, período e valores compreensíveis.
- Estados vazios úteis, estados de carregamento discretos e mensagens de erro acionáveis.
- Animações curtas e funcionais; nunca prejudicar leitura, desempenho ou acessibilidade.
- Evitar gradientes decorativos em excesso, glassmorphism indiscriminado, sombras pesadas, bordas em todos os elementos e cards repetidos sem função.
- Não usar emojis como substitutos de ícones de interface.
- Não misturar bibliotecas visuais sem uma camada de design system.

### Referências de interface e implementação

Consultar as referências antes de criar ou alterar componentes relevantes:

- Transitions.dev — https://transitions.dev/
- React Bits — https://reactbits.dev/
- shadcn/ui — https://ui.shadcn.com/docs
- Motion for React — https://motion.dev/docs/react
- Radix UI — https://www.radix-ui.com/primitives/docs/overview/introduction
- Lucide React — https://lucide.dev/guide/react

As referências servem para estudo e inspiração. Não copiar uma página inteira nem combinar efeitos aleatórios. Adaptar componentes ao design system do produto.

## 9. Roadmap sugerido

### Fase 1 — Fundação
- Inspecionar o repositório e documentar a stack real.
- Autenticação e perfil.
- Criação e seleção de ambientes.
- Layout responsivo e navegação.
- Design tokens e componentes base.
- Dashboard inicial com estados reais ou claramente identificados como demonstração.

### Fase 2 — Financeiro básico
- Contas e carteiras.
- Categorias.
- Receitas e despesas.
- Transferências.
- Filtros e busca.
- Resumos e relatórios básicos.

### Fase 3 — Recursos pessoais
- Cartões e faturas.
- Metas e orçamento.
- Recorrências.
- Documentos e exportações.

### Fase 4 — Gestão MEI
- Perfil do negócio.
- Clientes.
- Recebimentos e despesas.
- Faturamento bruto mensal/anual.
- Controle de documentos e notas.
- Obrigações e lembretes configuráveis.

### Fase 5 — Evolução
- Conciliação bancária/importação de extratos. ✅ (OFX/CSV, sem integração direta com banco)
- Relatórios avançados.
- Assistente inteligente com confirmação antes de gravar lançamentos. ⏳ não iniciado (precisa de decisão e chave de API)
- Planos, cobrança SaaS e painel administrativo. ⏳ não iniciado (precisa de decisão e conta em provedor de pagamento)

**Estado em 2027-01-01:** Fases 1 a 4 implementadas, mais contas a pagar, estorno, transferência entre ambientes, importação de extrato e LGPD (exportar/excluir). As migrations `20270101*` estão aplicadas e testadas no banco de **dev** (todos os testes de RLS, incluindo `011` e `012`, e um teste de ponta a ponta no navegador); em **produção** todas as 18 migrations foram aplicadas em 2027-01-02 (banco vazio; RLS ativo nas 17 tabelas). Site: https://gestor-de-financas-lilac.vercel.app (Vercel, variáveis só no ambiente Production).

## 10. Critérios de qualidade

Uma funcionalidade só deve ser considerada concluída quando:

- O fluxo principal funciona de ponta a ponta.
- Dados são persistidos e carregados corretamente.
- Permissões e isolamento por ambiente foram verificados.
- Há estados de carregamento, vazio, sucesso e erro.
- Formulários validam entradas e exibem mensagens claras.
- A interface funciona em telas pequenas e grandes.
- Não há erros relevantes no console.
- Testes adequados foram executados.
- A documentação foi atualizada quando necessário.

## 11. Segurança, privacidade e conformidade

- Aplicar princípio do menor privilégio.
- Nunca colocar secrets ou chaves privadas no frontend ou no Git.
- Usar variáveis de ambiente e manter `.env.example` sem segredos.
- Validar entradas no servidor.
- Proteger uploads e downloads.
- Registrar eventos importantes sem gravar segredos ou dados excessivos.
- Prever exportação e exclusão de dados conforme política do produto e legislação aplicável.
- Considerar LGPD desde a modelagem.
- Não prometer conformidade legal ou fiscal automática.

## 12. Como começar

1. Leia `CLAUDE.md` integralmente.
2. Inspecione o repositório atual antes de modificar qualquer arquivo.
3. Identifique stack, rotas, componentes, banco, autenticação e padrões já existentes.
4. Compare o estado atual com este README e registre divergências.
5. Proponha um plano pequeno para a próxima etapa.
6. Implemente de forma incremental, sem reescrever partes funcionais sem necessidade.

## 13. Estado atual e desenvolvimento local

> Atualizado em 2026-12-24 — Fase 1: etapas 1 a 5 concluídas (base, design system, utilitários financeiros, banco com RLS, login e primeiro acesso), validadas no projeto **dev**. Produção ainda não recebeu migrations nem configuração. Módulos financeiros (contas, movimentações) ainda não existem. Ainda não há autenticação, banco nem telas do produto.

### Stack instalada

- Vite 8 + React 19 + TypeScript 7 (modo `strict`)
- React Router 8 (modo data router: `createBrowserRouter`)
- Tailwind CSS 4 (plugin `@tailwindcss/vite`); tokens em `src/styles/index.css`
- shadcn/ui (estilo `radix-nova`, primitivos do pacote unificado `radix-ui`), componentes em `src/components/ui` adaptados aos tokens
- Ícones: `lucide-react` · Toasts: `sonner` · Fonte: Geist (auto-hospedada via `@fontsource-variable/geist`)
- Merge de classes: pacote `cn` (do projeto shadcn; substitui `clsx` + `tailwind-merge`)
- Vitest 5 + Testing Library + jsdom
- oxlint (linter padrão do template oficial do Vite) e Prettier
- Alias de importação `@/` → `src/`

### Comandos

```bash
npm install          # instalar dependências
cp .env.example .env.local   # configurar variáveis (quando o Supabase existir)
npm run dev          # servidor de desenvolvimento
npm run check        # lint + typecheck + testes + formatação
npm run build        # build de produção em dist/
```

### Estrutura

```
src/
  app/        # App, provedores globais, definição de rotas e testes de rotas
  components/ui/  # componentes base (shadcn/ui adaptado)
  lib/finance/    # moeda (centavos) e datas — funções puras e testadas
  lib/supabase/   # cliente Supabase e tipos gerados (npm run db:types)
  features/       # auth (login/cadastro), workspaces (ambientes, primeiro acesso), dashboard
  routes/     # componentes de rota (páginas); routes/dev só existe em desenvolvimento
  styles/     # CSS global e tokens
  test/       # configuração dos testes
```

### Design system

- **Catálogo:** `npm run dev` e acesse `/dev/componentes`. A rota existe só em desenvolvimento e não entra no build de produção.
- **Cores:** use tokens semânticos (`text-income`, `text-expense`, `text-pending`, `text-transfer`, `bg-primary` etc.), nunca hex soltos.
- **Contraste:** o verde `#16876C` e o vermelho `#E45B5B` da paleta **não** atingem 4,5:1 como texto pequeno. Por isso, texto usa `green-700`/`red-700` (tokens `income`/`expense`), e as cores originais ficam para preenchimentos, gráficos e ícones (`*-strong`).
- **Âmbar (pendente)** foi adicionado à paleta para distinguir pendência de despesa e de erro.
- **Status** sempre com texto (e ícone quando útil), nunca só cor: `<Badge variant="income|expense|pending|transfer">`.
- **Valores:** classe `numeric` (algarismos tabulares) e alinhamento à direita em tabelas.
- **Movimento:** tokens `--duration-*` e `--ease-*`, transições com propriedades nomeadas (nunca `transition-all`); `prefers-reduced-motion` é respeitado globalmente.
- **Identidade visual:**
  - Cabeçalho e painéis de destaque em azul-marinho com textura de pontos (`bg-dots`).
  - Títulos de página em serifa (Instrument Serif, `font-display`). Interface e números em Geist.
  - Marca provisória: dois círculos, um para cada ambiente (`BrandMark`). O nome do produto fica em `PRODUCT_NAME`.
- **Cor do ambiente:** `data-workspace` no layout e no `<html>` troca os tokens `workspace`, `workspace-soft` e `workspace-bright`. É verde no Pessoal e oceano (`#2A7AA0`) no MEI. A versão `-bright` serve só sobre o azul-marinho.
- **Movimento com Motion (`motion/react`):**
  - Seletor de ambiente e abas com indicador deslizante (`layoutId`).
  - Linhas que entram e saem com `AnimatePresence`.
  - Saldos que contam até o valor (`AnimatedMoney`): adaptado do Count Up do React Bits, animando centavos inteiros em pt-BR.
  - `MotionConfig reducedMotion="user"` vale para toda a aplicação.
- **Ícones:** Lucide com traço único de 1,75, definido por CSS global.
- **Tema escuro:** fora do escopo atual.
- **Adicionar componentes:** `npx shadcn@latest add <nome>` e, depois, adaptar aos tokens (idioma pt-BR, alturas, cores).

### Moeda e datas (`src/lib/finance`)

**Moeda — `money.ts`**
- Todo valor é `Cents`: inteiro em centavos (no banco: `BIGINT`). Nunca usar float para dinheiro.
- `formatBRL(cents)` → `R$ 1.234,56` (sem divisão por 100: a string decimal exata é enviada ao `Intl`).
- `parseBRL(texto)` lê o padrão brasileiro (`1.234,56`, `1234`, `R$ 12,30`) e **rejeita** formatos ambíguos (`12.5`) e mais de 2 casas decimais, em vez de arredondar. Mensagens prontas em `parseBRLErrorMessages`.
- `splitCents(total, n)` divide em parcelas cuja soma é exatamente o total (R$ 100,00 / 3 = 33,34 + 33,33 + 33,33).

**Datas — `dates.ts`**
- Competência, vencimento e pagamento são **datas de calendário** `AAAA-MM-DD` (coluna `date`), sem horário nem fuso.
- Instantes (criação, auditoria) são `timestamptz`.
- "Hoje" depende do fuso: use `todayInTimeZone()` (padrão `America/Sao_Paulo`), nunca `toISOString().slice(0, 10)`, que usa UTC e erra o dia à noite.
- `addMonths` ajusta para o último dia do mês (31/01 + 1 mês = 28/02). Em recorrências, calcule sempre a partir da data original.
- Situação de pendentes (`getDueStatus`): **Vence hoje** no dia do vencimento, **Vencida** a partir do dia seguinte, **A vencer** antes. A virada do dia segue o fuso do usuário.

### Banco de dados (Supabase, sem Docker)

Dois projetos na organização do cliente, ambos em São Paulo (`sa-east-1`):

| Projeto | Ref | Uso |
|---|---|---|
| `gestor-financeiro-dev` | `yxtaofqfhmjnesakocqr` | desenvolvimento e testes (o `.env.local` aponta para ele) |
| `gestor-financeiro` | `htollnxcfnykwvumcogy` | produção — só recebe migrations já testadas no dev |

**Fluxo de mudança no banco**

1. `npx supabase migration new <nome>` → escrever o SQL em `supabase/migrations/` (com bloco de rollback).
2. `npm run db:push` → aplica no projeto **vinculado** (deve ser o dev).
3. `npm run db:test` → roda `supabase/tests/rls/*.sql` no dev. O script **se recusa a rodar** se o projeto vinculado não for o dev. Cada teste termina com erro proposital, o que garante rollback: nenhum dado de teste permanece.
4. `npm run db:advisors` → verificador de segurança do Supabase.
5. `npm run db:types` → regenera `src/lib/supabase/database.types.ts`.

Primeira vez numa máquina: `npx supabase login` (abre o navegador; usar a conta do cliente) e `npx supabase link --project-ref yxtaofqfhmjnesakocqr`.

**Modelo atual**: `profiles` (criado no cadastro), `workspaces` (`personal`/`mei`, um de cada por dono, exclusão lógica via `archived_at`), `workspace_members` (papel `owner`/`editor`/`viewer`). Escrita de ambientes só pela função `create_workspace`, que usa o usuário autenticado como dono. Aviso esperado do advisor: `create_workspace` é `SECURITY DEFINER` executável por `authenticated` (intencional).

**Financeiro básico (Fase 2, migration `20261224130000_finance_core.sql`)**:

| Objeto | Função |
|---|---|
| `accounts` | Contas e carteiras; saldo inicial em centavos (`bigint`); arquivadas, nunca excluídas |
| `categories` | Receita/despesa por ambiente; padrões criados automaticamente com o ambiente (Pessoal: 2 receitas + 9 despesas; MEI: 3 + 5) |
| `transactions` | Receita, despesa ou transferência; valor sempre positivo; status `pending`/`paid`/`canceled`; datas `occurred_on` (lançamento), `due_on` (vencimento), `paid_on` (pagamento) |
| `audit_log` | Histórico antes/depois gravado por trigger (`insert`, `update`, `cancel`, `archive`, `unarchive`); usuários só leem |
| `account_balances` (view) | `current_balance_cents` (só pagos) e `projected_balance_cents` (pagos + pendentes); canceladas fora |

Regras garantidas pelo banco (testadas em `supabase/tests/rls/003_finance.sql`): transferência sem categoria e entre contas diferentes; pago exige `paid_on`, pendente não pode ter; conta/categoria do mesmo ambiente (FKs compostas) e categoria do mesmo tipo; conta/categoria arquivada não recebe lançamento novo; cancelada não pode ser alterada; sem `DELETE`; `workspace_id`, `type` e `created_by` imutáveis; viewer só lê. Totais do mês usam `paid_on` (regime de caixa).

**Mês de referência (migration `20261224150000_transactions_reference_date.sql`)**: coluna gerada `reference_on`, que define em que mês a movimentação aparece. Pago → `paid_on`; pendente → `due_on` ou, sem vencimento, `occurred_on`; cancelado → a última data conhecida. Exemplo: aluguel lançado em 28/11, vencendo em 05/12 e pago em 03/12 aparece em dezembro. Enquanto está pendente, aparece no mês do vencimento. Testado em `004_reference_date.sql`.

### Login e ambientes (etapa 5)

- **Rotas:** `/entrar`, `/cadastro` (públicas) · `/app` (exige login) → último ambiente usado ou primeiro acesso · `/app/ambientes/novo` (escolher/ativar Pessoal e MEI) · `/app/:workspaceId` (visão geral do ambiente).
- O **seletor Pessoal/MEI** fica sempre visível no cabeçalho; o ambiente faz parte da URL. Um ID que não está na lista do usuário (filtrada pelo RLS) redireciona para `/app`.
- A navegação de módulos (`src/features/workspaces/navigation.ts`) lista **somente módulos implementados**; hoje, apenas "Visão geral".
- Senha: mínimo 8 caracteres com letras e números. A regra vale no cliente e no Supabase Auth (`config.jsonc`).
- Testes de interface usam um Supabase falso (`src/test/fakeSupabase.ts`); nenhum teste de tela acessa a rede.

**Configuração de Auth do projeto dev** (aplicada com `npx supabase config push`, depois de revisar com `npx supabase config diff`): site `http://localhost:5173`, senha ≥ 8 com letras e números, **confirmação de e-mail desligada**.

**Antes de liberar cadastros em produção:**
1. Configurar SMTP próprio (por exemplo Resend, Postmark ou SES). O e-mail padrão do Supabase só entrega para membros da equipe, no máximo 2 por hora.
2. Ligar a confirmação de e-mail.
3. Definir Site URL e Redirect URLs com o domínio da Vercel.

### Contas e carteiras (Fase 2, etapa 2.2)

Rota `/app/:workspaceId/contas` ("Contas e carteiras" no Pessoal, "Contas e caixas" no MEI), em `src/features/accounts`:

- Lista com saldo atual (só pagos) e saldo previsto (inclui pendentes), calculados no banco pela view `account_balances`; totais somam só contas ativas (`summary.ts`).
- Criar e editar em diálogo; saldo inicial em pt-BR, negativo permitido, limite de R$ 100 bilhões (`MAX_AMOUNT_CENTS`, igual ao banco).
- Arquivar com confirmação (avisa se ainda há saldo) e reativar; nada é excluído.
- Estados de carregamento, vazio e erro com "Tentar novamente". No celular, o saldo previsto aparece abaixo do atual.
- Update filtrado pelo RLS (0 linhas, sem erro) é tratado como falta de permissão, sem sucesso falso.

### Movimentações (Fase 2, etapa 2.3)

Rota `/app/:workspaceId/movimentacoes`, em `src/features/transactions`:

- **Mês**: navegação por mês, com o mês no endereço (`?mes=2026-11`; sem parâmetro = mês atual no fuso do ambiente).
- **Resumo do mês**:
  - recebido, pago e resultado contam só o realizado, pela data do pagamento;
  - a receber e a pagar ficam separados;
  - transferências e cancelados ficam fora (`rules.ts → summarizeMonth`).
- **Filtros**: tipo, situação e conta. Com filtro de conta, a transferência mostra o efeito naquela conta (+ entrada / − saída).
- **Lista por dia**:
  - cada linha tem ícone do tipo, descrição, categoria e conta (ou "Origem → Destino"), situação em texto e valor com sinal;
  - situação: Recebida/Paga/Realizada, Vence hoje, Vencida, A vencer, Pendente, Cancelada;
  - a direção não depende só da cor.
- **Formulário**:
  - tipo (não muda na edição), valor em pt-BR, descrição, conta, destino (transferência) ou categoria do tipo, data;
  - "Já foi paga/recebida?" com a data do pagamento, ou vencimento opcional quando pendente;
  - observações;
  - validação no cliente (`validation.ts`) e no banco.
- **Ações**:
  - marcar como paga/recebida (data de hoje no fuso do ambiente);
  - editar (fica no histórico);
  - cancelar com confirmação: o lançamento sai dos saldos e totais e continua visível riscado. Não há exclusão.
- **Estados**: sem contas (leva ao cadastro), mês vazio, filtros sem resultado, carregando e erro com "Tentar novamente".

### Ambiente MEI (Fase 4)

Em `src/features/mei`, migration `20270101100000_mei_core.sql` e testes em `011_mei.sql`. O sistema **organiza** informações: não emite nota, não gera DAS, não entrega declaração e não substitui o contador.

- **Recebimentos** (`/recebimentos`) e **Despesas** (`/despesas`): a mesma tela de Movimentações filtrada. No recebimento informa-se a natureza (revenda de mercadorias, produtos industrializados, serviços — contam como faturamento; dinheiro próprio, empréstimo, estorno/devolução, outra origem — não contam), o cliente e o meio. O meio (PIX etc.) não define a natureza; "Classificar depois" deixa o valor **fora** do faturamento até ser classificado, com aviso e filtro "A classificar".
- **Clientes** (`/clientes`): pessoa (CPF) ou empresa (CNPJ), documento opcional com dígito verificador conferido no app e no banco; arquivar em vez de excluir.
- **Notas fiscais** (`/notas-fiscais`): controle das notas emitidas no emissor oficial (número, série, data, cliente, valor, natureza, código de verificação, recebimento ligado e arquivo). "Marcar como cancelada" só registra o cancelamento feito no emissor; a nota fica no histórico e não pode mais ser alterada. A aba "Arquivos" é a tela de Documentos do MEI.
- **Faturamento** (`/faturamento`): receita bruta do ano pela data do recebimento (só pagos), por mês e atividade, com total acumulado e medidor do limite anual (até 80% "dentro", 80–100% "perto", acima "passou"). No ano de abertura mostra uma **estimativa** proporcional (limite ÷ 12 × meses), marcada para confirmar com o contador.
- **Obrigações** (`/obrigacoes`): DAS de cada mês (vence no dia 20 do mês seguinte) e DASN-SIMEI do ano anterior (até 31/05), com estados "Vence hoje", "Vencido" (a partir do dia seguinte), "Vence em breve" (7 dias); marcar pago/entregue (data e valor opcional) e desfazer; lembretes próprios. No ano de abertura começa no mês de abertura.
- **Relatórios fiscais** (`/relatorios`): relatório mensal das receitas brutas em três atividades, cada uma "sem nota registrada" e "com nota registrada" (não chamamos de "dispensa": isso depende do caso), e resumo do ano para a DASN (comércio+indústria, serviços, empregado). CSV e impressão/PDF. O resultado do ano (receitas × despesas) fica na aba "Resultado do ano".
- **Perfil do negócio** (Configurações): razão social, CNPJ, abertura, atividade, município/UF, o que faz e se tem empregado.
- **Parâmetros legais** na tabela `fiscal_parameters` (versionados por data, com base legal, fonte e data de verificação; só leitura para o app). Verificados em **2027-01-01**:
  - limite anual: R$ 81.000 até 2026; R$ 110.000 em 2027 e R$ 140.000 a partir de 2028 (LC nº 238/2026) — [gov.br/memp — Teto do MEI](https://www.gov.br/memp/pt-br/prospera-mei/teto-do-mei);
  - DAS: dia 20 do mês seguinte (Resolução CGSN nº 140/2018);
  - DASN-SIMEI: até 31 de maio do ano seguinte.
  - **Não implementado por falta de confirmação oficial**: tolerância de 20% acima do limite e regras de desenquadramento. Dia 20 em fim de semana/feriado: o app avisa para conferir no PGMEI.

### Contas a pagar, estorno, entre ambientes e importação

Migration `20270101110000_reversals_transfers_imports.sql`, testes em `012_reversals_transfers.sql`.

- **Contas a pagar** (`/contas-a-pagar`, nos dois ambientes): abas A pagar / A receber, agrupadas em vencidas, vencem hoje, próximos 7 dias, mais adiante e sem vencimento, com total; "Paguei/Recebi" marca na data de hoje.
- **Estorno** (menu da linha → "Estornar", só em pagos): cria uma movimentação ligada à original (`reversal_of_id`), do mesmo tipo e categoria, que entra nos totais e no saldo com sinal contrário. Exemplo: compra de R$ 100 com estorno de R$ 30 → despesa de R$ 70 e +R$ 30 na conta. A soma dos estornos não passa do valor original; a original com estorno ativo não pode ser cancelada nem ter valor/tipo alterados; não se estorna estorno nem transferência.
- **Entre ambientes** (botão em Movimentações, quando existem os dois): cria os dois lados de uma vez (`transfer_group`, saída e entrada), exige ser dono/editor nos dois, não aceita cartão nem data futura; não é receita nem despesa; só a descrição pode mudar e cancelar um lado cancela o outro.
- **Importar extrato** (`/movimentacoes/importar`): OFX (1.x e 2.x) ou CSV (cabeçalho com Data, Descrição e Valor ou Entrada/Saída; `;` ou `,`; UTF-8 ou Latin-1), até 2 MB. Valores lidos sem float. Antes de gravar, cada linha aparece como: já importada (mesmo identificador — bloqueado também no banco), "dá baixa" numa pendência da conta com mesmo tipo e valor a até 5 dias, "parece já lançada" (pago à mão, mesmo valor, até 2 dias — fica desmarcada) ou nova. Categoria padrão por tipo, ajustável por linha. No MEI as entradas entram "a classificar".

### Seus dados (LGPD) e impressão

Migration `20270101120000_account_deletion.sql`.

- **Exportar todos os dados** (Configurações): um JSON com perfil e, por ambiente, contas, categorias, movimentações, recorrências, orçamento, metas, documentos (dados), clientes, notas e obrigações. Os arquivos anexados são baixados em Documentos.
- **Excluir minha conta**: digitar `EXCLUIR`; o app apaga os arquivos dos ambientes de que a pessoa é dona e a função `delete_my_account` apaga ambientes, dados e login (recusa se ainda houver arquivo, para não deixar arquivo órfão).
- **Imprimir / salvar PDF** em Relatórios e Relatórios fiscais (o cabeçalho do app some na impressão).

### Documentos e exportações (Fase 3)

Rota `/app/:workspaceId/documentos` no Pessoal (no MEI, aba "Arquivos" de Notas fiscais), em `src/features/documents`; exportações em `src/features/exports` e `src/lib/finance/csv.ts`.

- **Documentos** (regras aprovadas em 2026-12-25):
  - PDF, JPG, PNG ou WEBP de até 10 MB (HEIC ainda não); o app confere antes de enviar e o bucket confere de novo no servidor;
  - nome, tipo (Comprovante, Nota fiscal, Contrato, Outro), data do documento e, opcionalmente, a movimentação ligada;
  - lista por mês (pela data do documento), filtro por tipo, busca no nome em todos os meses, espaço usado no ambiente (sem cota por enquanto);
  - abrir e baixar usam links temporários de 60 segundos; o arquivo nunca fica público;
  - em Movimentações, o menu da linha tem "Anexar comprovante" e "Ver comprovante", e a linha mostra um clipe quando há anexo;
  - excluir apaga de vez o arquivo e o registro, depois de confirmação; o histórico (`audit_log`) guarda só nome, tipo, tamanho, quem e quando; excluir o documento não mexe na movimentação.
- **Banco** (migration `20261226160000_documents.sql`): bucket privado `documents` (limite de tamanho e tipos no próprio bucket), arquivos em `<workspace_id>/<id>.<ext>`; políticas no `storage.objects` (ver: membros; enviar e excluir: dono ou editor; sem substituir arquivo); tabela `documents` com tipo e tamanho copiados do Storage pelo gatilho (não vêm do navegador), conferência da pasta do ambiente e da movimentação do mesmo ambiente; RLS por papel; testes em `010_documents.sql`.
- **Exportar CSV**: em Movimentações, o mês exibido ou o ano inteiro; em Relatórios, a tabela do ano com o total e os totais por categoria. Formato para Excel/Planilhas em pt-BR: separador `;`, vírgula decimal sem milhar (`-1500,00`), datas `DD/MM/AAAA`, UTF-8 com BOM; despesas saem negativas, receitas positivas e transferências sem sinal; inclui canceladas com a coluna Situação; texto que começa com `=`, `+`, `-` ou `@` ganha um apóstrofo (proteção contra fórmula).
- **Limitações**: o conteúdo do arquivo não é inspecionado (só tipo declarado e tamanho); um link aberto antes da exclusão pode continuar funcionando até vencer (no máximo 60 s); não há troca de arquivo (exclui e envia de novo); a exportação em PDF é pela impressão do navegador.

### Planejamento: orçamento e metas (Fase 3)

Rotas `/app/:workspaceId/planejamento` (orçamento do mês, `?mes=AAAA-MM`) e `/planejamento/metas`, só no ambiente Pessoal, em `src/features/planning`:

- **Orçamento** (regras aprovadas em 2026-12-25):
  - limite mensal por categoria de despesa; vale do mês em que foi definido em diante, até a próxima alteração (meses anteriores mantêm o valor antigo);
  - remover o limite grava "sem limite" a partir do mês, sem apagar o histórico;
  - gasto = despesas pagas no mês pela data do pagamento (compra no cartão: data da compra); pendentes aparecem à parte ("a pagar; se pagar, sobram R$ X"); transferências, pagamento de fatura e canceladas não entram;
  - situação: até 80% "No limite", de 80% a 100% "Perto do limite", acima de 100% "Estourou", sempre com ícone e texto;
  - exemplo: limite R$ 800, R$ 650 pagos e R$ 100 pendentes → "R$ 650,00 de R$ 800,00 (81%) · Perto do limite · sobram R$ 150,00; se pagar, sobram R$ 50,00".
- **Metas** (regra revista em 2026-12-25, migrations `20261226140000` e `20261226141000`):
  - nome, valor-alvo e prazo (obrigatório); começa do zero ou com um valor que o usuário já tem (não olha saldo de conta);
  - o sistema monta o plano mês a mês: o que falta ÷ meses até o prazo (contando o atual), valor igual arredondado para cima e o último mês com o ajuste — R$ 6.000 do zero em 13 meses = 12 × R$ 461,54 + R$ 461,52; já com R$ 1.000 = 12 × R$ 384,62 + R$ 384,56;
  - "Guardar" registra um depósito no mês da data; opcionalmente lança junto uma transferência paga entre duas contas (não é despesa); desfazer cancela o depósito e a transferência, sem apagar;
  - cada mês mostra previsto × guardado: Guardado, Parcial, Pendente ou Atrasado; a meta mostra também a sugestão recalculada ("guarde R$ X por mês daqui em diante");
  - editar valor, valor inicial ou prazo refaz o plano a partir do mês atual, descontando o que já foi guardado;
  - situações: Em andamento, Alcançada, Prazo vencido, Concluída, Arquivada; concluir e arquivar podem ser desfeitos;
  - página do plano em `/planejamento/metas/:goalId`; testes em `009_goals_plan.sql`.
- **Visão geral** (Pessoal): painel "Orçamento do mês" só com as categorias perto do limite ou estouradas.
- **Banco** (migration `20261226120000_planning.sql`): tabela `category_budgets` (uma linha por categoria e mês de início), função `set_category_budget` (`security invoker`), RLS por papel, histórico no `audit_log`; testes em `008_planning.sql`. Metas: `goals` e `goal_contributions`, funções `add_goal_contribution` e `cancel_goal_contribution` (atômicas, `security invoker`).
- **Limitações**: o "saldo previsto" e o resultado do mês não consideram metas; depósito sem transferência é só um registro (o dinheiro continua onde está); não há orçamento para receitas nem no ambiente MEI.

### Cartões e faturas (Fase 3)

Rotas `/app/:workspaceId/cartoes` e `/cartoes/:cardId?fatura=AAAA-MM` (só no ambiente Pessoal, por ora), em `src/features/cards`:

- **Regras** (aprovadas em 2026-12-25):
  - cartão é uma conta (`kind = 'credit_card'`) com dia de fechamento, de vencimento e limite opcional; saldo inicial sempre zero; saldo negativo = o que se deve;
  - compra no cartão é despesa, realizada na data da compra (conta nos totais do mês da compra); nunca fica pendente;
  - compra antes do dia de fechamento entra na fatura que fecha naquele mês; no dia do fechamento ou depois, na seguinte; vencimento menor ou igual ao fechamento cai no mês seguinte;
  - pagamento da fatura é transferência conta → cartão: não é despesa, então nada conta duas vezes;
  - pagamento parcial deixa "faltam R$ X" na própria fatura; juros não são calculados (lançar como despesa);
  - parcelamento de 2 a 48 vezes (formulário até 24): uma parcela por mês a partir da data da compra; o resto dos centavos vai na 1ª (R$ 100,00 em 3x = 33,34 + 33,33 + 33,33);
  - cancelar compra parcelada cancela todas as parcelas; se a fatura já foi paga, sobra crédito que abate a próxima;
  - cartão não recebe receita nem é origem de transferência; recorrência no cartão só de despesa;
  - estorno parcial ainda não existe.
- **Telas**: lista com fatura aberta, fatura a pagar e limite; página do cartão com navegação entre faturas, total, pago, falta pagar, compras, pagamentos, "Pagar fatura", "Nova compra", editar e arquivar.
- **Formulário de movimentação**: ao escolher um cartão, some o "Já foi paga?", aparece a fatura em que a compra cai e a opção "Parcelas".
- **Visão geral**: o saldo soma só contas de dinheiro; faturas fechadas a pagar entram em Vencimentos (com link "Pagar"); painel "Cartões" com fatura aberta, a pagar e limite disponível. Limitação: o "saldo previsto" ainda não desconta faturas a pagar.
- **Banco** (migrations `20261226100000` e `20261226100100`): colunas de cartão em `accounts`; `transactions.invoice_on` calculado pelo trigger `apply_card_rules`; parcelas via `create_installment_purchase` (`security invoker`, atômica); testes em `007_credit_cards.sql`. As datas de fatura têm espelho em `invoice.ts`, testado com os mesmos exemplos.

### Recorrências (Fase 3)

Rota `/app/:workspaceId/movimentacoes/recorrencias` (aba "Recorrências" em Movimentações), em `src/features/recurrences`:

- **Regras** (aprovadas em 2026-12-25):
  - frequência mensal (dia 1–31) ou anual (dia e mês); dia que não existe no mês vence no último dia (31 → 28/02, ou 29/02 em ano bissexto);
  - o sistema cria as ocorrências que vencem até **31 dias** à frente, sempre **pendentes**;
  - a geração roda ao abrir a Visão geral ou Movimentações (uma vez por dia e por ambiente nesta aba), sem servidor agendado;
  - não duplica: cada ocorrência é única por (recorrência, data), com trava no banco;
  - não gera datas passadas: criada no dia 25 com vencimento no dia 10, começa no mês seguinte;
  - editar vale para as próximas; as já criadas não mudam e podem ser editadas uma a uma;
  - pausar para de gerar; retomar volta a partir de hoje (o que venceu na pausa não é criado);
  - encerrar para de gerar e não pode ser desfeito; nada é apagado;
  - ocorrência cancelada não é recriada;
  - transferências recorrentes são permitidas e continuam fora de receitas e despesas.
- **Tela**: compromissos fixos por mês (entra, sai e sobra; anuais à parte; transferências fora), lista "Em uso" com o próximo vencimento, ações editar, pausar/retomar e encerrar, e lista "Encerradas".
- **Formulário de movimentação**: "Repetir todo mês" cria também uma recorrência mensal no mesmo dia (do vencimento, se houver, ou da data), a partir do mês seguinte, sem duplicar o lançamento atual.
- **Em Movimentações**, a ocorrência gerada mostra o ícone de repetição e "Recorrente".
- **Banco** (migrations `20261225150000`, `…151000` e `…152000`):
  - tabela `recurrences` com as mesmas travas de `transactions` (contas e categoria do mesmo ambiente, forma de transferência, categoria do tipo certo, conta/categoria arquivada bloqueada);
  - `transactions.recurrence_id`/`recurrence_on` gravados só pelo banco (sem grant para o navegador);
  - `generate_recurring_transactions(ws)` é `security definer` de propósito, para gravar esse vínculo; confere se o usuário é owner/editor do ambiente; o advisor do Supabase avisa sobre ela, como já faz com `create_workspace`;
  - criação, edição e encerramento entram no `audit_log`;
  - testes em `006_recurrences.sql` (datas fixas, idempotência, cancelada, conta arquivada, encerrada, acesso de outro usuário).

### Relatórios (Fase 2, etapa 2.6)

Rota `/app/:workspaceId/relatorios` (`?ano=2025` para outros anos), em `src/features/reports`:

- **Totais do ano**: recebido, pago e resultado.
- **Gráfico** recebido × pago por mês:
  - SVG próprio, sem biblioteca nova;
  - um eixo único em R$; dica por mês ao tocar, passar o mouse ou focar com Tab;
  - nome acessível por mês e legenda;
  - cores `--chart-income`/`--chart-expense` validadas para daltonismo com o validador da skill de dataviz (ΔE protan 8,8).
- **Tabela mês a mês** (é também a versão em texto do gráfico): recebido, pago, resultado e acumulado; meses futuros aparecem como "ainda não chegou".
- **Por categoria**: receitas e despesas do ano, com percentual e quantidade de lançamentos.
- **Regra**: regime de caixa, pela data do pagamento. Pendentes, canceladas e transferências não entram.
- **Banco**: a soma é feita na função `report_paid_totals` (migration `20261225120000`, `security invoker`, respeita RLS e é testada em `005_reports.sql`). Assim o relatório não depende do limite de 1.000 linhas da API.

### Configurações → Categorias e busca (Fase 2, etapa 2.5)

Rota `/app/:workspaceId/configuracoes`, em `src/features/categories` e `src/features/settings`:

- **Lista**: receitas e despesas lado a lado, em ordem alfabética, com criação rápida em cada coluna.
- **Renomear**: o novo nome aparece também nos lançamentos antigos, pois a categoria é a mesma.
- **Arquivar** (com confirmação):
  - a categoria some das opções de novos lançamentos;
  - os lançamentos que já a usam continuam com ela;
  - nada é excluído.
- **Reativar**: bloqueado se já existe uma categoria ativa com o mesmo nome.
- **Validação** (`validation.ts`):
  - nome de 1 a 60 caracteres;
  - nome único entre as ativas do mesmo tipo, sem diferenciar maiúsculas;
  - a mesma regra é garantida pelo banco (índice único).
- **Limitação**: alterações de categoria ainda não entram no `audit_log`, que registra só movimentações e contas.

Busca em Movimentações (`rules.ts → matchesSearch`):
- campo "Buscar neste mês";
- procura na descrição, nas observações, na categoria e nas contas;
- ignora acentos e maiúsculas, e todas as palavras precisam aparecer.

### Visão geral (Fase 2, etapa 2.4)

Rota `/app/:workspaceId`, em `src/features/dashboard`:

- **Saldo**: saldo atual e previsto das contas ativas, com a distribuição entre as contas.
- **Vencimentos** (`insights.ts → dueAgenda`):
  - pendências vencidas, de qualquer mês, inclusive anteriores;
  - as que vencem hoje;
  - as dos próximos 7 dias (`DUE_SOON_DAYS`);
  - pendência sem vencimento não entra;
  - botão "Paguei"/"Recebi" marca como paga ou recebida na data de hoje.
- **Resultado do mês**:
  - recebido, pago e resultado pela data do pagamento, mais "a receber" e "a pagar" do mês;
  - maiores despesas pagas por categoria (`expensesByCategory`), com as menores agrupadas em "Outras (n)".
- **Ordem**: vencimentos vêm primeiro no celular e para leitores de tela; no desktop ficam à direita.
- **Estados**: sem contas (leva ao cadastro), mês sem lançamentos, agenda vazia, carregando e erro com "Tentar novamente".
