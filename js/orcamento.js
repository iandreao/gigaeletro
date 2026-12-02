/* Atualização automática após deploy: compara /versao.json com localStorage e recarrega 1x. */
(function () {
  var CHAVE = "giga_app_versao";
  var TRAVA = "giga_app_reload";
  function checarVersaoApp() {
    fetch("/versao.json?t=" + Date.now(), { cache: "no-store", credentials: "same-origin" }).then(function (resposta) {
      if (!resposta.ok) return null;
      return resposta.json().catch(function () { return null; });
    }).then(function (dados) {
      var atual = String(dados && dados.versao || "").trim();
      if (!atual) return;
      var local = "";
      try { local = String(localStorage.getItem(CHAVE) || ""); } catch (erro) { local = ""; }
      if (local === atual) {
        try { sessionStorage.removeItem(TRAVA); } catch (erroLimpa) {}
        return;
      }
      try { localStorage.setItem(CHAVE, atual); } catch (erroGrava) {}
      if (!local) return;
      try {
        if (sessionStorage.getItem(TRAVA) === atual) return;
        sessionStorage.setItem(TRAVA, atual);
      } catch (erroTrava) {}
      window.location.reload();
    }).catch(function () {});
  }
  checarVersaoApp();
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") checarVersaoApp();
  });
})();

/* Rastreamento de leads: só após telefone ou e-mail válido; sem registro no carregamento da página. */
(function () {
  if (typeof window.registrarLeadTrafego === "function") return;

  var CHAVE_INTERNO = "gigaeletro_interno";
  var EQUIPE = ["Aceliani", "Julio", "Ivalino", "Caixa", "Balcão 01", "Balcão 02", "Balcão 03"];
  var timerLead = 0;
  var ultimoEnvio = "";

  function lerLocal(chave) {
    try { return window.localStorage.getItem(chave) || ""; } catch (erro) { return ""; }
  }

  function gravarLocal(chave, valor) {
    try {
      if (valor) window.localStorage.setItem(chave, valor);
      else window.localStorage.removeItem(chave);
    } catch (erro) {}
  }

  function nomeDaEquipe(valor) {
    var chave = function (texto) {
      return String(texto || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, "").toLowerCase();
    };
    var procurado = chave(valor);
    for (var i = 0; procurado && i < EQUIPE.length; i += 1) {
      if (chave(EQUIPE[i]) === procurado) return EQUIPE[i];
    }
    return "";
  }

  function nomeInterno(valor) {
    var texto = String(valor || "").normalize("NFC").replace(/[^\p{L}\p{N} .'_-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 30).trim();
    return nomeDaEquipe(texto) || texto;
  }

  function sincronizarEquipeNaUrl() {
    try {
      var parametros = new URLSearchParams(window.location.search);
      var marcacao = parametros.has("equipe") ? parametros.get("equipe") : parametros.get("user");
      if (marcacao === null) return;
      gravarLocal(CHAVE_INTERNO, marcacao.trim().toLowerCase() === "sair" ? "" : nomeInterno(marcacao));
      parametros.delete("equipe");
      parametros.delete("user");
      var restante = parametros.toString();
      window.history.replaceState(window.history.state, "", window.location.pathname + (restante ? "?" + restante : "") + window.location.hash);
    } catch (erro) {}
  }

  function digitos(valor) {
    return String(valor || "").replace(/\D/g, "");
  }

  function emailOk(valor) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(valor || "").trim());
  }

  function telefoneOk(valor) {
    var d = digitos(valor);
    return d.length >= 10 && d.length <= 11;
  }

  function dispositivoAtual() {
    var toque = "ontouchstart" in window || (navigator.maxTouchPoints || 0) > 0;
    return toque && window.innerWidth < 1024 ? "Mobile" : "Desktop";
  }

  function lerFormLead() {
    var form = document.querySelector("[data-cliente]");
    if (!form) return null;
    var nome = String((form.elements.nome && form.elements.nome.value) || "").trim();
    var telefone = digitos((form.elements.celular && form.elements.celular.value) || "");
    var email = String((form.elements.email && form.elements.email.value) || "").trim().toLowerCase();
    var cep = digitos((form.elements.cep && form.elements.cep.value) || "");
    return {
      nome: nome.slice(0, 120),
      telefone: telefoneOk(telefone) ? telefone : "",
      email: emailOk(email) ? email.slice(0, 120) : "",
      cep: cep.length === 8 ? cep : "",
      dispositivo: dispositivoAtual()
    };
  }

  window.registrarLeadTrafego = function () {
    try {
      sincronizarEquipeNaUrl();
      var lead = lerFormLead();
      if (!lead || (!lead.telefone && !lead.email)) return false;
      var assinatura = [lead.nome, lead.telefone, lead.email, lead.cep, lead.dispositivo].join("|");
      if (assinatura === ultimoEnvio) return false;
      ultimoEnvio = assinatura;
      fetch("/api/registrar-acesso", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(lead),
        credentials: "same-origin"
      }).catch(function () {});
      return true;
    } catch (erro) {
      return false;
    }
  };

  function agendarLead() {
    if (timerLead) window.clearTimeout(timerLead);
    timerLead = window.setTimeout(function () {
      timerLead = 0;
      window.registrarLeadTrafego();
    }, 250);
  }

  function campoDisparaLead(campo) {
    if (!campo || !campo.name) return false;
    return campo.name === "celular" || campo.name === "email" || campo.name === "nome" || campo.name === "cep";
  }

  function aoContato(evento) {
    var campo = evento && evento.target;
    if (!campoDisparaLead(campo)) return;
    var lead = lerFormLead();
    if (!lead || (!lead.telefone && !lead.email)) return;
    /* Nome/CEP só atualizam se telefone ou e-mail já forem válidos. */
    if ((campo.name === "nome" || campo.name === "cep") && !lead.telefone && !lead.email) return;
    agendarLead();
  }

  function ligarFormularioLead() {
    sincronizarEquipeNaUrl();
    var form = document.querySelector("[data-cliente]");
    if (!form || form.dataset.trafegoLead) return;
    form.dataset.trafegoLead = "1";
    form.addEventListener("blur", aoContato, true);
    form.addEventListener("change", aoContato, true);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", ligarFormularioLead, { once: true });
  } else {
    ligarFormularioLead();
  }
})();

(function () {
  var WHATSAPP = "5527998235652";
  var CHAVE_PEDIDO = "gigaeletro-orcamento";
  var CHAVE_RASCUNHO = "gigaeletro_rascunho";
  var VALIDADE_RASCUNHO = 15 * 24 * 60 * 60 * 1000;
  var SITE_PDF = "https://gigaeletro.com.br";
  var catalogo = [];
  var indiceBusca = [];
  var loteCatalogo = 0;
  var LINHAS_IMEDIATAS = 120;
  var LINHAS_POR_QUADRO = 600;
  var selecionados = carregarPedido();
  var busca = "";

  var listaEl = document.querySelector("[data-catalogo]");
  var ancoraCatalogo = "orcamento";
  var resumoEl = document.querySelector("[data-resumo]");
  var resumoVazio = document.querySelector("[data-resumo-vazio]");
  var subtotalEl = document.querySelector("[data-subtotal]");
  var avisoEnvio = document.querySelector("[data-envio-aviso]");
  var buscaEl = document.querySelector("[data-busca]");
  var combo = document.querySelector("[data-busca-combo]");
  var sugestoesEl = document.querySelector("[data-sugestoes]");
  var restrita = document.querySelector("[data-restrita]");
  var restritaOverlay = document.querySelector(".overlay[data-fechar-restrita]");
  var restritaErro = document.querySelector("[data-restrita-erro]");
  var enviar = document.querySelector("[data-enviar]");
  var enviarEmail = document.querySelector("[data-enviar-email]");
  /* Mude para false para desligar o botão Enviar por E-mail sem remover o código. */
  const EMAIL_ATIVO = true;
  var limparOrcamento = document.querySelector("[data-limpar-orcamento]");
  var status = document.querySelector("[data-cart-status]");
  var formCliente = document.querySelector("[data-cliente]");
  var abaClienteAtiva = "dados";
  var botoesAbaCliente = formCliente ? formCliente.querySelectorAll("[data-tab]") : [];
  var paineisAbaCliente = formCliente ? formCliente.querySelectorAll("[data-tab-panel]") : [];
  var badgeAbaEndereco = formCliente ? formCliente.querySelector("[data-tab-endereco-badge]") : null;
  var consultaCnpj = 0;
  var consultaCep = 0;
  var cepPedido = "";
  var envioEmCurso = false;
  var envioEmailEmCurso = false;
  var restaurandoCliente = false;
  var clienteAvisado = false;
  var timerClientePronto = 0;
  var sugestaoAtiva = -1;
  var orcamentoSendoEditadoId = "";
  var orcamentoSendoEditadoDocumento = "";
  var orcamentoEmEdicaoId = "";
  var orcamentoEmEdicaoPdfId = "";
  var reeditarOrcamentoFinal = false;
  var abortRascunhoNuvem = null;
  var snapshotEnvioOriginal = null;
  var tipoOrcamentoAtual = "Tradicional";
  var tipoOrcamentoTravado = "";
  var timerRascunhoNuvem = 0;
  var syncRascunhoEmCurso = 0;
  var pausarSyncRascunho = false;

  if (buscaEl) {
    buscaEl.addEventListener("input", function () {
      busca = buscaEl.value;
      sugestaoAtiva = -1;
      var encontrados = resultadoBusca();
      renderSugestoes(encontrados);
      renderCatalogo(encontrados);
      voltarListaAoTopo();
    });
    buscaEl.addEventListener("keydown", function (event) {
      var opcoes = sugestoesEl ? sugestoesEl.querySelectorAll("[data-sugestao]") : [];
      if (event.key === "ArrowDown" && opcoes.length) {
        event.preventDefault();
        sugestaoAtiva = Math.min(sugestaoAtiva + 1, opcoes.length - 1);
        marcarSugestao(opcoes);
      } else if (event.key === "ArrowUp" && opcoes.length) {
        event.preventDefault();
        sugestaoAtiva = Math.max(sugestaoAtiva - 1, 0);
        marcarSugestao(opcoes);
      } else if (event.key === "Enter" && sugestaoAtiva >= 0 && opcoes[sugestaoAtiva]) {
        event.preventDefault();
        escolherSugestao();
      } else if (event.key === "Escape") {
        fecharSugestoes();
      }
    });
  }

  if (sugestoesEl) {
    sugestoesEl.addEventListener("click", function (event) {
      var botao = event.target.closest("[data-sugestao]");
      if (!botao) return;
      escolherSugestao(botao);
    });
  }

  document.addEventListener("click", function (event) {
    if (!combo || combo.contains(event.target)) return;
    fecharSugestoes();
  });

  if (listaEl) {
    listaEl.addEventListener("click", function (event) {
      var botao = event.target.closest(".add-mini");
      if (!botao) return;
      adicionar(botao.getAttribute("data-add"));
    });
  }

  if (resumoEl) {
    resumoEl.addEventListener("click", function (event) {
      var botao = event.target.closest("[data-acao]");
      if (!botao) return;
      alterar(botao.getAttribute("data-id"), botao.getAttribute("data-acao"));
    });
    resumoEl.addEventListener("input", function (event) {
      var campo = event.target.closest("[data-qtd]");
      if (!campo) return;
      var qtd = parseInt(campo.value, 10);
      if (!isFinite(qtd) || qtd < 1) return;
      definirQtd(campo.getAttribute("data-qtd"), qtd);
    });
    resumoEl.addEventListener("change", function (event) {
      var campo = event.target.closest("[data-qtd]");
      if (!campo) return;
      var qtd = parseInt(campo.value, 10);
      if (!isFinite(qtd) || qtd < 1) qtd = 1;
      campo.value = String(qtd);
      definirQtd(campo.getAttribute("data-qtd"), qtd);
    });
  }

  document.querySelectorAll("[data-abrir-restrita]").forEach(function (botao) {
    botao.addEventListener("click", function () {
      setRestrita(true);
    });
  });

  document.querySelectorAll("[data-fechar-restrita]").forEach(function (botao) {
    botao.addEventListener("click", function () { setRestrita(false); });
  });

  var formRestrita = document.querySelector("[data-restrita-form]");
  if (formRestrita) {
    formRestrita.addEventListener("submit", function (event) {
      event.preventDefault();
      var senha = String(new FormData(formRestrita).get("senha") || "").trim();
      fetch("/api/login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ senha: senha })
      }).then(function (resposta) {
        return resposta.json();
      }).then(function (corpo) {
        if (!corpo || !corpo.ok) {
          if (restritaErro) restritaErro.hidden = false;
          return;
        }
        window.location.href = "/admin-estoque";
      }).catch(function () {
        if (restritaErro) restritaErro.hidden = false;
      });
    });
  }

  var esqueciSenha = document.querySelector("[data-esqueci-senha]");
  if (esqueciSenha) {
    var textoSenha = "Olá, sou o gestor do SiteGigaeletro e esqueci minha senha de acesso. Solicito a chave de redefinição para o painel.";
    esqueciSenha.href = "https://wa.me/" + WHATSAPP + "?text=" + encodeURIComponent(textoSenha);
    esqueciSenha.target = "_blank";
    esqueciSenha.rel = "noopener noreferrer";
  }

  document.querySelectorAll("[data-abrir-catalogo]").forEach(function (botao) {
    botao.addEventListener("click", function (evento) {
      if (botao.disabled || botao.classList.contains("is-disabled") || botao.getAttribute("aria-disabled") === "true") {
        if (evento) {
          evento.preventDefault();
          evento.stopPropagation();
        }
        return;
      }
      if (document.body.dataset.gvCatalogoTravado === "1" || tipoOrcamentoTravado === "Comando de Voz" || modalidadeListaAtual() === "voz") {
        if (evento) {
          evento.preventDefault();
          evento.stopPropagation();
        }
        return;
      }
      setCatalogo(true);
    });
  });
  document.querySelectorAll("[data-fechar-catalogo]").forEach(function (botao) {
    botao.addEventListener("click", function () { setCatalogo(false); });
  });

  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape") return;
    if (sugestoesEl && !sugestoesEl.hidden) {
      fecharSugestoes();
      return;
    }
    var catalogoModal = document.querySelector("[data-catalogo-modal]");
    if (catalogoModal && !catalogoModal.hidden) {
      setCatalogo(false);
      return;
    }
    setRestrita(false);
  });

  function enderecoTemDados() {
    if (!formCliente) return false;
    var rua = String((formCliente.elements.endereco && formCliente.elements.endereco.value) || "").trim();
    var cep = apenasDigitos((formCliente.elements.cep && formCliente.elements.cep.value) || "");
    return !!(rua || cep.length > 0);
  }

  function atualizarBadgeEndereco() {
    if (!badgeAbaEndereco) return;
    var preenchido = enderecoTemDados();
    badgeAbaEndereco.textContent = preenchido ? "✓ Preenchido" : "Opcional";
    badgeAbaEndereco.classList.toggle("is-preenchido", preenchido);
  }

  function ocultarTodosBaloes() {
    if (!formCliente) return;
    Array.prototype.forEach.call(formCliente.querySelectorAll("[data-balao-erro]"), function (balao) {
      balao.remove();
    });
  }

  function ocultarBalaoCampo(inputEl) {
    if (!inputEl) return;
    inputEl.classList.remove("is-invalido");
    var label = inputEl.closest ? inputEl.closest("label") : null;
    if (label) {
      Array.prototype.forEach.call(label.querySelectorAll("[data-balao-erro]"), function (balao) {
        balao.remove();
      });
    }
    var aviso = avisoDoCampo(inputEl);
    if (aviso) aviso.hidden = true;
  }

  function mostrarBalaoCampo(inputEl, mensagem) {
    if (!inputEl) return;
    ocultarTodosBaloes();
    if (formCliente && formCliente.contains(inputEl)) {
      var painel = inputEl.closest ? inputEl.closest("[data-tab-panel]") : null;
      if (painel) {
        ativarAbaCliente(painel.getAttribute("data-tab-panel") === "endereco" ? "endereco" : "dados", true);
      }
    }
    inputEl.classList.add("is-invalido");
    var avisoInline = avisoDoCampo(inputEl);
    if (avisoInline) avisoInline.hidden = true;
    var label = inputEl.closest ? inputEl.closest("label") : null;
    if (label && mensagem) {
      var balao = document.createElement("span");
      balao.className = "campo-balao-erro" + (inputEl.name === "email" ? " campo-balao-direita" : "");
      balao.setAttribute("role", "alert");
      balao.setAttribute("data-balao-erro", "");
      balao.textContent = String(mensagem);
      label.appendChild(balao);
    }
    try {
      inputEl.scrollIntoView({ behavior: "smooth", block: "center" });
    } catch (erroScroll) { /* ignore */ }
    try {
      inputEl.focus({ preventScroll: true });
    } catch (erroFoco) {
      inputEl.focus();
    }
  }

  window.mostrarBalaoCampo = mostrarBalaoCampo;
  window.ocultarBalaoCampo = ocultarBalaoCampo;

  function campoValidoParaLimparErro(campo) {
    if (!campo) return false;
    var valor = String(campo.value || "").trim();
    if (campo.name === "nome") return valor.length > 0;
    if (campo.name === "documento") {
      var d = apenasDigitos(valor);
      return tipoPessoa() === "pj" ? cnpjValido(d) : cpfValido(d);
    }
    if (campo.name === "celular") return telefoneValido(valor);
    if (campo.name === "email") return emailValido(valor);
    return !valorInvalido(campo);
  }

  function ativarAbaCliente(aba, manterBalao) {
    var alvo = aba === "endereco" ? "endereco" : "dados";
    if (!manterBalao && alvo !== abaClienteAtiva) ocultarTodosBaloes();
    abaClienteAtiva = alvo;
    Array.prototype.forEach.call(botoesAbaCliente, function (botao) {
      var ativa = botao.getAttribute("data-tab") === alvo;
      botao.classList.toggle("is-ativa", ativa);
      botao.setAttribute("aria-selected", ativa ? "true" : "false");
    });
    Array.prototype.forEach.call(paineisAbaCliente, function (painel) {
      var ativo = painel.getAttribute("data-tab-panel") === alvo;
      painel.classList.toggle("hidden", !ativo);
      painel.hidden = !ativo;
    });
  }

  if (formCliente) {
    Array.prototype.forEach.call(botoesAbaCliente, function (botao) {
      botao.addEventListener("click", function () {
        ativarAbaCliente(botao.getAttribute("data-tab"));
      });
    });
    formCliente.addEventListener("input", function (event) {
      var alvo = event.target;
      if (alvo && alvo.name === "uf") {
        var posicao = alvo.selectionStart;
        alvo.value = alvo.value.replace(/[^a-zA-Z]/g, "").slice(0, 2).toUpperCase();
        if (alvo.setSelectionRange && posicao !== null) alvo.setSelectionRange(posicao, posicao);
      }
      if (alvo && alvo.name === "celular") aplicarMascaraTelefone(alvo);
      if (alvo && alvo.name === "documento") {
        aplicarMascaraDocumento(alvo);
        consultarCnpjSeCompleto();
        if (documentoClienteAtual() && itensDoOrcamento().length) sincronizarRascunhoNuvem(false);
      }
      if (alvo && alvo.name === "cep") {
        aplicarMascaraCep(alvo);
        atualizarBadgeEndereco();
        var digitosCep = apenasDigitos(alvo.value);
        if (digitosCep.length === 8) consultarCep(digitosCep, false);
        else if (!digitosCep.length) limparAvisoCampo(alvo);
      }
      if (alvo && (alvo.name === "documento" || alvo.name === "email" || alvo.name === "celular" || alvo.name === "nome")) {
        if (campoValidoParaLimparErro(alvo)) {
          ocultarBalaoCampo(alvo);
        }
      }
      if (alvo && alvo.name === "endereco") {
        atualizarBadgeEndereco();
      }
      liberarEnvio();
    });
    formCliente.addEventListener("change", function (event) {
      if (restaurandoCliente) return;
      var alvo = event.target;
      if (alvo && alvo.name === "tipo") {
        ocultarTodosBaloes();
        limparCamposCliente();
      } else if (alvo && (alvo.name === "documento" || alvo.name === "email" || alvo.name === "celular" || alvo.name === "nome")) {
        if (campoValidoParaLimparErro(alvo)) ocultarBalaoCampo(alvo);
      }
      acompanharCliente(true);
    });
    formCliente.addEventListener("keydown", function (event) {
      if (event.key !== "Tab" && event.key !== "Enter") return;
      if (!campoMonitorado(event.target) || !valorInvalido(event.target)) return;
      event.preventDefault();
      mostrarDadoInvalido(event.target);
      event.target.focus();
    });
    formCliente.addEventListener("focusout", function (event) {
      var campo = event.target;
      if (!campoMonitorado(campo) || !valorInvalido(campo)) return;
      var destino = event.relatedTarget;
      if (destino && destino.closest && (destino.closest(".site-header") || destino.closest(".cliente-tabs") || destino.closest("[data-enviar], [data-enviar-email]") || destino.closest(".tipo-pessoa") || destino.closest("[data-historico]") || destino.closest("[data-editar-orcamento]") || destino.closest("[data-abrir-historico]"))) return;
      window.setTimeout(function () {
        if (valorInvalido(campo) && document.activeElement !== campo) campo.focus();
      }, 0);
    });
    atualizarRotuloDocumento();
    atualizarBadgeEndereco();
    ativarAbaCliente("dados");
  }

  document.addEventListener("mousedown", function (event) {
    var ativo = document.activeElement;
    if (!campoMonitorado(ativo) || !formCliente || !formCliente.contains(ativo) || !valorInvalido(ativo)) return;
    if (ativo === event.target || ativo.contains(event.target)) return;
    /* O menu superior e as abas do cadastro nunca ficam presos a um campo inválido. */
    if (event.target.closest && (event.target.closest(".site-header") || event.target.closest(".cliente-tabs") || event.target.closest("[data-enviar], [data-enviar-email]") || event.target.closest(".tipo-pessoa") || event.target.closest("[data-historico]") || event.target.closest("[data-editar-orcamento]") || event.target.closest("[data-abrir-historico]"))) return;
    event.preventDefault();
    mostrarDadoInvalido(ativo);
    ativo.focus();
  }, true);

  document.addEventListener("click", function (event) {
    var ativo = document.activeElement;
    if (!campoMonitorado(ativo) || !valorInvalido(ativo)) return;
    if (event.target.closest && (event.target.closest(".site-header") || event.target.closest(".cliente-tabs") || event.target.closest("[data-enviar], [data-enviar-email]") || event.target.closest(".tipo-pessoa") || event.target.closest("[data-historico]") || event.target.closest("[data-editar-orcamento]") || event.target.closest("[data-abrir-historico]"))) return;
    if (ativo.contains(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
    mostrarDadoInvalido(ativo);
    ativo.focus();
  }, true);

  if (enviar) {
    enviar.textContent = "Enviar por WhatsApp";
    enviar.addEventListener("click", enviarWhatsApp);
    if (enviarEmail) {
      enviarEmail.addEventListener("click", enviarPorEmail);
      if (!EMAIL_ATIVO) enviarEmail.title = "Envio por e-mail em breve";
    }
    document.addEventListener("gv-itens-orcamento", function (evento) {
      var ok = incluirItensVoz(evento && evento.detail);
      if (evento && evento.detail && typeof evento.detail === "object") evento.detail.ok = ok;
    });
  }

  window.GigaModalidadeOrcamento = {
    atual: modalidadeListaAtual,
    sincronizar: sincronizarModalidadeOrcamento,
    confirmarTroca: confirmarTrocaModalidade,
    limparParaTroca: limparListaParaTrocaModalidade,
    incluirItensVoz: incluirItensVoz
  };

  if (limparOrcamento) {
    limparOrcamento.innerHTML = icone("lixeira") + "<span>Limpar Lista</span>";
    limparOrcamento.addEventListener("click", function () {
      if (!carrinhoValido()) return;
      if (!window.confirm("Deseja realmente limpar todos os itens do seu orçamento?")) return;
      /* Só os itens saem. Os dados do cliente continuam preenchidos. */
      limparSnapshotEnvioOriginal();
      limparIdOrcamentoEmEdicao();
      zerarQuadroOrcamento();
      if (status) status.textContent = "Orçamento limpo.";
      document.dispatchEvent(new CustomEvent("gv-orcamento-limpo"));
    });
  }

  var inicio = document.getElementById("btnInicio") || document.querySelector('.nav a[href="#inicio"]');
  if (inicio) {
    inicio.addEventListener("click", function () {
      /* Reset total: fecha o que estiver sobre a home e zera o orçamento. */
      setCatalogo(false);
      setHistorico(false);
      setRestrita(false);
      fecharSugestoes();
      limparDepoisDoEnvio();
    });
  }

  var documentoConsulta = "";
  var historicoConsulta = [];
  var historicoPedido = 0;
  var historicoBuscando = false;

  function setHistorico(aberto) {
    /* Reedição em curso: "Meus Orçamentos" fica desabilitado na UI. */
    if (aberto && tipoOrcamentoTravado) return;
    if (aberto) {
      setCatalogo(false);
      setRestrita(false);
    }
    var modal = document.querySelector("[data-historico]");
    var fundo = document.querySelector("[data-historico-overlay]");
    if (modal) modal.hidden = !aberto;
    if (fundo) fundo.hidden = !aberto;
    if (!aberto) return;
    documentoConsulta = "";
    historicoConsulta = [];
    historicoBuscando = false;
    historicoPedido += 1;
    esconderIdentidade();
    var campoBusca = document.querySelector("[data-historico-documento]");
    var erroBusca = document.querySelector("[data-historico-erro]");
    if (campoBusca) campoBusca.value = "";
    if (erroBusca) erroBusca.hidden = true;
    renderRecentes();
    if (campoBusca) window.setTimeout(function () { campoBusca.focus(); }, 0);
  }

  document.querySelectorAll("[data-abrir-historico]").forEach(function (botao) {
    botao.addEventListener("click", function (evento) {
      if (botao.classList.contains("is-disabled") || botao.getAttribute("aria-disabled") === "true" || tipoOrcamentoTravado) {
        if (evento) {
          evento.preventDefault();
          evento.stopPropagation();
        }
        return;
      }
      setHistorico(true);
    });
  });
  document.querySelectorAll("[data-fechar-historico]").forEach(function (botao) {
    botao.addEventListener("click", function () { setHistorico(false); });
  });

  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape") return;
    setHistorico(false);
  });

  var buscaHistorico = document.querySelector("[data-historico-busca]");
  if (buscaHistorico) {
    var campoBusca = buscaHistorico.querySelector("[data-historico-documento]");
    if (campoBusca) {
      campoBusca.addEventListener("input", function () {
        aplicarMascaraBusca(campoBusca);
      });
    }
    buscaHistorico.addEventListener("submit", buscarHistorico);
  }

  var formIdentidade = document.querySelector("[data-historico-identidade]");
  if (formIdentidade) {
    formIdentidade.addEventListener("change", atualizarConfirmarIdentidade);
    formIdentidade.addEventListener("submit", confirmarIdentidade);
  }

  var recentesLista = document.querySelector("[data-recentes-lista]");
  if (recentesLista) {
    recentesLista.addEventListener("click", function (event) {
      var excluir = event.target.closest("[data-excluir-orcamento]");
      if (excluir) {
        excluirRecente(excluir.getAttribute("data-excluir-orcamento"));
        return;
      }
      var botao = event.target.closest("[data-editar-orcamento]");
      if (!botao) return;
      editarRecente(botao.getAttribute("data-editar-orcamento"));
      setHistorico(false);
    });
  }

  renderCatalogo();
  renderResumo();
  renderRecentes();
  /* Não bloqueia a 1ª pintura (escolha Tradicional / Comando de Voz): carrega o catálogo ocioso. */
  agendarCarregarPublicado();
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", restaurarRascunho);
  } else {
    restaurarRascunho();
  }

  window.addEventListener("resize", function () {
    var modal = document.querySelector("[data-catalogo-modal]");
    if (!modal || modal.hidden || modal.classList.contains("is-arrastando")) return;
    if (modal.dataset.arrastado === "1" && !layoutCatalogoCelular()) {
      var form = document.querySelector("[data-cliente]");
      if (!form) return;
      var largura = form.getBoundingClientRect().width;
      modal.style.width = largura + "px";
      return;
    }
    posicionarCatalogo(ancoraCatalogo);
  });

  function adicionar(codigo) {
    if (document.body.dataset.gvCatalogoTravado === "1") return;
    /* Modalidade voz ativa: bloqueio silencioso (UI já desabilita o catálogo). */
    if (tipoOrcamentoTravado === "Comando de Voz" || modalidadeListaAtual() === "voz") return;
    var produto = catalogo.find(function (item) { return item.codigo === codigo; });
    if (!produto) return;
    var atual = selecionados.find(function (item) { return item.codigo === codigo; });
    if (!atual) {
      selecionados.push({
        codigo: produto.codigo,
        produto: produto.produto,
        preco: produto.preco,
        estoque: produto.estoque,
        qtd: 1
      });
    }
    tipoOrcamentoAtual = "Tradicional";
    sincronizarModalidadeOrcamento();
    salvarPedido();
    renderResumo();
    liberarEnvio();
    ancoraCatalogo = "formulario";
    posicionarCatalogo("formulario");
    var campo = acharQuantidade(codigo);
    var linha = campo && campo.closest ? campo.closest(".cart-item") : null;
    if (linha && linha.scrollIntoView) linha.scrollIntoView({ block: "nearest" });
    if (status) status.textContent = produto.produto + " entrou no orçamento. Informe a quantidade desejada.";
  }

  function definirQtd(codigo, qtd) {
    selecionados.forEach(function (item) {
      if (item.codigo === codigo) item.qtd = qtd;
    });
    salvarPedido();
    atualizarTotais();
  }

  function alterar(codigo, acao) {
    selecionados = selecionados.map(function (item) {
      if (item.codigo !== codigo) return item;
      var qtd = item.qtd;
      if (acao === "mais") qtd += 1;
      if (acao === "menos" || acao === "remover") qtd -= acao === "remover" ? qtd : 1;
      return {
        codigo: item.codigo,
        produto: item.produto,
        preco: item.preco,
        estoque: item.estoque,
        qtd: qtd
      };
    }).filter(function (item) { return item.qtd > 0; });
    sincronizarModalidadeOrcamento();
    salvarPedido();
    renderResumo();
  }

  function layoutCatalogoCelular() {
    return window.matchMedia("(max-width: 760px)").matches;
  }

  function limparPosicaoCatalogo(modal) {
    modal.style.left = "";
    modal.style.top = "";
    modal.style.right = "";
    modal.style.bottom = "";
    modal.style.width = "";
    modal.style.transform = "";
    delete modal.dataset.arrastado;
  }

  function posicionarCatalogo() {
    var modal = document.querySelector("[data-catalogo-modal]");
    if (!modal) return;
    limparPosicaoCatalogo(modal);
  }

  function setCatalogo(aberto) {
    /* Modalidade voz / catálogo travado: não abre e não exibe alerta — a UI já bloqueia o clique. */
    if (aberto && (document.body.dataset.gvCatalogoTravado === "1" || tipoOrcamentoTravado === "Comando de Voz" || modalidadeListaAtual() === "voz")) {
      return;
    }
    if (aberto) {
      carregarPublicado();
      setHistorico(false);
      setRestrita(false);
    }
    var modal = document.querySelector("[data-catalogo-modal]");
    var fundo = document.querySelector("[data-catalogo-overlay]");
    if (modal) modal.hidden = !aberto;
    if (fundo) fundo.hidden = !aberto;
    document.body.classList.toggle("catalogo-aberto", aberto);
    if (aberto) {
      /* Fixo na tela e medido na abertura: com a página rolada (zoom ou tablet), a busca ficaria acima da tela. */
      if (window.scrollY > 0) window.scrollTo({ top: 0, behavior: "instant" });
      ancoraCatalogo = "orcamento";
      posicionarCatalogo("orcamento");
      if (buscaEl) buscaEl.focus();
    } else {
      fecharSugestoes();
    }
  }

  function linhaCatalogo(item) {
    var codigo = escapar(item.codigo);
    var nome = escapar(item.produto);
    return (
      '<article class="catalog-row">' +
        '<div class="catalog-info">' +
          '<h3 class="catalog-nome">' + nome + "</h3>" +
        "</div>" +
        '<div class="catalog-buy">' +
          '<p class="preco"><strong>' + numero(item.preco) + "</strong></p>" +
          '<button class="add-mini" type="button" data-add="' + codigo + '" aria-label="Adicionar ' + nome + ' ao orçamento">Adicionar</button>' +
        "</div>" +
      "</article>"
    );
  }

  function indexarCatalogo() {
    /* Nome e SKU normalizados e o HTML da linha ficam prontos uma vez só; cada tecla apenas compara e junta. */
    indiceBusca = catalogo.map(function (item) {
      return {
        item: item,
        nome: termoDeBusca(item.produto),
        sku: codigoDeBusca(item.codigo),
        html: linhaCatalogo(item)
      };
    });
  }

  function termoDeBusca(valor) {
    return normalizar(valor);
  }

  function codigoDeBusca(valor) {
    /* Os SKUs vêm com ponto de milhar ("7.503"): só letras e dígitos contam, para "7503" achar o produto. */
    return normalizar(valor).replace(/[^a-z0-9]/g, "");
  }

  function resultadoBusca() {
    var termo = termoDeBusca(busca);
    if (!termo) return indiceBusca;
    var codigo = codigoDeBusca(busca);
    var exatos = [];
    var demais = [];
    for (var i = 0; i < indiceBusca.length; i += 1) {
      var entrada = indiceBusca[i];
      if (codigo && entrada.sku === codigo) exatos.push(entrada);
      else if (entrada.nome.startsWith(termo) || (codigo && entrada.sku.startsWith(codigo))) demais.push(entrada);
    }
    /* O SKU digitado por inteiro vem primeiro; o resto mantém a ordem do catálogo. */
    return exatos.length ? exatos.concat(demais) : demais;
  }

  function voltarListaAoTopo() {
    if (!listaEl) return;
    listaEl.scrollTop = 0;
    var modal = listaEl.closest("[data-catalogo-modal]");
    if (modal) modal.scrollTop = 0;
  }

  function htmlDasLinhas(visiveis, inicio, fim) {
    var html = [];
    for (var i = inicio; i < fim && i < visiveis.length; i += 1) html.push(visiveis[i].html);
    return html.join("");
  }

  function renderCatalogo(encontrados) {
    if (!listaEl) return;
    var lote = ++loteCatalogo;
    var visiveis = encontrados || resultadoBusca();
    if (!visiveis.length) {
      listaEl.innerHTML = catalogo.length
        ? '<p class="resumo-vazio catalogo-sem-resultado">Produtos inexistentes</p>'
        : '<p class="resumo-vazio">Catálogo vazio.</p>';
      return;
    }
    /* O topo aparece na mesma tecla; o restante entra nos quadros seguintes e é descartado se outra tecla chegar antes. */
    listaEl.innerHTML = htmlDasLinhas(visiveis, 0, LINHAS_IMEDIATAS);
    var proxima = LINHAS_IMEDIATAS;
    function continuar() {
      if (lote !== loteCatalogo || proxima >= visiveis.length) return;
      listaEl.insertAdjacentHTML("beforeend", htmlDasLinhas(visiveis, proxima, proxima + LINHAS_POR_QUADRO));
      proxima += LINHAS_POR_QUADRO;
      window.requestAnimationFrame(continuar);
    }
    window.requestAnimationFrame(continuar);
  }

  function renderSugestoes(encontrados) {
    if (!sugestoesEl || !buscaEl) return;
    if (!normalizar(busca)) {
      fecharSugestoes();
      return;
    }
    var visiveis = encontrados || resultadoBusca();
    var limite = visiveis.slice(0, 8).map(function (entrada) { return entrada.item; });
    if (!limite.length) {
      /* Sem coincidências o aviso "Produtos inexistentes" fica só na lista do catálogo. */
      fecharSugestoes();
      return;
    }
    sugestoesEl.hidden = false;
    buscaEl.setAttribute("aria-expanded", "true");
    sugestoesEl.innerHTML = limite.map(function (item) {
      var estoque = item.estoque === undefined || item.estoque === null || String(item.estoque).trim() === ""
        ? "—"
        : String(item.estoque);
      return (
        '<li><button type="button" role="option" data-sugestao="' + escapar(item.codigo) + '">' +
          "<strong>" + escapar(item.produto) + "</strong>" +
          "<span>Código (SKU): " + escapar(item.codigo) + " · Estoque: " + escapar(estoque) + " · " + moeda(item.preco) + "</span>" +
        "</button></li>"
      );
    }).join("") + (visiveis.length > limite.length
      ? '<li class="suggest-more">Mostrando 8 de ' + visiveis.length + ". Continue digitando.</li>"
      : "");
  }

  function marcarSugestao(opcoes) {
    Array.prototype.forEach.call(opcoes, function (opcao, indice) {
      opcao.classList.toggle("is-active", indice === sugestaoAtiva);
      if (indice === sugestaoAtiva) opcao.scrollIntoView({ block: "nearest" });
    });
  }

  function escolherSugestao(botao) {
    var opcoes = sugestoesEl ? sugestoesEl.querySelectorAll("[data-sugestao]") : [];
    var escolhido = botao || opcoes[sugestaoAtiva];
    var codigo = escolhido ? escolhido.getAttribute("data-sugestao") : "";
    /* O termo digitado continua no campo e na lista filtrada: só o cliente apaga a busca. */
    fecharSugestoes();
    if (codigo) adicionar(codigo);
    if (buscaEl) buscaEl.focus({ preventScroll: true });
  }

  function fecharSugestoes() {
    sugestaoAtiva = -1;
    if (sugestoesEl) {
      sugestoesEl.hidden = true;
      sugestoesEl.innerHTML = "";
    }
    if (buscaEl) buscaEl.setAttribute("aria-expanded", "false");
  }

  function renderResumo() {
    /* A validade só atualiza o texto se já estiver visível; o estado inicial permanece oculto. */
    atualizarValidadeTela();
    if (resumoVazio) resumoVazio.hidden = carrinhoValido();
    var abrirCatalogo = document.querySelector(".hero-acao [data-abrir-catalogo]");
    if (abrirCatalogo) {
      abrirCatalogo.hidden = false;
      abrirCatalogo.style.removeProperty("display");
      abrirCatalogo.style.removeProperty("visibility");
    }
    if (!resumoEl) {
      atualizarTotais();
      return;
    }
    resumoEl.innerHTML = selecionados.map(function (item) {
      var codigo = escapar(item.codigo);
      return (
        '<li class="cart-item">' +
          '<p class="cart-nome"><strong class="cart-prod">Prod.: </strong><span>' + escapar(item.produto) + "</span></p>" +
          '<div class="cart-compacta">' +
            '<strong class="cart-rotulo">Qtd:</strong>' +
            '<span class="cart-seletor">' +
              '<button class="qtd-btn" type="button" data-acao="menos" data-id="' + codigo + '" aria-label="Diminuir quantidade">−</button>' +
              '<span class="qtd-num" data-qtd="' + codigo + '">' + item.qtd + "</span>" +
              '<button class="qtd-btn" type="button" data-acao="mais" data-id="' + codigo + '" aria-label="Aumentar quantidade">+</button>' +
            "</span>" +
            '<strong class="cart-rotulo">Vlr. Unit:</strong>' +
            '<span class="cart-preco">' + (itemVoz(item) ? "Sob consulta" : numero(item.preco)) + "</span>" +
            '<strong class="cart-rotulo">Total:</strong>' +
            '<span class="cart-total" data-linha-total="' + codigo + '">' + (itemVoz(item) ? "Sob consulta" : numero(item.preco * item.qtd)) + "</span>" +
            '<button class="remover" type="button" data-acao="remover" data-id="' + codigo + '" aria-label="Remover" title="Remover">' + icone("lixeira") + "</button>" +
          "</div>" +
        "</li>"
      );
    }).join("");
    atualizarTotais();
  }

  function atualizarTotais() {
    var subtotal = selecionados.reduce(function (soma, item) { return soma + item.preco * item.qtd; }, 0);
    if (resumoEl) {
      Array.prototype.forEach.call(resumoEl.querySelectorAll("[data-linha-total]"), function (el) {
        var codigo = el.getAttribute("data-linha-total");
        var item = selecionados.find(function (atual) { return atual.codigo === codigo; });
        if (item) el.textContent = itemVoz(item) ? "Sob consulta" : numero(item.preco * item.qtd);
      });
    }
    liberarEnvio();
    if (subtotalEl) subtotalEl.textContent = moeda(subtotal);
  }

  function acharQuantidade(codigo) {
    if (!resumoEl) return null;
    var campos = resumoEl.querySelectorAll("[data-qtd]");
    for (var i = 0; i < campos.length; i += 1) {
      if (campos[i].getAttribute("data-qtd") === codigo) return campos[i];
    }
    return null;
  }

  function destinoWhatsApp() {
    var digitos = String(WHATSAPP).replace(/\D/g, "");
    if (digitos.indexOf("55") !== 0) digitos = "55" + digitos;
    return digitos;
  }

  function mensagemEnvioOrcamento(porVoz, base) {
    if (porVoz) {
      return "Segue em anexo o seu pedido de orçamento gerado por comando de voz. Os preços dos itens listados, o estoque e o frete serão informados por WhatsApp ou e-mail.";
    }
    return "Segue em anexo o seu pedido de orçamento. Os preços dos itens listados valem até " + dataValidade(base) + ". O estoque e o frete serão informados por WhatsApp ou e-mail.";
  }

  function textoOrcamento(cliente, id) {
    const idOrcamento = String(id || "").trim();
    const nomeCliente = String(cliente && cliente.tipo || "").toUpperCase() === "PJ"
      ? String((cliente && cliente.razaoSocial) || (cliente && cliente.nome) || "").trim()
      : String((cliente && cliente.nome) || "").trim();
    const celularCliente = String((cliente && cliente.celular) || "").trim();
    const porVoz = tipoOrcamentoAtivo() === "Comando de Voz" || orcamentoPorVoz();
    const mensagem = mensagemEnvioOrcamento(porVoz);
    if (!idOrcamento) {
      return [
        "Olá!",
        "",
        mensagem,
        "",
        `${nomeCliente} – Contato ${celularCliente}`
      ].join("\n");
    }
    const link = SITE_PDF + "/api/ver-pdf?id=" + idOrcamento;
    return [
      "Olá!",
      "",
      mensagem,
      "",
      link,
      "",
      `${nomeCliente} – Contato ${celularCliente}`
    ].join("\n");
  }

  function urlWhatsAppApp(texto) {
    return "whatsapp://send?phone=" + destinoWhatsApp() + "&text=" + encodeURIComponent(texto || "");
  }

  function urlWhatsAppWeb(texto) {
    return "https://wa.me/" + destinoWhatsApp() + "?text=" + encodeURIComponent(texto || "");
  }

  function dispararWhatsApp(texto) {
    /* 1) Protocolo nativo: abre o app sem aba intermediária api.whatsapp.com.
       2) Fallback: se a janela ainda tem foco após ~1,5s (sem app instalado), abre wa.me. */
    var urlApp = urlWhatsAppApp(texto);
    var urlWeb = urlWhatsAppWeb(texto);
    var perdeuFoco = false;
    function marcarPerdaFoco() { perdeuFoco = true; }
    function aoVisibilidade() {
      if (document.hidden) perdeuFoco = true;
    }
    window.addEventListener("blur", marcarPerdaFoco);
    document.addEventListener("visibilitychange", aoVisibilidade);

    try {
      var iframe = document.createElement("iframe");
      iframe.setAttribute("aria-hidden", "true");
      iframe.tabIndex = -1;
      iframe.style.cssText = "display:none;width:0;height:0;border:0;position:absolute;left:-9999px";
      iframe.src = urlApp;
      document.body.appendChild(iframe);
      window.setTimeout(function () {
        if (iframe && iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 2500);
    } catch (erroIframe) { /* ignore */ }

    try {
      var link = document.createElement("a");
      link.href = urlApp;
      link.style.display = "none";
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (erroLink) {
      try { window.location.href = urlApp; } catch (erroLoc) { /* ignore */ }
    }

    window.setTimeout(function () {
      window.removeEventListener("blur", marcarPerdaFoco);
      document.removeEventListener("visibilitychange", aoVisibilidade);
      if (perdeuFoco || !document.hasFocus()) return;
      var aba = window.open(urlWeb, "gigaeletro_whatsapp");
      if (!aba) {
        /* Último recurso: só navega a aba atual se o pop-up for bloqueado. */
        window.location.href = urlWeb;
      }
    }, 1500);
  }

  function honeypotPreenchido() {
    var campo = formCliente && formCliente.elements.sobrenome_confirmacao;
    return !!(campo && String(campo.value || "").trim());
  }

  function soltarBotaoEnvio() {
    envioEmCurso = false;
    if (enviar) enviar.textContent = "Enviar por WhatsApp";
    liberarEnvio();
  }

  function focarCampoComErro(nome, mensagemAviso) {
    ativarAbaCliente("dados", true);
    if (avisoEnvio && !avisoEnvio.classList.contains("gv-aviso-sucesso")) {
      avisoEnvio.hidden = true;
      avisoEnvio.textContent = "";
    }
    var campo = formCliente && formCliente.elements[nome];
    if (campo) {
      mostrarBalaoCampo(campo, mensagemAviso || "Dado Inválido");
    }
  }

  function validarClientePorCanal(cliente, canal) {
    ocultarTodosBaloes();
    var pj = tipoPessoa() === "pj";
    var digitosDoc = apenasDigitos(cliente.documento);
    if (pj ? !cnpjValido(digitosDoc) : !cpfValido(digitosDoc)) {
      var msgDoc = pj
        ? "Informe um CNPJ válido para enviar o orçamento."
        : "Informe um CPF válido para enviar o orçamento.";
      focarCampoComErro("documento", msgDoc);
      return msgDoc;
    }
    ocultarBalaoCampo(formCliente && formCliente.elements.documento);

    if (!String(cliente.nome || "").trim()) {
      var msgNome = pj
        ? "Informe a Razão Social para enviar o orçamento."
        : "Informe seu Nome para enviar o orçamento.";
      focarCampoComErro("nome", msgNome);
      return msgNome;
    }
    ocultarBalaoCampo(formCliente && formCliente.elements.nome);

    if (canal === "whatsapp") {
      if (!telefoneValido(cliente.celular)) {
        var msgWhats = "Informe um WhatsApp válido para enviar o orçamento.";
        focarCampoComErro("celular", msgWhats);
        return msgWhats;
      }
      ocultarBalaoCampo(formCliente && formCliente.elements.celular);
      ocultarBalaoCampo(formCliente && formCliente.elements.email);
      return "";
    }

    if (canal === "email") {
      if (!emailValido(cliente.email)) {
        var msgEmail = "Informe um E-mail válido para enviar o orçamento.";
        focarCampoComErro("email", msgEmail);
        return msgEmail;
      }
      ocultarBalaoCampo(formCliente && formCliente.elements.email);
      ocultarBalaoCampo(formCliente && formCliente.elements.celular);
      return "";
    }

    return "";
  }

  function enviarWhatsApp() {
    if (envioEmCurso || envioEmailEmCurso) return;
    if (bloquearReenvioSemAlteracao()) return;
    setCatalogo(false);
    var quadroOrcamento = document.querySelector(".quote-side") || document.querySelector("#carrinho");
    var listaVozNaTela = !!(quadroOrcamento && String(quadroOrcamento.textContent || "").indexOf("[Lista de Itens via Comando de Voz Inclusa]") !== -1);
    if (!carrinhoValido() && !listaVozNaTela) {
      mostrarAviso("Adicione ao menos um produto ao orçamento.");
      return;
    }
    if (avisoEnvio && (listaVozNaTela || String(avisoEnvio.textContent || "").indexOf("Adicione ao menos um produto") !== -1)) {
      avisoEnvio.classList.remove("gv-aviso-livre");
      avisoEnvio.style.display = "none";
      avisoEnvio.hidden = true;
      if (String(avisoEnvio.textContent || "").indexOf("Adicione ao menos um produto") !== -1) avisoEnvio.textContent = "";
    }
    var cliente = lerCliente();
    var erro = validarClientePorCanal(cliente, "whatsapp");
    if (erro) {
      return;
    }
    if (honeypotPreenchido()) {
      limparDepoisDoEnvio();
      return;
    }
    /* A trava vem antes da rede: clique duplo não grava o mesmo orçamento duas vezes. */
    envioEmCurso = true;
    cancelarSyncRascunhoPendente();
    pausarSyncRascunho = true;
    if (enviar) {
      enviar.disabled = true;
      enviar.textContent = "Processando...";
    }
    var subtotal = selecionados.reduce(function (soma, item) { return soma + item.preco * item.qtd; }, 0);
    var arquivo;
    try {
      arquivo = new File([gerarPdf(cliente, subtotal)], "Pedido-de-Orcamento-Gigaeletro.pdf", { type: "application/pdf" });
    } catch (falha) {
      pausarSyncRascunho = false;
      mostrarAviso("Não foi possível gerar o PDF do orçamento.");
      soltarBotaoEnvio();
      return;
    }
    var dados = new FormData();
    dados.append("nome", cliente.nome);
    dados.append("tipo", tipoPessoa());
    dados.append("documento", cliente.documento);
    dados.append("celular", cliente.celular);
    dados.append("email", cliente.email);
    dados.append("cep", cliente.cep);
    dados.append("arquivo", arquivo, "Pedido-de-Orcamento-Gigaeletro.pdf");
    if (avisoEnvio) avisoEnvio.hidden = true;
    var textoSemPdf = textoOrcamento(cliente, "");

    function concluirWhatsApp(texto, pdfId) {
      return publicarPainel(cliente, pdfId || "").then(function (idPainel) {
        if (!idPainel) throw new Error("painel");
        limparDepoisDoEnvio();
        mostrarSucessoEnvio();
        dispararWhatsApp(texto);
      });
    }

    fetch("/api/orcamento-pdf", { method: "POST", body: dados, keepalive: true }).then(function (resposta) {
      return resposta.json().catch(function () { return null; }).then(function (publicado) {
        if (!resposta.ok || !publicado || !publicado.url) {
          throw new Error((publicado && publicado.erro) || "upload");
        }
        return publicado;
      });
    }).then(function (publicado) {
      var link = linkPdf(publicado);
      var idSalvo = publicado.id ? String(publicado.id) : "";
      if (!idSalvo) {
        var trecho = String(link).match(/[?&]id=([^&]+)/);
        if (trecho) idSalvo = decodeURIComponent(trecho[1]);
      }
      cliente.tipo = tipoPessoa();
      return concluirWhatsApp(textoOrcamento(cliente, idSalvo), idSalvo);
    }, function () {
      /* Sem PDF público: ainda grava Enviado no painel antes de abrir o WhatsApp. */
      return concluirWhatsApp(textoSemPdf, "");
    }).then(function () {
      envioEmCurso = false;
      liberarEnvio();
    }, function () {
      pausarSyncRascunho = false;
      soltarBotaoEnvio();
      mostrarAviso("Não foi possível registrar o orçamento. Tente novamente.");
    });
  }

  function pdfEmBase64(blob) {
    return new Promise(function (resolver, rejeitar) {
      var leitor = new FileReader();
      leitor.onload = function () { resolver(String(leitor.result || "").split(",")[1] || ""); };
      leitor.onerror = function () { rejeitar(leitor.error); };
      leitor.readAsDataURL(blob);
    });
  }

  function soltarBotaoEmail() {
    envioEmailEmCurso = false;
    if (enviarEmail) enviarEmail.textContent = "Enviar por E-mail";
    liberarEnvio();
  }

  function enviarPorEmail() {
    if (!EMAIL_ATIVO || envioEmCurso || envioEmailEmCurso) return;
    if (bloquearReenvioSemAlteracao()) return;
    setCatalogo(false);
    if (!carrinhoValido()) {
      mostrarAviso("Adicione ao menos um produto ao orçamento.");
      return;
    }
    var cliente = lerCliente();
    var erro = validarClientePorCanal(cliente, "email");
    if (erro) {
      return;
    }
    var destino = cliente.email;
    var subtotal = selecionados.reduce(function (soma, item) { return soma + item.preco * item.qtd; }, 0);
    var pdf;
    try {
      pdf = gerarPdf(cliente, subtotal);
    } catch (falha) {
      mostrarAviso("Não foi possível gerar o PDF do orçamento.");
      return;
    }
    envioEmailEmCurso = true;
    cancelarSyncRascunhoPendente();
    pausarSyncRascunho = true;
    if (enviarEmail) {
      enviarEmail.disabled = true;
      enviarEmail.textContent = "Enviando...";
    }
    if (enviar) enviar.disabled = true;
    cliente.tipo = tipoPessoa();
    var painel = dadosPainel(cliente, orcamentoEmEdicaoPdfId || "", "E-mail");
    painel.meio_envio = "E-mail";
    painel.status = "Recebido";
    if (idOrcamentoEmEdicao()) painel.id = idOrcamentoEmEdicao();
    var armadilha = formCliente && formCliente.elements.sobrenome_confirmacao;
    pdfEmBase64(pdf).then(function (base64) {
      return fetch("/api/enviar-orcamento-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: destino,
          nome: cliente.nome,
          pdf: base64,
          painel: painel,
          site: armadilha ? String(armadilha.value || "") : ""
        }),
        keepalive: true,
        cache: "no-store"
      });
    }).then(function (resposta) {
      return resposta.json().catch(function () { return null; }).then(function (corpo) {
        if (!resposta.ok || !corpo || !corpo.ok) throw { erroServidor: corpo && corpo.erro };
        return {
          id: String(corpo.id || ""),
          aviso: corpo.aviso || "",
          emailEnviado: corpo.emailEnviado
        };
      });
    }).then(function (resultado) {
      var idPainel = resultado && resultado.id;
      if (!idPainel) throw { erroServidor: "Não foi possível registrar o orçamento." };
      limparIdOrcamentoEmEdicao();
      envioEmailEmCurso = false;
      if (enviarEmail) enviarEmail.textContent = "Enviar por E-mail";
      limparDepoisDoEnvio();
      if (resultado.aviso) mostrarAviso(resultado.aviso);
      else if (resultado.emailEnviado === false) {
        mostrarAviso("Orçamento registrado. O e-mail não pôde ser enviado; use o WhatsApp se precisar reenviar o PDF.");
      } else {
        mostrarAviso("Orçamento enviado para " + destino);
      }
    }, function (falha) {
      pausarSyncRascunho = false;
      soltarBotaoEmail();
      mostrarAviso((falha && falha.erroServidor) || "Não foi possível enviar o e-mail agora. Tente novamente ou use o WhatsApp.");
    });
  }

  function itensDoOrcamento() {
    var vistos = {};
    var itens = selecionados.map(function (item) {
      return {
        codigo: item.codigo,
        produto: item.produto,
        qtd: item.qtd,
        preco: item.preco
      };
    });
    itens.forEach(function (item) {
      if (item.codigo) vistos[item.codigo] = true;
    });
    itensVoz().forEach(function (item) {
      var produto = String((item && (item.rotulo || item.texto)) || "").trim();
      if (!produto) return;
      var codigo = String((item && item.codigo) || "");
      if (codigo && vistos[codigo]) return;
      itens.push({
        codigo: codigo,
        produto: produto,
        qtd: item && item.qtd ? item.qtd : 1,
        preco: 0
      });
    });
    return itens;
  }

  function tipoOrcamentoAtivo() {
    if (tipoOrcamentoTravado === "Tradicional" || tipoOrcamentoTravado === "Comando de Voz") {
      return tipoOrcamentoTravado;
    }
    if (tipoOrcamentoAtual === "Comando de Voz" || selecionados.some(itemVoz) || itensVoz().length) {
      return "Comando de Voz";
    }
    return "Tradicional";
  }

  function documentoClienteAtual() {
    var campo = formCliente && formCliente.elements.documento;
    var digitos = apenasDigitos(campo && campo.value);
    if (digitos.length === 11 && cpfValido(digitos)) return digitos;
    if (digitos.length === 14 && cnpjValido(digitos)) return digitos;
    return "";
  }

  function idOrcamentoEmEdicao() {
    return String(orcamentoEmEdicaoId || orcamentoSendoEditadoId || "").trim();
  }

  function limparIdOrcamentoEmEdicao() {
    orcamentoEmEdicaoId = "";
    orcamentoEmEdicaoPdfId = "";
    orcamentoSendoEditadoId = "";
    orcamentoSendoEditadoDocumento = "";
    reeditarOrcamentoFinal = false;
  }

  function dadosPainel(cliente, pdfId, meioEnvio) {
    var itens = itensDoOrcamento();
    var idEdicao = idOrcamentoEmEdicao();
    var payload = {
      meio_envio: meioEnvio,
      metodo: orcamentoPorVoz(itens) ? "gigavoz" : "tradicional",
      nome: cliente.nome,
      documento: apenasDigitos(cliente.documento),
      telefone: apenasDigitos(cliente.celular),
      pdfId: pdfId || orcamentoEmEdicaoPdfId || "",
      tipo: cliente.tipo,
      tipoOrcamento: tipoOrcamentoAtivo(),
      status: "Recebido",
      cliente: copiarCliente(cliente),
      itens: itens
    };
    if (idEdicao) payload.id = idEdicao;
    return payload;
  }

  function payloadRascunhoNuvem() {
    var documento = documentoClienteAtual();
    var itens = itensDoOrcamento();
    var cliente = formCliente ? {
      tipo: tipoPessoa(),
      nome: String((formCliente.elements.nome && formCliente.elements.nome.value) || "").trim(),
      documento: documento,
      celular: String((formCliente.elements.celular && formCliente.elements.celular.value) || "").trim(),
      email: String((formCliente.elements.email && formCliente.elements.email.value) || "").trim(),
      endereco: String((formCliente.elements.endereco && formCliente.elements.endereco.value) || "").trim(),
      numero: String((formCliente.elements.numero && formCliente.elements.numero.value) || "").trim(),
      bairro: String((formCliente.elements.bairro && formCliente.elements.bairro.value) || "").trim(),
      cidade: String((formCliente.elements.cidade && formCliente.elements.cidade.value) || "").trim(),
      uf: String((formCliente.elements.uf && formCliente.elements.uf.value) || "").trim(),
      cep: String((formCliente.elements.cep && formCliente.elements.cep.value) || "").trim()
    } : { documento: documento };
    return {
      acao: "rascunho",
      id: reeditarOrcamentoFinal ? "" : (idOrcamentoEmEdicao() || ""),
      reeditar: false,
      status: "A Enviar",
      tipoOrcamento: tipoOrcamentoAtivo(),
      nome: cliente.nome || "",
      documento: documento,
      telefone: apenasDigitos(cliente.celular || ""),
      tipo: cliente.tipo || tipoPessoa(),
      cliente: cliente,
      itens: itens
    };
  }

  function cancelarSyncRascunhoPendente() {
    window.clearTimeout(timerRascunhoNuvem);
    timerRascunhoNuvem = 0;
    syncRascunhoEmCurso += 1;
    if (abortRascunhoNuvem) {
      try { abortRascunhoNuvem.abort(); } catch (erroAbort) { /* ignore */ }
      abortRascunhoNuvem = null;
    }
  }

  function sincronizarRascunhoNuvem(imediato) {
    /* Reedição de já enviado: não gera rascunho paralelo (meio vazio) — só o POST final atualiza o id. */
    if (pausarSyncRascunho || envioEmCurso || envioEmailEmCurso || reeditarOrcamentoFinal) return;
    window.clearTimeout(timerRascunhoNuvem);
    var rodar = function () {
      if (pausarSyncRascunho || envioEmCurso || envioEmailEmCurso || reeditarOrcamentoFinal) return;
      var documento = documentoClienteAtual();
      if (!documento) return;
      var ticket = ++syncRascunhoEmCurso;
      var corpo = payloadRascunhoNuvem();
      if (abortRascunhoNuvem) {
        try { abortRascunhoNuvem.abort(); } catch (erroAbort) { /* ignore */ }
      }
      abortRascunhoNuvem = typeof AbortController === "function" ? new AbortController() : null;
      var sinal = abortRascunhoNuvem ? abortRascunhoNuvem.signal : undefined;
      if (!corpo.itens.length) {
        var url = "/api/orcamentos?rascunho=1&documento=" + encodeURIComponent(documento);
        var idDraft = idOrcamentoEmEdicao();
        if (idDraft) url += "&id=" + encodeURIComponent(idDraft);
        fetch(url, { method: "DELETE", cache: "no-store", signal: sinal }).then(function () {
          if (ticket !== syncRascunhoEmCurso) return;
          if (!reeditarOrcamentoFinal) limparIdOrcamentoEmEdicao();
          tipoOrcamentoTravado = "";
        }).catch(function () {});
        return;
      }
      fetch("/api/orcamentos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(corpo),
        signal: sinal,
        cache: "no-store"
      }).then(function (resposta) {
        return resposta.json().catch(function () { return null; }).then(function (dados) {
          if (ticket !== syncRascunhoEmCurso) return;
          if (!resposta.ok || !dados || !dados.ok) return;
          if (dados.id && !reeditarOrcamentoFinal && !orcamentoEmEdicaoId) {
            orcamentoSendoEditadoId = String(dados.id);
            orcamentoSendoEditadoDocumento = documento;
          }
        });
      }).catch(function () {});
    };
    if (imediato) {
      rodar();
      return;
    }
    timerRascunhoNuvem = window.setTimeout(rodar, 450);
  }

  function gravarPainelGestor(cliente, pdfId) {
    var corpo = dadosPainel(cliente, pdfId, "WhatsApp");
    corpo.status = "Recebido";
    corpo.meio_envio = "WhatsApp";
    return fetch("/api/orcamentos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corpo),
      cache: "no-store"
    }).then(function (resposta) {
      return resposta.json().catch(function () { return null; }).then(function (publicado) {
        if (!resposta.ok || !publicado || !publicado.ok) return "";
        return String(publicado.id || "");
      });
    }).catch(function () { return ""; });
  }

  function publicarPainel(cliente, pdfId) {
    cancelarSyncRascunhoPendente();
    pausarSyncRascunho = true;
    return gravarPainelGestor(cliente, pdfId).then(function (idPainel) {
      /* O mesmo id (rascunho ou reedição) vira Recebido: nunca DELETE nele. */
      if (idPainel) limparIdOrcamentoEmEdicao();
      return idPainel;
    }, function (erro) {
      if (!envioEmCurso && !envioEmailEmCurso) pausarSyncRascunho = false;
      throw erro;
    });
  }

  function descartarPainelEditado(id, documento) {
    var doc = apenasDigitos(documento);
    if (!id || !doc) return Promise.resolve();
    /* Só remove rascunho A Enviar órfão — nunca o registro já marcado Enviado. */
    return fetch("/api/orcamentos?rascunho=1&id=" + encodeURIComponent(id) + "&documento=" + encodeURIComponent(doc), {
      method: "DELETE",
      cache: "no-store",
      keepalive: true
    }).catch(function () { return null; });
  }

  var timerSucessoEnvio = 0;

  function mostrarSucessoEnvio() {
    mostrarAviso("Orçamento registrado! Conclua o envio no WhatsApp.");
  }

  function encerrarSucessoEnvio() {
    timerSucessoEnvio = 0;
    if (!avisoEnvio || !avisoEnvio.classList.contains("gv-aviso-sucesso")) return;
    avisoEnvio.classList.remove("gv-aviso-sucesso");
    avisoEnvio.hidden = true;
    avisoEnvio.textContent = "";
    if (resumoVazio && !selecionados.length) {
      resumoVazio.hidden = false;
      resumoVazio.textContent = "Nenhum produto no orçamento.";
    }
  }

  function mostrarAviso(texto) {
    if (!avisoEnvio) return;
    if (timerSucessoEnvio) {
      window.clearTimeout(timerSucessoEnvio);
      timerSucessoEnvio = 0;
    }
    var quadro = document.querySelector(".quote-side") || document.querySelector("#carrinho");
    var listaVozNaTela = !!(quadro && String(quadro.textContent || "").indexOf("[Lista de Itens via Comando de Voz Inclusa]") !== -1);
    if (String(texto || "").indexOf("Adicione ao menos um produto") !== -1 && (listaVozNaTela || itensVoz().length >= 1 || vozInclusa())) {
      avisoEnvio.classList.remove("gv-aviso-livre");
      avisoEnvio.style.display = "none";
      avisoEnvio.hidden = true;
      avisoEnvio.textContent = "";
      liberarEnvio();
      return;
    }
    avisoEnvio.classList.add("gv-aviso-livre");
    avisoEnvio.classList.toggle(
      "gv-aviso-sucesso",
      texto === "Orçamento registrado! Conclua o envio no WhatsApp."
        || texto === "Orçamento enviado com sucesso via Whatsapp"
        || String(texto || "").indexOf("Orçamento enviado para ") === 0
    );
    avisoEnvio.hidden = false;
    avisoEnvio.style.display = "";
    avisoEnvio.textContent = texto;
    if (avisoEnvio.classList.contains("gv-aviso-sucesso")) {
      timerSucessoEnvio = window.setTimeout(encerrarSucessoEnvio, 30000);
    }
  }

  function lerCliente() {
    var dados = formCliente ? new FormData(formCliente) : new FormData();
    var identificacao = String(dados.get("nome") || "").trim();
    var pj = tipoPessoa() === "pj";
    return {
      tipo: pj ? "pj" : "pf",
      nome: identificacao,
      razaoSocial: pj ? identificacao : "",
      documento: String(dados.get("documento") || "").trim(),
      celular: mascaraTelefone(dados.get("celular") || ""),
      email: String(dados.get("email") || "").trim(),
      endereco: String(dados.get("endereco") || "").trim(),
      numero: String(dados.get("numero") || "").trim(),
      bairro: String(dados.get("bairro") || "").trim(),
      cidade: String(dados.get("cidade") || "").trim(),
      uf: String(dados.get("uf") || "").trim().toUpperCase(),
      cep: String(dados.get("cep") || "").trim()
    };
  }

  function validarCliente(cliente) {
    if (!cliente.nome || !cliente.celular || !cliente.email || !cliente.endereco || !cliente.numero || !cliente.bairro || !cliente.cidade || !cliente.uf || !cliente.cep) {
      return "Preencha nome, celular, e-mail e o endereço completo.";
    }
    if (!telefoneValido(cliente.celular)) {
      reterCampo("celular");
      return "Dado Inválido";
    }
    if (!emailValido(cliente.email)) {
      reterCampo("email");
      return "Dado Inválido";
    }
    if (apenasDigitos(cliente.cep).length !== 8) {
      reterCampo("cep");
      return "Dado Inválido";
    }
    if (cliente.uf.length !== 2) return "Informe a UF com duas letras.";
    var digitos = apenasDigitos(cliente.documento);
    if (tipoPessoa() === "pf" ? !cpfValido(digitos) : !cnpjValido(digitos)) {
      reterCampo("documento");
      return "Dado Inválido";
    }
    limparAvisoCampo(formCliente && formCliente.elements.documento);
    limparAvisoCampo(formCliente && formCliente.elements.email);
    limparAvisoCampo(formCliente && formCliente.elements.cep);
    return "";
  }

  function emailValido(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "").trim());
  }

  function campoMonitorado(campo) {
    /* Endereço/CEP é 100% opcional: nunca prende foco nem dispara erro vermelho automático. */
    return !!(campo && (campo.name === "documento" || campo.name === "email" || campo.name === "celular"));
  }

  function valorInvalido(campo) {
    var valor = String(campo && campo.value || "").trim();
    if (!valor) return false;
    if (campo.name === "email") return !emailValido(valor);
    if (campo.name === "cep") return false;
    if (campo.name === "celular") return !telefoneValido(valor);
    var digitos = apenasDigitos(valor);
    return tipoPessoa() === "pj" ? !cnpjValido(digitos) : !cpfValido(digitos);
  }

  function avisoDoCampo(campo) {
    if (!campo || !formCliente) return null;
    if (campo.name === "documento") return formCliente.querySelector("[data-doc-aviso]");
    var label = campo.closest("label");
    return label ? label.querySelector("[data-campo-aviso]") : null;
  }

  function mostrarDadoInvalido(campo) {
    if (!campo) return;
    var msg = "Dado Inválido";
    if (campo.name === "documento") msg = tipoPessoa() === "pj" ? "CNPJ inválido." : "CPF inválido.";
    else if (campo.name === "celular") msg = "Informe um WhatsApp válido.";
    else if (campo.name === "email") msg = "Informe um E-mail válido.";
    mostrarBalaoCampo(campo, msg);
  }

  function limparAvisoCampo(campo) {
    if (!campo) return;
    ocultarBalaoCampo(campo);
  }

  function reterCampo(nome) {
    var campo = formCliente && formCliente.elements[nome];
    if (!campo) return;
    mostrarDadoInvalido(campo);
    campo.focus();
  }

  function limparVozDoOrcamento() {
    window.listaIntencoesVoz = [];
    window.listaIntencoes = [];
    window.gvIntencoes = [];
    var campo = document.querySelector('input[name="gv-intencoes"]');
    if (campo) campo.value = "";
    try { sessionStorage.removeItem("gv-intencoes"); } catch (erro) { /* o navegador pode bloquear o armazenamento */ }
    Array.prototype.forEach.call(document.querySelectorAll("[data-gv-voz-resumo]"), function (marcador) {
      marcador.remove();
    });
  }

  function zerarQuadroOrcamento() {
    selecionados = [];
    limparVozDoOrcamento();
    salvarPedido();
    renderResumo();
    if (resumoVazio) {
      resumoVazio.hidden = false;
      resumoVazio.textContent = "Nenhum produto no orçamento.";
    }
    if (!selecionados.length) {
      tipoOrcamentoTravado = "";
      document.dispatchEvent(new CustomEvent("gv-travar-tipo-orcamento", { detail: { travar: false } }));
    }
    sincronizarModalidadeOrcamento();
    liberarEnvio();
  }

  function limparDepoisDoEnvio() {
    /* Impede DELETE/upsert de rascunho por cima do registro recém marcado Recebido. */
    pausarSyncRascunho = true;
    cancelarSyncRascunhoPendente();
    limparSnapshotEnvioOriginal();
    limparIdOrcamentoEmEdicao();
    var fisico = formCliente && formCliente.querySelector('input[name="tipo"][value="pf"]');
    if (fisico) fisico.checked = true;
    limparCamposCliente();
    zerarQuadroOrcamento();
    ocultarValidadeTela();
    tipoOrcamentoTravado = "";
    tipoOrcamentoAtual = "Tradicional";
    if (enviar) enviar.textContent = "Enviar por WhatsApp";
    document.dispatchEvent(new CustomEvent("gv-travar-tipo-orcamento", { detail: { travar: false } }));
    document.dispatchEvent(new CustomEvent("gv-orcamento-enviado"));
    /* Só libera sync no próximo tick, com carrinho e documento já vazios. */
    window.setTimeout(function () { pausarSyncRascunho = false; }, 0);
  }

  function normalizarTextoSnapshot(texto) {
    return String(texto || "").normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ");
  }

  function valorTotalSnapshot(itens) {
    var total = (itens || []).reduce(function (soma, item) {
      return soma + (Number(item.preco) || 0) * (Number(item.qtd) || 0);
    }, 0);
    return Math.round(total * 100) / 100;
  }

  function snapshotItensTradicional(itens) {
    return (itens || []).map(function (item) {
      return {
        codigo: String((item && item.codigo) || "").trim(),
        nome: normalizarTextoSnapshot((item && (item.produto || item.nome)) || ""),
        qtd: Number(item && item.qtd) || 0,
        preco: Math.round((Number(item && item.preco) || 0) * 100) / 100
      };
    }).sort(function (a, b) {
      if (a.codigo !== b.codigo) return a.codigo < b.codigo ? -1 : 1;
      if (a.nome !== b.nome) return a.nome < b.nome ? -1 : 1;
      if (a.qtd !== b.qtd) return a.qtd - b.qtd;
      return a.preco - b.preco;
    });
  }

  function snapshotItensVoz(itens) {
    return (itens || []).map(function (item) {
      return {
        descricao: normalizarTextoSnapshot((item && (item.produto || item.rotulo || item.texto || item.nome || item.descricao)) || ""),
        qtd: Number(item && item.qtd) || 0
      };
    }).filter(function (item) {
      return !!item.descricao;
    }).sort(function (a, b) {
      if (a.descricao !== b.descricao) return a.descricao < b.descricao ? -1 : 1;
      return a.qtd - b.qtd;
    });
  }

  function montarSnapshotEnvio(itens, tipo) {
    var tipoAtivo = tipo === "Comando de Voz" ? "Comando de Voz" : "Tradicional";
    if (tipoAtivo === "Comando de Voz") {
      return { tipo: tipoAtivo, itens: snapshotItensVoz(itens) };
    }
    var lista = snapshotItensTradicional(itens);
    return { tipo: tipoAtivo, itens: lista, total: valorTotalSnapshot(itens) };
  }

  function assinaturaSnapshot(snap) {
    return JSON.stringify(snap || null);
  }

  function limparSnapshotEnvioOriginal() {
    snapshotEnvioOriginal = null;
  }

  function capturarSnapshotEnvioOriginal(registro) {
    if (!registro || statusEnvioHistorico(registro) === "A Enviar") {
      limparSnapshotEnvioOriginal();
      return;
    }
    var tipo = registro.tipoOrcamento || tipoOrcamentoHistorico(registro);
    snapshotEnvioOriginal = montarSnapshotEnvio(registro.itens || [], tipo);
  }

  function orcamentoAlteradoDesdeEnvio() {
    if (!snapshotEnvioOriginal) return true;
    var atual = montarSnapshotEnvio(itensDoOrcamento(), tipoOrcamentoAtivo() || snapshotEnvioOriginal.tipo);
    if (snapshotEnvioOriginal.tipo === "Comando de Voz" || atual.tipo === "Comando de Voz") {
      return assinaturaSnapshot({ itens: atual.itens }) !== assinaturaSnapshot({ itens: snapshotEnvioOriginal.itens });
    }
    if (assinaturaSnapshot({ itens: atual.itens }) !== assinaturaSnapshot({ itens: snapshotEnvioOriginal.itens })) {
      return true;
    }
    return Number(atual.total) !== Number(snapshotEnvioOriginal.total);
  }

  function bloquearReenvioSemAlteracao() {
    if (!reeditarOrcamentoFinal || !snapshotEnvioOriginal) return false;
    if (orcamentoAlteradoDesdeEnvio()) return false;
    mostrarAviso("Nenhuma alteração foi realizada neste orçamento desde o último envio.");
    return true;
  }

  window.GigaSnapshotEnvio = {
    limpar: limparSnapshotEnvioOriginal,
    capturar: capturarSnapshotEnvioOriginal
  };

  function preencherCliente(cliente) {
    if (!formCliente || !cliente) return;
    restaurandoCliente = true;
    var tipo = String(cliente.tipo || "").toLowerCase() === "pj" ? "pj" : "pf";
    var radio = formCliente.querySelector('input[name="tipo"][value="' + tipo + '"]');
    if (radio) radio.checked = true;
    atualizarRotuloDocumento();
    var campos = {
      documento: cliente.documento,
      cep: cliente.cep,
      nome: cliente.nome,
      endereco: cliente.endereco,
      numero: cliente.numero,
      bairro: cliente.bairro,
      cidade: cliente.cidade,
      uf: cliente.uf,
      celular: cliente.celular || cliente.telefone,
      email: cliente.email
    };
    Object.keys(campos).forEach(function (nome) {
      var campo = formCliente.elements[nome];
      if (!campo) return;
      campo.value = String(campos[nome] || "");
      if (nome === "documento") aplicarMascaraDocumento(campo);
      if (nome === "cep") aplicarMascaraCep(campo);
      if (nome === "celular") aplicarMascaraTelefone(campo);
      if (nome === "uf") campo.value = String(campo.value || "").toUpperCase();
      limparAvisoCampo(campo);
    });
    cepPedido = apenasDigitos(campos.cep || "");
    consultaCnpj += 1;
    consultaCep += 1;
    restaurandoCliente = false;
    atualizarBadgeEndereco();
    ativarAbaCliente("dados");
    liberarEnvio();
  }

  function limparCamposCliente() {
    if (!formCliente) return;
    var nomes = ["documento", "cep", "nome", "endereco", "numero", "bairro", "cidade", "uf", "celular", "email", "sobrenome_confirmacao"];
    nomes.forEach(function (nome) {
      var campo = formCliente.elements[nome];
      if (!campo) return;
      campo.value = "";
      limparAvisoCampo(campo);
    });
    cepPedido = "";
    consultaCnpj += 1;
    consultaCep += 1;
    atualizarRotuloDocumento();
    atualizarBadgeEndereco();
    ativarAbaCliente("dados");
    if (avisoEnvio) avisoEnvio.hidden = true;
    liberarEnvio();
  }

  function apenasDigitos(valor) {
    return String(valor || "").replace(/\D/g, "");
  }

  function cpfValido(cpf) {
    if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false;
    return digitoCpf(cpf, 9) === Number(cpf.charAt(9)) && digitoCpf(cpf, 10) === Number(cpf.charAt(10));
  }

  function digitoCpf(cpf, tamanho) {
    var soma = 0;
    var i;
    for (i = 0; i < tamanho; i += 1) soma += Number(cpf.charAt(i)) * (tamanho + 1 - i);
    var resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  }

  function cnpjValido(cnpj) {
    if (!/^\d{14}$/.test(cnpj) || /^(\d)\1{13}$/.test(cnpj)) return false;
    var peso1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    var peso2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    return digitoCnpj(cnpj, peso1) === Number(cnpj.charAt(12)) && digitoCnpj(cnpj, peso2) === Number(cnpj.charAt(13));
  }

  function digitoCnpj(cnpj, pesos) {
    var soma = 0;
    var i;
    for (i = 0; i < pesos.length; i += 1) soma += Number(cnpj.charAt(i)) * pesos[i];
    var resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  }

  function tipoPessoa() {
    var marcado = formCliente && formCliente.querySelector('input[name="tipo"]:checked');
    return marcado && marcado.value === "pj" ? "pj" : "pf";
  }

  function limiteDocumento() {
    return tipoPessoa() === "pj" ? 14 : 11;
  }

  function mascaraDocumento(digitos) {
    var d = String(digitos || "").slice(0, limiteDocumento());
    if (tipoPessoa() === "pj") {
      var cnpj = d.slice(0, 2);
      if (d.length > 2) cnpj += "." + d.slice(2, 5);
      if (d.length > 5) cnpj += "." + d.slice(5, 8);
      if (d.length > 8) cnpj += "/" + d.slice(8, 12);
      if (d.length > 12) cnpj += "-" + d.slice(12, 14);
      return cnpj;
    }
    var cpf = d.slice(0, 3);
    if (d.length > 3) cpf += "." + d.slice(3, 6);
    if (d.length > 6) cpf += "." + d.slice(6, 9);
    if (d.length > 9) cpf += "-" + d.slice(9, 11);
    return cpf;
  }

  function posicaoAposDigitos(texto, quantidade) {
    if (quantidade <= 0) return 0;
    var vistos = 0;
    var i;
    for (i = 0; i < texto.length; i += 1) {
      if (/\d/.test(texto.charAt(i))) {
        vistos += 1;
        if (vistos === quantidade) return i + 1;
      }
    }
    return texto.length;
  }

  function mascaraTelefone(valor) {
    var d = apenasDigitos(valor).slice(0, 11);
    if (d.length < 3) return d.length ? "(" + d : "";
    if (d.length < 7) return "(" + d.slice(0, 2) + ") " + d.slice(2);
    if (d.length < 11) return "(" + d.slice(0, 2) + ") " + d.slice(2, 6) + "-" + d.slice(6);
    return "(" + d.slice(0, 2) + ") " + d.slice(2, 7) + "-" + d.slice(7);
  }

  function aplicarMascaraTelefone(campo) {
    if (!campo) return;
    var inicio = campo.selectionStart;
    var digitosAntes = apenasDigitos(String(campo.value || "").slice(0, inicio == null ? 0 : inicio)).length;
    if (digitosAntes > 11) digitosAntes = 11;
    var formatado = mascaraTelefone(campo.value);
    if (campo.value !== formatado) campo.value = formatado;
    if (document.activeElement === campo && campo.setSelectionRange) {
      var nova = posicaoAposDigitos(campo.value, digitosAntes);
      campo.setSelectionRange(nova, nova);
    }
  }

  function telefoneValido(valor) {
    var d = apenasDigitos(valor);
    if (d.length !== 10 && d.length !== 11) return false;
    var ddd = Number(d.slice(0, 2));
    return ddd >= 11 && ddd <= 99;
  }

  function aplicarMascaraDocumento(campo) {
    if (!campo) return;
    var inicio = campo.selectionStart;
    var digitosAntes = apenasDigitos(String(campo.value || "").slice(0, inicio == null ? 0 : inicio)).length;
    var limite = limiteDocumento();
    if (digitosAntes > limite) digitosAntes = limite;
    var formatado = mascaraDocumento(apenasDigitos(campo.value));
    if (campo.value !== formatado) campo.value = formatado;
    if (document.activeElement === campo && campo.setSelectionRange) {
      var nova = posicaoAposDigitos(campo.value, digitosAntes);
      campo.setSelectionRange(nova, nova);
    }
  }

  function atualizarRotuloDocumento() {
    if (!formCliente) return;
    var rotulo = formCliente.querySelector("[data-doc-rotulo]");
    var campo = formCliente.elements.documento;
    var campoNome = formCliente.elements.nome;
    var pj = tipoPessoa() === "pj";
    var rotuloNome = formCliente.querySelector("[data-nome-rotulo]");
    if (rotuloNome) rotuloNome.textContent = pj ? "Razão Social" : "Nome";
    if (campoNome) campoNome.placeholder = pj ? "Razão Social" : "Nome completo";
    if (rotulo) rotulo.textContent = pj ? "CNPJ" : "CPF";
    if (!campo) return;
    campo.placeholder = pj ? "00.000.000/0000-00" : "000.000.000-00";
    campo.removeAttribute("maxlength");
  }

  function consultarCnpjSeCompleto() {
    var campo = formCliente && formCliente.elements.documento;
    if (!campo || tipoPessoa() !== "pj") return;
    var digitos = apenasDigitos(campo.value);
    if (digitos.length === 14 && cnpjValido(digitos)) consultarCnpj(digitos);
  }

  function formularioPreenchido() {
    if (!formCliente) return false;
    var doc = apenasDigitos((formCliente.elements.documento && formCliente.elements.documento.value) || "");
    var docOk = tipoPessoa() === "pj" ? cnpjValido(doc) : cpfValido(doc);
    var nomeOk = !!String((formCliente.elements.nome && formCliente.elements.nome.value) || "").trim();
    var telOk = telefoneValido((formCliente.elements.celular && formCliente.elements.celular.value) || "");
    var mailOk = emailValido((formCliente.elements.email && formCliente.elements.email.value) || "");
    return docOk && nomeOk && (telOk || mailOk);
  }

  function itensVoz() {
    var lista = window.listaIntencoesVoz;
    if (Array.isArray(lista) && lista.length) return lista;
    var extra = window.gvIntencoes;
    if (Array.isArray(extra) && extra.length) {
      window.listaIntencoesVoz = extra;
      return extra;
    }
    var campo = document.querySelector('input[name="gv-intencoes"]');
    if (campo && String(campo.value || "").trim()) {
      try {
        var dados = JSON.parse(campo.value);
        if (Array.isArray(dados) && dados.length) {
          window.listaIntencoesVoz = dados;
          return dados;
        }
      } catch (erro) { /* o campo oculto pode estar vazio */ }
    }
    try {
      var guardado = sessionStorage.getItem("gv-intencoes");
      if (guardado) {
        var salvo = JSON.parse(guardado);
        var itens = salvo && (salvo.itens || salvo);
        if (Array.isArray(itens) && itens.length) {
          window.listaIntencoesVoz = itens;
          return itens;
        }
      }
    } catch (erroGuardado) { /* o navegador pode bloquear o armazenamento */ }
    return [];
  }

  function marcadorVozNoDom() {
    var quadro = document.querySelector(".quote-side");
    if (quadro && String(quadro.textContent || "").indexOf("[Lista de Itens via Comando de Voz Inclusa]") !== -1) return true;
    var marcador = document.querySelector("[data-gv-voz-resumo]");
    return !!(marcador && String(marcador.textContent || "").indexOf("[Lista de Itens via Comando de Voz Inclusa]") !== -1);
  }

  function vozInclusa() {
    return itensVoz().length > 0 || marcadorVozNoDom();
  }

  function ocultarErroCarrinho() {
    if (!avisoEnvio) return;
    if (String(avisoEnvio.textContent || "").indexOf("Adicione ao menos um produto") === -1) return;
    avisoEnvio.style.display = "none";
    avisoEnvio.hidden = true;
    avisoEnvio.textContent = "";
  }

  function itemVoz(item) {
    return String(item && item.codigo || "").indexOf("voz-") === 0;
  }

  function modalidadeListaAtual() {
    /* "tradicional" | "voz" | null — estado explícito da lista "Itens do Orçamento". */
    if (selecionados.some(itemVoz) || itensVoz().length) return "voz";
    if (selecionados.length) return "tradicional";
    return null;
  }

  function sincronizarModalidadeOrcamento() {
    var modalidade = modalidadeListaAtual();
    if (modalidade === "voz") tipoOrcamentoAtual = "Comando de Voz";
    else if (modalidade === "tradicional") tipoOrcamentoAtual = "Tradicional";
    document.dispatchEvent(new CustomEvent("gv-modalidade-orcamento", {
      detail: {
        modalidade: modalidade,
        tipo: tipoOrcamentoTravado || tipoOrcamentoAtual || "",
        travado: !!tipoOrcamentoTravado
      }
    }));
    return modalidade;
  }

  function limparListaParaTrocaModalidade() {
    limparSnapshotEnvioOriginal();
    limparIdOrcamentoEmEdicao();
    tipoOrcamentoTravado = "";
    selecionados = [];
    limparVozDoOrcamento();
    try { localStorage.removeItem(CHAVE_RASCUNHO); } catch (erroLocal) { /* ignore */ }
    renderResumo();
    liberarEnvio();
    if (resumoVazio) {
      resumoVazio.hidden = false;
      resumoVazio.textContent = "Nenhum produto no orçamento.";
    }
    document.dispatchEvent(new CustomEvent("gv-travar-tipo-orcamento", { detail: { travar: false } }));
    document.dispatchEvent(new CustomEvent("gv-orcamento-limpo"));
    sincronizarModalidadeOrcamento();
  }

  function confirmarTrocaModalidade(novaModalidade) {
    /* UX: modalidade oposta fica desabilitada na interface; troca só após Limpar Lista / novo orçamento. */
    var atual = modalidadeListaAtual();
    var destino = novaModalidade === "voz" || novaModalidade === "Comando de Voz" ? "voz" : "tradicional";
    if (tipoOrcamentoTravado) {
      var travado = tipoOrcamentoTravado === "Comando de Voz" ? "voz" : "tradicional";
      return travado === destino;
    }
    if (!atual || atual === destino) return true;
    return false;
  }

  function incluirItensVoz(pacote) {
    if (!Array.isArray(pacote) || !pacote.length) return false;
    /* Modalidade tradicional ativa: bloqueio silencioso (UI já desabilita a voz). */
    if (tipoOrcamentoTravado === "Tradicional" || modalidadeListaAtual() === "tradicional") return false;
    var carimbo = Date.now().toString(36);
    pacote.forEach(function (item, indice) {
      var nome = String((item && (item.rotulo || item.texto)) || "").trim();
      if (!nome) return;
      selecionados.push({
        codigo: "voz-" + carimbo + "-" + indice,
        produto: nome,
        preco: 0,
        estoque: 0,
        qtd: item && item.qtd ? item.qtd : 1
      });
    });
    tipoOrcamentoAtual = "Comando de Voz";
    sincronizarModalidadeOrcamento();
    salvarPedido();
    renderResumo();
    liberarEnvio();
    return true;
  }

  function carrinhoValido() {
    var quadro = document.querySelector(".quote-side") || document.querySelector("#carrinho");
    var listaVozNaTela = !!(quadro && String(quadro.textContent || "").indexOf("[Lista de Itens via Comando de Voz Inclusa]") !== -1);
    return selecionados.length > 0 || itensVoz().length >= 1 || listaVozNaTela;
  }

  function clienteCompleto() {
    return formularioPreenchido();
  }

  function avisarClientePronto() {
    if (clienteAvisado || !clienteCompleto()) return;
    clienteAvisado = true;
    document.dispatchEvent(new CustomEvent("gv-cliente-pronto"));
  }

  function acompanharCliente(imediato) {
    window.clearTimeout(timerClientePronto);
    if (!clienteCompleto()) {
      clienteAvisado = false;
      return;
    }
    if (clienteAvisado) return;
    /* E-mail e número já passam na validação no meio da digitação: espera a pausa ou a saída do campo.
       Na saída, a folga curta deixa o navegador concluir a troca de foco antes de a escolha assumir. */
    timerClientePronto = window.setTimeout(avisarClientePronto, imediato ? 150 : 1500);
  }

  function liberarEnvio() {
    acompanharCliente(false);
    if (limparOrcamento) limparOrcamento.hidden = !carrinhoValido();
    if (enviarEmail && !envioEmailEmCurso) enviarEmail.disabled = !EMAIL_ATIVO || envioEmCurso || !carrinhoValido();
    if (!enviar || envioEmCurso || envioEmailEmCurso) return;
    var quadro = document.querySelector(".quote-side") || document.querySelector("#carrinho");
    var listaVozNaTela = !!(quadro && String(quadro.textContent || "").indexOf("[Lista de Itens via Comando de Voz Inclusa]") !== -1);
    if (itensVoz().length >= 1 || listaVozNaTela) {
      ocultarErroCarrinho();
      if (resumoVazio) resumoVazio.hidden = true;
    }
    /* O botão fica clicável com itens no quadro; a checagem do cliente acontece no clique. */
    var liberar = carrinhoValido();
    enviar.disabled = !liberar;
    if (liberar) enviar.removeAttribute("disabled");
  }

  function consultarCnpj(cnpj) {
    var ticket = consultaCnpj + 1;
    consultaCnpj = ticket;
    mostrarAviso("Consultando o CNPJ…");
    fetch("https://brasilapi.com.br/api/cnpj/v1/" + cnpj).then(function (resposta) {
      if (!resposta.ok) throw new Error("nao encontrado");
      return resposta.json();
    }).then(function (dados) {
      if (ticket !== consultaCnpj || !formCliente || !dados) return;
      preencherSeVier("nome", dados.razao_social || dados.nome);
      preencherSeVier("endereco", dados.logradouro);
      preencherSeVier("numero", dados.numero);
      preencherSeVier("bairro", dados.bairro);
      preencherSeVier("cidade", dados.municipio);
      preencherSeVier("uf", dados.uf ? String(dados.uf).toUpperCase() : "");
      var cep = apenasDigitos(dados.cep);
      if (cep.length === 8) preencherSeVier("cep", formatarCep(cep));
      if (avisoEnvio) avisoEnvio.hidden = true;
      atualizarBadgeEndereco();
      atualizarTotais();
      var endereco = formCliente.elements.endereco;
      if (cep.length === 8 && endereco && !String(endereco.value || "").trim()) {
        consultarCep(cep, true);
      } else if (enderecoTemDados()) {
        ativarAbaCliente("endereco");
        focarAposConsulta();
      }
    }).catch(function () {
      if (ticket !== consultaCnpj) return;
      mostrarAviso("Não consegui consultar o CNPJ. Você pode preencher manualmente.");
    });
  }

  function preencherSeVier(nome, valor) {
    var campo = formCliente && formCliente.elements[nome];
    if (!campo || valor === undefined || valor === null || String(valor).trim() === "") return;
    campo.value = String(valor).trim();
  }

  function formatarCep(valor) {
    var digitos = apenasDigitos(valor).slice(0, 8);
    if (digitos.length < 6) return digitos;
    return digitos.slice(0, 5) + "-" + digitos.slice(5);
  }

  function aplicarMascaraCep(campo) {
    if (!campo) return;
    var inicio = campo.selectionStart;
    var digitosAntes = apenasDigitos(String(campo.value || "").slice(0, inicio == null ? 0 : inicio)).length;
    if (digitosAntes > 8) digitosAntes = 8;
    var formatado = formatarCep(campo.value);
    if (campo.value !== formatado) campo.value = formatado;
    if (document.activeElement === campo && campo.setSelectionRange) {
      var nova = posicaoAposDigitos(campo.value, digitosAntes);
      campo.setSelectionRange(nova, nova);
    }
  }

  function focarAposConsulta() {
    if (!formCliente) return;
    var campo = formCliente.elements.numero;
    if (campo && abaClienteAtiva === "endereco") campo.focus();
  }

  function aplicarEnderecoCep(dados) {
    preencherSeVier("endereco", dados.logradouro || dados.street);
    preencherSeVier("bairro", dados.bairro || dados.neighborhood);
    preencherSeVier("cidade", dados.localidade || dados.city);
    preencherSeVier("uf", dados.uf || dados.state);
  }

  function consultarCep(cep, origemCnpj) {
    if (!cep || cep === cepPedido) return;
    cepPedido = cep;
    var ticket = consultaCep + 1;
    consultaCep = ticket;
    mostrarAviso("Consultando o CEP…");
    fetch("https://viacep.com.br/ws/" + cep + "/json/").then(function (resposta) {
      if (!resposta.ok) throw new Error("viacep");
      return resposta.json();
    }).then(function (dados) {
      if (dados && dados.erro) throw new Error("cep-invalido");
      return dados;
    }).catch(function (falha) {
      if (falha && falha.message === "cep-invalido") throw falha;
      return fetch("https://brasilapi.com.br/api/cep/v2/" + cep).then(function (resposta) {
        if (resposta.status === 404) throw new Error("cep-invalido");
        if (!resposta.ok) throw new Error("brasilapi");
        return resposta.json();
      });
    }).then(function (dados) {
      if (ticket !== consultaCep || !formCliente || !dados) return;
      aplicarEnderecoCep(dados);
      preencherSeVier("cep", formatarCep(cep));
      limparAvisoCampo(formCliente.elements.cep);
      if (avisoEnvio) avisoEnvio.hidden = true;
      atualizarBadgeEndereco();
      if (origemCnpj && enderecoTemDados()) ativarAbaCliente("endereco");
      atualizarTotais();
      focarAposConsulta();
    }).catch(function (falha) {
      if (ticket !== consultaCep) return;
      cepPedido = "";
      if (falha && falha.message === "cep-invalido") {
        var campoCep = formCliente && formCliente.elements.cep;
        if (campoCep) {
          var avisoCep = avisoDoCampo(campoCep);
          if (avisoCep) {
            avisoCep.hidden = false;
            avisoCep.textContent = "CEP não encontrado";
          }
        }
        return;
      }
      mostrarAviso("Não consegui consultar o CEP. Preencha o endereço se desejar.");
    });
  }

  function gerarPdf(cliente, subtotal) {
    if (!window.GigaeletroPedidoPdf || !window.GigaeletroPedidoPdf.gerar) throw new Error("pedido-pdf");
    var itensDocumento = selecionados.slice();
    itensVoz().forEach(function (item) {
      var nome = String((item && (item.rotulo || item.texto)) || "").trim();
      if (!nome) return;
      itensDocumento.push({ codigo: "", produto: nome, qtd: item.qtd || 1, preco: 0 });
    });
    return window.GigaeletroPedidoPdf.gerar({
      cliente: cliente,
      itens: itensDocumento,
      subtotal: subtotal,
      dataCriacao: new Date()
    });
  }

  function setRestrita(aberto) {
    if (aberto) {
      setCatalogo(false);
      setHistorico(false);
    }
    if (!restrita || !restritaOverlay) return;
    restrita.hidden = !aberto;
    restritaOverlay.hidden = !aberto;
    document.body.classList.toggle("drawer-open", aberto);
    if (restritaErro) restritaErro.hidden = true;
    if (!aberto && formRestrita) formRestrita.reset();
    if (aberto) {
      var campo = formRestrita && formRestrita.querySelector("input");
      if (campo) campo.focus();
    }
  }

  var catalogoCarregando = null;

  function carregarPublicado() {
    if (catalogoCarregando) return catalogoCarregando;
    catalogoCarregando = fetch("/api/catalogo", { cache: "no-store" }).then(function (resposta) {
      if (!resposta.ok) return fetch("data/catalogo.json", { cache: "no-store" });
      return resposta;
    }).catch(function () {
      return fetch("data/catalogo.json", { cache: "no-store" });
    }).then(function (resposta) {
      if (!resposta || !resposta.ok) return [];
      return resposta.json();
    }).then(function (dados) {
      catalogo = Array.isArray(dados) ? dados.filter(function (item) {
        return item && item.produto && isFinite(item.preco);
      }) : [];
      indexarCatalogo();
      renderCatalogo();
      return catalogo;
    }).catch(function () {
      catalogo = [];
      indexarCatalogo();
      renderCatalogo();
      return catalogo;
    });
    return catalogoCarregando;
  }

  function agendarCarregarPublicado() {
    var iniciar = function () { carregarPublicado(); };
    if (typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback(iniciar, { timeout: 2200 });
    } else {
      window.setTimeout(iniciar, 60);
    }
  }

  function linkPdf(publicado) {
    var id = publicado && publicado.id ? String(publicado.id) : "";
    if (!id && publicado && publicado.url) {
      var achado = String(publicado.url).match(/[?&]id=([^&]+)/);
      if (achado) id = decodeURIComponent(achado[1]);
    }
    if (!id) return publicado && publicado.url ? String(publicado.url) : "";
    return SITE_PDF + "/api/ver-pdf?id=" + encodeURIComponent(id);
  }

  function copiarItens(lista) {
    return (lista || []).map(function (item) {
      return {
        codigo: String(item.codigo || ""),
        produto: String(item.produto || ""),
        preco: Number(item.preco),
        estoque: item.estoque,
        qtd: Number(item.qtd)
      };
    }).filter(function (item) {
      return item.codigo && item.produto && isFinite(item.preco) && item.qtd > 0;
    });
  }

  function copiarCliente(cliente) {
    var origem = cliente || {};
    return {
      tipo: String(origem.tipo || "").toLowerCase() === "pj" ? "pj" : "pf",
      nome: String(origem.nome || ""),
      documento: String(origem.documento || ""),
      celular: String(origem.celular || ""),
      email: String(origem.email || ""),
      endereco: String(origem.endereco || ""),
      numero: String(origem.numero || ""),
      bairro: String(origem.bairro || ""),
      cidade: String(origem.cidade || ""),
      uf: String(origem.uf || "").toUpperCase(),
      cep: String(origem.cep || "")
    };
  }

  function mascaraBuscaDocumento(digitos) {
    var d = String(digitos || "").replace(/\D/g, "").slice(0, 14);
    if (d.length <= 11) {
      var cpf = d.slice(0, 3);
      if (d.length > 3) cpf += "." + d.slice(3, 6);
      if (d.length > 6) cpf += "." + d.slice(6, 9);
      if (d.length > 9) cpf += "-" + d.slice(9, 11);
      return cpf;
    }
    var cnpj = d.slice(0, 2);
    if (d.length > 2) cnpj += "." + d.slice(2, 5);
    if (d.length > 5) cnpj += "." + d.slice(5, 8);
    if (d.length > 8) cnpj += "/" + d.slice(8, 12);
    if (d.length > 12) cnpj += "-" + d.slice(12, 14);
    return cnpj;
  }

  function aplicarMascaraBusca(campo) {
    if (!campo) return;
    var inicio = campo.selectionStart;
    var digitosAntes = apenasDigitos(String(campo.value || "").slice(0, inicio == null ? 0 : inicio)).length;
    if (digitosAntes > 14) digitosAntes = 14;
    var formatado = mascaraBuscaDocumento(campo.value);
    if (campo.value !== formatado) campo.value = formatado;
    if (document.activeElement === campo && campo.setSelectionRange) {
      var nova = posicaoAposDigitos(campo.value, digitosAntes);
      campo.setSelectionRange(nova, nova);
    }
  }

  function documentoBuscaValido(digitos) {
    if (digitos.length === 11) return cpfValido(digitos);
    if (digitos.length === 14) return cnpjValido(digitos);
    return false;
  }

  function buscarHistorico(event) {
    if (event) event.preventDefault();
    var campo = document.querySelector("[data-historico-documento]");
    var erro = document.querySelector("[data-historico-erro]");
    var docLimpo = String(campo ? campo.value : "").replace(/\D/g, "");
    var pedido = ++historicoPedido;
    if (!documentoBuscaValido(docLimpo)) {
      documentoConsulta = "";
      historicoConsulta = [];
      historicoBuscando = false;
      if (erro) {
        erro.hidden = false;
        erro.textContent = "CPF ou CNPJ inválido";
      }
      renderRecentes();
      if (campo) campo.focus();
      return;
    }
    documentoConsulta = docLimpo;
    historicoConsulta = [];
    historicoBuscando = true;
    esconderIdentidade();
    if (erro) erro.hidden = true;
    renderRecentes();
    fetch("/api/orcamentos?documento=" + encodeURIComponent(docLimpo), { cache: "no-store" }).then(function (resposta) {
      return resposta.json().catch(function () { return null; }).then(function (corpo) {
        if (!corpo || (!resposta.ok && !corpo.erro)) throw new Error("busca");
        return corpo;
      });
    }).then(function (corpo) {
      if (pedido !== historicoPedido) return;
      historicoBuscando = false;
      if (!corpo.ok) {
        documentoConsulta = "";
        if (erro) {
          erro.hidden = false;
          erro.textContent = corpo.erro;
        }
        renderRecentes();
        return;
      }
      if (corpo.verificacao) {
        /* Sem fallback de localStorage: desafio e lista vêm só da API do CPF/CNPJ consultado. */
        historicoConsulta = [];
        mostrarIdentidade(corpo.perguntas || {});
        renderRecentes();
        return;
      }
      historicoConsulta = filtrarHistoricoPorDocumento(corpo.orcamentos, documentoConsulta);
      renderRecentes();
    }).catch(function () {
      if (pedido !== historicoPedido) return;
      historicoBuscando = false;
      historicoConsulta = [];
      if (erro) {
        erro.hidden = false;
        erro.textContent = "Não foi possível consultar os orçamentos.";
      }
      renderRecentes();
    });
  }

  var PERGUNTAS_IDENTIDADE = [
    { campo: "nome", titulo: "Confirme seu nome:" },
    { campo: "telefone", titulo: "Confirme seu telefone:" },
    { campo: "email", titulo: "Confirme seu e-mail:" }
  ];
  var identidadeCampos = [];
  var identidadePendente = false;
  var identidadeBloqueada = false;

  function esconderIdentidade() {
    identidadePendente = false;
    identidadeBloqueada = false;
    identidadeCampos = [];
    var form = document.querySelector("[data-historico-identidade]");
    var perguntas = document.querySelector("[data-identidade-perguntas]");
    var erro = document.querySelector("[data-identidade-erro]");
    if (form) form.hidden = true;
    if (perguntas) perguntas.textContent = "";
    if (erro) erro.hidden = true;
  }

  function mostrarIdentidade(perguntas) {
    var form = document.querySelector("[data-historico-identidade]");
    var caixa = document.querySelector("[data-identidade-perguntas]");
    if (!form || !caixa) return;
    caixa.textContent = "";
    identidadeCampos = [];
    PERGUNTAS_IDENTIDADE.forEach(function (pergunta) {
      var opcoes = perguntas[pergunta.campo];
      if (!Array.isArray(opcoes) || !opcoes.length) return;
      identidadeCampos.push(pergunta.campo);
      var grupo = document.createElement("fieldset");
      grupo.className = "historico-pergunta";
      var legenda = document.createElement("legend");
      legenda.textContent = pergunta.titulo;
      grupo.appendChild(legenda);
      var grade = document.createElement("div");
      grade.className = "historico-opcoes";
      grupo.appendChild(grade);
      opcoes.forEach(function (opcao) {
        var rotulo = document.createElement("label");
        var radio = document.createElement("input");
        radio.type = "radio";
        radio.name = "identidade-" + pergunta.campo;
        radio.value = String(opcao);
        var texto = document.createElement("span");
        texto.textContent = String(opcao);
        rotulo.appendChild(radio);
        rotulo.appendChild(texto);
        grade.appendChild(rotulo);
      });
      caixa.appendChild(grupo);
    });
    identidadePendente = true;
    form.hidden = false;
    var erro = document.querySelector("[data-identidade-erro]");
    if (erro) erro.hidden = true;
    atualizarConfirmarIdentidade();
  }

  function respostaIdentidade(campo) {
    var marcado = document.querySelector('[data-historico-identidade] input[name="identidade-' + campo + '"]:checked');
    return marcado ? marcado.value : "";
  }

  function atualizarConfirmarIdentidade() {
    var botao = document.querySelector("[data-identidade-confirmar]");
    if (!botao) return;
    botao.disabled = identidadeBloqueada || !identidadeCampos.length || identidadeCampos.some(function (campo) { return !respostaIdentidade(campo); });
  }

  function confirmarIdentidade(event) {
    if (event) event.preventDefault();
    var botao = document.querySelector("[data-identidade-confirmar]");
    var erro = document.querySelector("[data-identidade-erro]");
    if (!identidadePendente || !documentoConsulta || (botao && botao.disabled)) return;
    var pedido = historicoPedido;
    var corpo = { acao: "validar_identidade", documento: documentoConsulta };
    identidadeCampos.forEach(function (campo) { corpo[campo] = respostaIdentidade(campo); });
    if (botao) {
      botao.disabled = true;
      botao.textContent = "Confirmando...";
    }
    if (erro) erro.hidden = true;
    fetch("/api/orcamentos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      body: JSON.stringify(corpo)
    }).then(function (resposta) {
      return resposta.json().catch(function () { return null; }).then(function (dados) {
        if (!dados) throw new Error("identidade");
        return dados;
      });
    }).then(function (dados) {
      if (pedido !== historicoPedido) return;
      if (botao) botao.textContent = "Confirmar Dados";
      if (dados.ok && Array.isArray(dados.orcamentos)) {
        esconderIdentidade();
        /* Isolamento: ignora qualquer registro de outro CPF/CNPJ, mesmo se a API errar. */
        historicoConsulta = filtrarHistoricoPorDocumento(dados.orcamentos, documentoConsulta);
        renderRecentes();
        return;
      }
      if (erro) {
        erro.hidden = false;
        erro.textContent = dados.erro || "Não foi possível confirmar seus dados.";
      }
      if (dados.bloqueado) identidadeBloqueada = true;
      atualizarConfirmarIdentidade();
    }).catch(function () {
      if (pedido !== historicoPedido) return;
      if (botao) botao.textContent = "Confirmar Dados";
      if (erro) {
        erro.hidden = false;
        erro.textContent = "Não foi possível confirmar seus dados. Tente novamente.";
      }
      atualizarConfirmarIdentidade();
    });
  }

  function documentoDoRegistro(item) {
    if (!item) return "";
    var topo = apenasDigitos(item.documento || item.cpfCnpj || item.cpf_cnpj || item.cpf || "");
    var cliente = item.cliente && typeof item.cliente === "object" ? item.cliente : {};
    var aninhado = apenasDigitos(cliente.documento || cliente.cpfCnpj || cliente.cpf_cnpj || cliente.cpf || "");
    /* Se topo e cliente divergem, não atribui a nenhum CPF (evita misturar históricos). */
    if (topo && aninhado && topo !== aninhado) return "";
    var doc = topo || aninhado;
    if (doc.length !== 11 && doc.length !== 14) return "";
    if (doc.length === 11 && !cpfValido(doc)) return "";
    if (doc.length === 14 && !cnpjValido(doc)) return "";
    return doc;
  }

  function filtrarHistoricoPorDocumento(lista, documento) {
    var doc = apenasDigitos(documento);
    if ((doc.length !== 11 && doc.length !== 14) || !documentoBuscaValido(doc)) return [];
    return (Array.isArray(lista) ? lista : []).map(registroHistorico).filter(function (item) {
      var docRegistro = documentoDoRegistro(item);
      return item.id && docRegistro && docRegistro === doc;
    });
  }

  function icone(tipo) {
    var comum = 'viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
    if (tipo === "lixeira") {
      return '<svg ' + comum + '><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg>';
    }
    if (tipo === "olho") {
      return '<svg ' + comum + '><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
    }
    return '<svg ' + comum + '><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>';
  }

  function statusEnvioHistorico(item) {
    var texto = String((item && item.status) || "").trim();
    if (texto === "A Enviar") {
      var meio = String((item && item.meio_envio) || "").trim();
      var pdfId = String((item && item.pdfId) || "").trim();
      if (meio === "WhatsApp" || meio === "E-mail" || meio === "Comando de Voz" || pdfId) {
        return "Recebido";
      }
      return "A Enviar";
    }
    /* Legado "Enviado"/Pendente e status canônico → Recebido no badge do cliente. */
    return "Recebido";
  }

  function tipoOrcamentoHistorico(item) {
    var texto = String((item && (item.tipoOrcamento || item.tipo_orcamento)) || "").trim();
    if (texto === "Comando de Voz" || texto === "Tradicional") return texto;
    var itens = (item && item.itens) || [];
    var voz = 0;
    itens.forEach(function (linha) {
      if (String((linha && linha.codigo) || "").indexOf("voz-") === 0) voz += 1;
      else if (!(Number(linha && linha.preco) > 0) && !String((linha && linha.codigo) || "").trim()) voz += 1;
    });
    if (itens.length && voz * 2 > itens.length) return "Comando de Voz";
    if (String((item && item.meio_envio) || "") === "Comando de Voz") return "Comando de Voz";
    return "Tradicional";
  }

  function registroHistorico(item) {
    var origem = item || {};
    var clienteSalvo = origem.cliente && typeof origem.cliente === "object" ? origem.cliente : {};
    var documento = apenasDigitos(origem.documento || clienteSalvo.documento || "");
    var cliente = copiarCliente(Object.assign({
      tipo: documento.length > 11 ? "pj" : "pf",
      nome: String(origem.nome || ""),
      documento: documento,
      celular: String(origem.telefone || "")
    }, clienteSalvo));
    cliente.documento = documento;
    return {
      id: String(origem.id || ""),
      pdfId: String(origem.pdfId || ""),
      data: String(origem.data || ""),
      nome: String(origem.nome || cliente.nome || ""),
      documento: documento,
      total: Number(origem.total) || 0,
      status: statusEnvioHistorico(origem),
      tipoOrcamento: tipoOrcamentoHistorico(origem),
      itens: copiarItens(origem.itens),
      cliente: cliente
    };
  }

  function excluirRecente(id) {
    var registro = historicoConsulta.find(function (item) { return item.id === id; });
    if (!registro || !documentoConsulta) return;
    var nome = registro.nome || "este cliente";
    if (!window.confirm("Excluir o orçamento de " + nome + "?")) return;
    fetch("/api/orcamentos?id=" + encodeURIComponent(id) + "&documento=" + encodeURIComponent(documentoConsulta), {
      method: "DELETE",
      cache: "no-store"
    }).then(function (resposta) {
      return resposta.json().catch(function () { return null; }).then(function (corpo) {
        if (!resposta.ok || !corpo || !corpo.ok) throw new Error("excluir");
      });
    }).then(function () {
      if (idOrcamentoEmEdicao() === id) {
        limparIdOrcamentoEmEdicao();
        limparSnapshotEnvioOriginal();
      }
      historicoConsulta = historicoConsulta.filter(function (item) { return item.id !== id; });
      renderRecentes();
    }).catch(function () {
      window.alert("Não foi possível excluir o orçamento.");
    });
  }

  function editarRecente(id) {
    if (document.body.dataset.gvCatalogoTravado === "1" && !tipoOrcamentoTravado) {
      window.alert("Envie o orçamento ou clique em Início antes de abrir outro orçamento.");
      return;
    }
    var registro = historicoConsulta.find(function (item) { return item.id === id; });
    var itens = registro ? copiarItens(registro.itens) : [];
    if (!itens.length) {
      mostrarAviso("Este orçamento não tem itens salvos para editar. Use Abrir PDF.");
      return;
    }
    selecionados = itens;
    orcamentoEmEdicaoId = String(id || "");
    orcamentoEmEdicaoPdfId = String((registro && registro.pdfId) || "").trim();
    orcamentoSendoEditadoId = orcamentoEmEdicaoId;
    orcamentoSendoEditadoDocumento = registro.documento || documentoConsulta;
    reeditarOrcamentoFinal = statusEnvioHistorico(registro) !== "A Enviar";
    tipoOrcamentoAtual = registro.tipoOrcamento || tipoOrcamentoHistorico(registro);
    tipoOrcamentoTravado = tipoOrcamentoAtual;
    capturarSnapshotEnvioOriginal(registro);
    cancelarSyncRascunhoPendente();
    if (registro.cliente) preencherCliente(registro.cliente);
    /* Reedição de já enviado: salva só no localStorage — sem upsert rascunho na nuvem. */
    try {
      if (selecionados.length) {
        localStorage.setItem(CHAVE_RASCUNHO, JSON.stringify({ itens: selecionados, salvoEm: Date.now() }));
      }
    } catch (erroLocal) { /* ignore */ }
    renderResumo();
    sincronizarModalidadeOrcamento();
    if (enviar) enviar.textContent = "Enviar por WhatsApp";
    liberarEnvio();
    if (avisoEnvio) avisoEnvio.hidden = true;
    if (resumoEl) resumoEl.scrollTop = 0;
    setHistorico(false);
    document.dispatchEvent(new CustomEvent("gv-travar-tipo-orcamento", {
      detail: { travar: true, tipo: tipoOrcamentoTravado }
    }));
    document.dispatchEvent(new CustomEvent("gv-abrir-tipo-orcamento", {
      detail: { tipo: tipoOrcamentoTravado }
    }));
    atualizarValidadeTela({ exibir: true, voz: tipoOrcamentoTravado === "Comando de Voz" });
  }

  function formatarEnvio(iso) {
    var texto = String(iso || "");
    var soData = texto.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (soData) return soData[3] + "/" + soData[2] + "/" + soData[1];
    var data = new Date(texto);
    if (isNaN(data.getTime())) return "";
    function dois(numero) { return String(numero).padStart(2, "0"); }
    return dois(data.getDate()) + "/" + dois(data.getMonth() + 1) + "/" + data.getFullYear() + " " + dois(data.getHours()) + ":" + dois(data.getMinutes());
  }

  function renderRecentes() {
    var lista = document.querySelector("[data-recentes-lista]");
    var vazio = document.querySelector("[data-historico-vazio]");
    if (!lista) return;
    lista.textContent = "";
    if (!documentoConsulta || identidadePendente) {
      if (vazio) vazio.hidden = true;
      return;
    }
    if (historicoBuscando) {
      if (vazio) {
        vazio.hidden = false;
        vazio.textContent = "Buscando orçamentos...";
      }
      return;
    }
    /* Exibe estritamente o CPF/CNPJ da busca atual — sem misturar cache de outro documento. */
    var itens = filtrarHistoricoPorDocumento(historicoConsulta, documentoConsulta);
    if (vazio) {
      vazio.hidden = itens.length > 0;
      vazio.textContent = "Nenhum orçamento salvo para este CPF/CNPJ";
    }
    itens.forEach(function (item) {
      var linha = document.createElement("li");
      var quando = document.createElement("span");
      quando.className = "historico-meta";
      var status = statusEnvioHistorico(item);
      var badge = document.createElement("span");
      badge.className = "historico-status " + (status === "A Enviar" ? "historico-status-a-enviar" : "historico-status-enviado");
      badge.textContent = status;
      var textoQuando = document.createElement("span");
      textoQuando.textContent = formatarEnvio(item.data) + " · " + moeda(item.total);
      quando.appendChild(badge);
      quando.appendChild(textoQuando);
      var acoes = document.createElement("span");
      acoes.className = "historico-acoes";
      if (item.pdfId) {
        var abrir = document.createElement("a");
        abrir.href = SITE_PDF + "/api/ver-pdf?id=" + encodeURIComponent(item.pdfId);
        abrir.target = "_blank";
        abrir.rel = "noopener noreferrer";
        abrir.innerHTML = icone("olho");
        abrir.setAttribute("aria-label", "Visualizar");
        abrir.title = "Visualizar";
        acoes.appendChild(abrir);
      } else {
        var semPdf = document.createElement("button");
        semPdf.type = "button";
        semPdf.innerHTML = icone("olho");
        semPdf.setAttribute("aria-label", "Visualizar");
        semPdf.title = "Visualizar";
        semPdf.addEventListener("click", function () {
          mostrarAviso("Este orçamento não tem PDF salvo para visualizar.");
        });
        acoes.appendChild(semPdf);
      }
      var editar = document.createElement("button");
      editar.type = "button";
      editar.setAttribute("data-editar-orcamento", item.id);
      editar.innerHTML = icone("lapis");
      editar.setAttribute("aria-label", "Alterar");
      editar.title = "Alterar";
      var excluir = document.createElement("button");
      excluir.type = "button";
      excluir.className = "historico-excluir";
      excluir.setAttribute("data-excluir-orcamento", item.id);
      excluir.innerHTML = icone("lixeira");
      excluir.setAttribute("aria-label", "Excluir");
      excluir.title = "Excluir";
      acoes.appendChild(editar);
      acoes.appendChild(excluir);
      linha.appendChild(quando);
      linha.appendChild(acoes);
      lista.appendChild(linha);
    });
  }

  function lerRascunho() {
    var salvo = JSON.parse(localStorage.getItem(CHAVE_RASCUNHO) || "null");
    if (salvo && !Array.isArray(salvo)) {
      if (Date.now() - (Number(salvo.salvoEm) || 0) > VALIDADE_RASCUNHO) {
        localStorage.removeItem(CHAVE_RASCUNHO);
        return [];
      }
      return salvo.itens;
    }
    if (salvo) return salvo;
    /* Rascunho da versão anterior, guardado só na aba. */
    var antigo = JSON.parse(sessionStorage.getItem(CHAVE_PEDIDO) || "[]");
    sessionStorage.removeItem(CHAVE_PEDIDO);
    if (Array.isArray(antigo) && antigo.length) {
      localStorage.setItem(CHAVE_RASCUNHO, JSON.stringify({ itens: antigo, salvoEm: Date.now() }));
    }
    return antigo;
  }

  function carregarPedido() {
    try {
      var dados = lerRascunho();
      if (!Array.isArray(dados)) return [];
      return dados.filter(function (item) {
        return item && item.codigo && item.produto && isFinite(item.preco) && item.qtd > 0;
      });
    } catch (erro) {
      return [];
    }
  }

  function salvarPedido() {
    try {
      if (selecionados.length) {
        localStorage.setItem(CHAVE_RASCUNHO, JSON.stringify({ itens: selecionados, salvoEm: Date.now() }));
      } else {
        localStorage.removeItem(CHAVE_RASCUNHO);
      }
    } catch (erro) { /* modo privado ou cota cheia: o orçamento segue só na memória */ }
    if (!pausarSyncRascunho) sincronizarRascunhoNuvem(false);
  }

  function restaurarRascunho() {
    selecionados = carregarPedido();
    salvarPedido();
    renderResumo();
    liberarEnvio();
  }

  function numero(valor) {
    var partes = Math.abs(Number(valor) || 0).toFixed(2).split(".");
    var inteiro = partes[0].replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return inteiro + "," + partes[1];
  }

  function moeda(valor) {
    return "R$ " + numero(valor);
  }

  function dataValidade(base) {
    var criacao = base instanceof Date ? base : new Date();
    /* Meio-dia evita que mudança de fuso mova a data. Date resolve meses, bissextos e virada de ano. */
    var validade = new Date(criacao.getFullYear(), criacao.getMonth(), criacao.getDate(), 12);
    validade.setDate(validade.getDate() + 15);
    var dia = String(validade.getDate()).padStart(2, "0");
    var mes = String(validade.getMonth() + 1).padStart(2, "0");
    return dia + "/" + mes + "/" + validade.getFullYear();
  }

  function orcamentoPorVoz(itens) {
    if (tipoOrcamentoTravado === "Comando de Voz") return true;
    if (tipoOrcamentoTravado === "Tradicional") return false;
    var lista = Array.isArray(itens) ? itens : selecionados;
    if ((lista || []).some(itemVoz)) return true;
    if (!Array.isArray(itens) && vozInclusa()) return true;
    if (tipoOrcamentoAtual === "Comando de Voz") return true;
    var botao = document.getElementById("btnTipoOrcamento");
    return !!(botao && botao.getAttribute("aria-pressed") === "true");
  }

  function textoAvisoOrcamento(opcoes) {
    /* Tela e PDF usam a mesma Nota; WhatsApp/E-mail usam mensagemEnvioOrcamento. */
    var cfg = opcoes || {};
    var porVoz = cfg.voz != null ? !!cfg.voz : orcamentoPorVoz(cfg.itens);
    if (porVoz) {
      return "Nota: Este orçamento foi gerado por comando de voz. Os preços dos itens listados, o estoque e o frete serão informados por WhatsApp ou e-mail.";
    }
    return "Nota: Os preços dos itens listados valem até " + dataValidade(cfg.base) + ". O estoque e o frete serão informados por WhatsApp ou e-mail.";
  }

  function textoValidade(base) {
    return textoAvisoOrcamento({ base: base });
  }

  function ocultarValidadeTela() {
    var aviso = document.querySelector("[data-validade]");
    if (!aviso) return;
    aviso.hidden = true;
    aviso.style.display = "none";
  }

  function atualizarValidadeTela(opcoes) {
    var aviso = document.querySelector("[data-validade]");
    if (!aviso) return;
    var cfg = opcoes || {};
    if (cfg.ocultar) {
      ocultarValidadeTela();
      return;
    }
    var textoOpcoes = cfg.voz != null ? { voz: !!cfg.voz } : undefined;
    if (cfg.exibir) {
      aviso.textContent = textoAvisoOrcamento(textoOpcoes);
      aviso.hidden = false;
      aviso.style.removeProperty("display");
      return;
    }
    /* Sem exibir explícito: só refresca o texto se a mensagem já estiver na tela. */
    if (!aviso.hidden) aviso.textContent = textoAvisoOrcamento(textoOpcoes);
  }

  document.addEventListener("gv-tipo-orcamento", function (evento) {
    var detalhe = (evento && evento.detail) || {};
    if (detalhe.voz) tipoOrcamentoAtual = "Comando de Voz";
    else if (detalhe.voz === false) tipoOrcamentoAtual = "Tradicional";
    if (detalhe.exibir === true) {
      atualizarValidadeTela({ exibir: true, voz: detalhe.voz });
      return;
    }
    if (detalhe.exibir === false) {
      ocultarValidadeTela();
      return;
    }
    atualizarValidadeTela(detalhe.voz != null ? { voz: detalhe.voz } : undefined);
  });

  /* gv-tipo-orcamento-bloqueado: sem alerta — a modalidade oposta já fica desabilitada na UI. */

  function normalizar(valor) {
    return String(valor || "")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      /* Medidas: "2,5" e "2.5" dão a mesma string; vírgula fora de número é só separador. */
      .replace(/(\d),(?=\d)/g, "$1.")
      .replace(/,/g, " ")
      /* "100 x 2.5" = "100x2.5" e "10 mm" = "10mm". */
      .replace(/(\d)\s*x\s*(?=\d)/g, "$1x")
      .replace(/(\d)\s+(?=[a-z])/g, "$1")
      .replace(/\s+/g, " ")
      .trim();
  }

  function escapar(valor) {
    return String(valor)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
})();
