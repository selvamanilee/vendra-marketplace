#!/usr/bin/env sh
# Production deployments check their settings and bring the database up to date first.
# Preview deployments only build, so a branch can never migrate the production database.
set -e
if [ "$VERCEL_ENV" = "production" ]; then
  npm run env:check
  npm run db:deploy
  npm run db:seed
fi
npm run build
