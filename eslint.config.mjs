import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

const eslintConfig = [
  ...nextCoreWebVitals,
  ...nextTypescript,
  {
    // Regole nuove di eslint-config-next 16 (React Compiler): segnalano
    // pattern preesistenti in 29 punti. Restano visibili come avvisi per
    // non mescolare una riscrittura degli effetti con l'aggiornamento Next;
    // la pulizia va fatta a parte, un pezzo alla volta con prove dedicate.
    rules: {
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/refs": "warn",
      "react-hooks/static-components": "warn",
      "react-hooks/globals": "warn",
    },
  },
  {
    ignores: [
      "node_modules/**",
      ".next/**",
      "out/**",
      "build/**",
      "next-env.d.ts",
    ],
  },
];

export default eslintConfig;
