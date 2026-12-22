#!/usr/bin/env bash
# VD-212: proves with nothing but the shell that a stored package is the one that was judged and
# released.
#   check-package.sh <folder> <list> <digest>
# <list> holds one line "name:sha256" for each file, in any order. It comes from the row:
#   select key || ':' || (value ->> 1) from app.media_assets, jsonb_each(files) where id = '...'
set -euo pipefail
export LC_ALL=C
folder=$1 list=$2 digest=$3

found=$(cd "$folder" && find . -type f -printf '%P\n' | sort | while read -r name; do
  printf '%s:%s\n' "$name" "$(sha256sum <"$name" | cut -d' ' -f1)"
done | sort)
if ! diff <(sort "$list") <(printf '%s\n' "$found") >&2; then
  echo "the files above differ from the record (<) or in the store (>)" >&2
  exit 1
fi
if [[ "$(printf '%s' "$found" | sha256sum | cut -d' ' -f1)" != "$digest" ]]; then
  echo "the list is not the one that was sealed" >&2
  exit 1
fi
echo "whole: $(wc -l <"$list") files"
