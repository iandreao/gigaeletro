(function () {
  "use strict";

  var TEXTO_INICIAL = "Clique no microfone e fale os materiais que você precisa.";
  var TEXTO_OUVINDO = "Ouvindo... Dite os produtos. Clique para parar.";
  var TEXTO_ERRO = "Acesso ao microfone negado ou não suportado. Por favor, utilize o formulário tradicional ou revise as permissões do seu navegador.";
  var NUMEROS = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, cem: 100 };

  var raiz = null;
  var gravador = null;
  var captura = null;
  var botaoMic = null;
  var ondas = null;
  var statusEl = null;
  var area = null;
  var avancar = null;
  var painelLista = null;
  var listaEl = null;
  var campoNovo = null;
  var confirmarLista = null;
  var enviandoLista = false;
  var intencoes = [];
  var prefixoFala = "";
  var escrevendo = false;
  var reconhecimento = null;
  var ouvindo = false;
  var iniciando = false;
  var erroAtivo = false;
  var modoIntencoes = false;
  var catalogoTravado = false;
  var escolhaTradicional = false;
  var tipoOrcamentoTravado = "";
  var ultimaTransicaoVoz = "";
  var ultimoTimestampVoz = 0;

  function criarTela() {
    var fundo = document.createElement("div");
    fundo.className = "gv-backdrop";
    fundo.innerHTML =
      '<div class="gv-welcome-modal" role="dialog" aria-modal="true" aria-labelledby="gv-titulo">' +
        '<div class="gv-etapa" data-gv-etapa="escolha">' +
          '<h2 class="gv-titulo" id="gv-titulo">As melhores soluções para sua empresa e sua residência, você encontra na GigaEletro.</h2>' +
          '<div class="gv-cards">' +
            '<div class="gv-card" data-gv-card="tradicional">' +
              '<button class="gv-card-btn" type="button" data-gv-acao="catalogo">TRADICIONAL</button>' +
              '<p class="gv-card-texto">Consultar o Catálogo de Produtos</p>' +
            "</div>" +
            '<div class="gv-card" data-gv-card="voz">' +
              '<button class="gv-card-btn" type="button" data-gv-acao="voz">COMANDO DE VOZ</button>' +
              '<p class="gv-card-texto">Diga as quantidades e os produtos desejados (Ex.: 1 alicate, 2 furadeiras, 8 lâmpadas).</p>' +
            "</div>" +
          "</div>" +
        "</div>" +
      "</div>";
    fundo.addEventListener("click", aoClicar);
    aplicarRestricaoModalidadeUI();
    return fundo;
  }

  function botoesCatalogo() {
    /* Só o botão do formulário trava no modo voz. Produtos, no menu, troca para o tradicional. */
    var hero = document.getElementById("btnVerCatalogo") || document.querySelector(".hero-acao [data-abrir-catalogo]");
    return [hero].filter(Boolean);
  }

  function modalidadeAtualOrcamento() {
    if (window.GigaModalidadeOrcamento && typeof window.GigaModalidadeOrcamento.atual === "function") {
      return window.GigaModalidadeOrcamento.atual();
    }
    return null;
  }

  function normalizarModalidade(destino) {
    return destino === "voz" || destino === "Comando de Voz" ? "voz" : "tradicional";
  }

  function modalidadeAtivaRestrita() {
    /* Travado (reedição) ou lista já com itens: só essa modalidade fica liberada. */
    if (tipoOrcamentoTravado === "Comando de Voz") return "voz";
    if (tipoOrcamentoTravado === "Tradicional") return "tradicional";
    return modalidadeAtualOrcamento();
  }

  function definirCardModalidade(card, desabilitado) {
    if (!card) return;
    var botao = card.querySelector(".gv-card-btn, [data-gv-acao]");
    card.classList.toggle("is-disabled", !!desabilitado);
    card.setAttribute("aria-disabled", desabilitado ? "true" : "false");
    if (botao) {
      botao.disabled = !!desabilitado;
      if (desabilitado) botao.setAttribute("disabled", "disabled");
      else botao.removeAttribute("disabled");
      botao.setAttribute("aria-disabled", desabilitado ? "true" : "false");
    }
  }

  function definirControleMenu(el, desabilitado) {
    if (!el) return;
    el.classList.toggle("is-disabled", !!desabilitado);
    el.setAttribute("aria-disabled", desabilitado ? "true" : "false");
    if (desabilitado) {
      el.setAttribute("tabindex", "-1");
      if ("disabled" in el) el.disabled = true;
    } else {
      el.removeAttribute("tabindex");
      if ("disabled" in el) el.disabled = false;
    }
  }

  function emEdicaoOrcamento() {
    return tipoOrcamentoTravado === "Tradicional" || tipoOrcamentoTravado === "Comando de Voz";
  }

  function modoVozAtivo() {
    if (tipoOrcamentoTravado === "Comando de Voz") return true;
    if (tipoOrcamentoTravado === "Tradicional") return false;
    if (modalidadeAtualOrcamento() === "voz") return true;
    return !escolhaTradicional && (modoIntencoes || !!(gravador && !gravador.hidden));
  }

  function definirBotaoPrincipal(desabilitado, rotulo, modalidade) {
    var botao = document.getElementById("btnVerCatalogo");
    if (!botao) return;
    botao.textContent = rotulo;
    botao.dataset.gvModalidade = modalidade || "tradicional";
    botao.hidden = false;
    botao.classList.toggle("is-disabled", !!desabilitado);
    botao.disabled = !!desabilitado;
    if (desabilitado) botao.setAttribute("disabled", "disabled");
    else botao.removeAttribute("disabled");
    botao.setAttribute("aria-disabled", desabilitado ? "true" : "false");
  }

  function definirMenuProdutos(desabilitado) {
    definirControleMenu(document.getElementById("btnProdutos"), desabilitado);
  }

  function aplicarRestricaoModalidadeUI() {
    var edicao = emEdicaoOrcamento();
    var ativa = modalidadeAtivaRestrita();
    var voz = modoVozAtivo();
    if (edicao) document.body.dataset.gvEdicaoOrcamento = "1";
    else delete document.body.dataset.gvEdicaoOrcamento;
    var marcaModalidade = voz ? "voz" : ativa;
    if (marcaModalidade) document.body.dataset.gvModalidadeAtiva = marcaModalidade;
    else delete document.body.dataset.gvModalidadeAtiva;
    document.body.classList.toggle("gv-modo-voz-ativo", !!voz);
    /* Trava dura do catálogo só no Comando de Voz (bloqueia setCatalogo). */
    if (voz) {
      catalogoTravado = true;
      document.body.dataset.gvCatalogoTravado = "1";
    } else {
      catalogoTravado = false;
      if (document.body.dataset.gvCatalogoTravado) delete document.body.dataset.gvCatalogoTravado;
    }

    /* Menus Tipo/Meus Orçamentos: só na reedição. */
    definirControleMenu(document.getElementById("btnTipoOrcamento"), edicao);
    document.querySelectorAll("[data-abrir-historico]").forEach(function (el) {
      definirControleMenu(el, edicao);
    });

    var escopo = raiz && document.body.contains(raiz) ? raiz : document;
    var cardTrad = escopo.querySelector('[data-gv-card="tradicional"]');
    var cardVoz = escopo.querySelector('[data-gv-card="voz"]');
    if (edicao) {
      definirCardModalidade(cardTrad, true);
      definirCardModalidade(cardVoz, true);
    } else {
      definirCardModalidade(cardTrad, ativa === "voz");
      definirCardModalidade(cardVoz, ativa === "tradicional");
    }

    /* Catálogo: habilitado só no Tradicional. Em voz desabilita Ver Catálogo + Produtos. */
    if (edicao && tipoOrcamentoTravado === "Comando de Voz") {
      definirBotaoPrincipal(false, "Comando de Voz", "voz");
      definirMenuProdutos(true);
      return;
    }
    if (voz) {
      definirBotaoPrincipal(true, "Ver Catálogo de Produtos", "tradicional");
      definirMenuProdutos(true);
      return;
    }
    if (escolhaTradicional || ativa === "tradicional" || (edicao && tipoOrcamentoTravado === "Tradicional")) {
      definirBotaoPrincipal(false, "Ver Catálogo de Produtos", "tradicional");
      definirMenuProdutos(false);
      return;
    }
    /* Sem tipo escolhido: Ver Catálogo apagado (padrão inicial); menu Produtos livre. */
    definirBotaoPrincipal(true, "Ver Catálogo de Produtos", "tradicional");
    definirMenuProdutos(false);
  }

  function confirmarTrocaModalidade(destino) {
    var dest = normalizarModalidade(destino);
    var ativa = modalidadeAtivaRestrita();
    /* Modalidade oposta já desabilitada na UI: bloqueio silencioso, sem alert/confirm. */
    if (ativa && ativa !== dest) return false;
    return true;
  }

  function atualizarBotaoPrincipalModalidade() {
    aplicarRestricaoModalidadeUI();
  }

  function travarCatalogo() {
    catalogoTravado = true;
    document.body.dataset.gvCatalogoTravado = "1";
    aplicarRestricaoModalidadeUI();
  }

  function liberarCatalogo() {
    /* Fecha sinais de voz locais antes de avaliar o modo ativo. */
    if (!modoVozAtivo()) {
      catalogoTravado = false;
      if (document.body.dataset.gvCatalogoTravado) delete document.body.dataset.gvCatalogoTravado;
    }
    aplicarRestricaoModalidadeUI();
  }

  function reabrirBoasVindas() {
    pararEscuta();
    /* Encerra o card de voz antes de liberar o catálogo (× sem itens). */
    modoIntencoes = false;
    escolhaTradicional = false;
    limparTranscricao();
    limparIntencoes();
    if (gravador) gravador.hidden = true;
    if (raiz) {
      raiz.remove();
      raiz = null;
    }
    liberarCatalogo();
    raiz = criarTela();
    document.body.appendChild(raiz);
    alinharEscolha();
    refletirTipoOrcamento({ exibir: false });
    aplicarRestricaoModalidadeUI();
  }

  function modoGigaVozAberto() {
    if (modoIntencoes) return true;
    if (raiz && document.body.contains(raiz)) return true;
    return !!(gravador && !gravador.hidden);
  }

  function refletirTipoOrcamento(opcoes) {
    var botao = document.getElementById("btnTipoOrcamento");
    if (!botao) return;
    var modalidade = modalidadeAtualOrcamento();
    var gravadorAberto = !!(gravador && !gravador.hidden);
    var modoVoz = tipoOrcamentoTravado === "Comando de Voz"
      || modalidade === "voz"
      || modoIntencoes
      || gravadorAberto;
    botao.setAttribute("aria-pressed", modoVoz ? "true" : "false");
    /* exibir true/false controla o rodapé de validade; sem exibir só atualiza o texto se já estiver visível. */
    var cfg = opcoes || {};
    var detalhe = { voz: modoVoz };
    if (cfg.exibir === true || cfg.exibir === false) detalhe.exibir = cfg.exibir;
    document.dispatchEvent(new CustomEvent("gv-tipo-orcamento", { detail: detalhe }));
    atualizarBotaoPrincipalModalidade(modoVoz ? "voz" : (escolhaTradicional || modalidade === "tradicional" ? "tradicional" : null));
  }

  function fecharCatalogoAberto() {
    var catalogo = document.querySelector("[data-catalogo-modal]");
    if (!catalogo || catalogo.hidden) return;
    var fechar = catalogo.querySelector("[data-fechar-catalogo]");
    if (fechar) fechar.dispatchEvent(new MouseEvent("click", { bubbles: false, cancelable: true }));
  }

  function fecharHistoricoAberto() {
    var historico = document.querySelector("[data-historico]");
    if (!historico || historico.hidden) return;
    var fechar = historico.querySelector("[data-fechar-historico]");
    if (fechar) fechar.dispatchEvent(new MouseEvent("click", { bubbles: false, cancelable: true }));
  }

  function aoClicarMenu(evento) {
    var item = evento.target.closest && evento.target.closest("a, button");
    if (!item || !evento.currentTarget.contains(item)) return;
    fecharCatalogoAberto();
    fecharHistoricoAberto();
    if (item.id === "btnTipoOrcamento") return;
    /* Produtos / catálogo: bloqueados no Comando de Voz. */
    var abreCatalogo = item.id === "btnProdutos" || item.hasAttribute("data-abrir-catalogo");
    if (abreCatalogo && (modoVozAtivo() || item.classList.contains("is-disabled") || item.getAttribute("aria-disabled") === "true" || !confirmarTrocaModalidade("tradicional"))) {
      evento.preventDefault();
      evento.stopImmediatePropagation();
      return;
    }
    if (modoGigaVozAberto() && item.id !== "btnTipoOrcamento") desligarModoGigaVoz();
  }

  function ligarMenuSoberano() {
    var menu = document.getElementById("menu");
    if (!menu || menu.dataset.gvSoberano) return;
    menu.dataset.gvSoberano = "1";
    menu.addEventListener("click", aoClicarMenu, true);
    aplicarRestricaoModalidadeUI();
  }

  function aoAbrirMenuMobile() {
    if (!window.matchMedia("(max-width: 760px)").matches) return;
    if (modoGigaVozAberto()) desligarModoGigaVoz();
    fecharCatalogoAberto();
  }

  function ligarMenuMobile() {
    var menu = document.querySelector(".nav-toggle");
    if (!menu || menu.dataset.gvMenu) return;
    menu.dataset.gvMenu = "1";
    menu.addEventListener("click", aoAbrirMenuMobile);
  }

  function desligarModoGigaVoz() {
    pararEscuta();
    /* Tradicional ativo: o orçamento permanece e Produtos volta na hora. */
    modoIntencoes = false;
    liberarCatalogo();
    limparTranscricao();
    limparIntencoes();
    if (gravador) gravador.hidden = true;
    if (raiz) {
      raiz.remove();
      raiz = null;
    }
    limparAlturaFormularioMobile();
    refletirTipoOrcamento({ exibir: false });
  }

  function alternarTipoOrcamento(evento) {
    if (evento) evento.preventDefault();
    /* Em reedição o menu fica desabilitado; não abre a escolha. */
    if (emEdicaoOrcamento()) return;
    if (modoGigaVozAberto() && !raiz) desligarModoGigaVoz();
    if (raiz && document.body.contains(raiz)) {
      aplicarRestricaoModalidadeUI();
      return;
    }
    reabrirBoasVindas();
  }

  function aplicarTipoOrcamentoTravado(tipo) {
    tipoOrcamentoTravado = tipo === "Comando de Voz" || tipo === "Tradicional" ? tipo : "";
    if (tipoOrcamentoTravado) {
      /* Reedição: fecha a escolha central; menus e cards ficam travados. */
      if (raiz) { raiz.remove(); raiz = null; }
      fecharHistoricoAberto();
    }
    if (tipoOrcamentoTravado === "Comando de Voz") {
      escolhaTradicional = false;
      modoIntencoes = true;
      travarCatalogo();
      atualizarBotaoPrincipalModalidade("voz");
    } else if (tipoOrcamentoTravado === "Tradicional") {
      escolhaTradicional = true;
      modoIntencoes = false;
      liberarCatalogo();
      atualizarBotaoPrincipalModalidade("tradicional");
    } else {
      atualizarBotaoPrincipalModalidade(modalidadeAtualOrcamento());
    }
    aplicarRestricaoModalidadeUI();
  }

  function abrirTipoOrcamento(tipo) {
    if (tipo === "Comando de Voz") {
      if (!confirmarTrocaModalidade("voz")) return;
      escolhaTradicional = false;
      modoIntencoes = true;
      /* Reedição: só sincroniza UI; o botão "Comando de Voz" abre o microfone sob demanda. */
      if (!emEdicaoOrcamento()) abrirGravador();
      else {
        if (raiz) { raiz.remove(); raiz = null; }
        if (gravador) gravador.hidden = true;
        travarCatalogo();
      }
      atualizarBotaoPrincipalModalidade("voz");
      refletirTipoOrcamento({ exibir: true });
      aplicarRestricaoModalidadeUI();
      return;
    }
    if (!confirmarTrocaModalidade("tradicional")) return;
    if (modoGigaVozAberto() && !emEdicaoOrcamento()) desligarModoGigaVoz();
    else {
      if (raiz) { raiz.remove(); raiz = null; }
      if (gravador) gravador.hidden = true;
      modoIntencoes = false;
    }
    escolhaTradicional = true;
    liberarCatalogo();
    refletirTipoOrcamento({ exibir: true });
    atualizarBotaoPrincipalModalidade("tradicional");
    aplicarRestricaoModalidadeUI();
    if (!emEdicaoOrcamento()) {
      var produtos = document.getElementById("btnProdutos");
      if (produtos) produtos.click();
    }
  }

  function fecharBoasVindas() {
    if (!raiz) return;
    if (!confirmarTrocaModalidade("tradicional")) return;
    modoIntencoes = false;
    escolhaTradicional = true;
    liberarCatalogo();
    raiz.remove();
    raiz = null;
    limparAlturaFormularioMobile();
    refletirTipoOrcamento({ exibir: true });
    atualizarBotaoPrincipalModalidade("tradicional");
    /* Com os dados já completos, o próximo passo é o catálogo; senão, o preenchimento. */
    var proximo = formularioAmareloPronto()
      ? botoesCatalogo()[0]
      : document.querySelector('.cliente-form input[name="documento"]');
    if (proximo) proximo.focus();
  }

  function aoClientePronto() {
    /* Dados completos sem modelo escolhido: a escolha do Tipo de Orçamento volta para o cliente seguir. */
    if (escolhaTradicional || modoGigaVozAberto()) return;
    var catalogo = document.querySelector("[data-catalogo-modal]");
    var historico = document.querySelector("[data-historico]");
    if ((catalogo && !catalogo.hidden) || (historico && !historico.hidden)) return;
    reabrirBoasVindas();
    var primeiraOpcao = raiz && raiz.querySelector("[data-gv-acao]");
    if (primeiraOpcao) primeiraOpcao.focus();
  }

  function aoClicar(evento) {
    var acao = evento.target.closest("[data-gv-acao]");
    if (!acao || acao.disabled || acao.getAttribute("aria-disabled") === "true") return;
    var card = acao.closest(".gv-card");
    if (card && (card.classList.contains("is-disabled") || card.getAttribute("aria-disabled") === "true")) return;
    var nome = acao.getAttribute("data-gv-acao");
    if (nome === "catalogo") {
      if (!confirmarTrocaModalidade("tradicional")) return;
      fecharBoasVindas();
    }
    if (nome === "voz") {
      if (!confirmarTrocaModalidade("voz")) return;
      abrirGravador();
      atualizarBotaoPrincipalModalidade("voz");
    }
  }

  function criarGravador() {
    gravador = document.createElement("div");
    gravador.className = "gv-recorder-container";
    gravador.setAttribute("role", "dialog");
    gravador.setAttribute("aria-labelledby", "gv-recorder-titulo");
    gravador.innerHTML =
      '<button class="gv-fechar-voz" type="button" data-gv-fechar aria-label="Fechar Comando de voz e voltar à escolha do Tipo de Orçamento" title="Fechar e voltar">' +
        '<span aria-hidden="true">×</span>' +
      "</button>" +
      '<p class="gv-recorder-titulo" id="gv-recorder-titulo">Comando de voz</p>' +
      '<div class="gv-captura" data-gv-passo="captura">' +
        '<div class="gv-bloco-mic">' +
          '<div class="gv-waves" data-gv-ondas hidden aria-hidden="true"><span></span><span></span><span></span><span></span></div>' +
          '<button class="gv-mic" type="button" data-gv-mic aria-pressed="false" aria-label="Iniciar escuta">' +
            '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
              '<path d="M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3z"></path>' +
              '<path d="M19 11a7 7 0 0 1-14 0"></path>' +
              '<path d="M12 18v3"></path>' +
            "</svg>" +
          "</button>" +
        "</div>" +
        '<p class="gv-status-text" data-gv-status></p>' +
        '<textarea class="gv-transcript-area" data-gv-transcricao aria-label="Texto falado"></textarea>' +
        '<button class="gv-avancar" type="button" hidden disabled>Avançar para o Orçamento</button>' +
      "</div>" +
      '<div class="gv-intencoes" data-gv-passo="lista" hidden>' +
        '<p class="gv-intencoes-titulo">Lista de Produtos Solicitados</p>' +
        '<ul class="gv-intencoes-lista" data-gv-lista></ul>' +
        '<div class="gv-intencoes-add">' +
          '<input class="gv-intencoes-input" type="text" data-gv-novo aria-label="Novo material" placeholder="Digite um material">' +
          '<button class="gv-intencoes-mais" type="button" data-gv-adicionar aria-label="Adicionar">+</button>' +
        "</div>" +
        '<div class="gv-intencoes-espaco"></div>' +
        '<button class="gv-intencoes-confirmar" type="button" disabled>Confirmar e Enviar Lista</button>' +
      "</div>";
    captura = gravador.querySelector(".gv-captura");
    ondas = gravador.querySelector("[data-gv-ondas]");
    botaoMic = gravador.querySelector("[data-gv-mic]");
    statusEl = gravador.querySelector("[data-gv-status]");
    area = gravador.querySelector(".gv-transcript-area");
    avancar = gravador.querySelector(".gv-avancar");
    painelLista = gravador.querySelector(".gv-intencoes");
    listaEl = gravador.querySelector("[data-gv-lista]");
    campoNovo = gravador.querySelector("[data-gv-novo]");
    confirmarLista = gravador.querySelector(".gv-intencoes-confirmar");
    statusEl.textContent = TEXTO_INICIAL;
    area.value = "";
    botaoMic.addEventListener("click", alternarMicrofone);
    area.addEventListener("input", aoEditarTranscricao);
    avancar.addEventListener("click", avancarLista);
    listaEl.addEventListener("click", aoClicarLista);
    listaEl.addEventListener("focusout", aoSairEditor);
    listaEl.addEventListener("keydown", aoTeclarEditor);
    campoNovo.addEventListener("keydown", function (evento) {
      if (evento.key === "Enter") {
        evento.preventDefault();
        adicionarManual();
      }
    });
    gravador.querySelector("[data-gv-adicionar]").addEventListener("click", adicionarManual);
    confirmarLista.addEventListener("click", confirmarEnvio);
    gravador.querySelector("[data-gv-fechar]").addEventListener("click", fecharGravador);
    document.body.appendChild(gravador);
  }

  function fecharGravador() {
    if (reconhecimento) {
      try { reconhecimento.stop(); } catch (erro) { /* a sessão já pode ter terminado */ }
    }
    /* Descarta o que estava sendo ditado e volta para Tradicional / Comando de voz. */
    if (statusEl) statusEl.textContent = TEXTO_INICIAL;
    reabrirBoasVindas();
    var primeiraOpcao = raiz && raiz.querySelector("[data-gv-acao]");
    if (primeiraOpcao) primeiraOpcao.focus();
  }

  function abrirGravador() {
    if (raiz) {
      raiz.remove();
      raiz = null;
    }
    escolhaTradicional = false;
    pararEscuta();
    if (gravador) gravador.remove();
    enviandoLista = false;
    limparAlturaFormularioMobile();
    criarGravador();
    limparIntencoes();
    limparTranscricao();
    mostrarCaptura();
    erroAtivo = false;
    statusEl.textContent = TEXTO_INICIAL;
    gravador.hidden = false;
    modoIntencoes = true;
    travarCatalogo();
    refletirTipoOrcamento({ exibir: true });
    alinharComEnvio();
    botaoMic.focus();
  }

  function mostrarCaptura() {
    if (captura) captura.hidden = false;
    if (painelLista) painelLista.hidden = true;
    var titulo = gravador && gravador.querySelector(".gv-recorder-titulo");
    if (titulo) {
      titulo.hidden = false;
      titulo.textContent = "Comando de voz";
    }
    alinharComEnvio();
  }

  function medirColunaCentral() {
    var formulario = document.querySelector(".hero-centro .cliente-form") || document.querySelector(".cliente-form");
    if (!formulario) return null;
    var formRect = formulario.getBoundingClientRect();
    if (formRect.width < 1) return null;
    var tipo = formulario.querySelector(".form-tipo") || formulario.querySelector(".tipo-pessoa");
    var catalogo = document.getElementById("btnVerCatalogo");
    var tipoRect = tipo ? tipo.getBoundingClientRect() : null;
    var catRect = catalogo ? catalogo.getBoundingClientRect() : null;
    /* Escolha e voz cobrem Tipo de Pessoa e param perto de Ver Catálogo (folga menor no mobile). */
    var movel = window.matchMedia("(max-width: 980px)").matches;
    var folgaCatalogo = movel ? 10 : 20;
    var topo = tipoRect ? tipoRect.top : formRect.top;
    var catalogoVisivel = !!(catalogo && catRect && catRect.height > 1 && window.getComputedStyle(catalogo).display !== "none");
    var base = catalogoVisivel && catRect.top > topo + 120 ? catRect.top - folgaCatalogo : formRect.bottom;
    var topoVoz = topo;
    var baseVoz = base;
    /* No mobile o catálogo some durante a voz: o painel desce até o quadro Itens do Orçamento. */
    if (movel && !catalogoVisivel && gravador && !gravador.hidden) {
      var quadro = document.querySelector(".quote-side");
      var quadroRect = quadro ? quadro.getBoundingClientRect() : null;
      if (quadroRect && quadroRect.top > topo + 120) baseVoz = quadroRect.top - 8;
    }
    return {
      left: formRect.left,
      width: larguraColuna(formRect),
      top: topo,
      height: Math.max(160, base - topo),
      vozTop: topoVoz,
      vozHeight: Math.max(160, baseVoz - topoVoz),
      catalogo: medirFaixaCatalogo(formRect)
    };
  }

  function medirFaixaCatalogo(formRect) {
    var texto = document.querySelector(".hero-copy h1") || document.querySelector(".hero-copy");
    var botao = document.getElementById("btnVerCatalogo");
    var textoRect = texto ? texto.getBoundingClientRect() : null;
    var botaoRect = botao ? botao.getBoundingClientRect() : null;
    /* Logo abaixo do texto institucional e até cobrir Ver Catálogo, na largura da coluna. */
    var topo = textoRect && textoRect.height > 1 ? textoRect.bottom + 12 : formRect.top;
    var base = botaoRect && botaoRect.height > 1 ? botaoRect.bottom : formRect.bottom;
    if (base < topo + 120) base = Math.max(formRect.bottom, topo + 160);
    return {
      left: formRect.left,
      width: larguraColuna(formRect),
      top: topo,
      height: Math.max(160, base - topo)
    };
  }

  function larguraColuna(formRect) {
    /* No desktop a coluna central é fluida; abaixo de 981px os quadros seguem limitados a 416px. */
    if (window.matchMedia("(min-width: 981px)").matches) return formRect.width;
    return Math.min(416, formRect.width);
  }

  function ehMobileHome() {
    return window.matchMedia("(max-width: 767px)").matches;
  }

  function limparAlturaFormularioMobile() {
    var form = document.querySelector(".hero-centro .cliente-form") || document.querySelector(".cliente-form");
    if (!form) return;
    form.style.removeProperty("height");
    form.style.removeProperty("max-height");
    form.style.removeProperty("min-height");
    form.style.removeProperty("flex");
  }

  function sincronizarFormularioComEscolhaMobile(modal) {
    if (!ehMobileHome() || !modal || !document.body.contains(modal)) {
      limparAlturaFormularioMobile();
      return;
    }
    var form = document.querySelector(".hero-centro .cliente-form") || document.querySelector(".cliente-form");
    if (!form) return;
    /* Mantém a mesma folga atual entre a borda inferior do quadro e Ver Catálogo. */
    var folga = 10;
    var modalRect = modal.getBoundingClientRect();
    var formRect = form.getBoundingClientRect();
    if (modalRect.height < 40 || formRect.width < 1) return;
    var altura = Math.max(120, Math.round(modalRect.bottom - formRect.top + folga));
    form.style.setProperty("height", altura + "px", "important");
    form.style.setProperty("max-height", altura + "px", "important");
    form.style.setProperty("min-height", "0px", "important");
    form.style.setProperty("flex", "0 0 auto", "important");
  }

  function publicarColuna(medida) {
    if (!medida) return;
    var raizCss = document.documentElement;
    /* Largura e coluna do formulário, compartilhadas pela escolha e pelo microfone. */
    raizCss.style.setProperty("--gv-escolha-largura", medida.width + "px");
    raizCss.style.setProperty("--gv-escolha-esq", medida.left + "px");
    raizCss.style.setProperty("--gv-escolha-topo", medida.top + "px");
    if (ehMobileHome() && document.querySelector(".gv-welcome-modal")) {
      /* No mobile a escolha usa altura do conteúdo; a voz continua com a faixa medida. */
      raizCss.style.removeProperty("--gv-escolha-altura");
    } else {
      raizCss.style.setProperty("--gv-escolha-altura", medida.height + "px");
    }
    raizCss.style.setProperty("--gv-voz-topo", medida.vozTop + "px");
    raizCss.style.setProperty("--gv-voz-altura", medida.vozHeight + "px");
    if (!medida.catalogo) return;
    raizCss.style.setProperty("--gv-catalogo-esq", medida.catalogo.left + "px");
    raizCss.style.setProperty("--gv-catalogo-largura", medida.catalogo.width + "px");
    raizCss.style.setProperty("--gv-catalogo-topo", medida.catalogo.top + "px");
    raizCss.style.setProperty("--gv-catalogo-altura", medida.catalogo.height + "px");
  }

  function alinharEscolha() {
    var modal = document.querySelector(".gv-welcome-modal");
    var medida = medirColunaCentral();
    if (!medida) return;
    publicarColuna(medida);
    if (!modal) {
      limparAlturaFormularioMobile();
      return;
    }
    modal.style.setProperty("--gv-escolha-topo", medida.top + "px", "important");
    if (ehMobileHome()) {
      modal.style.removeProperty("--gv-escolha-altura");
      window.requestAnimationFrame(function () {
        sincronizarFormularioComEscolhaMobile(modal);
      });
      return;
    }
    modal.style.setProperty("--gv-escolha-altura", medida.height + "px", "important");
    limparAlturaFormularioMobile();
  }

  function centralizarModalHome(modal) {
    if (!modal || modal.hidden || modal.dataset.arrastado === "1" || modal.classList.contains("is-arrastando")) return;
    var foto = window.matchMedia("(min-width: 981px)").matches ? document.querySelector(".hero-foto") : null;
    var fotoDir = foto ? foto.getBoundingClientRect().right : 0;
    var lateral = document.querySelector(".quote-side");
    var lateralEsq = lateral ? lateral.getBoundingClientRect().left : 0;
    /* Faixa central: da fachada até "Itens do Orçamento" quando ele está ao lado; senão, até a borda da tela. */
    var faixaEsq = fotoDir > 0 ? fotoDir + 8 : 12;
    var faixaDir = fotoDir > 0 && lateralEsq > faixaEsq ? lateralEsq - 8 : window.innerWidth - 12;
    var identidade = modal.querySelector("[data-historico-identidade]");
    var teto = identidade && !identidade.hidden && window.innerWidth >= 768 ? 390 : 360;
    var largura = Math.min(teto, Math.max(240, faixaDir - faixaEsq));
    var esquerda = Math.round(faixaEsq + (faixaDir - faixaEsq - largura) / 2);
    if (esquerda < 12) esquerda = 12;
    var maximo = window.innerWidth - 12 - largura;
    if (esquerda > maximo) esquerda = Math.max(12, maximo);
    modal.style.left = esquerda + "px";
    modal.style.right = "auto";
    modal.style.top = "50%";
    modal.style.transform = "translateY(-50%)";
    modal.style.width = largura + "px";
    modal.style.maxWidth = largura + "px";
    /* Com a fachada à vista e "Itens do Orçamento" abaixo da coluna central, o modal sobe para não cobri-lo. */
    if (!lateral || fotoDir <= 0 || lateralEsq > faixaEsq) return;
    var altura = modal.offsetHeight;
    var cabecalho = document.querySelector(".site-header");
    var topoMinimo = (cabecalho ? cabecalho.getBoundingClientRect().bottom : 0) + 8;
    var baseMaxima = lateral.getBoundingClientRect().top - 8;
    if ((window.innerHeight + altura) / 2 > baseMaxima && baseMaxima - altura >= topoMinimo) {
      modal.style.top = Math.round(baseMaxima - altura) + "px";
      modal.style.transform = "none";
    }
  }

  function posicionarCatalogoColuna(modal) {
    if (!modal || modal.hidden || modal.dataset.arrastado === "1" || modal.classList.contains("is-arrastando")) return;
    var medida = medirColunaCentral();
    if (!medida || !medida.catalogo) return;
    publicarColuna(medida);
    var faixa = medida.catalogo;
    modal.style.setProperty("--gv-catalogo-esq", faixa.left + "px", "important");
    modal.style.setProperty("--gv-catalogo-largura", faixa.width + "px", "important");
    modal.style.setProperty("--gv-catalogo-topo", faixa.top + "px", "important");
    modal.style.setProperty("--gv-catalogo-altura", faixa.height + "px", "important");
    modal.style.marginTop = "0";
    modal.style.left = faixa.left + "px";
    modal.style.right = "auto";
    modal.style.top = faixa.top + "px";
    modal.style.width = faixa.width + "px";
    modal.style.maxWidth = faixa.width + "px";
    modal.style.height = faixa.height + "px";
    modal.style.maxHeight = faixa.height + "px";
    modal.style.transform = "none";
    var lista = modal.querySelector(".catalog-list");
    if (lista && window.matchMedia("(max-width: 980px)").matches) {
      lista.style.height = "";
      lista.style.maxHeight = "";
    }
  }

  function centralizarModaisAbertos() {
    posicionarCatalogoColuna(document.querySelector("[data-catalogo-modal]"));
    centralizarModalHome(document.querySelector("[data-historico]"));
  }

  function observarModaisHome() {
    var catalogo = document.querySelector("[data-catalogo-modal]");
    if (catalogo && !catalogo.dataset.gvCentro) {
      catalogo.dataset.gvCentro = "1";
      new MutationObserver(function () {
        window.requestAnimationFrame(function () { posicionarCatalogoColuna(catalogo); });
      }).observe(catalogo, { attributes: true, attributeFilter: ["hidden"] });
    }
    var historico = document.querySelector("[data-historico]");
    if (historico && !historico.dataset.gvCentro) {
      historico.dataset.gvCentro = "1";
      new MutationObserver(function () {
        window.requestAnimationFrame(function () { centralizarModalHome(historico); });
      }).observe(historico, { attributes: true, attributeFilter: ["hidden"], subtree: true });
    }
  }
  function posicionarGravador() {
    if (!gravador || gravador.hidden) return;
    var medida = medirColunaCentral();
    if (!medida) return;
    publicarColuna(medida);
    gravador.style.left = medida.left + "px";
    gravador.style.width = medida.width + "px";
    gravador.style.maxWidth = medida.width + "px";
    gravador.style.right = "auto";
    gravador.style.transform = "none";
  }

  function alinharComEnvio() {
    if (!gravador) return;
    posicionarGravador();
    var medida = medirColunaCentral();
    if (!medida) return;
    /* Cobre Tipo de Pessoa e deixa 20px livres acima de Ver Catálogo. */
    gravador.style.marginTop = "0";
    gravador.style.setProperty("--gv-voz-topo", medida.vozTop + "px", "important");
    gravador.style.setProperty("--gv-voz-altura", medida.vozHeight + "px", "important");
    gravador.style.top = medida.vozTop + "px";
    gravador.style.height = medida.vozHeight + "px";
    gravador.style.maxHeight = medida.vozHeight + "px";
  }

  function mostrarLista() {
    if (captura) captura.hidden = true;
    if (painelLista) painelLista.hidden = false;
    var titulo = gravador && gravador.querySelector(".gv-recorder-titulo");
    if (titulo) titulo.hidden = true;
    desenharLista();
    aplicarRestricaoModalidadeUI();
    alinharComEnvio();
    if (listaEl && listaEl.firstElementChild) {
      var editar = listaEl.querySelector(".gv-intencao-editar");
      if (editar) editar.focus();
    }
  }

  function apiReconhecimento() {
    return window.SpeechRecognition || window.webkitSpeechRecognition || null;
  }

  function definirOuvindo(ativo) {
    ouvindo = ativo;
    if (ondas) {
      ondas.hidden = !ativo;
      ondas.setAttribute("aria-hidden", ativo ? "false" : "true");
    }
    if (botaoMic) {
      botaoMic.setAttribute("aria-pressed", ativo ? "true" : "false");
      botaoMic.setAttribute("aria-label", ativo ? "Parar escuta" : "Iniciar escuta");
    }
  }

  function voltarEstadoInicial() {
    iniciando = false;
    definirOuvindo(false);
    if (!erroAtivo && statusEl && captura && !captura.hidden) statusEl.textContent = TEXTO_INICIAL;
  }

  function soltarMicrofone() {
    var atual = reconhecimento;
    reconhecimento = null;
    if (!atual) return;
    atual.onstart = null;
    atual.onend = null;
    atual.onerror = null;
    atual.onresult = null;
    try { atual.abort(); } catch (erro) { /* a sessão já pode ter terminado */ }
  }

  function mostrarErro() {
    erroAtivo = true;
    iniciando = false;
    soltarMicrofone();
    definirOuvindo(false);
    if (statusEl) statusEl.textContent = TEXTO_ERRO;
  }

  function pararEscuta() {
    erroAtivo = false;
    soltarMicrofone();
    voltarEstadoInicial();
  }

  function aoEditarTranscricao() {
    if (escrevendo) return;
    prefixoFala = area ? area.value : "";
    atualizarAvanco();
  }

  function temPalavra() {
    return !!(area && area.value.trim());
  }

  function atualizarAvanco() {
    if (!avancar) return;
    var ativo = temPalavra();
    avancar.hidden = !ativo;
    avancar.disabled = !ativo;
  }

  function limparTranscricao() {
    if (area) area.value = "";
    prefixoFala = "";
    ultimaTransicaoVoz = "";
    ultimoTimestampVoz = 0;
    atualizarAvanco();
  }

  function textoDoResultado(resultado) {
    return resultado && resultado[0] && resultado[0].transcript ? resultado[0].transcript : "";
  }

  function linhasConfirmadas() {
    if (!prefixoFala) return [];
    return prefixoFala.split("\n").filter(function (linha) {
      return linha.replace(/\s+/g, " ").trim();
    });
  }

  function mostrarRascunho(provisorio) {
    if (!area) return;
    var base = prefixoFala.replace(/\s+$/, "");
    var visivel = provisorio ? (base ? base + "\n" + provisorio : provisorio) : base;
    escrevendo = true;
    area.value = visivel;
    escrevendo = false;
    area.scrollTop = area.scrollHeight;
    atualizarAvanco();
  }

  function mesmaFalaEmCurso(anterior, atual) {
    if (!anterior || !atual) return false;
    return atual.indexOf(anterior) === 0 || anterior.indexOf(atual) === 0;
  }

  function confirmarTrecho(texto) {
    var agora = Date.now();
    var anterior = ultimaTransicaoVoz;
    var recente = (agora - ultimoTimestampVoz) <= 1500;
    var linhas = linhasConfirmadas();
    if (texto === anterior && recente) return;
    if (recente && mesmaFalaEmCurso(anterior, texto) && linhas.length) linhas[linhas.length - 1] = texto;
    else linhas.push(texto);
    prefixoFala = linhas.join("\n");
    ultimaTransicaoVoz = texto;
    ultimoTimestampVoz = agora;
    if (campoNovo) campoNovo.value = "";
    mostrarRascunho("");
    if (painelLista && !painelLista.hidden) {
      intencoes = separarIntencoes(prefixoFala);
      desenharLista();
    }
  }

  function iniciarEscuta() {
    var API = apiReconhecimento();
    if (!API) {
      mostrarErro();
      return;
    }
    soltarMicrofone();
    erroAtivo = false;
    iniciando = true;
    prefixoFala = area ? area.value.replace(/\s+$/, "") : "";
    ultimaTransicaoVoz = "";
    ultimoTimestampVoz = 0;
    var sessao = new API();
    reconhecimento = sessao;
    sessao.lang = "pt-BR";
    sessao.continuous = true;
    sessao.interimResults = true;
    sessao.onresult = function (evento) {
      if (reconhecimento !== sessao || !evento || !evento.results) return;
      var textoProvisorio = "";
      var textoDefinitivo = "";
      var i;
      var inicio = typeof evento.resultIndex === "number" ? evento.resultIndex : 0;
      for (i = inicio; i < evento.results.length; ++i) {
        var trecho = textoDoResultado(evento.results[i]);
        if (!trecho) continue;
        if (evento.results[i].isFinal) textoDefinitivo += trecho;
        else textoProvisorio += trecho;
      }
      textoProvisorio = textoProvisorio.replace(/\s+/g, " ").trim();
      textoDefinitivo = textoDefinitivo.replace(/\s+/g, " ").trim();
      /* Enquanto a frase cresce, só o campo atual muda. A lista não recebe linha nova. */
      if (campoNovo && textoProvisorio) campoNovo.value = textoProvisorio;
      if (!textoDefinitivo) {
        mostrarRascunho(textoProvisorio);
        return;
      }
      if (campoNovo) campoNovo.value = textoDefinitivo;
      confirmarTrecho(textoDefinitivo);
    };
    sessao.onstart = function () {
      if (reconhecimento !== sessao) return;
      iniciando = false;
      erroAtivo = false;
      definirOuvindo(true);
      if (statusEl) statusEl.textContent = TEXTO_OUVINDO;
    };
    sessao.onerror = function (evento) {
      if (reconhecimento !== sessao) return;
      var codigo = evento && evento.error;
      if (codigo === "not-allowed" || codigo === "service-not-allowed" || codigo === "audio-capture") mostrarErro();
    };
    sessao.onend = function () {
      if (reconhecimento !== sessao) return;
      if (ouvindo && !erroAtivo) {
        try {
          sessao.start();
          return;
        } catch (erro) { /* segue para encerrar */ }
      }
      reconhecimento = null;
      voltarEstadoInicial();
    };
    try {
      sessao.start();
    } catch (erro) {
      reconhecimento = null;
      mostrarErro();
    }
  }

  function alternarMicrofone() {
    if (ouvindo || iniciando) pararEscuta();
    else iniciarEscuta();
  }

  function semAcento(texto) {
    return String(texto || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  }

  var ESPECS = { mm: 1, cm: 1, km: 1, pol: 1, polegada: 1, polegadas: 1, amp: 1, amper: 1, ampere: 1, amperes: 1, v: 1, volt: 1, volts: 1, w: 1, watt: 1, watts: 1, awg: 1, kva: 1, va: 1, kv: 1 };
  var MEDIDAS = { m: 1, mt: 1, mts: 1, metro: 1, metros: 1 };

  function lerNumero(valor) {
    var qtd = parseFloat(String(valor || "").replace(",", "."));
    return isFinite(qtd) && qtd > 0 ? qtd : null;
  }

  function unidadeDepois(texto, fim) {
    var resto = String(texto || "").slice(fim);
    var solto = resto.match(/^\s*([A-Za-zÀ-ÿ]+)/);
    return solto ? semAcento(solto[1]) : "";
  }

  function quebrarPorQuantidade(texto) {
    var fonte = String(texto || "").replace(/\s+/g, " ").trim();
    if (!fonte) return [];
    var re = /\b(\d+(?:[.,]\d+)?|um|uma|dois|duas|tr[eê]s|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|treze|quatorze|catorze|quinze|vinte|trinta|quarenta|cinquenta|cem)\b/gi;
    var pedacos = [];
    var achado;
    var inicio = 0;
    while ((achado = re.exec(fonte))) {
      if (achado.index <= inicio) continue;
      var antes = fonte.slice(inicio, achado.index).trim();
      if (!antes) {
        inicio = achado.index;
        continue;
      }
      var unidade = unidadeDepois(fonte, achado.index + achado[0].length);
      var depois = fonte.slice(achado.index + achado[0].length).trim();
      if (ESPECS[unidade] || !depois) continue;
      pedacos.push(antes);
      inicio = achado.index;
    }
    var resto = fonte.slice(inicio).trim();
    if (resto) pedacos.push(resto);
    return pedacos;
  }

  function interpretarItem(trecho) {
    var texto = String(trecho || "").replace(/\s+/g, " ").trim();
    if (!texto) return null;
    var medida = texto.match(/^(\d+(?:[.,]\d+)?)\s+(m|mt|mts|metro|metros)\b\s+(.+)$/i);
    if (medida && MEDIDAS[semAcento(medida[2])] && medida[3].trim()) {
      return { qtd: lerNumero(medida[1]), texto: texto, medida: true, fala: texto };
    }
    var digitos = texto.match(/^(\d+(?:[.,]\d+)?)\s*(?:x\s+)?(.+)$/i);
    if (digitos) {
      var qtd = lerNumero(digitos[1]);
      var descricao = digitos[2].replace(/\s+/g, " ").trim();
      if (qtd && descricao) return { qtd: qtd, texto: descricao, fala: texto };
    }
    var partes = texto.split(/\s+/);
    var nomeNumero = semAcento(partes[0]);
    if (NUMEROS[nomeNumero] && partes.length > 1) {
      return { qtd: NUMEROS[nomeNumero], texto: partes.slice(1).join(" "), extenso: true, fala: texto };
    }
    return { qtd: null, texto: texto, fala: texto };
  }

  function separarIntencoes(texto) {
    var protegido = String(texto || "").replace(/\r\n/g, "\n").replace(/(\d)\s*,\s*(\d)/g, "$1§$2");
    protegido = protegido.replace(/\s+e\s+/gi, "\n");
    var partes = protegido.split(/\s*(?:,|\n|;)\s*/);
    var itens = [];
    partes.forEach(function (parte) {
      var limpa = parte.replace(/§/g, ",").trim();
      quebrarPorQuantidade(limpa).forEach(function (fatia) {
        var item = interpretarItem(fatia);
        if (item) itens.push(item);
      });
    });
    return itens;
  }

  function rotulo(item) {
    if (!item) return "";
    if (item.medida || item.extenso) return item.fala || item.texto;
    /* Separador visual da linha: "10 - lâmpadas comuns". */
    if (item.qtd) return item.qtd + " - " + item.texto;
    return item.texto;
  }

  function limparIntencoes() {
    intencoes = [];
    if (listaEl) listaEl.innerHTML = "";
    if (campoNovo) campoNovo.value = "";
    if (confirmarLista) confirmarLista.disabled = true;
    if (gravador) {
      delete gravador.dataset.gvTexto;
      delete gravador.dataset.gvItens;
    }
  }

  function desenharLista() {
    if (!listaEl) return;
    listaEl.innerHTML = "";
    intencoes.forEach(function (item, indice) {
      var li = document.createElement("li");
      li.className = "gv-intencao";
      li.setAttribute("data-gv-indice", String(indice));
      var corpo = document.createElement("div");
      corpo.className = "gv-intencao-corpo";
      var texto = document.createElement("span");
      texto.className = "gv-intencao-texto";
      texto.textContent = rotulo(item);
      var editor = document.createElement("input");
      editor.className = "gv-intencao-editor";
      editor.type = "text";
      editor.hidden = true;
      editor.setAttribute("aria-label", "Editar material");
      editor.value = rotulo(item);
      corpo.appendChild(texto);
      corpo.appendChild(editor);
      var acoes = document.createElement("div");
      acoes.className = "gv-intencao-acoes";
      var editar = document.createElement("button");
      editar.className = "gv-intencao-editar";
      editar.type = "button";
      editar.setAttribute("aria-label", "Editar");
      editar.textContent = "✏️";
      var salvar = document.createElement("button");
      salvar.className = "gv-intencao-salvar";
      salvar.type = "button";
      salvar.hidden = true;
      salvar.textContent = "Salvar";
      var excluir = document.createElement("button");
      excluir.className = "gv-intencao-excluir";
      excluir.type = "button";
      excluir.setAttribute("aria-label", "Excluir");
      excluir.textContent = "🗑️";
      acoes.appendChild(editar);
      acoes.appendChild(salvar);
      acoes.appendChild(excluir);
      li.appendChild(corpo);
      li.appendChild(acoes);
      listaEl.appendChild(li);
    });
    if (confirmarLista) confirmarLista.disabled = !intencoes.length;
  }

  function iniciarEdicao(li) {
    if (!li || li.classList.contains("gv-editando")) return;
    var editor = li.querySelector(".gv-intencao-editor");
    var texto = li.querySelector(".gv-intencao-texto");
    var editar = li.querySelector(".gv-intencao-editar");
    var salvar = li.querySelector(".gv-intencao-salvar");
    li.classList.add("gv-editando");
    texto.hidden = true;
    editar.hidden = true;
    editor.hidden = false;
    salvar.hidden = false;
    editor.value = texto.textContent;
    editor.focus();
    editor.select();
  }

  function concluirEdicao(li) {
    if (!li || !li.classList.contains("gv-editando") || li.dataset.gvFechando === "1") return;
    li.dataset.gvFechando = "1";
    var indice = parseInt(li.getAttribute("data-gv-indice"), 10);
    var editor = li.querySelector(".gv-intencao-editor");
    var texto = li.querySelector(".gv-intencao-texto");
    var editar = li.querySelector(".gv-intencao-editar");
    var salvar = li.querySelector(".gv-intencao-salvar");
    var valor = editor.value.replace(/\s+/g, " ").trim();
    if (valor && intencoes[indice]) intencoes[indice] = interpretarItem(valor);
    texto.textContent = rotulo(intencoes[indice]);
    texto.hidden = false;
    editor.hidden = true;
    salvar.hidden = true;
    editar.hidden = false;
    li.classList.remove("gv-editando");
    delete li.dataset.gvFechando;
  }

  function excluirItem(li) {
    var indice = parseInt(li.getAttribute("data-gv-indice"), 10);
    if (!isFinite(indice)) return;
    intencoes.splice(indice, 1);
    desenharLista();
  }

  function aoClicarLista(evento) {
    var li = evento.target.closest(".gv-intencao");
    if (!li) return;
    if (evento.target.closest(".gv-intencao-editar")) iniciarEdicao(li);
    if (evento.target.closest(".gv-intencao-salvar")) concluirEdicao(li);
    if (evento.target.closest(".gv-intencao-excluir")) excluirItem(li);
  }

  function aoSairEditor(evento) {
    var editor = evento.target.closest && evento.target.closest(".gv-intencao-editor");
    if (!editor) return;
    var destino = evento.relatedTarget;
    if (destino && destino.closest && destino.closest(".gv-intencao-salvar")) return;
    concluirEdicao(editor.closest(".gv-intencao"));
  }

  function aoTeclarEditor(evento) {
    if (!evento.target.classList || !evento.target.classList.contains("gv-intencao-editor")) return;
    if (evento.key === "Enter") {
      evento.preventDefault();
      concluirEdicao(evento.target.closest(".gv-intencao"));
    }
  }

  function adicionarManual() {
    if (!campoNovo) return;
    var novos = separarIntencoes(campoNovo.value);
    if (!novos.length) return;
    intencoes = intencoes.concat(novos);
    campoNovo.value = "";
    desenharLista();
    campoNovo.focus();
  }

  function avancarLista() {
    if (!temPalavra()) return;
    pararEscuta();
    intencoes = separarIntencoes(area.value);
    mostrarLista();
  }

  function focarDocumento() {
    var documento = document.querySelector('.cliente-form input[name="documento"]');
    if (documento) {
      documento.focus();
      return;
    }
    var form = document.querySelector(".cliente-form");
    var campo = form && form.querySelector("input[required]");
    if (campo) campo.focus();
  }

  function formularioAmareloPronto() {
    var form = document.querySelector(".cliente-form") || document.querySelector("form");
    if (!form) return false;
    var doc = String((form.elements.documento && form.elements.documento.value) || "").replace(/\D/g, "");
    var tipo = form.querySelector('input[name="tipo"]:checked');
    var pj = tipo && tipo.value === "pj";
    var docOk = pj ? doc.length === 14 : doc.length === 11;
    var nomeOk = !!String((form.elements.nome && form.elements.nome.value) || "").trim();
    var tel = String((form.elements.celular && form.elements.celular.value) || "").replace(/\D/g, "");
    var telOk = (tel.length === 10 || tel.length === 11) && Number(tel.slice(0, 2)) >= 11;
    var email = String((form.elements.email && form.elements.email.value) || "").trim();
    var emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    return docOk && nomeOk && (telOk || emailOk);
  }

  function gvValidarEForçarEnvio(adiado) {
    var quadro = document.querySelector(".quote-side") || document.querySelector("#carrinho");
    var lista = window.listaIntencoesVoz || window.gvIntencoes;
    var temLista = Array.isArray(lista) && lista.length >= 1;
    var temMarcador = quadro && String(quadro.textContent || "").indexOf("[Lista de Itens via Comando de Voz Inclusa]") !== -1;
    if (quadro && (temLista || temMarcador)) {
      var nos = quadro.querySelectorAll("*");
      Array.prototype.forEach.call(nos, function (elemento) {
        var texto = String(elemento.textContent || "");
        if (texto.indexOf("Adicione ao menos um produto") === -1) return;
        if (texto.indexOf("[Lista de Itens via Comando de Voz Inclusa]") !== -1) return;
        elemento.style.display = "none";
        elemento.hidden = true;
      });
      if (temLista) {
        var botao = quadro.querySelector("[data-enviar]");
        if (!botao) {
          var botoes = document.querySelectorAll("button");
          var i;
          for (i = 0; i < botoes.length; i += 1) {
            if (String(botoes[i].textContent || "").indexOf("Enviar por WhatsApp") !== -1) {
              botao = botoes[i];
              break;
            }
          }
        }
        if (botao) {
          botao.disabled = false;
          botao.removeAttribute("disabled");
        }
      }
    }
    if (adiado === true) return;
    window.setTimeout(function () { gvValidarEForçarEnvio(true); }, 0);
  }

  function publicarNoOrcamento(pacote, bloco) {
    window.listaIntencoesVoz = pacote.map(function (item) {
      return { qtd: item.qtd, texto: item.texto, rotulo: item.rotulo };
    });
    window.gvIntencoes = window.listaIntencoesVoz;
    var form = document.querySelector(".cliente-form");
    if (form) {
      var oculto = form.querySelector('input[name="gv-intencoes"]');
      if (!oculto) {
        oculto = document.createElement("input");
        oculto.type = "hidden";
        oculto.name = "gv-intencoes";
        oculto.className = "gv-intencoes-campo";
        form.appendChild(oculto);
      }
      oculto.value = JSON.stringify(window.listaIntencoesVoz);
    }
    var quadro = document.querySelector(".quote-side");
    if (quadro) {
      var aviso = quadro.querySelector("[data-gv-voz-resumo]");
      if (!aviso) {
        aviso = document.createElement("p");
        aviso.className = "gv-voz-resumo";
        aviso.setAttribute("data-gv-voz-resumo", "");
        aviso.style.margin = "0 0 8px";
        aviso.style.padding = "8px 10px";
        aviso.style.border = "1px solid rgba(0, 0, 0, 0.18)";
        aviso.style.borderRadius = "0.55rem";
        aviso.style.background = "#ffffff";
        aviso.style.color = "#1a1a1a";
        aviso.style.fontSize = "0.92rem";
        aviso.style.fontWeight = "700";
        aviso.style.lineHeight = "1.35";
        aviso.style.textAlign = "left";
        var pe = quadro.querySelector(".drawer-foot");
        if (pe) quadro.insertBefore(aviso, pe);
        else quadro.appendChild(aviso);
      }
      aviso.textContent = "📋 [Lista de Itens via Comando de Voz Inclusa]";
      aviso.hidden = false;
      var vazio = quadro.querySelector("[data-resumo-vazio]");
      if (vazio && !quadro.querySelector(".cart-list [data-qtd]")) vazio.hidden = true;
    }
    var erroEnvio = document.querySelector("[data-envio-aviso]");
    if (erroEnvio && String(erroEnvio.textContent || "").indexOf("Adicione ao menos um produto") !== -1) {
      erroEnvio.hidden = true;
      erroEnvio.textContent = "";
    }
    try {
      sessionStorage.setItem("gv-intencoes", JSON.stringify({ itens: window.listaIntencoesVoz, texto: bloco }));
    } catch (erro) { /* o navegador pode bloquear o armazenamento */ }
    protegerBotaoEnvio();
  }

  function protegerBotaoEnvio() {
    if (protegerBotaoEnvio.ligado) return;
    protegerBotaoEnvio.ligado = true;
    function manter() {
      var lista = window.listaIntencoesVoz || window.gvIntencoes;
      var quadro = document.querySelector(".quote-side");
      var visual = quadro && String(quadro.textContent || "").indexOf("[Lista de Itens via Comando de Voz Inclusa]") !== -1;
      if ((!lista || !lista.length) && !visual) return;
      var erro = document.querySelector("[data-envio-aviso]");
      if (erro && String(erro.textContent || "").indexOf("Adicione ao menos um produto") !== -1) {
        erro.style.display = "none";
        erro.hidden = true;
        erro.textContent = "";
      }
      if (!lista || lista.length < 1) return;
      var botao = document.querySelector("[data-enviar]");
      if (!botao) return;
      botao.disabled = false;
      botao.removeAttribute("disabled");
    }
    document.addEventListener("input", manter, false);
    document.addEventListener("keyup", manter, false);
    document.addEventListener("change", manter, false);
  }

  function lerFormularioAmarelo() {
    var form = document.querySelector(".cliente-form");
    var dados = form ? new FormData(form) : new FormData();
    var tipo = "pf";
    var marcado = form && form.querySelector('input[name="tipo"]:checked');
    if (marcado && marcado.value) tipo = String(marcado.value).toLowerCase();
    var nome = String(dados.get("nome") || "").trim();
    var celular = String(dados.get("celular") || "").trim();
    return {
      tipo: tipo === "pj" ? "pj" : "pf",
      nome: nome,
      documento: String(dados.get("documento") || "").trim(),
      telefone: celular,
      celular: celular,
      email: String(dados.get("email") || "").trim(),
      cep: String(dados.get("cep") || "").trim(),
      endereco: String(dados.get("endereco") || "").trim(),
      numero: String(dados.get("numero") || "").trim(),
      bairro: String(dados.get("bairro") || "").trim(),
      cidade: String(dados.get("cidade") || "").trim(),
      uf: String(dados.get("uf") || "").trim().toUpperCase()
    };
  }

  function descartarListaPublicada() {
    window.listaIntencoesVoz = [];
    window.gvIntencoes = [];
    var campo = document.querySelector('input[name="gv-intencoes"]');
    if (campo) campo.value = "";
    try { sessionStorage.removeItem("gv-intencoes"); } catch (erro) { /* o navegador pode bloquear o armazenamento */ }
    var marcador = document.querySelector("[data-gv-voz-resumo]");
    if (marcador) marcador.remove();
  }

  function abrirWhatsApp(texto) {
    var digitos = "5527998235652";
    var url = "https://wa.me/" + digitos + "?text=" + encodeURIComponent(texto);
    var aba = null;
    try { aba = window.open(url, "whatsapp-gigaeletro"); } catch (erro) { aba = null; }
    if (aba) return;
    var link = document.createElement("a");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  function soltarConfirmar() {
    enviandoLista = false;
    if (!confirmarLista) return;
    confirmarLista.textContent = "Confirmar e Enviar Lista";
    confirmarLista.disabled = !intencoes.length;
  }

  function confirmarEnvio() {
    /* A trava vem antes de tudo: clique duplo ou toque repetido não grava a mesma lista duas vezes. */
    if (enviandoLista || !intencoes.length || !gravador || !confirmarLista) return;
    enviandoLista = true;
    confirmarLista.disabled = true;
    confirmarLista.textContent = "Enviando...";
    var pacote = intencoes.map(function (item) {
      return { qtd: item.qtd || 1, texto: item.texto, rotulo: rotulo(item) };
    }).filter(function (item) { return item.rotulo; });
    if (!pacote.length) {
      soltarConfirmar();
      return;
    }
    /* Acrescenta à lista atual; o rascunho A Enviar é sincronizado por orcamento.js. */
    var detalhe = pacote;
    detalhe.ok = undefined;
    document.dispatchEvent(new CustomEvent("gv-itens-orcamento", { detail: detalhe }));
    if (detalhe.ok === false) {
      soltarConfirmar();
      return;
    }
    soltarConfirmar();
    pararEscuta();
    limparIntencoes();
    gravador.hidden = true;
    /* A lista já entrou no orçamento: Produtos continua bloqueado. */
    modoIntencoes = true;
    travarCatalogo();
    refletirTipoOrcamento({ exibir: true });
  }

  function limparSnapshotEnvioOrcamento() {
    if (window.GigaSnapshotEnvio && typeof window.GigaSnapshotEnvio.limpar === "function") {
      window.GigaSnapshotEnvio.limpar();
    }
    /* Não cria rascunho paralelo ao reeditar: o id original só some no limpar/envio do orcamento.js. */
  }

  function concluirFluxoOrcamento() {
    pararEscuta();
    limparTranscricao();
    limparIntencoes();
    limparSnapshotEnvioOrcamento();
    modoIntencoes = false;
    escolhaTradicional = false;
    tipoOrcamentoTravado = "";
    if (gravador) gravador.hidden = true;
    if (raiz && document.body.contains(raiz)) {
      raiz.remove();
      raiz = null;
    }
    limparAlturaFormularioMobile();
    liberarCatalogo();
    refletirTipoOrcamento({ exibir: false });
    aplicarRestricaoModalidadeUI();
  }

  function aoLimparOrcamento() {
    /* Lista limpa: restaura botões/menus e reabre a escolha de modalidade. */
    limparSnapshotEnvioOrcamento();
    tipoOrcamentoTravado = "";
    escolhaTradicional = false;
    modoIntencoes = false;
    limparIntencoes();
    limparTranscricao();
    if (gravador) gravador.hidden = true;
    limparAlturaFormularioMobile();
    liberarCatalogo();
    refletirTipoOrcamento({ exibir: false });
    aplicarRestricaoModalidadeUI();
  }

  var telaPresa = window.matchMedia("(max-width: 767px)");
  var rolavelDoToque = null;

  function quadroRolavel(alvo) {
    var el = alvo && alvo.nodeType === 1 ? alvo : alvo && alvo.parentElement;
    while (el && el !== document.body && el !== document.documentElement) {
      var estilo = window.getComputedStyle(el);
      if (/(auto|scroll)/.test(estilo.overflowY) && el.scrollHeight > el.clientHeight + 1) return el;
      if (/(auto|scroll)/.test(estilo.overflowX) && el.scrollWidth > el.clientWidth + 1) return el;
      el = el.parentElement;
    }
    return null;
  }

  function aoTocarTela(evento) {
    if (!telaPresa.matches) return;
    rolavelDoToque = quadroRolavel(evento.target);
    if (!rolavelDoToque) return;
    /* iOS antigo ignora overscroll-behavior: 1px de folga evita que o arrasto vaze para o fundo. */
    var limite = rolavelDoToque.scrollHeight - rolavelDoToque.clientHeight;
    if (limite <= 0) return;
    if (rolavelDoToque.scrollTop <= 0) rolavelDoToque.scrollTop = 1;
    else if (rolavelDoToque.scrollTop >= limite) rolavelDoToque.scrollTop = limite - 1;
  }

  function aoArrastarTela(evento) {
    if (!telaPresa.matches) return;
    if (evento.touches && evento.touches.length > 1) {
      evento.preventDefault();
      return;
    }
    if (evento.target && evento.target.closest && evento.target.closest("input, select")) return;
    if (rolavelDoToque && rolavelDoToque.contains(evento.target)) return;
    if (evento.cancelable) evento.preventDefault();
  }

  function devolverTopo() {
    if (!telaPresa.matches) return;
    window.setTimeout(function () {
      if (window.scrollX || window.scrollY) window.scrollTo(0, 0);
    }, 60);
  }

  function travarTelaMobile() {
    if (document.documentElement.dataset.gvTelaPresa) return;
    document.documentElement.dataset.gvTelaPresa = "1";
    document.addEventListener("touchstart", aoTocarTela, { passive: true });
    document.addEventListener("touchmove", aoArrastarTela, { passive: false });
    /* Pinça no Safari, que ignora user-scalable=no. */
    document.addEventListener("gesturestart", function (evento) {
      if (telaPresa.matches) evento.preventDefault();
    }, { passive: false });
    /* Ao fechar o teclado, o iPhone às vezes deixa a página deslocada. */
    document.addEventListener("focusout", devolverTopo);
    window.addEventListener("orientationchange", devolverTopo);
  }

  function aoClicarBotaoPrincipal(evento) {
    var botao = evento.target.closest && evento.target.closest("#btnVerCatalogo");
    if (!botao) return;
    /* Em voz novo o botão fica desabilitado. Em reedição voz, abre o microfone. */
    if (botao.disabled || botao.classList.contains("is-disabled") || botao.getAttribute("aria-disabled") === "true") {
      evento.preventDefault();
      evento.stopImmediatePropagation();
      return;
    }
    if (botao.dataset.gvModalidade !== "voz") return;
    evento.preventDefault();
    evento.stopImmediatePropagation();
    if (!confirmarTrocaModalidade("voz")) return;
    abrirGravador();
    aplicarRestricaoModalidadeUI();
    refletirTipoOrcamento({ exibir: true });
  }

  function iniciar() {
    if (!document.body || !document.body.classList.contains("home")) return;
    travarTelaMobile();
    if (document.querySelector(".gv-backdrop")) return;
    window.addEventListener("resize", function () {
      alinharComEnvio();
      alinharEscolha();
      centralizarModaisAbertos();
    });
    document.addEventListener("gv-orcamento-enviado", concluirFluxoOrcamento);
    document.addEventListener("gv-orcamento-limpo", aoLimparOrcamento);
    document.addEventListener("gv-cliente-pronto", aoClientePronto);
    document.addEventListener("gv-modalidade-orcamento", function (evento) {
      var detalhe = (evento && evento.detail) || {};
      if (detalhe.modalidade === "voz") {
        escolhaTradicional = false;
        modoIntencoes = true;
        travarCatalogo();
        refletirTipoOrcamento({ exibir: true });
      } else if (detalhe.modalidade === "tradicional") {
        escolhaTradicional = true;
        modoIntencoes = false;
        liberarCatalogo();
        refletirTipoOrcamento({ exibir: true });
      } else {
        escolhaTradicional = false;
        modoIntencoes = false;
        atualizarBotaoPrincipalModalidade(null);
      }
      aplicarRestricaoModalidadeUI();
    });
    document.addEventListener("gv-travar-tipo-orcamento", function (evento) {
      var detalhe = (evento && evento.detail) || {};
      if (detalhe.travar === false) {
        tipoOrcamentoTravado = "";
        atualizarBotaoPrincipalModalidade(modalidadeAtualOrcamento());
        aplicarRestricaoModalidadeUI();
        return;
      }
      aplicarTipoOrcamentoTravado(detalhe.tipo);
    });
    document.addEventListener("gv-abrir-tipo-orcamento", function (evento) {
      var detalhe = (evento && evento.detail) || {};
      abrirTipoOrcamento(detalhe.tipo);
      aplicarRestricaoModalidadeUI();
    });
    document.addEventListener("click", aoClicarBotaoPrincipal, true);
    var formulario = document.querySelector("form");
    if (formulario && !formulario.dataset.gvForcaEnvio) {
      formulario.dataset.gvForcaEnvio = "1";
      formulario.addEventListener("input", gvValidarEForçarEnvio);
    }
    raiz = criarTela();
    document.body.appendChild(raiz);
    alinharEscolha();
    var tipo = document.getElementById("btnTipoOrcamento");
    if (tipo && tipo.textContent.replace(/\s+/g, " ").trim() !== "Tipo de Orçamento") {
      tipo.textContent = "Tipo de Orçamento";
    }
    if (tipo && !tipo.dataset.gvTipo) {
      tipo.dataset.gvTipo = "1";
      tipo.addEventListener("click", alternarTipoOrcamento);
    }
    refletirTipoOrcamento();
    aplicarRestricaoModalidadeUI();
    observarModaisHome();
    ligarMenuMobile();
    ligarMenuSoberano();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar);
  else iniciar();
})();
