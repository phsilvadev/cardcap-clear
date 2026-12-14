# O que falta concluir no seu computador

Preparado em 14/12/2026. O código e os testes foram preparados neste atendimento; esta lista cobre o que depende de acesso às suas contas, do restaurante e dos equipamentos. Não envie chaves ou senhas pelo chat.

## 1. Atualizar e confirmar o projeto

Na pasta do Cardap, com as suas alterações locais preservadas, atualize a `main`:

```bash
git pull --ff-only origin main
npm ci
npm --prefix firebase/employee-access ci
npm install --global firebase-tools@15.34.2
firebase login
firebase projects:list
firebase functions:list --project cardap-e0bf0
```

Confirme no Firebase Console que `cardap-e0bf0` é o projeto correto. Se o projeto for outro, substitua o ID em todos os comandos e endereços deste roteiro. Se houver mudanças locais ou divergência no Git, resolva antes de publicar; não descarte configurações existentes.

## 2. Configurar o site e a proteção

Crie `.env.local` a partir de `.env.example` somente se ele ainda não existir. Preencha as configurações públicas Firebase, `AUTH_APP_ORIGIN`, `AUTH_TENANT_DOMAIN`, a chave pública Turnstile e a configuração de App Check/reCAPTCHA do domínio real. Preserve os valores que já estão em uso.

No Firebase, confira os domínios autorizados de autenticação e registre/configure o aplicativo web no App Check. Teste o login e a transferência para subdomínios antes de habilitar `AUTH_TENANT_SUBDOMAIN_LOGIN`. O hostname permitido do Turnstile nas Functions também precisa corresponder ao site publicado.

Mantenha `/em-breve` como entrada pública enquanto estiver preparando o lançamento. `CARDAP_PRELAUNCH_ONLY=false` libera o site completo e deve ser aplicado na hospedagem somente quando os fluxos essenciais estiverem homologados. Não use a chave fictícia do CI em produção.

## 3. Publicar o dashboard e a validação da carteira

Confira e mescle regras/índices com os usados pelos outros aplicativos do mesmo projeto. Publique e aguarde os índices ficarem prontos:

```bash
firebase deploy --only firestore:rules,firestore:indexes,storage --project cardap-e0bf0
firebase deploy --only functions:employee-access:tenantDashboardOverview,functions:employee-access:tenantSaveProfile,functions:employee-access:tenantValidateAsaasAccount --project cardap-e0bf0
```

Os seletores usam a codebase **`employee-access`** do `firebase.json`; omiti-la em um deploy seletivo pode selecionar a codebase errada. Os guias do checkout, WhatsApp e lista de interesse foram corrigidos para usar esse prefixo.

Publique também o frontend Next.js na sua hospedagem, com as variáveis reais. Os comandos acima publicam backend/regras, não o site. Como há rotas de servidor, use Firebase App Hosting ou uma hospedagem compatível com Next.js SSR; não trate o projeto como um site somente estático. Confira domínio e HTTPS após publicar.

## 4. Publicar e homologar os pagamentos

Consulte [checkout e Asaas](checkout-deployment.md) e [validação de conta independente](asaas-validacao-conta.md). Comece em ambiente de homologação; não troque uma configuração de produção já em uso para sandbox.

Cadastre as credenciais pelo Secret Manager:

```bash
firebase functions:secrets:set ASAAS_API_KEY --project cardap-e0bf0
firebase functions:secrets:set ASAAS_WEBHOOK_TOKEN --project cardap-e0bf0
```

Configure o ambiente Asaas e a habilitação Pix nas Functions, conforme o guia. Quando conta, split, carteira, segredos e App Check estiverem prontos, publique os serviços financeiros:

```bash
firebase deploy --only functions:employee-access:publicCheckout,functions:employee-access:publicCheckoutPix,functions:employee-access:asaasCheckoutWebhook --project cardap-e0bf0
```

No Asaas, configure o webhook com a URL publicada e o token correspondente. A conta criadora precisa permitir split; a carteira destinatária deve ser a do restaurante. Confirme os dados do titular em Configurações → Recebimentos. Essa conferência não substitui a aprovação cadastral nem comprova recebimento de dinheiro.

Homologue primeiro em sandbox; depois confira uma operação autorizada em produção e o recebimento na carteira correta. Valide expiração, repetição de webhook, cancelamento e estorno. Não apague uma tentativa incerta para forçar nova cobrança.

## 5. Validar o restaurante piloto

Registre ambiente, versão, horário e IDs dos pedidos, sem dados pessoais ou chaves nos registros compartilhados.

- [ ] Cadastro inicial mostra checklist e zeros, sem pedidos fictícios; dados, cardápio e produtos são salvos corretamente.
- [ ] Uma compra presencial de entrega e outra de retirada: preço, taxa, endereço e instruções corretos; reenvio não duplica pedido.
- [ ] Painel: aceitar → preparar → entregar/retirar → concluir → registrar pagamento presencial.
- [ ] Resumo confere com pedidos reais; cancelado não entra no valor e pedido antigo em aberto continua em andamento.
- [ ] Pix não libera cozinha ou impressão antes da confirmação do backend.
- [ ] Segundo restaurante e funcionários não acessam dados ou funções de outra loja.
- [ ] Salão: abrir mesa, adicionar pedido, pedir conta, registrar pagamento no caixa, encerrar e liberar a mesa.
- [ ] Rede e sessão: sair limpa os dados; erro de conexão não vira zero ou demonstração; retomar não duplica operações.

## 6. Impressora, aplicativos e WhatsApp

Instale o [Cardap Impressão](../desktop/printing/README.md) no computador do restaurante e autorize o equipamento para aquela loja. Teste uma impressora térmica real: acentuação, largura, impressão automática/manual, reimpressão, cabo desconectado e recuperação após reiniciar, sem duplicação indevida.

Garçom e entregador precisam ser testados nos aparelhos reais. Gere as versões instaláveis, disponibilize os arquivos e preencha os links de instalação previstos em `.env.example` quando estiverem disponíveis.

Para WhatsApp, será necessário um servidor Evolution API por HTTPS, número de teste e os segredos. Siga o [guia da integração](whatsapp-evolution.md). Não é necessário restaurar a tela de conversas que foi retirada do escopo.

## 7. Acompanhamento antes de liberar

- [ ] Configurar alertas de orçamento/gastos no Google Cloud/Firebase; alertas não bloqueiam automaticamente despesas.
- [ ] Conferir logs e falhas de Functions, App Check e erros do site.
- [ ] Definir backups e testar recuperação em ambiente separado.
- [ ] Conferir cadastro real de interessados em `/em-breve`; para ele funcionar, publicar `publicJoinWaitlist` e configurar o Turnstile, conforme [o guia](launch-waitlist.md).
- [ ] Validar a conta do cliente com o backend publicado e conferir todos os fluxos demonstrativos restantes no [checklist geral](pendencias-sistema.md).
- [ ] Liberar o sistema completo e acompanhar o primeiro restaurante.

Planos/assinaturas, serviços externos ainda não configurados e distribuição dos aplicativos não ficam concluídos apenas pelo push deste código. Atualize os itens somente depois de verificar cada resultado real.
