#!/bin/bash
# Ordinary runs upload to Cloudflare Pages and GitHub. Migrations are explicit.
set -euo pipefail
if [[ ${1-} = --pages-zip && ${2-} != /* && $# = 2 ]]; then
  set -- --pages-zip "$PWD/$2"
fi
cd "$(dirname "$0")"
case "${1-}" in
  ""|--check|--pages-zip|--github-only|--cloudflare-only|--migrate|--structure-badges|--standard-specialisations|--check-revision|--revise-theories|--check-cardinals-s2|--cardinals-s2|--check-rh|--publish-rh|--check-category|--publish-category) ;;
  *) echo "Usage: bash deploy.sh [--check | --pages-zip FILE.zip | --github-only | --cloudflare-only | --migrate | --structure-badges | --standard-specialisations | --check-revision | --revise-theories | --check-cardinals-s2 | --cardinals-s2 | --check-rh | --publish-rh | --check-category | --publish-category]" >&2; exit 2 ;;
esac
exec node tools/deploy.mjs "$@"
