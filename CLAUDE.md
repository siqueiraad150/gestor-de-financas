# CLAUDE.md — Instruções de desenvolvimento

Este arquivo define como trabalhar neste repositório. Leia-o antes de executar tarefas. O `README.md` contém a visão do produto, módulos, arquitetura proposta e roadmap.

## 1. Regra principal: entenda antes de alterar

Antes de escrever código:

1. Inspecione a estrutura do projeto.
2. Leia `package.json`, arquivos de configuração, rotas, layouts, componentes existentes e documentação.
3. Identifique a stack real, padrões de nomenclatura, biblioteca de UI, estratégia de estado, autenticação e integração com o banco.
4. Verifique o que já está implementado e o que é apenas mock/demonstração.
5. Não substitua dependências, arquitetura ou estrutura existente só porque outra opção parece mais moderna.
6. Se este repositório já tiver decisões diferentes do README, preserve o que funciona e explique a divergência antes de propor uma migração.

Não invente que executou testes, consultou documentação ou validou uma integração. Informe exatamente o que foi verificado.

## 2. Como evitar interfaces genéricas com aparência de IA

O objetivo não é produzir mais um dashboard SaaS genérico. O produto deve parecer um software financeiro real, desenhado com intenção e consistência.

### Processo obrigatório de pesquisa visual

Antes de criar uma nova tela, layout, navegação, dashboard ou interação visual relevante:

1. Consulte **Transitions.dev**: https://transitions.dev/
   - Observe padrões de abertura/fechamento de menus, modais, painéis, notificações, abas, feedback de botões e estados de carregamento.
   - Escolha somente transições que melhorem a compreensão da ação.
   - Prefira microinterações curtas, naturais e consistentes.

2. Consulte **React Bits**: https://reactbits.dev/
   - Explore componentes e efeitos que possam enriquecer a experiência.
   - Avalie compatibilidade com a stack, acessibilidade, peso e utilidade.
   - Adapte o código ao design system do produto; não cole componentes sem revisar.

3. Consulte **shadcn/ui**: https://ui.shadcn.com/docs
   - Use como referência para componentes acessíveis e composáveis.
   - Personalize tokens, variantes e detalhes visuais para que a aplicação não pareça um template padrão.

4. Consulte **Motion for React**: https://motion.dev/docs/react
   - Use Motion quando uma interação exigir animação coordenada, layout animado ou gestos.
   - Para efeitos simples, prefira CSS e evite adicionar dependências desnecessárias.

5. Consulte **Radix UI**: https://www.radix-ui.com/primitives/docs/overview/introduction
   - Use como referência para comportamento acessível de diálogos, menus, popovers, seletores e componentes interativos.

6. Consulte **Lucide React**: https://lucide.dev/guide/react
   - Use ícones consistentes, com tamanhos e espessuras padronizados.
   - Não use emojis como ícones de navegação ou ações.

Não é necessário pesquisar todos os sites em toda alteração pequena. A consulta é obrigatória ao iniciar uma nova área visual ou ao decidir um padrão novo. Se não houver acesso à internet, diga isso e trabalhe com as referências e dependências já presentes no repositório.

### Direção de design

Direção inicial: moderna, tecnológica, minimalista, profissional e acolhedora. A interface deve priorizar leitura de dados financeiros e eficiência operacional.

Paleta provisória:
- Azul-marinho `#102A43`
- Verde `#16876C`
- Fundo `#F2F5F8`
- Branco `#FFFFFF`
- Vermelho `#E45B5B`

Não trate a paleta como imutável: centralize cores em tokens e preserve a consistência. Não crie novas cores isoladas sem motivo.

### Evitar

- Layout padrão de IA com sidebar + quatro cards iguais + gráfico genérico sem hierarquia.
- Gradientes aleatórios, brilho neon, glassmorphism em toda parte ou sombras exageradas.
- Muitos cards dentro de cards.
- Cantos excessivamente arredondados em todos os elementos.
- Ícones de estilos diferentes na mesma tela.
- Animações constantes, decorativas ou lentas.
- Títulos enormes sem propósito e espaços vazios artificiais.
- Tabelas apertadas, números desalinhados e textos cinza com contraste insuficiente.
- Componentes copiados de bibliotecas sem adaptação.
- Placeholders e dados fictícios apresentados como dados reais.

### Fazer

- Criar hierarquia visual clara: título, contexto, ação principal, conteúdo e detalhes.
- Usar grids e espaçamentos consistentes.
- Priorizar tabelas/listas quando forem melhores que cards.
- Alinhar valores monetários e usar formatação pt-BR (`R$ 1.234,56`).
- Mostrar período, unidade e contexto em gráficos.
- Diferenciar visualmente receitas, despesas, pendências e alertas sem depender apenas da cor.
- Criar estados vazios que expliquem o próximo passo.
- Usar feedback visual para salvar, erro, carregamento e confirmação.
- Garantir comportamento responsivo, especialmente em tabelas, menus e formulários.
- Respeitar `prefers-reduced-motion`.

## 3. Design system antes de multiplicar componentes

- Centralize cores, tipografia, espaçamento, raios, sombras e níveis de elevação em tokens.
- Crie componentes compartilhados para botões, campos, selects, diálogos, tabelas, badges, tooltips e estados.
- Defina variantes semânticas: primary, secondary, destructive, outline, ghost etc.
- Não crie um componente novo para algo que já existe e atende ao caso.
- Não altere estilos globais para corrigir apenas uma tela.
- Mantenha consistência entre os ambientes Pessoal e MEI.
- Componentes compartilhados devem aceitar conteúdo e comportamento por props, sem acoplar regras específicas de um ambiente.

## 4. Contexto funcional do produto

O produto é um gestor financeiro SaaS web responsivo com uma conta e dois ambientes independentes:

- Pessoal
- MEI

O usuário pode ativar um ou ambos. O seletor de ambiente deve estar visível na navegação principal. Nunca misturar saldos, transações, relatórios, categorias ou documentos entre ambientes.

Cada registro financeiro deve pertencer a um `workspace_id`. A interface não é a fronteira de segurança: toda consulta e mutação deve validar a autorização no servidor/banco.

### Ambiente Pessoal

- Dashboard
- Movimentações
- Contas a pagar
- Contas e carteiras
- Cartões de crédito
- Planejamento e metas
- Relatórios
- Recorrências
- Documentos
- Configurações

### Ambiente MEI

- Dashboard
- Movimentações
- Recebimentos
- Despesas
- Contas a pagar
- Clientes
- Contas e caixas
- Notas fiscais (controle de documentos)
- Faturamento
- Obrigações do MEI
- Relatórios fiscais
- Configurações

O roadmap está no README. Não tente implementar todos os módulos de uma vez.

## 5. Regras financeiras que não podem ser quebradas

1. **Dinheiro não é float.** Use centavos inteiros ou decimal exato no banco e nas operações.
2. **Transferência não é receita nem despesa.** Ela movimenta saldo entre contas.
3. **Cartão de crédito:** a compra é registrada como despesa; o pagamento da fatura liquida a obrigação e não deve duplicar a despesa.
4. **Estorno:** deve reverter ou ajustar a movimentação original com vínculo e histórico.
5. **Pendente não é pago.** Não incluir lançamentos pendentes em totais de caixa realizado sem deixar isso explícito.
6. **Faturamento bruto não é lucro.** Não misturar receita bruta, despesas e resultado.
7. **PIX não define sozinho a natureza do lançamento.** Permitir classificar recebimento como receita de serviço, transferência própria, estorno ou outra origem.
8. **Não duplicar transferências entre ambientes.** Se existir essa função, manter os dois lados vinculados e excluir ambos dos totais de receita/despesa.
9. **Recorrência deve gerar instâncias rastreáveis.** Evitar duplicação ao executar novamente um processo.
10. **Histórico financeiro importa.** Evitar apagar movimentações definitivamente; preferir cancelamento/estorno e trilha de auditoria.

Toda regra financeira nova deve ser explicada e testada com exemplos antes de ser implementada.

## 6. Cuidados fiscais do MEI

- O sistema organiza informações e documentos; não se apresenta como contador nem como emissor oficial de notas.
- Não invente regras tributárias, limites, datas, prazos ou exigências.
- Antes de implementar regra fiscal, consulte fontes oficiais atuais e registre a fonte e a data de verificação.
- Quando houver dúvida sobre atividade, CNAE, tomador ou obrigação fiscal, sinalize que a regra depende do caso e deve ser confirmada com contador/órgão competente.
- Não assumir que todo PIX recebido é faturamento.
- Não assumir que todo recebimento de pessoa física exige ou dispensa nota fiscal sem considerar a regra aplicável.
- Diferenciar controle de nota/documento de emissão fiscal real. Não simular integração oficial.
- Tornar limites e parâmetros legais configuráveis e versionáveis quando apropriado; não espalhar números fixos no frontend.

## 7. Segurança e privacidade

- Nunca expor service-role keys, secrets, tokens ou credenciais no frontend.
- Não adicionar `.env` com segredos ao Git. Manter `.env.example` apenas com nomes de variáveis e valores fictícios.
- Validar dados e permissões no servidor.
- Usar RLS no banco quando disponível e testar tentativas de acesso cruzado entre usuários/workspaces.
- Não confiar em valores de `user_id`, `workspace_id`, preço, saldo ou status recebidos do navegador.
- Proteger anexos por autorização; não usar bucket público para documentos financeiros privados.
- Sanitizar e validar uploads (tipo, tamanho e permissões).
- Evitar registrar informações financeiras ou pessoais desnecessárias em logs.
- Considerar LGPD, exportação, retenção e exclusão de dados.
- Toda alteração de schema deve vir com migration revisável e estratégia de rollback quando viável.

## 8. Padrões de implementação

- TypeScript com tipos explícitos nas fronteiras de API e domínio.
- Separar componentes de apresentação, regras de negócio e acesso a dados.
- Evitar componentes monolíticos e lógica financeira dentro do JSX.
- Criar funções utilitárias testáveis para moeda, datas, totais e cálculos.
- Usar `Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })` para exibição de moeda.
- Datas devem respeitar timezone e regras de competência/vencimento definidas pelo domínio.
- Formulários devem validar no cliente para UX e no servidor para segurança.
- Mensagens de erro devem ser úteis ao usuário, sem expor detalhes internos.
- Não instalar biblioteca sem justificar necessidade, compatibilidade e impacto.
- Não remover código existente sem verificar referências e comportamento.
- Não deixar `TODO`, botões sem ação ou links quebrados em fluxos apresentados como concluídos.

## 9. Responsividade e acessibilidade

- Projetar primeiro para telas pequenas e expandir para desktop.
- Navegação mobile deve ser simples e não esconder ações essenciais.
- Tabelas podem usar scroll horizontal, colunas prioritárias ou apresentação alternativa em cards compactos; escolher conforme o conteúdo.
- Inputs devem ter labels reais e mensagens de validação associadas.
- Garantir foco visível, navegação por teclado e ordem de tabulação.
- Diálogos devem gerenciar foco e permitir fechamento acessível.
- Não comunicar estado apenas por cor.
- Respeitar redução de movimento.

## 10. Processo de trabalho por tarefa

Para cada solicitação:

1. **Entender:** resumir o comportamento esperado e identificar arquivos envolvidos.
2. **Planejar:** listar passos curtos e riscos, principalmente para banco e regras financeiras.
3. **Consultar:** revisar documentação oficial e referências visuais relevantes.
4. **Implementar:** fazer a menor alteração coerente, preservando padrões existentes.
5. **Validar:** executar lint, typecheck, testes e build disponíveis no projeto.
6. **Revisar:** verificar responsividade, acessibilidade, estados de erro/vazio e possíveis regressões.
7. **Relatar:** informar arquivos alterados, comportamento entregue, testes executados e pendências reais.

Não executar grandes refatorações junto com uma funcionalidade pequena. Não modificar áreas fora do escopo sem explicar e obter autorização.

## 11. Quando trabalhar em interface

Antes de finalizar uma tela, verificar:

- Existe uma ação principal clara?
- O conteúdo mais importante aparece primeiro?
- Os dados têm contexto e formatação correta?
- A tela tem estados de loading, vazio, erro e sucesso?
- A hierarquia visual é distinta de um template genérico?
- Os componentes pertencem ao mesmo sistema visual?
- As animações têm propósito e não atrapalham?
- A versão mobile continua utilizável?
- O teclado e leitores de tela conseguem operar os controles?

Se a tela parecer um template SaaS genérico, não a considere pronta. Reavalie composição, hierarquia, tipografia, densidade de informação e detalhes de interação.

## 12. Comunicação

- Responder em português do Brasil.
- Ser direto e técnico, sem esconder limitações.
- Não afirmar que algo está pronto se só foi criado o visual.
- Diferenciar claramente mock, integração parcial e funcionalidade real.
- Se uma decisão importante estiver ausente, apresentar uma recomendação e pedir confirmação apenas quando necessário.
- Ao concluir, listar: o que foi feito, arquivos principais, testes realizados e próximo passo recomendado.

## 13. Primeira tarefa ao abrir o projeto

Não comece criando telas imediatamente.

Primeiro:
1. Leia este arquivo e o README.
2. Faça um diagnóstico da estrutura atual.
3. Informe a stack detectada e o estado de implementação.
4. Identifique o que já existe de autenticação, banco, rotas, layout e componentes.
5. Aponte divergências entre o repositório e a arquitetura planejada.
6. Proponha uma sequência de implementação para a próxima etapa, sem alterar arquivos até que o usuário aprove o plano quando houver mudanças estruturais relevantes.
