# servidor simples para a pre-visualizacao: serve o index.html SEM cache
import http.server, socketserver, os, sys
PORTA = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
RAIZ = os.path.dirname(os.path.abspath(__file__))

class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=RAIZ, **k)
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
        self.send_header('Pragma', 'no-cache')
        self.send_header('Expires', '0')
        super().end_headers()

socketserver.TCPServer.allow_reuse_address = True
with socketserver.ThreadingTCPServer(('0.0.0.0', PORTA), H) as srv:
    srv.serve_forever()
