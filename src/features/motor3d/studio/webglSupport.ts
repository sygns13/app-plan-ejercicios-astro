declare global {
  interface Window {
    __forceNoWebGL2?: boolean;
  }
}

/**
 * Detecta si el navegador actual soporta WebGL2 (`RF-EST-10`).
 * Permite forzar el modo sin WebGL2 mediante `?webgl=0` o `window.__forceNoWebGL2 = true`
 * para pruebas deterministas de regresión E2E.
 */
export function detectWebGL2Support(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return true;
  }

  if (window.__forceNoWebGL2 === true) {
    return false;
  }

  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('webgl') === '0') {
      return false;
    }

    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) {
      return false;
    }

    // Liberar de inmediato el contexto de prueba para no agotar el límite del navegador
    const loseExt = gl.getExtension('WEBGL_lose_context');
    loseExt?.loseContext();
    return true;
  } catch {
    return false;
  }
}
