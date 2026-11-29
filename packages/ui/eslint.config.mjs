import webConfig from "../../apps/web/eslint.config.mjs";

const config = [
  ...webConfig,
  { rules: { "@next/next/no-html-link-for-pages": "off" } },
];

export default config;
