import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = [
  ...nextVitals,
  ...nextTs,
  {
    ignores: ["node_modules/**", ".next*/**", "out/**", "build/**", "next-env.d.ts", "src/migrations/**", "wordpress/theme/**/assets/js/**", "wordpress/dist/**"],
  },
];

export default eslintConfig;
