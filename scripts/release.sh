#!/bin/sh
# Puts the committed code in the public project, without the private plan and the private unlock part of the phone app. GitHub then builds the installer.
# Use: sh scripts/release.sh 1.0.2 "What is new"     or, for the website only: sh scripts/release.sh site "What is new"
set -e
[ -z "$(git status --porcelain)" ] || { echo "Commit your changes first."; exit 1; }
[ "$1" = site ] || grep -q "\"version\": \"$1\"" package.json || { echo "package.json has another version."; exit 1; }
export GIT_AUTHOR_NAME="Prabhat Creatives" GIT_AUTHOR_EMAIL=prabhatdubeypd@users.noreply.github.com GIT_COMMITTER_NAME="Prabhat Creatives" GIT_COMMITTER_EMAIL=prabhatdubeypd@users.noreply.github.com
git fetch -q public main
export GIT_INDEX_FILE=.git/pub-index; git read-tree HEAD; git rm -rq --cached --ignore-unmatch PLAN.md phone-test phone; python phone/strip.py phone-public > /dev/null; R=$(pwd); PT=$(cd phone-public && export GIT_DIR="$R/.git" GIT_WORK_TREE="$R/phone-public" GIT_INDEX_FILE="$R/.git/pub-phone" && git add -A -f . && git write-tree); rm -f .git/pub-phone; git read-tree --prefix=phone/ "$PT"; T=$(git write-tree); rm .git/pub-index; unset GIT_INDEX_FILE
C=$(git commit-tree "$T" -p FETCH_HEAD -m "Dhruv $1: $2" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>")
git branch -f public "$C"
if [ "$1" = site ]; then git push -q public public:main; else git tag "v$1" "$C"; git push -q public public:main "v$1"; fi
echo "Sent. GitHub needs a few minutes."
