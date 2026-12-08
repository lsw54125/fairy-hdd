#!/usr/bin/env bash
# 通过 jsDelivr 逐文件拉取 GitHub 仓库（绕开被限速的 git 协议）
# dl-jsdelivr.sh <user/repo> <branch> <srcdir> <outdir> <filelist>
repo=$1; br=$2; src=$3; out=$4; list=$5; bad=0
while IFS= read -r f; do
  [ -z "$f" ] && continue
  mkdir -p "$out/$(dirname "$f")"
  url="https://fastly.jsdelivr.net/gh/$repo@$br/$src/$f"
  for try in 1 2 3; do
    code=$(curl -sL --max-time 60 -o "$out/$f" -w '%{http_code}' "$url")
    [ "$code" = "200" ] && break
    sleep 1
  done
  [ "$code" = "200" ] || { echo "FAIL $code $f"; bad=$((bad+1)); }
done < "$list"
echo "done, failed=$bad"
