#!/usr/bin/env bash
# Publica uma versão nos releases do GitHub (SPEC I.update).
# Uso: npm run release   (versão = "version" do package.json; tag v<versão>)
set -euo pipefail
cd "$(dirname "$0")/.."

VERSION=$(node -p "require('./package.json').version")
TAG="v$VERSION"
REPO=eupsa/ClientSSH

# Erros comuns que este script evita:
# - versão já publicada: o app não vê release com a mesma versão de novo
# - árvore suja: o instalador não bate com o commit da tag
# - release em rascunho esquecido: apps não enxergam drafts
# - yml publicado antes dos arquivos: sobe tudo como draft e só publica no fim
# - arquivo alterado depois do build: sha512 do latest*.yml não bate ("sha512 checksum mismatch")
command -v gh >/dev/null || { echo "Instale o GitHub CLI (gh) e rode gh auth login."; exit 1; }
[ -z "$(git status --porcelain)" ] || { echo "Há mudanças sem commit. Commit antes de publicar."; exit 1; }
git fetch -q origin main
[ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] || { echo "Faça push da main antes: a tag $TAG nasce no último commit da main no GitHub."; exit 1; }
if gh release view "$TAG" -R "$REPO" --json isDraft -q .isDraft 2>/dev/null | grep -q false; then
  echo "$TAG já está publicado. Suba a versão no package.json (npm version patch --no-git-tag-version)."; exit 1
fi

# notas da versão: seção "## [<versão>]" do CHANGELOG.md, até a próxima versão
NOTES=$(awk -v v="## [$VERSION]" 'index($0, v) == 1 {on=1; next} on && /^## \[/ {exit} on && /^\[[0-9.]+\]: / {next} on' CHANGELOG.md)
[ -n "$(tr -d '[:space:]' <<<"$NOTES")" ] || { echo "Escreva a seção ## [$VERSION] no CHANGELOG.md antes de publicar."; exit 1; }

export GH_TOKEN="${GH_TOKEN:-$(gh auth token)}"
rm -rf dist
npm test
npm run build
npx electron-builder --mac --win --linux --publish always

# confere que cada plataforma tem seu manifesto no release antes de publicar
ASSETS=$(gh release view "$TAG" -R "$REPO" --json assets -q '.assets[].name')
for f in latest.yml latest-mac.yml latest-linux.yml latest-linux-arm64.yml ClientSSH-Setup.exe ClientSSH.zip ClientSSH.dmg; do
  grep -qx "$f" <<<"$ASSETS" || { echo "Falta $f no release $TAG (continua como rascunho)."; exit 1; }
done

# hashes dos instaladores, para quem baixa conferir
(cd dist && shasum -a 256 ClientSSH.dmg ClientSSH.zip ClientSSH-Setup.exe ClientSSH-Portable.exe ClientSSH-*.AppImage ClientSSH-*.deb > SHA256SUMS.txt)
gh release upload "$TAG" dist/SHA256SUMS.txt -R "$REPO" --clobber

gh release edit "$TAG" -R "$REPO" --draft=false --latest --target main --title "ClientSSH $VERSION" --notes "$NOTES"
git fetch -q --tags origin
echo "Publicado: https://github.com/$REPO/releases/tag/$TAG"
