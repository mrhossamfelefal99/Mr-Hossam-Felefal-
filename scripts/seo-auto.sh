#!/bin/sh
# =====================================================================
# seo-auto.sh — بيبني صفحات الكورسات الثابتة + sitemap + robots من الداتا الحية،
# ولو فيه أي تغيير بيعمله كوميت ويدفعه، وبعدها بيبلّغ محركات البحث (IndexNow).
# التشغيل: sh scripts/seo-auto.sh /path/to/github-token-file
# =====================================================================
set -e
REPO="https://github.com/mrhossamfelefal99/Mr-Hossam-Felefal-.git"
ASKPASS_SRC="$1"

cd /workspace/felefal2

if [ -n "$ASKPASS_SRC" ] && [ -f "$ASKPASS_SRC" ]; then
  printf '#!/bin/sh\ncat %s\n' "$ASKPASS_SRC" > /tmp/seo-askpass
  chmod 700 /tmp/seo-askpass
fi

git fetch -q "$REPO" main
git rebase -q FETCH_HEAD >/dev/null 2>&1 || { git rebase --abort >/dev/null 2>&1 || true; }

node scripts/build-seo.mjs > /tmp/seo-build.log 2>&1 || { cat /tmp/seo-build.log; exit 1; }
node scripts/check-seo.mjs > /tmp/seo-check.log 2>&1 || { cat /tmp/seo-check.log; exit 1; }

if [ -z "$(git status --porcelain)" ]; then
  echo "no-change"
  exit 0
fi

git add -A
git -c user.email="seo-bot@users.noreply.github.com" -c user.name="seo-bot" commit -q -m "chore(seo): auto build"
GIT_ASKPASS=/tmp/seo-askpass GIT_TERMINAL_PROMPT=0 git push -q "$REPO" HEAD:main
rm -f /tmp/seo-askpass
node scripts/indexnow.mjs
echo "pushed"
