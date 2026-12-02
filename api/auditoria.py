"""GET /api/auditoria, rotas /api/equipe/* e /api/manutencao/* (via rewrite) na Vercel."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from http.server import BaseHTTPRequestHandler

import servidor


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        try:
            caminho = (self.path or "").split("?", 1)[0].rstrip("/")
            modo_manut = servidor.parametro_consulta(self.path, "manutencao")
            if modo_manut == "status" or caminho == "/api/manutencao/status":
                servidor.responder_manutencao_status(self)
                return
            if "/equipe" in caminho or "equipe=" in (self.path or ""):
                servidor.responder_equipe_get(self)
                return
            servidor.responder_auditoria(self)
        except Exception as erro:
            print("auditoria.do_GET erro: %s" % erro, file=sys.stderr, flush=True)
            servidor.escrever_json(self, {"ok": False, "erro": "Erro interno ao consultar serviço."}, 500)

    def do_POST(self):
        try:
            caminho = (self.path or "").split("?", 1)[0].rstrip("/")
            modo_manut = servidor.parametro_consulta(self.path, "manutencao")
            if modo_manut == "toggle" or caminho == "/api/manutencao/toggle":
                servidor.responder_manutencao_toggle(self)
                return
            # Inclui /api/equipe/resumo com acao=excluir_logs | limpar_periodo.
            servidor.responder_equipe_post(self)
        except Exception as erro:
            print("auditoria.do_POST erro: %s" % erro, file=sys.stderr, flush=True)
            servidor.escrever_json(self, {"ok": False, "erro": "Erro interno ao processar requisição."}, 500)

    def do_PUT(self):
        try:
            # Editar funcionário via rewrite /api/equipe/funcionarios.
            servidor.responder_equipe_post(self)
        except Exception as erro:
            print("auditoria.do_PUT erro: %s" % erro, file=sys.stderr, flush=True)
            servidor.escrever_json(self, {"ok": False, "erro": "Erro interno ao processar requisição."}, 500)

    def do_DELETE(self):
        try:
            # Excluir funcionário via rewrite /api/equipe/funcionarios?id=...
            servidor.responder_equipe_delete(self)
        except Exception as erro:
            print("auditoria.do_DELETE erro: %s" % erro, file=sys.stderr, flush=True)
            servidor.escrever_json(self, {"ok": False, "erro": "Erro interno ao processar requisição."}, 500)
