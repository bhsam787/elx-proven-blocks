#!/bin/bash
# QA: adds every section to one theme with the "Add to theme" deep links and
# saves it.   bash scripts/qa/theme-all.sh <themeId>
T="$1"
[ -n "$T" ] && [ "$T" != current ] || { echo "usage: bash scripts/qa/theme-all.sh <draftThemeId> (never the live theme)"; exit 1; }
for spec in "benefit-checklist product mainSection" "bestseller-badge product mainSection" "bundle-picker product mainSection" "complete-the-look product mainSection" "fit-confidence product mainSection" "savings-price product mainSection" "stock-urgency product mainSection" "trust-badges product mainSection" "details-accordion product mainSection" "guarantee-seal product mainSection" "sticky-atc product mainSection" "sale-countdown product mainSection" "delivery-promise product mainSection" "review-highlights product newAppsSection" "comparison-table product newAppsSection" "video-spotlight product newAppsSection" "feature-callouts product newAppsSection" "category-cards index newAppsSection" "announcement-bar index sectionGroup:header" "free-shipping-bar cart newAppsSection"; do
  set -- $spec
  echo "== $1"
  SAVE=1 node scripts/qa/deeplink.mjs "$1" "$2" "$3" "$T" 2>&1 | grep -E "\"toast\": \"|Error" || true
done
