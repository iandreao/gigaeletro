"""GET /api/auditoria, rotas /api/equipe/* e /api/manutencao/* (via rewrite) na Vercel."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from http.server import BaseHTTPRequestHandler

import servidor


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        caminho = (self.path or "").split("?", 1)[0]
        modo_manut = servidor.parametro_consulta(self.path, "manutencao")
        if modo_manut == "pagina":
            servidor.responder_pagina_inicial(self)
            return
        if modo_manut == "status" or caminho.rstrip("/") == "/api/manutencao/status":
            servidor.responder_manutencao_status(self)
            return
        if "/equipe" in caminho or "equipe=" in (self.path or ""):
            servidor.responder_equipe_get(self)
            return
        servidor.responder_auditoria(self)

    def do_POST(self):
        caminho = (self.path or "").split("?", 1)[0]
        modo_manut = servidor.parametro_consulta(self.path, "manutencao")
        if modo_manut == "toggle" or caminho.rstrip("/") == "/api/manutencao/toggle":
            servidor.responder_manutencao_toggle(self)
            return
        # Inclui /api/equipe/resumo com acao=excluir_logs | limpar_periodo.
        servidor.responder_equipe_post(self)

    def do_PUT(self):
        # Editar funcionário via rewrite /api/equipe/funcionarios.
        servidor.responder_equipe_post(self)

    def do_DELETE(self):
        # Excluir funcionário via rewrite /api/equipe/funcionarios?id=...
        servidor.responder_equipe_delete(self)
