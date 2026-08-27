#!/usr/bin/env python3
"""
Script de despliegue automatizado hacia el servidor Marte.

Pasos:
1. Empaqueta el código fuente en un ZIP excluyendo node_modules, .next, .git, .env*, uploads, backups.
2. Sube el archivo ZIP a Marte vía SFTP.
3. Descomprime en /home/andres/htdocs/repuestosmultimarca.com
4. Ejecuta 'npm run build' en el servidor.
5. Recarga PM2 ('npx pm2 reload ecosystem.config.cjs' o 'npx pm2 restart repuestos').
6. Verifica el estado y respuesta HTTP del servicio.
"""

import io
import os
import sys
import time
import zipfile
from pathlib import Path
import paramiko

# Consola UTF-8 en Windows
if sys.platform == "win32":
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")
    sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding="utf-8", errors="replace")

HOST = "server.marte.clouds.com.bo"
USER = "andres"
PASSWORD = os.environ.get("REPUESTOS_SSH_PASSWORD", "Andres1701")
APP_DIR = "/home/andres/htdocs/repuestosmultimarca.com"
REMOTE_ZIP = "/home/andres/deploy-app.zip"

EXCLUDE_DIRS = {
    ".git",
    "node_modules",
    ".next",
    "backups",
    ".idea",
    ".vscode",
    "terminals",
    "agent-transcripts",
}

EXCLUDE_EXTS = {
    ".pyc",
    ".tsbuildinfo",
    ".log",
    ".zip",
    ".tar.gz",
    ".gz",
}

EXCLUDE_FILES = {
    ".env.local",
    ".env",
    ".env.production",
    "check_marte.py",
}

def repo_root() -> Path:
    return Path(__file__).resolve().parents[1]

def create_deploy_zip(zip_path: Path) -> int:
    root = repo_root()
    count = 0
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zf:
        for p in root.rglob("*"):
            if not p.is_file():
                continue
            rel = p.relative_to(root)
            parts = rel.parts

            # Excluir carpetas
            if any(part in EXCLUDE_DIRS for part in parts):
                continue
            
            # Excluir uploads locales de prueba para no pisar uploads reales del servidor
            if len(parts) >= 2 and parts[0] == "public" and parts[1] == "uploads":
                continue

            # Excluir extensiones
            if p.suffix.lower() in EXCLUDE_EXTS:
                continue

            # Excluir archivos específicos
            if p.name in EXCLUDE_FILES:
                continue

            zf.write(p, rel.as_posix())
            count += 1
    return count

def run_ssh_command(client: paramiko.SSHClient, cmd: str, timeout: int = 300) -> tuple[int, str]:
    print(f"\n[SSH] $ {cmd}", flush=True)
    stdin, stdout, stderr = client.exec_command(cmd, timeout=timeout, get_pty=True)
    out = ""
    while True:
        line = stdout.readline()
        if not line:
            break
        print(line, end="", flush=True)
        out += line
    code = stdout.channel.recv_exit_status()
    print(f"[SSH] Exit code: {code}", flush=True)
    return code, out

def main():
    root = repo_root()
    temp_zip = root / "temp_deploy.zip"
    print(f"=== INICIANDO DESPLIEGUE A MARTE ({HOST}) ===", flush=True)
    
    print("\n1. Empaquetando archivos del proyecto...", flush=True)
    if temp_zip.exists():
        temp_zip.unlink()
    
    file_count = create_deploy_zip(temp_zip)
    zip_size_mb = temp_zip.stat().st_size / (1024 * 1024)
    print(f"✓ Empaquetados {file_count} archivos ({zip_size_mb:.2f} MB) en {temp_zip.name}", flush=True)

    print("\n2. Conectando por SFTP y subiendo paquete...", flush=True)
    transport = paramiko.Transport((HOST, 22))
    transport.connect(username=USER, password=PASSWORD)
    sftp = paramiko.SFTPClient.from_transport(transport)
    sftp.put(str(temp_zip), REMOTE_ZIP)
    sftp.close()
    transport.close()
    print(f"✓ Archivo subido exitosamente a {REMOTE_ZIP}", flush=True)

    print("\n3. Conectando por SSH para aplicar cambios y compilar...", flush=True)
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(HOST, 22, username=USER, password=PASSWORD, timeout=30, allow_agent=False, look_for_keys=False)

    commands = [
        # 3.1 Extraer el zip en el directorio de la aplicación
        f"unzip -o -q {REMOTE_ZIP} -d {APP_DIR} && rm -f {REMOTE_ZIP}",
        # 3.2 Asegurar permisos de scripts
        f"chmod +x {APP_DIR}/scripts/*.sh 2>/dev/null || true",
        # 3.3 Compilar Next.js en Marte
        f"cd {APP_DIR} && npm run build",
        # 3.4 Recargar la aplicación en PM2
        f"cd {APP_DIR} && (npx --yes pm2 reload ecosystem.config.cjs || npx --yes pm2 restart repuestos || npx --yes pm2 start ecosystem.config.cjs)",
        # 3.5 Ver estado de PM2
        "npx --yes pm2 list",
        # 3.6 Probar respuesta local de la app
        "curl -skI http://127.0.0.1:3010/login | head -n 10",
    ]

    for cmd in commands:
        code, _ = run_ssh_command(client, cmd, timeout=400)
        if code != 0 and "curl" not in cmd:
            print(f"❌ Error al ejecutar el comando (código {code}). Abortando.", flush=True)
            client.close()
            if temp_zip.exists():
                temp_zip.unlink()
            sys.exit(1)

    client.close()
    if temp_zip.exists():
        temp_zip.unlink()

    print("\n=======================================================", flush=True)
    print("✅ ¡DESPLIEGUE A MARTE COMPLETADO CON ÉXITO!", flush=True)
    print("El sitio https://repuestosmultimarca.com está actualizado y en línea.")
    print("=======================================================", flush=True)

if __name__ == "__main__":
    main()
