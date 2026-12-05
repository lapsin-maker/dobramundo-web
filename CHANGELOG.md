# Histórico de mudanças

O formato segue o [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e as versões seguem o [Versionamento Semântico](https://semver.org/lang/pt-BR/).

## [Não lançado]

## [2.4.0] - 2026-12-05

Hangar e editor do piloto em aquarela.

- **Hangar e piloto em aquarela.** O hangar mostra as ilustrações dos aviões da versão original, com a cor, a estampa e o piloto montado. O editor do piloto mostra a criança pintada de frente, com pele, roupa, cabelo, olhos, óculos, acessório, aparelho auditivo e cadeira de rodas ou andador. A cor da camisa não mancha mais a calça.

## [2.3.1] - 2026-12-05

Estampas e sombra como na versão original.

- **Estampas da versão original.** As 25 estampas dos aviões são as imagens da versão Python, no hangar e no voo, multiplicadas pela cor escolhida.
- **Sombra do avião como na versão original.** Elipse achatada e suave, que diminui e clareia quando o avião sobe.

## [2.3.0] - 2026-12-05

Voo em aquarela, como na versão original.

### Etapa 9 - Voo em aquarela

- **Paisagem pintada no voo, como na versão original.** O fundo é a aquarela da cidade em cada estágio (industrial, despertar e solarpunk), e a pintura nova chega primeiro pelo horizonte.
- **Rio e chão pintados.** Em Manaus, as águas escuras do Negro e barrentas do Solimões correm lado a lado numa emenda que ondula; na Caatinga, o chão é de terra pintada.
- **Margens em aquarela.** Casas sobre palafitas, porto, açaizeiros, samaúma, Teatro Amazonas, mandacaru, umbuzeiro, mangueiras, cisternas e parreiras ladeiam o caminho e mudam com a cidade.
- O acabamento de papel não desenha mais faixas retas no chão.

### Etapa 10 - Objetos, avião e piloto em aquarela

- **Resíduos, power-ups e obstáculos pintados.** Garrafas, latas, papel, vidro, escudo, ímã e reparo são os desenhos em aquarela da versão original, e os obstáculos industriais viram solares conforme a cidade muda.
- **Avião e piloto em aquarela.** A dobradura escolhida aparece ilustrada, com a cor e a estampa do hangar, e o piloto vai sentado de costas, com pele, roupa, cabelo, aparelho auditivo e cadeira de rodas ou andador escolhidos.

## [2.2.1] - 2026-12-04

Som no Safari antigo.

- **Som também no Safari antigo.** Cada música e efeito ganhou uma cópia em M4A (AAC), baixada só pelos navegadores que não tocam OGG.

## [2.2.0] - 2026-12-04

Vida na paisagem, ensaio guiado e acessibilidade auditada.

### Etapa 8 - Vida na paisagem e acabamento

- **Ensaio com guia sobre o avião.** Um anel acompanha o avião e setas grandes mostram para onde ir em cada passo; o objeto do passo (papel ou obstáculo) fica marcado.
- **Encontro das águas.** No meio da transformação de Manaus, o rio se divide nas águas escuras do Negro e barrentas do Solimões.
- **Animais da região.** De vez em quando aparecem bichos à beira do caminho (o boto salta no rio), mais nos desafios com fauna.
- **Barco no horizonte de Manaus**, como o bonde de Petrolina.
- **Obstáculos da era final.** Lótus solar, compostor, passarela de fauna, arco de trepadeira, torres e viaduto do pomar aparecem desenhados.
- **Horizonte por estágio.** Silhuetas regionais no horizonte trocam do industrial ao verde e ao solarpunk.
- **Acessibilidade auditada.** Uma auditoria automática (WCAG 2.1 AA) percorre todas as telas, também no alto contraste; os cartões das obras e o botão Pausa agora são lidos como aparecem.
- Verificação do GitHub mais rápida, com os testes no navegador divididos em quatro máquinas.

## [2.1.0] - 2026-12-04

Tudo o que a versão Python tinha e a 2.0.0 ainda não trazia.

### Etapa 7 - O que faltava da versão Python

- **Ensaio de controles.** Antes da primeira decolagem, um voo de treino sem vidas ensina a mover, pegar o papel, passar por cima, por baixo e desviar para o lado. Dá para pular, seguir para o próximo passo e repetir em Opções ("Rever voo").
- **Treino de mira.** O botão "Mirar" (na preparação e em Opções) ensina a apontar, esperar o anel e afastar o cursor.
- **Desafios comunitários.** Em Opções › Supervisor, o desafio gira entre voo aleatório e os quatro desafios de cada região. O voo usa a semente do desafio, anuncia o tema na decolagem, prefere o material que mais falta para a próxima obra e mostra mais peças do tema na paisagem (porto e balsas, palafitas, pomares, árvores, usinas, bonde).
- **Controle por velocidade.** Em Opções › Controle, o corpo pode indicar a velocidade do avião em vez da posição.
- **Vila desenhada.** As obras prontas aparecem na pintura da vila, a próxima como silhueta com "?", e os moradores mostram seus pedidos em balões.
- **Era final no voo.** Os desenhos da era final (prédios, postes, bonde, dirigível e balões) aparecem no cenário solarpunk como recortes de papel em pé, carregados só quando o bioma é usado.
- **Andador.** O andador escolhido no editor do piloto agora aparece no voo (modelo low-poly, como a cadeira de rodas; os dois nunca ficam juntos).

## [2.0.0] - 2026-12-03

Primeira versão completa do Dobramundo no navegador: dá para jogar por um link, com webcam, mouse ou teclado, e até sem internet depois da primeira visita.

### Novidades da etapa 6 (esta versão)

- **Funciona sem internet.** Depois da primeira visita o jogo abre e voa offline. O site pode ser instalado como aplicativo (tela cheia), com ícone próprio.
- **Aviso de versão nova.** Quando há atualização, aparece "Nova versão disponível" com o botão "Recarregar". O jogo nunca recarrega sozinho no meio de um voo.
- **Carrega mais rápido.** O download inicial é de cerca de 460 kB compactados. A câmera (cerca de 20 MB) só é baixada depois do consentimento, e os modelos de cada bioma só quando ele é usado.
- A versão do jogo aparece discretamente na capa.
- Medição de desempenho e orçamento de peso conferido a cada alteração (veja `docs/desempenho.md`).
- Testes também no Firefox e no WebKit (Safari), além do Chromium.

### Etapa 5 - Caatinga e acabamento

- A Caatinga (Petrolina) passa a ser jogável, com cenário, obstáculos, música e aquarelas próprios.
- Modelos 3D low-poly para cenário, resíduos, vila e peças do piloto.
- Acabamento em aquarela e lápis sobre papel nas telas e no voo.
- Opções de acessibilidade: alto contraste, redução de movimento, tempos de permanência e preset calmo.

### Etapa 4 - Vila, mapa, hangar e som

- Escolha, criação, exportação e importação de pilotos (até 8 por navegador), guardados no próprio navegador.
- Vila com recursos e melhorias, mapa com estrelas, preparação do voo, hangar (aviões, cores, padrões e peças) e opções.
- Música por bioma e efeitos sonoros.

### Etapa 3 - Controle pelo corpo

- Controle pela webcam com seis segmentos do corpo (pés, tronco em pé, tronco sentado, mão esquerda, mão direita e cabeça), calibração, pausa quando a pessoa sai da imagem e cursor de permanência nos menus.
- O vídeo é processado só no computador de quem joga e nunca é enviado.

### Etapa 2 - Voo em Manaus

- Voo 3D jogável em Manaus, com teclado e mouse, HUD, pausa e tela de resultado.

### Etapa 1 - Regras do jogo

- Regras do Dobramundo reescritas em TypeScript, com os testes da versão em Python.

### Etapa 0 - Estrutura

- Projeto com Vite, TypeScript, testes, verificação automática (CI) e publicação no GitHub Pages.
