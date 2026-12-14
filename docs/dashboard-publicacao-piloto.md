# Dashboard real e validação do percurso da compra

Reaplicado e verificado em 14/12/2026 sobre o código-base `9ac0d55`. O ambiente anterior não preservou as alterações locais; esta versão deve ser mantida no GitHub para continuar no computador do responsável.

## Métricas

O painel autenticado usa `tenantDashboardOverview`, restrita ao proprietário e protegida por App Check em produção. O card de cadastro pendente e o checklist foram preservados. A rota protegida passa o UID real; não usa pedidos de exemplo nem estado local para o resumo. As demonstrações sem `storeId` permanecem apenas em testes/prévias.

- **Pedidos do dia:** todos os pedidos criados no dia comercial, inclusive cancelados.
- **Em andamento:** novos, em preparo e em entrega/retirada, inclusive de dias anteriores.
- **Valor em pedidos do dia:** soma dos pedidos não cancelados do dia. Inclui pedidos a pagar, taxa de entrega e pedidos do salão. Não é saldo Asaas, faturamento recebido, valor líquido ou conciliação de estornos/descontos da conta do salão.
- **Ticket médio:** valor dos pedidos não cancelados dividido pela quantidade desses pedidos.
- **Recentes:** três pedidos mais recentes, com links para os detalhes reais; o resumo não altera o status ao abrir esses links.

O dia usa América/São Paulo, UTC−03, sem horário de verão desde 2019; uma futura mudança legal exige revisar o cálculo. Os totais vêm de agregações do Firestore, sem limitação à primeira página de 50 pedidos. Loja pendente recebe zeros sem consultas operacionais; loja suspensa é recusada.

O resumo atualiza ao abrir, manualmente, após operações locais e a cada 60 segundos enquanto a visão geral estiver visível. Retorno à aba/foco tem intervalo mínimo de 15 segundos. Não há polling do resumo com a aba oculta ou Configurações aberta. Cada atualização de loja configurada/ativa faz cinco agregações e uma consulta de até três pedidos; o custo depende das entradas de índice examinadas. O polling operacional já existente foi preservado.

Falha inicial mostra erro e traços; falha após atualização preserva os dados anteriores com aviso. Logout limpa os números e invalida respostas em andamento.

## Correção do checkout

Os campos estavam disponíveis no HTML inicial antes da inicialização React e da leitura do rascunho. Em navegação rápida, o primeiro campo podia ser limpo, impedindo o pagamento. Agora os campos aguardam o carrinho e os dados da loja. Os testes conferem o nome preservado e a chegada efetiva a `/pagamento`.

Os testes do cadastro acompanham os rótulos obrigatórios. Os testes da lista de interesse simulam o Turnstile e incluem seu token; outro teste confirma que a inscrição fica bloqueada sem concluir o desafio. A chave fictícia está apenas no job de testes do CI, sem alterar a configuração de produção.

## Verificação local em 14/12/2026

- Build de produção aprovado.
- 166 testes de backend aprovados, incluindo oito cenários do resumo.
- 125 testes web aprovados, incluindo desktop/celular, cadastro, lista de interesse e compra presencial/Pix com transporte simulado.
- 17 testes do aplicativo de impressão aprovados, com dispositivo simulado.
- 14 testes de regras Firestore/Storage aprovados nos emuladores, sem relaxar as regras.
- Firestore emulado: agregações reais sobre mais de 50 pedidos, isolamento e compra presencial → reenvio idempotente → aceite → entrega → conclusão → confirmação de pagamento → uma única comanda na fila → totais atualizados.

O workflow também executa o novo roteiro de agregações no emulador. Para reproduzir, instale Node.js 22+, Java 21, Firebase CLI 15.34.2 e as dependências da raiz e de `firebase/employee-access`:

```bash
firebase emulators:exec --project demo-cardap-test --config firebase.emulators.json --only firestore "node scripts/test-dashboard-emulator.cjs"
```

O script recusa projetos reais e exige `FIRESTORE_EMULATOR_HOST=127.0.0.1:8180`. Não imprime em papel nem movimenta dinheiro.

## Publicação

A autenticação administrativa deste ambiente falhou com `Failed to authenticate, have you run firebase login?`. Não foram publicados serviços no Firebase, criadas cobranças, enviados pagamentos ou alterados segredos.

Em GETs sem autenticação ao endereço documentado de `cardap-e0bf0`, região `southamerica-east1`, `tenantSaveProfile`, `tenantOrderOperations`, `publicCheckout` e `salonOperations` responderam 400. Isso é compatível com callables existentes, mas não confirma versão nem funcionamento autenticado. `tenantDashboardOverview`, `tenantValidateAsaasAccount`, `publicCheckoutPix` e `asaasCheckoutWebhook` responderam 404: as rotas não foram encontradas nesses endereços; conferir projeto, região e inventário autenticado.

O domínio publicado não foi informado e não foi validado. A sequência para concluir a publicação e o piloto está em [publicação no computador](publicacao-no-computador.md).

A falha antiga de upload no emulador foi identificada como roteamento do Firebase CLI 15.34.2 através do proxy do ambiente, mesmo para o Firestore local. Com o roteamento corrigido somente para o emulador local, os 14 testes passaram. Isso não exigiu alteração das regras de produção; conexões externas mantiveram o proxy e a validação TLS.
