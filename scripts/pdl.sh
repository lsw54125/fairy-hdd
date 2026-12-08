#!/usr/bin/env bash
# pdl.sh <url> <out> [chunks]  ¡ª parallel ranged download (mirror-friendly)
url=$1; out=$2; n=${3:-8}
tot=$(curl -sIL --max-time 20 "$url" | tr -d '\r' | awk 'tolower($1)=="content-length:"{v=$2} END{print v}')
[ -z "$tot" ] && tot=$(curl -sIL --max-time 20 "$url" | tr -d '\r' | grep -i '^content-range' | tail -1 | sed 's#.*/##')
echo "size=$tot chunks=$n -> $out"
chunk=$(( (tot + n - 1) / n ))
mkdir -p "$(dirname "$out")" "$out.parts"
for i in $(seq 0 $((n-1))); do
  a=$((i*chunk)); b=$(( a + chunk - 1 )); [ $b -ge $tot ] && b=$((tot-1))
  ( for try in 1 2 3; do
      curl -sL --max-time 900 -r $a-$b -o "$out.parts/p$i" "$url" && [ -s "$out.parts/p$i" ] && break
    done ) &
done
wait
cat $(for i in $(seq 0 $((n-1))); do echo "$out.parts/p$i"; done) > "$out"
got=$(stat -c%s "$out" 2>/dev/null || echo 0)
echo "got=$got expected=$tot"
[ "$got" = "$tot" ] && rm -rf "$out.parts" && echo "OK $out" || echo "MISMATCH $out"
