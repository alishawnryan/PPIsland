#!/usr/bin/env python3
"""PP Island relay installer. Python standard library and Docker Compose v2 only."""
import argparse
import http.client
import json
import os
from pathlib import Path
import re
import secrets
import socket
import ssl
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parent
ENV = ROOT / ".env"

def domain(value):
    value = value.strip().lower()
    if len(value) > 253 or "." not in value or not re.fullmatch(r"[a-z]{2,63}|xn--[a-z0-9-]{2,59}", value.split(".")[-1]):
        raise ValueError("请填写独立域名，例如 share.example.com，省略 https、端口和路径。")
    if any(not re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", part) for part in value.split(".")):
        raise ValueError("域名格式错误。")
    return value

def config(requested, create=True):
    if ENV.is_symlink():
        raise ValueError("请使用本目录下的普通 .env 文件。")
    if ENV.exists():
        pairs = {}
        for line in ENV.read_text(encoding="utf-8-sig").splitlines():
            if not line.strip() or line.lstrip().startswith("#"):
                continue
            k, sep, v = line.partition("=")
            if not sep or k not in ("PP_DOMAIN", "PP_UPLOAD_TOKEN") or k in pairs:
                raise ValueError(".env 内容异常，已保留原文件。")
            pairs[k] = v
        host = domain(pairs.get("PP_DOMAIN", ""))
        key = pairs.get("PP_UPLOAD_TOKEN", "")
        if not re.fullmatch(r"[A-Za-z0-9_.-]{32,256}", key):
            raise ValueError("请检查 .env 的 PP_UPLOAD_TOKEN，已保留原文件。")
        if requested and domain(requested) != host:
            raise ValueError("域名与 .env 不符。若要迁移，请先备份并手动调整 .env。")
    else:
        if not create:
            raise ValueError("尚未配置，请先运行部署命令。")
        host = domain(requested or input("请输入独立域名 > "))
        key = secrets.token_hex(32)
        with ENV.open("x", encoding="ascii", newline="\n") as f:
            f.write("PP_DOMAIN=" + host + "\nPP_UPLOAD_TOKEN=" + key + "\n")
    if os.name == "posix":
        ENV.chmod(0o600)
    return host, key

class Gateway(http.client.HTTPSConnection):
    def connect(self):
        # Only send the provisioning credential to this host's local gateway.
        raw = socket.create_connection(("127.0.0.1", 443), timeout=self.timeout)
        try:
            self.sock = ssl.create_default_context().wrap_socket(raw, server_hostname=self.host)
        except BaseException:
            raw.close()
            raise

def check(host, key):
    gateway = Gateway(host, timeout=6)
    try:
        gateway.request("GET", "/api/check", headers={"Authorization":"Bearer " + key})
        response = gateway.getresponse()
        if response.status != 200 or json.loads(response.read(4096)) != {"service":"pp-island","version":1}:
            return False
    finally:
        gateway.close()
    public = http.client.HTTPSConnection(host, timeout=6)
    try:
        public.request("GET", "/api/check")
        return public.getresponse().status == 401
    finally:
        public.close()

def main():
    os.umask(0o077)
    os.chdir(ROOT)
    parser = argparse.ArgumentParser(description="PP 灵动岛互传服务")
    parser.add_argument("host", nargs="?")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--prepare", action="store_true", help="只生成或验证 .env")
    mode.add_argument("--check", action="store_true", help="只检查网关证书、服务及密钥")
    mode.add_argument("--show-key", action="store_true", help="在私人终端显示上传密钥")
    args = parser.parse_args()
    host, key = config(args.host, not args.check and not args.show_key)
    if args.show_key:
        print(key)
        return
    print("服务地址 https://" + host, flush=True)
    if args.prepare:
        print("已验证本地 .env。尚未启动容器。")
        return
    if not args.check:
        env = dict(os.environ, PP_UPLOAD_TOKEN=key, PP_DOMAIN=host)
        command = ["docker", "compose", "--env-file", ".env", "-f", "compose.yaml", "-p", "pp-island"]
        def compose(*parts):
            subprocess.run(command + list(parts), env=env, check=True)
        compose("version")
        compose("config", "--quiet")
        compose("up", "-d", "--build")
        compose("ps")
        print("正在验证 HTTPS 和上传权限，首次签发证书可能需要几分钟…", flush=True)
    deadline = time.monotonic() + (0 if args.check else 150)
    while True:
        try:
            if check(host, key):
                print("验证通过。在本机私人终端运行 python3 deploy.py --show-key 查看上传密钥。")
                return
        except (OSError, http.client.HTTPException, ValueError):
            pass
        if time.monotonic() >= deadline:
            raise ValueError("验证未通过。请检查 DNS、80/443 端口和网关日志。修复后运行 python3 deploy.py --check。")
        time.sleep(3)

if __name__ == "__main__":
    try:
        main()
    except subprocess.CalledProcessError as e:
        sys.exit("Docker Compose 执行失败，退出码 " + str(e.returncode) + "。请检查 Docker 服务、执行权限和端口占用。")
    except FileNotFoundError:
        sys.exit("未找到 Docker Compose 或部署文件，请检查运行环境。")
    except (OSError, EOFError, ValueError) as e:
        sys.exit("部署停止。" + str(e))
