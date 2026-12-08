#!/usr/bin/env bash
# fetch.sh <url> <out> : 断点续传 + 重试（适应镜像限速/掉线）
url=$1; out=$2
mkdir -p "$(dirname "$out")"
tot=$(curl -sIL --max-time 30 "$url" | tr -d '\r' | awk 'tolower($1)=="content-length:"{v=$2} END{print v+0}')
for i in $(seq 1 200); do
  have=$(stat -c%s "$out" 2>/dev/null || echo 0)
  if [ "$tot" -gt 0 ] && [ "$have" -ge "$tot" ]; then echo "OK $out ($have bytes)"; exit 0; fi
  curl -sL --max-time 600 -C - -o "$out" "$url" 2>/dev/null
  have=$(stat -c%s "$out" 2>/dev/null || echo 0)
  echo "  attempt $i: $have / $tot"
  [ "$tot" -gt 0 ] && [ "$have" -ge "$tot" ] && { echo "OK $out"; exit 0; }
  sleep 2
done
echo "FAIL $out"
