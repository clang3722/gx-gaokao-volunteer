#!/usr/bin/env bash
# Author: clang (LanMay Studio · 岚芒工作室)
set -e
cd "$(dirname "$0")"
export GAOKAO_DB="${GAOKAO_DB:-$(cd .. && pwd)/gaokao_data/gaokao.db}"
exec .venv/bin/uvicorn app:app --host "${HOST:-127.0.0.1}" --port "${PORT:-8787}"
