export interface ProjectedAngleLabel {
  id: string;
  label: string;
  degrees: number;
  inTarget: boolean | null;
  colorHex: string;
  /** Coordenada X normalizada [0, 1] de izquierda a derecha. */
  xNorm: number;
  /** Coordenada Y normalizada [0, 1] de arriba a abajo. */
  yNorm: number;
  /** False si el punto proyectado está detrás de la cámara. */
  visible: boolean;
}

export interface OverlayRenderState {
  /** Si es `true`, incrusta además título, fase, contador y barra (usado al grabar video). */
  includeRecordingHud?: boolean;
  title?: string;
  subtitle?: string;
  phaseLabel?: string;
  phaseColor?: string;
  cycleProgress?: number;
  counterText?: string;
  faultTitle?: string;
  angleLabels?: readonly ProjectedAngleLabel[];
}

interface PlacedRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function rectsOverlap(a: PlacedRect, b: PlacedRect, pad = 4): boolean {
  return (
    a.x < b.x + b.w + pad && a.x + a.w + pad > b.x && a.y < b.y + b.h + pad && a.y + a.h + pad > b.y
  );
}

/**
 * Dibuja las etiquetas 2D de ángulos articulares (`RF-AVZ-02`, `design.md` §5.11)
 * y opcionalmente el HUD completo incrustado para grabación de video (`RF-AVZ-05`, `T9.5`).
 *
 * Opera sobre cualquier `CanvasRenderingContext2D` sin depender del DOM de React.
 */
export function drawStudioOverlay2D(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: OverlayRenderState,
  clearCanvas = true,
): void {
  if (width <= 0 || height <= 0) return;

  if (clearCanvas) {
    ctx.clearRect(0, 0, width, height);
  }

  ctx.save();
  ctx.textBaseline = 'middle';

  const scale = Math.max(0.85, Math.min(1.25, width / 760));
  const placed: PlacedRect[] = [];

  // 1. HUD superior e inferior para grabación determinista (RF-AVZ-05)
  if (state.includeRecordingHud) {
    const padX = Math.round(14 * scale);
    const padY = Math.round(12 * scale);

    if (state.title) {
      const titleFont = `800 ${Math.round(14 * scale)}px system-ui, -apple-system, sans-serif`;
      const subFont = `600 ${Math.round(11 * scale)}px system-ui, -apple-system, sans-serif`;
      ctx.font = titleFont;
      const titleW = ctx.measureText(state.title).width;
      ctx.font = subFont;
      const subText = state.subtitle ?? '';
      const subW = subText ? ctx.measureText(subText).width : 0;
      const boxW = Math.min(width - padX * 2, Math.max(titleW, subW) + 24 * scale);
      const boxH = subText ? Math.round(44 * scale) : Math.round(28 * scale);

      drawRoundedRect(ctx, padX, padY, boxW, boxH, 10 * scale);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.4)';
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = titleFont;
      ctx.fillText(state.title, padX + 12 * scale, padY + (subText ? 15 * scale : boxH / 2));
      if (subText) {
        ctx.fillStyle = '#CBD5E1';
        ctx.font = subFont;
        ctx.fillText(subText, padX + 12 * scale, padY + 32 * scale);
      }

      placed.push({ x: padX, y: padY, w: boxW, h: boxH });
    }

    if (state.phaseLabel) {
      const phaseY = state.title ? Math.round(64 * scale) : padY;
      const phaseFont = `800 ${Math.round(11 * scale)}px system-ui, -apple-system, sans-serif`;
      ctx.font = phaseFont;
      const textW = ctx.measureText(state.phaseLabel).width;
      const pillW = Math.min(width - padX * 2, textW + 30 * scale);
      const pillH = Math.round(24 * scale);

      drawRoundedRect(ctx, padX, phaseY, pillW, pillH, pillH / 2);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.90)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = state.phaseColor ?? '#0D9488';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(padX + 12 * scale, phaseY + pillH / 2, 4.5 * scale, 0, Math.PI * 2);
      ctx.fillStyle = state.phaseColor ?? '#0D9488';
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(state.phaseLabel, padX + 22 * scale, phaseY + pillH / 2);

      placed.push({ x: padX, y: phaseY, w: pillW, h: pillH });
    }

    if (state.counterText) {
      const counterFont = `800 ${Math.round(12 * scale)}px ui-monospace, SFMono-Regular, monospace`;
      ctx.font = counterFont;
      const textW = ctx.measureText(state.counterText).width;
      const pillW = textW + 22 * scale;
      const pillH = Math.round(28 * scale);
      const pillX = Math.max(padX, width - padX - pillW);

      drawRoundedRect(ctx, pillX, padY, pillW, pillH, 10 * scale);
      ctx.fillStyle = 'rgba(15, 118, 110, 0.92)';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#5EEAD4';
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(state.counterText, pillX + 11 * scale, padY + pillH / 2);

      placed.push({ x: pillX, y: padY, w: pillW, h: pillH });
    }

    if (state.faultTitle) {
      const faultText = `⚠ Error: ${state.faultTitle}`;
      const faultFont = `800 ${Math.round(11.5 * scale)}px system-ui, -apple-system, sans-serif`;
      ctx.font = faultFont;
      const textW = ctx.measureText(faultText).width;
      const pillW = Math.min(width - padX * 2, textW + 24 * scale);
      const pillH = Math.round(26 * scale);
      const pillY = height - padY - pillH - 6;

      drawRoundedRect(ctx, padX, pillY, pillW, pillH, 8 * scale);
      ctx.fillStyle = 'rgba(127, 29, 29, 0.92)';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#EF4444';
      ctx.stroke();

      ctx.fillStyle = '#FEE2E2';
      ctx.fillText(faultText, padX + 12 * scale, pillY + pillH / 2);

      placed.push({ x: padX, y: pillY, w: pillW, h: pillH });
    }

    if (typeof state.cycleProgress === 'number') {
      const barH = Math.max(4, Math.round(5 * scale));
      ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
      ctx.fillRect(0, height - barH, width, barH);
      ctx.fillStyle = state.phaseColor ?? '#0D9488';
      ctx.fillRect(0, height - barH, width * Math.max(0, Math.min(1, state.cycleProgress)), barH);
    }
  }

  // 2. Etiquetas proyectadas de ángulos articulares (RF-AVZ-02)
  const labels = state.angleLabels ?? [];
  const labelFont = `700 ${Math.round(11 * scale)}px system-ui, -apple-system, sans-serif`;
  const degFont = `800 ${Math.round(11.5 * scale)}px ui-monospace, SFMono-Regular, monospace`;

  for (const item of labels) {
    if (!item.visible) continue;
    if (!Number.isFinite(item.xNorm) || !Number.isFinite(item.yNorm)) continue;

    const degText = `${Math.round(item.degrees)}°`;
    ctx.font = labelFont;
    const labelW = ctx.measureText(item.label).width;
    ctx.font = degFont;
    const degW = ctx.measureText(degText).width;

    const pillH = Math.round(24 * scale);
    const pillW = Math.round(10 * scale + 8 * scale + labelW + 8 * scale + degW + 14 * scale);

    const anchorX = item.xNorm * width;
    const anchorY = item.yNorm * height;

    const margin = 8;
    const minY = state.includeRecordingHud ? Math.round(92 * scale) : Math.round(46 * scale);
    const maxY = height - pillH - (state.includeRecordingHud ? Math.round(44 * scale) : 16);

    let x = Math.max(margin, Math.min(width - pillW - margin, anchorX - pillW / 2));
    let y = Math.max(minY, Math.min(maxY, anchorY - pillH / 2));

    // Resolver solapamiento vertical sencillo contra etiquetas ya dibujadas
    let rect: PlacedRect = { x, y, w: pillW, h: pillH };
    for (let attempt = 0; attempt < 6; attempt++) {
      const collides = placed.some((p) => rectsOverlap(rect, p));
      if (!collides) break;
      y = Math.min(maxY, y + pillH + 5);
      if (y >= maxY) {
        y = Math.max(minY, anchorY - pillH - (attempt + 1) * (pillH + 4));
      }
      x = Math.max(margin, Math.min(width - pillW - margin, x));
      rect = { x, y, w: pillW, h: pillH };
    }
    placed.push(rect);

    // Línea guía fina desde el punto del arco 3D hasta el centro del badge si se desplazó
    const dist = Math.hypot(rect.x + rect.w / 2 - anchorX, rect.y + rect.h / 2 - anchorY);
    if (dist > 14 && anchorX >= 0 && anchorX <= width && anchorY >= 0 && anchorY <= height) {
      ctx.beginPath();
      ctx.moveTo(anchorX, anchorY);
      ctx.lineTo(rect.x + rect.w / 2, rect.y + rect.h / 2);
      ctx.strokeStyle = item.colorHex;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Fondo de píldora
    drawRoundedRect(ctx, rect.x, rect.y, rect.w, rect.h, 8 * scale);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.90)';
    ctx.fill();
    ctx.lineWidth = 1.75;
    ctx.strokeStyle = item.colorHex;
    ctx.stroke();

    // Punto cromático (verde en objetivo / rojo fuera / neutro)
    ctx.beginPath();
    ctx.arc(rect.x + 10 * scale, rect.y + rect.h / 2, 3.8 * scale, 0, Math.PI * 2);
    ctx.fillStyle = item.colorHex;
    ctx.fill();

    // Nombre corto
    ctx.font = labelFont;
    ctx.fillStyle = '#F1F5F9';
    ctx.fillText(item.label, rect.x + 18 * scale, rect.y + rect.h / 2);

    // Badge numérico de grados
    const badgeX = rect.x + rect.w - degW - 10 * scale;
    const badgeW = degW + 8 * scale;
    const badgeH = Math.round(17 * scale);
    const badgeY = rect.y + (rect.h - badgeH) / 2;
    drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 5 * scale);
    ctx.fillStyle = item.colorHex;
    ctx.fill();

    ctx.font = degFont;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(degText, badgeX + 4 * scale, rect.y + rect.h / 2);
  }

  ctx.restore();
}
