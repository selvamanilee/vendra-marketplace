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
        { patterns: [{ ...noDatabase, allowTypeImports: true }, { group: ["next", "next/*", "react", "@/integrations/*"], message: "Domain code is pure." }] },
      ],
    },
  },
];
export default config;
