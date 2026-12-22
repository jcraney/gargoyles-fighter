#!/usr/bin/env bash
# Builds the game and puts it live on GitHub Pages (branch gh-pages). Needs push rights.
set -e
cd "$(dirname "$0")/.."
npm run build:live
cd dist/live/browser
grep -q '<base href="./">' index.html
touch .nojekyll; rm -rf .git
git init -q -b gh-pages; git config core.autocrlf false
git config user.name "$(git -C ../../.. config user.name)"; git config user.email "$(git -C ../../.. config user.email)"
git add -A; git commit -q -m "Live build"
git push -f "$(git -C ../../.. remote get-url origin)" gh-pages
rm -rf .git
