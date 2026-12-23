/// <reference types="astro/client" />
/// <reference types="@unplugin-pwa/core/info" />

declare namespace App {
  interface Locals {
    user: import('./lib/auth').AuthUser | null;
    session: import('./lib/auth').AuthSession | null;
  }
}
