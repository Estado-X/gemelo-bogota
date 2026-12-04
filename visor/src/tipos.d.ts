/** Lo que Vite resuelve por su cuenta y TypeScript no conoce. */
declare module "*?url" {
  const url: string;
  export default url;
}

declare module "*.css";

interface ImportMetaEnv {
  readonly DEV: boolean;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
