#!/bin/bash
# Ordinary runs upload to Cloudflare Pages and GitHub. Use --publish-rh for the chain or --publish-rh-i for Backwards I.
# Website and RH checks are separate commands (--check and --check-rh).
set -euo pipefail
if [[ ${1-} = --pages-zip && ${2-} != /* && $# = 2 ]]; then
  set -- --pages-zip "$PWD/$2"
fi
cd "$(dirname "$0")"
case "${1-}" in
  ""|--check|--pages-zip|--github-only|--cloudflare-only|--migrate|--structure-badges|--standard-specialisations|--check-revision|--revise-theories|--check-cardinals-s2|--cardinals-s2|--check-rh|--publish-rh|--publish-rh-i|--check-category|--publish-category|--check-algebra|--publish-algebra|--check-pointed|--publish-pointed) ;;
  *) echo "Usage: bash deploy.sh [--check | --pages-zip FILE.zip | --github-only | --cloudflare-only | --migrate | --structure-badges | --standard-specialisations | --check-revision | --revise-theories | --check-cardinals-s2 | --cardinals-s2 | --check-rh | --publish-rh | --publish-rh-i | --check-category | --publish-category | --check-algebra | --publish-algebra | --check-pointed | --publish-pointed]" >&2; exit 2 ;;
esac
exec node tools/deploy.mjs "$@"
