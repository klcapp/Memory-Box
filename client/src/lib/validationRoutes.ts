// The /validation/* QA pages are registered only in development builds, or in
// a build made with VITE_ENABLE_VALIDATION_ROUTES=true (ENABLE_VALIDATION_ROUTES
// =true also sets it; see vite.config.ts). They are off in production by default.
export const validationRoutesEnabled =
  import.meta.env.DEV || import.meta.env.VITE_ENABLE_VALIDATION_ROUTES === "true";
