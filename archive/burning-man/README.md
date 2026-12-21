# Burning Man archive

Retired from the active product on 2026-12-18. Loob is no longer designed around Burning Man, camps, or the playa. These files are kept for reference only — nothing here is imported by the app.

## Contents

- `data/burning_man_camps_2024.json` — 2024 camp dataset
- `components/` — old playa map, camp panel/card, Burning Man toggle, map overlays
- `app/api/burningManCamps/route.ts` — old camps endpoint
- `scripts/` — camp seeding, playa map setup/testing scripts
- `public/custom_playa_map.sh`, `public/images/playa_map.svg` — old map assets
- `components/StarterCompanionPicker.legacy.css` — old picker styling
- `components/EdgeVillageMap.tsx` — old Agent Village map view
- `lib/LLMResponseFormatter.ts` — previous chat formatter with Burning Man camp-card parsing
- `lib/companions/contextGenerators/ashContext.ts` — previous Ash RAG context (Ten Principles, camps)

## If it ever comes back

The active implementations were replaced rather than moved:
- `lib/LLMResponseFormatter.ts` — now a companion-agnostic markdown formatter
- `lib/companions/contextGenerators/ashContext.ts` — now people/community context for Ash
- `lib/companions/companionSystem.ts` / `lib/companions.ts` — canonical companion personas

Restore selectively from this folder, not wholesale, since the surrounding app has moved on.
