#!/usr/bin/env bash
# 断点续传式重试克隆：GitHub 在国内常掉线，靠反复 fetch 累积对象
repo=$1; dir=$2; i=0
while [ $i -lt 200 ]; do
  i=$((i+1))
  if [ -d "$dir/.git" ]; then
    GIT_HTTP_LOW_SPEED_LIMIT=1 GIT_HTTP_LOW_SPEED_TIME=999 git -c http.version=HTTP/1.1 -C "$dir" fetch --depth 1 origin main >>logs/ghfetch.log 2>&1 && \
    git -C "$dir" reset --hard FETCH_HEAD >>logs/ghfetch.log 2>&1 && { echo "OK_$repo"; exit 0; }
  else
    GIT_HTTP_LOW_SPEED_LIMIT=1 GIT_HTTP_LOW_SPEED_TIME=999 git -c http.version=HTTP/1.1 clone --depth 1 --single-branch --no-tags "https://github.com/$repo.git" "$dir" >>logs/ghfetch.log 2>&1 && { echo "OK_$repo"; exit 0; }
  fi
  sleep 3
done
echo "FAIL_$repo"
