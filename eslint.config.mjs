import next from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// The layering rules in docs/architecture.md are enforced here, not by convention.
const noDatabase = {
  group: ["@/lib/db", "@/generated/prisma/client", "@/modules/*/repository"],
  message: "Go through a module service. Only src/modules may touch the database.",
};

const config = [
  { ignores: [".next/**", "src/generated/**", "node_modules/**", "public/sw.js", "playwright-report/**", "test-results/**"] },
  ...next,
  ...nextTs,
  {
    rules: {
      // Signing in, out or accepting policies reloads the page on purpose, so nothing from the previous session stays in memory.
      "@next/next/no-location-assign-relative-destination": "off",
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", ignoreRestSiblings: true }],
    },
  },
  {
    files: ["src/app/**", "src/components/**"],
    rules: { "@typescript-eslint/no-restricted-imports": ["error", { patterns: [noDatabase] }] },
  },
  {
    files: ["src/components/**"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        { patterns: [noDatabase, { group: ["@/modules/*/service", "@/integrations/*"], allowTypeImports: true, message: "Components receive data through props or the REST API." }] },
      ],
    },
  },
  {
    files: ["src/modules/*/domain.ts"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        { patterns: [{ ...noDatabase, allowTypeImports: true }, { group: ["next", "next/*", "react", "@/integrations/*"], allowTypeImports: true, message: "Domain code is pure." }] },
      ],
    },
  },
];
export default config;
