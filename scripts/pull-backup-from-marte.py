#!/usr/bin/env python3
"""
Descarga respaldos MySQL desde Marte a tu PC y los borra del servidor.

Flujo recomendado (copia fuera del servidor):
  1. Cron en Marte genera el .sql.gz (días 1 y 15).
  2. Este script corre en tu PC el mismo día (Task Scheduler) y trae los archivos.

Uso:
  python scripts/pull-backup-from-marte.py
  python scripts/pull-backup-from-marte.py --run-remote-backup   # fuerza dump antes de bajar

Variables opcionales:
  REPUESTOS_SSH_PASSWORD   contraseña SSH (default: la de despliegue habitual)
  REPUESTOS_BACKUP_LOCAL   carpeta local (default: ../backups/mysql respecto al repo)
"""

from __future__ import annotations

import argparse
import io
import os
import sys
from pathlib import Path

import paramiko

HOST = "server.marte.clouds.com.bo"
USER = "andres"
PASSWORD = os.environ.get("REPUESTOS_SSH_PASSWORD", "Andres1701")
APP = "/home/andres/htdocs/repuestosmultimarca.com"
REMOTE_BACKUP_DIR = "/home/andres/backups/repuestos-mysql"
BACKUP_SCRIPT = f"{APP}/scripts/backup-mysql.sh"
KEEP_LOCAL = int(os.environ.get("REPUESTOS_BACKUP_KEEP_LOCAL", "12"))


def repo_root() -> Path:
    return Path(__file__).resolve().parents[1]


def local_backup_dir() -> Path:
    env = os.environ.get("REPUESTOS_BACKUP_LOCAL")
    if env:
        return Path(env).expanduser().resolve()
    return repo_root() / "backups" / "mysql"


def log(msg: str) -> None:
    print(msg, flush=True)


def ssh_connect() -> paramiko.SSHClient:
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(
        HOST,
        22,
        username=USER,
        password=PASSWORD,
        timeout=60,
        allow_agent=False,
        look_for_keys=False,
    )
    return client


def run_remote(client: paramiko.SSHClient, cmd: str, timeout: int = 900) -> tuple[int, str]:
    _, stdout, _ = client.exec_command(cmd, timeout=timeout, get_pty=True)
    out = stdout.read().decode("utf-8", "replace")
    code = stdout.channel.recv_exit_status()
    return code, out


def list_remote_backups(sftp: paramiko.SFTPClient) -> list[str]:
    try:
        names = sftp.listdir(REMOTE_BACKUP_DIR)
    except OSError:
        return []
    files = [n for n in names if n.startswith("repuestos_") and n.endswith(".sql.gz")]
    files.sort(reverse=True)
    return files


def rotate_local(dir_path: Path) -> None:
    files = sorted(dir_path.glob("repuestos_*.sql.gz"), key=lambda p: p.stat().st_mtime, reverse=True)
    for old in files[KEEP_LOCAL:]:
        old.unlink(missing_ok=True)
        log(f"Rotado local: {old.name}")


def main() -> int:
    parser = argparse.ArgumentParser(description="Bajar backups MySQL de Marte a esta PC.")
    parser.add_argument(
        "--run-remote-backup",
        action="store_true",
        help="Ejecuta backup-mysql.sh en el servidor antes de descargar.",
    )
    parser.add_argument(
        "--keep-on-server",
        action="store_true",
        help="No borrar archivos del servidor después de descargarlos.",
    )
    args = parser.parse_args()

    dest = local_backup_dir()
    dest.mkdir(parents=True, exist_ok=True)
    log(f"Carpeta local: {dest}")

    client = ssh_connect()
    try:
        if args.run_remote_backup:
            log("Generando backup en Marte…")
            code, out = run_remote(client, f"bash {BACKUP_SCRIPT}")
            if out.strip():
                log(out.strip()[-2000:])
            if code != 0:
                log(f"ERROR: backup remoto exit={code}")
                return 1

        transport = client.get_transport()
        if transport is None:
            log("ERROR: sin transporte SFTP")
            return 1
        sftp = paramiko.SFTPClient.from_transport(transport)

        remote_files = list_remote_backups(sftp)
        if not remote_files:
            log("No hay archivos repuestos_*.sql.gz en el servidor.")
            log("Tip: ejecutá con --run-remote-backup o esperá el cron del día 1/15.")
            return 0

        downloaded = 0
        for name in remote_files:
            local_path = dest / name
            if local_path.exists() and local_path.stat().st_size > 0:
                log(f"Ya existe local: {name}")
                if not args.keep_on_server:
                    try:
                        sftp.remove(f"{REMOTE_BACKUP_DIR}/{name}")
                        log(f"Eliminado en servidor (ya estaba acá): {name}")
                    except OSError as e:
                        log(f"Aviso: no se pudo borrar remoto {name}: {e}")
                continue

            remote_path = f"{REMOTE_BACKUP_DIR}/{name}"
            log(f"Descargando {name}…")
            sftp.get(remote_path, str(local_path))
            size_mb = local_path.stat().st_size / (1024 * 1024)
            if size_mb < 0.01:
                local_path.unlink(missing_ok=True)
                log(f"ERROR: archivo vacío, omitido: {name}")
                continue

            log(f"OK local: {name} ({size_mb:.2f} MB)")
            downloaded += 1

            if not args.keep_on_server:
                sftp.remove(remote_path)
                log(f"Eliminado en servidor: {name}")

        rotate_local(dest)
        log(f"Listo. Descargados nuevos: {downloaded}. Total local: {len(list(dest.glob('repuestos_*.sql.gz')))}.")
        return 0
    finally:
        client.close()


if __name__ == "__main__":
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")
    raise SystemExit(main())
