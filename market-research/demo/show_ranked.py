#!/usr/bin/env python3
"""Print the ranked ads.json that pull_ads.py wrote: longest-running video ads first."""
import json, sys
ads = json.load(open(sys.argv[1]))
print(f"{'#':>2} {'days':>4}  {'advertiser':<24} {'relation':<18} queries")
for i, a in enumerate(ads, 1):
    print(f"{i:>2} {a['days_live']:>4}  {a['page_name']:<24} {a['relation']:<18} {', '.join(a['queries'])}")
    print(f"{'':>8}{(a['body'] or '')[:70]!r}  cta={a['cta']}  {a['library_url']}")
