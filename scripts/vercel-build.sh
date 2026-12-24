#!/usr/bin/env sh
# Production deployments check their settings and bring the database up to date first.
# Preview deployments only build, so a branch can never migrate the production database.
set -e
if [ "$VERCEL_ENV" = "production" ]; then
  npm run env:check
  npm run db:deploy
  npm run db:seed
  # A trial site can show sample listings: set SAMPLE_LISTINGS to add or remove.
  if [ -n "$SAMPLE_LISTINGS" ]; then npm run db:samples -- "$SAMPLE_LISTINGS"; fi
  if [ -n "$TRIAL_ACCOUNTS" ]; then npm run db:trial-accounts; fi
fi
npm run build
