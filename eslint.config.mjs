import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Rules that enforce docs/tech-rules.md ("The shadcn-only rule" and code standards).
// src/components/ui is shadcn CLI output and is exempt from the native-element rules.

const nativeElements = "button|input|select|textarea|iframe|embed|object|img|dialog|datalist|meter|progress";

const shadcnOnlySyntax = [
  {
    selector: `JSXOpeningElement[name.name=/^(${nativeElements})$/]`,
    message: "Use the shadcn component instead of a native element (see docs/tech-rules.md, native → shadcn mapping).",
  },
  {
    selector: "JSXAttribute[name.name='nativeButton']",
    message: "Don't render a Base UI Button as a link (it adds role=button). Use ButtonLink from components/shared.",
  },
  {
    selector: "JSXAttribute[name.name='asChild']",
    message: "Base UI uses the `render` prop, not `asChild`.",
  },
  {
    selector: "JSXOpeningElement[name.name=/^[a-z]/] > JSXAttribute[name.name='title']",
    message: "Native title tooltips are banned. Use the shadcn Tooltip.",
  },
  {
    selector: "JSXOpeningElement[name.name='form']:not(:has(JSXAttribute[name.name='noValidate']))",
    message: "Forms must set noValidate so browser validation bubbles never show.",
  },
];

const bannedImports = {
  paths: [{ name: "@/components/ui/native-select", message: "Native Select is banned. Use Select or Combobox." }],
  patterns: [
    {
      group: [
        "react-icons",
        "react-icons/*",
        "@heroicons/*",
        "@tabler/icons-react",
        "@hugeicons/*",
        "@phosphor-icons/*",
        "@mui/*",
        "@chakra-ui/*",
        "antd",
        "@mantine/*",
        "@headlessui/*",
        "react-bootstrap",
        "sonner",
        "next-themes",
        "@tanstack/*",
        "socket.io-client",
        "serwist",
        "@serwist/*",
        "idb-keyval",
        "pdfjs-dist",
        "qrcode",
        "@zxing/*",
        "emojibase-data",
        "ai",
        "@ai-sdk/*",
        "msw",
      ],
      message: "Package policy: only shadcn/ui, lucide-react, react-hook-form and zod. Ask before adding packages.",
    },
    {
      group: ["@/lib/api/mock", "@/lib/api/mock/*"],
      message: "Components and features never import mock data. Go through the service layer in @/lib/api.",
    },
  ],
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-alert": "error",
      "no-console": ["error", { allow: ["warn", "error"] }],
      "no-restricted-syntax": ["error", ...shadcnOnlySyntax],
      "no-restricted-imports": ["error", bannedImports],
    },
  },
  {
    // shadcn CLI output: native elements are how these primitives are built.
    files: ["src/components/ui/**"],
    rules: { "no-restricted-syntax": "off" },
  },
  {
    // The service layer is the only place allowed to reach the mock adapter.
    files: ["src/lib/api/**"],
    rules: {
      "no-restricted-imports": ["error", { ...bannedImports, patterns: bannedImports.patterns.slice(0, 1) }],
    },
  },
  {
    // No fetch inside components: data goes through feature api.ts and lib/api.
    files: ["src/components/**/*.tsx", "src/features/*/components/**/*.tsx", "src/app/**/*.tsx"],
    rules: {
      "no-restricted-globals": ["error", { name: "fetch", message: "No fetch in components. Use the feature's api.ts / hooks." }],
    },
  },
  globalIgnores([
    ".next/**",
    ".next-e2e/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "playwright-report/**",
    "test-results/**",
    "public/sw.js",
  ]),
]);

export default eslintConfig;
