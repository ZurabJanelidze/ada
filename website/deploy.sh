#!/bin/bash
# For a single Backwards volume use --publish-rh-i, --publish-rh-ii, --publish-rh-iii or --publish-rh-iv.
# Website and RH checks are separate commands (--check and --check-rh).
set -euo pipefail
if [[ ${1-} = --pages-zip && ${2-} != /* && $# = 2 ]]; then
  set -- --pages-zip "$PWD/$2"
fi
cd "$(dirname "$0")"
case "${1-}" in
  ""|--check|--pages-zip|--github-only|--cloudflare-only|--migrate|--structure-badges|--standard-specialisations|--check-revision|--revise-theories|--check-cardinals-s2|--cardinals-s2|--check-rh|--publish-rh|--publish-rh-i|--publish-rh-ii|--publish-rh-iii|--publish-rh-iv|--check-category|--publish-category|--check-algebra|--publish-algebra|--check-pointed|--publish-pointed|--check-principles|--publish-principles|--check-logical-principles|--publish-logical-principles|--check-sets|--publish-sets) ;;
  *) echo "Usage: bash deploy.sh [--check | --pages-zip FILE.zip | --github-only | --cloudflare-only | --migrate | --structure-badges | --standard-specialisations | --check-revision | --revise-theories | --check-cardinals-s2 | --cardinals-s2 | --check-rh | --publish-rh | --publish-rh-i | --publish-rh-ii | --publish-rh-iii | --publish-rh-iv | --check-category | --publish-category | --check-algebra | --publish-algebra | --check-pointed | --publish-pointed | --check-principles | --publish-principles | --check-logical-principles | --publish-logical-principles | --check-sets | --publish-sets]" >&2; exit 2 ;;
esac
exec node tools/deploy.mjs "$@"
