#!/usr/bin/env bash
# 净下载 + 完整性校验（ONNX 首字节必须是 0x08），失败自动重下
url=$1; out=$2
for round in 1 2 3 4 5; do
  rm -f "$out"
  tot=$(curl -sIL --max-time 30 "$url" | tr -d '\r' | awk 'tolower($1)=="content-length:"{v=$2} END{print v+0}')
  curl -sL --max-time 1200 -o "$out" "$url"
  have=$(stat -c%s "$out" 2>/dev/null || echo 0)
  first=$(head -c 1 "$out" | xxd -p)
  echo "round $round: $have / $tot  first_byte=$first"
  if [ "$have" = "$tot" ] && [ "$first" = "08" ]; then echo "OK $out"; exit 0; fi
  sleep 2
done
echo "FAIL $out"
