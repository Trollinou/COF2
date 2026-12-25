/// <reference types="vite/client" />

/** Version applicative injectée à la compilation par Vite depuis package.json */
declare const __APP_VERSION__: string;

interface ImportMetaEnv {
  readonly VITE_DEV_UNLOCK_BOOKS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

