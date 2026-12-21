#!/bin/sh
set -eu
cd "$(dirname "$0")"
command -v python3 >/dev/null 2>&1 || { echo '请先安装 Python 3.8 或更新版本。' >&2; exit 1; }
exec python3 ./deploy.py "$@"
