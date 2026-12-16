#!/bin/sh
# クリック数の集計（直近N日、既定30日）。使い方: sh scripts/cta-report.sh [日数]
DAYS="${1:-30}"
cd "$(dirname "$0")/.." || exit 1
CLOUDFLARE_ACCOUNT_ID=237635ef19dcf47fc6709fefe53e4c18 npx wrangler d1 execute nouiki-lab --remote --command "
SELECT COALESCE(NULLIF(cta,''), href) AS target, src AS came_from, COUNT(*) AS clicks
FROM cta_clicks
WHERE created_at >= datetime('now', '-$DAYS days')
GROUP BY target, came_from
ORDER BY clicks DESC;"
