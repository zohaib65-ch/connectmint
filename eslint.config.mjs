import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Rules that enforce docs/tech-rules.md ("The shadcn-only rule" and code standards).
// src/components/ui is shadcn CLI output and is exempt from the native-element rules.

const nativeElements =
  "button|input|select|option|textarea|table|thead|tbody|tfoot|tr|td|th|iframe|embed|object|img|dialog|datalist|meter|progress";

const shadcnOnlySyntax = [
  {
    selector: `JSXOpeningElement[name.name=/^(${nativeElements})$/]`,
    message: "Use the shadcn component instead of a native element (see docs/tech-rules.md, native → shadcn mapping).",
  },
  {
    selector: "JSXAttribute[name.name='role'][value.value=/^(tab|tablist|tabpanel)$/]",
    message: "Hand-built tabs are banned. Use shadcn Tabs for panels, or NavTabs (components/shared/data) for route tabs.",
  },
  {
    selector: "JSXAttribute[name.name='type'][value.value=/^(date|time|datetime-local|month|week)$/]",
    message: "Native date and time inputs are banned. Use DatePicker / DateField or TimeSelect / TimeField.",
  },
  {
    selector: "JSXOpeningElement[name.name=/^(a|div|span|li)$/] > JSXAttribute[name.name='onClick']",
    message: "No clickable a/div/span/li. Use the shadcn Button (or ButtonLink for navigation).",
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

// Colours come from the theme (CSS variables in src/app/globals.css). Hardcoded values and raw Tailwind palette
// classes are banned outside globals.css, src/components/ui and src/lib/brand-colors.ts (literal mirror for the
// manifest, contrast maths and string-built SVGs). Deliberate exceptions carry an eslint-disable comment with a reason.
const hexColor = "#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?(?![0-9a-zA-Z])";
const fnColor = "(rgba?|hsla?|oklch|oklab|lab|lch)\\(";
const paletteClass =
  "(^|[\\s:])(bg|text|border|ring|fill|stroke|from|via|to|outline|decoration|shadow|accent|caret|divide|placeholder)-(red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone|black|white)(-[0-9]{2,3})?([/\\s]|$)";
const colorSyntax = [
  { selector: `Literal[value=/${hexColor}/]`, message: "Hardcoded colour. Use a theme token (or BRAND in lib/brand-colors.ts where CSS can't reach)." },
  { selector: `TemplateElement[value.raw=/${hexColor}/]`, message: "Hardcoded colour. Use a theme token (or BRAND in lib/brand-colors.ts where CSS can't reach)." },
  { selector: `Literal[value=/${fnColor}/]`, message: "Hardcoded rgb()/hsl()/oklch() colour. Use a theme token." },
  { selector: `Literal[value=/${paletteClass}/]`, message: "Raw Tailwind palette class. Use theme tokens (primary, secondary, highlight, success, attention, info, destructive…)." },
  { selector: `TemplateElement[value.raw=/${paletteClass}/]`, message: "Raw Tailwind palette class. Use theme tokens." },
];

const bannedImports = {
  paths: [
    { name: "@/components/ui/native-select", message: "Native Select is banned. Use Select or Combobox." },
    // The `ai` SDK is banned by exact name: a "ai" pattern would also block our own features/ai and domains/ai folders.
    { name: "ai", message: "Package policy: no ai SDK. AI Elements are copied components in components/shared/ai." },
  ],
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
        "@zxing/*",
        "emojibase-data",
        "ai/*",
        "@ai-sdk/*",
        "msw",
        "recharts",
      ],
      message: "Package policy: only shadcn/ui, lucide-react, react-hook-form and zod. Ask before adding packages.",
    },
    {
      group: ["chart.js", "chart.js/*", "react-chartjs-2"],
      message: "Charts go through AppChart (components/shared/charts). Don't import Chart.js directly.",
    },
    {
      group: ["@/demo-data", "@/demo-data/*"],
      message: "Demo data is read only by the mock adapters in src/lib/api.",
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
      "no-restricted-syntax": ["error", ...shadcnOnlySyntax, ...colorSyntax],
      "no-restricted-imports": ["error", bannedImports],
    },
  },
  {
    // shadcn CLI output: native elements are how these primitives are built.
    files: ["src/components/ui/**"],
    rules: { "no-restricted-syntax": "off" },
  },
  {
    // The literal mirror of the theme colours, and unit tests that feed colour maths.
    files: ["src/lib/brand-colors.ts", "src/**/*.test.ts", "src/**/*.test.tsx"],
    rules: { "no-restricted-syntax": ["error", ...shadcnOnlySyntax] },
  },
  {
    // The service layer is the only place allowed to reach the mock adapter and the demo data.
    files: ["src/lib/api/**"],
    rules: {
      "no-restricted-imports": ["error", { ...bannedImports, patterns: bannedImports.patterns.slice(0, 2) }],
    },
  },
  {
    // The chart wrapper is the only place allowed to import Chart.js.
    files: ["src/components/shared/charts/**"],
    rules: {
      "no-restricted-imports": ["error", { ...bannedImports, patterns: [bannedImports.patterns[0], ...bannedImports.patterns.slice(2)] }],
    },
  },
  {
    // Demo data files hold data only and import nothing but types and other demo data.
    files: ["src/demo-data/**"],
    rules: {
      "no-restricted-imports": ["error", { ...bannedImports, patterns: [bannedImports.patterns[0]] }],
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
