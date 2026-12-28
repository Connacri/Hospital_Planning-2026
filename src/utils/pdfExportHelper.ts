import jsPDF from 'jspdf';
import html2canvas from 'html2canvas-pro';

export interface DirectPdfExportOptions {
  orientation: 'portrait' | 'landscape';
  filename?: string;
  onProgress?: (current: number, total: number) => void;
  targetSheetId?: string;
  targetSheetIndices?: number[];
  customElements?: HTMLElement[];
}

interface RgbaColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

const WHITE_RGB: RgbaColor = { r: 255, g: 255, b: 255, a: 1 };
const PT_PER_MM = 72 / 25.4;

function isExcludedElement(element: Element | null): boolean {
  if (!element) return true;
  if (element.tagName === 'BUTTON' || element.tagName === 'SCRIPT' || element.tagName === 'STYLE') {
    return true;
  }
  if (element.classList) {
    if (
      element.classList.contains('no-print') ||
      element.classList.contains('table-action-toolbar') ||
      element.classList.contains('quick-action-btn') ||
      element.classList.contains('leave-picker-dropdown') ||
      element.classList.contains('quick-actions-menu')
    ) {
      return true;
    }
  }
  if (element.getAttribute && element.getAttribute('data-no-print') === 'true') {
    return true;
  }
  if (
    element.closest &&
    Boolean(
      element.closest(
        'button, .no-print, [data-no-print="true"], .table-action-toolbar, .quick-action-btn, .leave-picker-dropdown, .quick-actions-menu'
      )
    )
  ) {
    return true;
  }
  return false;
}

function isVisiblyRendered(el: Element): boolean {
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden') return false;
  const opacity = parseFloat(style.opacity || '1');
  if (!Number.isFinite(opacity) || opacity <= 0.01) return false;
  return true;
}

const colorResolveCache = new Map<string, RgbaColor | null>();
let colorResolveCtx: CanvasRenderingContext2D | null = null;

function getColorResolveCtx(): CanvasRenderingContext2D | null {
  if (!colorResolveCtx && typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = 1;
    c.height = 1;
    colorResolveCtx = c.getContext('2d', { willReadFrequently: true });
  }
  return colorResolveCtx;
}

function parseCssColor(raw: string | null | undefined): RgbaColor | null {
  if (!raw) return null;
  const value = raw.trim().toLowerCase();
  if (!value || value === 'transparent' || value === 'none') return null;

  if (colorResolveCache.has(value)) {
    return colorResolveCache.get(value) ?? null;
  }

  const rgbaMatch = value.match(
    /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,/\s]+([\d.]+))?\s*\)$/
  );
  if (rgbaMatch) {
    const parsed: RgbaColor = {
      r: Math.min(255, Math.max(0, Math.round(Number(rgbaMatch[1])))),
      g: Math.min(255, Math.max(0, Math.round(Number(rgbaMatch[2])))),
      b: Math.min(255, Math.max(0, Math.round(Number(rgbaMatch[3])))),
      a: rgbaMatch[4] !== undefined ? Math.min(1, Math.max(0, Number(rgbaMatch[4]))) : 1,
    };
    colorResolveCache.set(value, parsed);
    return parsed;
  }

  const hexMatch = value.match(/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/);
  if (hexMatch) {
    const h = hexMatch[1];
    const parsed: RgbaColor =
      h.length === 3
        ? {
            r: parseInt(h[0] + h[0], 16),
            g: parseInt(h[1] + h[1], 16),
            b: parseInt(h[2] + h[2], 16),
            a: 1,
          }
        : h.length === 6
        ? {
            r: parseInt(h.slice(0, 2), 16),
            g: parseInt(h.slice(2, 4), 16),
            b: parseInt(h.slice(4, 6), 16),
            a: 1,
          }
        : {
            r: parseInt(h.slice(0, 2), 16),
            g: parseInt(h.slice(2, 4), 16),
            b: parseInt(h.slice(4, 6), 16),
            a: parseInt(h.slice(6, 8), 16) / 255,
          };
    colorResolveCache.set(value, parsed);
    return parsed;
  }

  // Fallback universel (gère oklch, oklab, color-mix, hsl, etc. utilisés par Tailwind v4)
  try {
    const ctx = getColorResolveCtx();
    if (ctx) {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = 'rgba(0,0,0,0)';
      ctx.fillStyle = raw;
      ctx.fillRect(0, 0, 1, 1);
      const data = ctx.getImageData(0, 0, 1, 1).data;
      const parsed: RgbaColor = {
        r: data[0],
        g: data[1],
        b: data[2],
        a: data[3] / 255,
      };
      colorResolveCache.set(value, parsed);
      return parsed;
    }
  } catch {
    // ignore unsupported color syntax
  }

  colorResolveCache.set(value, null);
  return null;
}

function blendOverWhite(color: RgbaColor, parentOpacity = 1): RgbaColor {
  const alpha = Math.min(1, Math.max(0, color.a * parentOpacity));
  return {
    r: Math.round(color.r * alpha + WHITE_RGB.r * (1 - alpha)),
    g: Math.round(color.g * alpha + WHITE_RGB.g * (1 - alpha)),
    b: Math.round(color.b * alpha + WHITE_RGB.b * (1 - alpha)),
    a: 1,
  };
}

function isNearWhite(color: RgbaColor): boolean {
  return color.r >= 252 && color.g >= 252 && color.b >= 252;
}

function getEffectiveOpacity(el: Element, stopAt: Element): number {
  let opacity = 1;
  let cur: Element | null = el;
  while (cur && cur !== stopAt) {
    const val = parseFloat(window.getComputedStyle(cur).opacity || '1');
    if (Number.isFinite(val)) opacity *= val;
    cur = cur.parentElement;
  }
  return Math.min(1, Math.max(0, opacity));
}

function getRotationRadians(el: Element, stopAt: Element): number {
  let totalRad = 0;
  let cur: Element | null = el;
  while (cur && cur !== stopAt) {
    const transform = window.getComputedStyle(cur).transform;
    if (transform && transform !== 'none') {
      const m = transform.match(/^matrix\(([^)]+)\)$/);
      if (m) {
        const parts = m[1].split(',').map((n) => parseFloat(n.trim()));
        if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
          totalRad += Math.atan2(parts[1], parts[0]);
        }
      }
    }
    cur = cur.parentElement;
  }
  return totalRad;
}

function normalizePdfText(raw: string): string {
  return raw
    .replace(/\u00a0|\u202f|\u2009/g, ' ')
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .replace(/[“”«»]/g, '"')
    .replace(/[‘’`]/g, "'")
    .replace(/[–—−]/g, '-')
    .replace(/×/g, 'x')
    .replace(/•|·/g, '-')
    .replace(/…/g, '...')
    .replace(/œ/g, 'oe')
    .replace(/Œ/g, 'OE')
    .replace(/★|☆|✓|✔|✅|🛡️|🔤|🎖️|📅|🏥|⚠️/g, '')
    .replace(/\s+/g, ' ');
}

function hasArabicScript(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(text);
}

function sanitizeForWinAnsi(text: string): string {
  // Conserve tous les caractères ASCII + Latin-1 imprimables (français complet : é è ê ë à â ç î ï ô û ù É È À Ç ...)
  return text.replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}

function isBoldWeight(weightRaw: string): boolean {
  const w = weightRaw.trim().toLowerCase();
  if (w === 'bold' || w === 'bolder') return true;
  const num = parseInt(w, 10);
  return Number.isFinite(num) && num >= 600;
}

function isItalicStyle(styleRaw: string): boolean {
  return styleRaw.trim().toLowerCase().includes('italic') || styleRaw.trim().toLowerCase().includes('oblique');
}

function getFontStyle(weightRaw: string, styleRaw: string): 'normal' | 'bold' | 'italic' | 'bolditalic' {
  const bold = isBoldWeight(weightRaw);
  const italic = isItalicStyle(styleRaw);
  if (bold && italic) return 'bolditalic';
  if (bold) return 'bold';
  if (italic) return 'italic';
  return 'normal';
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = src;
  });
}

async function renderImgToDataUrl(imgEl: HTMLImageElement): Promise<string | null> {
  try {
    if (!imgEl.complete || imgEl.naturalWidth === 0) return null;
    const w = imgEl.naturalWidth;
    const h = imgEl.naturalHeight;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(imgEl, 0, 0, w, h);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

async function renderSvgToDataUrl(
  svgEl: SVGSVGElement,
  pixelW: number,
  pixelH: number,
  rotationRad: number,
  opacity: number
): Promise<{ dataUrl: string; widthPx: number; heightPx: number } | null> {
  try {
    const clone = svgEl.cloneNode(true) as SVGSVGElement;
    const computedColor = window.getComputedStyle(svgEl).color || '#000000';
    const scale = 3;
    const baseW = Math.max(12, Math.ceil(pixelW));
    const baseH = Math.max(12, Math.ceil(pixelH));

    clone.setAttribute('width', String(baseW));
    clone.setAttribute('height', String(baseH));
    if (!clone.getAttribute('xmlns')) {
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    }

    let serialized = new XMLSerializer().serializeToString(clone);
    serialized = serialized.replace(/currentColor/g, computedColor);

    const svgBlob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    try {
      const img = await loadImage(url);
      const canvas = document.createElement('canvas');
      canvas.width = baseW * scale;
      canvas.height = baseH * scale;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.globalAlpha = opacity;
      ctx.translate(canvas.width / 2, canvas.height / 2);
      if (Math.abs(rotationRad) > 0.002) {
        ctx.rotate(rotationRad);
      }
      ctx.drawImage(img, (-baseW * scale) / 2, (-baseH * scale) / 2, baseW * scale, baseH * scale);
      return { dataUrl: canvas.toDataURL('image/png'), widthPx: baseW, heightPx: baseH };
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return null;
  }
}

function renderArabicTextToDataUrl(
  text: string,
  fontSizePx: number,
  fontWeight: string,
  color: RgbaColor,
  widthPx: number,
  heightPx: number,
  textAlign: CanvasTextAlign
): string | null {
  try {
    const scale = 3;
    const w = Math.max(16, Math.ceil(widthPx + 6));
    const h = Math.max(12, Math.ceil(heightPx + 4));
    const canvas = document.createElement('canvas');
    canvas.width = w * scale;
    canvas.height = h * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.scale(scale, scale);
    ctx.direction = 'rtl';
    ctx.font = `${isBoldWeight(fontWeight) ? 'bold' : 'normal'} ${fontSizePx}px 'Noto Sans Arabic', Arial, sans-serif`;
    ctx.fillStyle = `rgb(${color.r}, ${color.g}, ${color.b})`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = textAlign;
    const drawX = textAlign === 'center' ? w / 2 : textAlign === 'right' ? w - 2 : 2;
    ctx.fillText(text, drawX, h / 2);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

interface LineFragment {
  text: string;
  rect: DOMRect;
}

function extractTextLines(textNode: Text): LineFragment[] {
  const raw = textNode.nodeValue || '';
  if (!raw || !raw.trim()) return [];

  const range = document.createRange();
  const lines: LineFragment[] = [];

  // Fast check: si le texte tient sur une seule ligne, évite de boucler mot par mot
  range.selectNodeContents(textNode);
  const fullRects = Array.from(range.getClientRects()).filter((r) => r.width > 0.5 && r.height > 0.5);
  if (fullRects.length === 0) return [];

  if (fullRects.length === 1) {
    const trimmed = raw.replace(/\s+/g, ' ').trim();
    if (!trimmed) return [];
    return [{ text: trimmed, rect: fullRects[0] }];
  }

  // Multi-lignes : découpe par tokens (mots + espaces) et regroupe par ligne visuelle
  const tokens: Array<{ start: number; end: number; value: string }> = [];
  const regex = /\S+/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(raw)) !== null) {
    tokens.push({ start: match.index, end: match.index + match[0].length, value: match[0] });
  }

  if (tokens.length === 0) return [];

  let currentWords: string[] = [];
  let lineTop = 0;
  let lineBottom = 0;
  let lineLeft = 0;
  let lineRight = 0;

  for (const tok of tokens) {
    range.setStart(textNode, tok.start);
    range.setEnd(textNode, tok.end);
    const rects = Array.from(range.getClientRects()).filter((r) => r.width > 0.3 && r.height > 0.3);
    if (rects.length === 0) continue;
    const r = rects[0];
    const cy = r.top + r.height / 2;

    if (currentWords.length === 0) {
      currentWords = [tok.value];
      lineTop = r.top;
      lineBottom = r.bottom;
      lineLeft = r.left;
      lineRight = r.right;
    } else {
      const prevCy = (lineTop + lineBottom) / 2;
      const lineH = Math.max(lineBottom - lineTop, r.height);
      if (Math.abs(cy - prevCy) > lineH * 0.45) {
        lines.push({
          text: currentWords.join(' '),
          rect: new DOMRect(lineLeft, lineTop, lineRight - lineLeft, lineBottom - lineTop),
        });
        currentWords = [tok.value];
        lineTop = r.top;
        lineBottom = r.bottom;
        lineLeft = r.left;
        lineRight = r.right;
      } else {
        currentWords.push(tok.value);
        lineTop = Math.min(lineTop, r.top);
        lineBottom = Math.max(lineBottom, r.bottom);
        lineLeft = Math.min(lineLeft, r.left);
        lineRight = Math.max(lineRight, r.right);
      }
    }
  }

  if (currentWords.length > 0) {
    lines.push({
      text: currentWords.join(' '),
      rect: new DOMRect(lineLeft, lineTop, lineRight - lineLeft, lineBottom - lineTop),
    });
  }

  return lines;
}

async function renderSheetAsEditableVectorPdf(
  pdf: jsPDF,
  sheetEl: HTMLElement,
  pageWidthMm: number,
  pageHeightMm: number
): Promise<void> {
  const sheetRect = sheetEl.getBoundingClientRect();
  if (sheetRect.width < 10 || sheetRect.height < 10) {
    throw new Error('Feuille A4 non visible pour export vectoriel.');
  }

  const scaleX = pageWidthMm / sheetRect.width;
  const scaleY = pageHeightMm / sheetRect.height;
  const mmPerPx = (scaleX + scaleY) / 2;

  const toX = (clientX: number) => (clientX - sheetRect.left) * scaleX;
  const toY = (clientY: number) => (clientY - sheetRect.top) * scaleY;
  const toW = (px: number) => px * scaleX;
  const toH = (px: number) => px * scaleY;

  // Fond blanc propre de la feuille A4
  pdf.setFillColor(255, 255, 255);
  pdf.rect(0, 0, pageWidthMm, pageHeightMm, 'F');

  // Collecte ordonnée des calques (arrière-plans, bordures, images, texte natif)
  const bgRects: Array<{
    x: number;
    y: number;
    w: number;
    h: number;
    color: RgbaColor;
    radius: number;
    isTableCell: boolean;
  }> = [];

  const borderLines = new Map<
    string,
    {
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      widthMm: number;
      color: RgbaColor;
    }
  >();

  const registerBorder = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    widthPx: number,
    colorRaw: string,
    styleRaw: string,
    opacity: number
  ) => {
    if (widthPx <= 0.1 || styleRaw === 'none' || styleRaw === 'hidden') return;
    const parsed = parseCssColor(colorRaw);
    if (!parsed || parsed.a <= 0.05) return;
    const blended = blendOverWhite(parsed, opacity);
    // Normalise les extrémités pour éviter les doublons de bordures entre cellules adjacentes
    const rx1 = Math.round(Math.min(x1, x2) * 100) / 100;
    const ry1 = Math.round(Math.min(y1, y2) * 100) / 100;
    const rx2 = Math.round(Math.max(x1, x2) * 100) / 100;
    const ry2 = Math.round(Math.max(y1, y2) * 100) / 100;
    const key = `${rx1}|${ry1}|${rx2}|${ry2}`;
    const widthMm = Math.max(0.12, Math.min(1.2, widthPx * mmPerPx));
    const existing = borderLines.get(key);
    if (!existing || widthMm >= existing.widthMm) {
      borderLines.set(key, { x1, y1, x2, y2, widthMm, color: blended });
    }
  };

  const elements = Array.from(sheetEl.querySelectorAll<HTMLElement>('*'));

  // 1. Arrière-plans et bordures vectorielles
  for (const el of elements) {
    if (isExcludedElement(el)) continue;
    if (el.tagName === 'SVG' || el.closest('svg')) continue;
    if (!isVisiblyRendered(el)) continue;

    const rect = el.getBoundingClientRect();
    if (rect.width < 0.5 || rect.height < 0.5) continue;

    const style = window.getComputedStyle(el);
    const opacity = getEffectiveOpacity(el, sheetEl);
    const isTableCell = el.tagName === 'TD' || el.tagName === 'TH';
    const x = toX(rect.left);
    const y = toY(rect.top);
    const w = toW(rect.width);
    const h = toH(rect.height);

    // Ignore les éléments strictement hors de la feuille A4
    if (x + w < -0.5 || y + h < -0.5 || x > pageWidthMm + 0.5 || y > pageHeightMm + 0.5) {
      continue;
    }

    const bgParsed = parseCssColor(style.backgroundColor);
    if (bgParsed && bgParsed.a > 0.02) {
      const blended = blendOverWhite(bgParsed, opacity);
      if (!isNearWhite(blended)) {
        const radiusPx = parseFloat(style.borderTopLeftRadius || '0') || 0;
        bgRects.push({
          x,
          y,
          w,
          h,
          color: blended,
          radius: Math.min(radiusPx * mmPerPx, w / 2, h / 2),
          isTableCell,
        });
      }
    }

    const btW = parseFloat(style.borderTopWidth || '0') || 0;
    const brW = parseFloat(style.borderRightWidth || '0') || 0;
    const bbW = parseFloat(style.borderBottomWidth || '0') || 0;
    const blW = parseFloat(style.borderLeftWidth || '0') || 0;

    registerBorder(x, y, x + w, y, btW, style.borderTopColor, style.borderTopStyle, opacity);
    registerBorder(x + w, y, x + w, y + h, brW, style.borderRightColor, style.borderRightStyle, opacity);
    registerBorder(x, y + h, x + w, y + h, bbW, style.borderBottomColor, style.borderBottomStyle, opacity);
    registerBorder(x, y, x, y + h, blW, style.borderLeftColor, style.borderLeftStyle, opacity);
  }

  // Dessine d'abord les fonds hors tableau, puis les fonds de cellules de tableau
  for (const r of bgRects.filter((item) => !item.isTableCell)) {
    pdf.setFillColor(r.color.r, r.color.g, r.color.b);
    if (r.radius > 0.25) {
      pdf.roundedRect(r.x, r.y, r.w, r.h, r.radius, r.radius, 'F');
    } else {
      pdf.rect(r.x, r.y, r.w, r.h, 'F');
    }
  }
  for (const r of bgRects.filter((item) => item.isTableCell)) {
    pdf.setFillColor(r.color.r, r.color.g, r.color.b);
    pdf.rect(r.x, r.y, r.w, r.h, 'F');
  }

  // Dessine les bordures vectorielles nettes et dédupliquées
  for (const line of borderLines.values()) {
    pdf.setDrawColor(line.color.r, line.color.g, line.color.b);
    pdf.setLineWidth(line.widthMm);
    pdf.line(line.x1, line.y1, line.x2, line.y2);
  }

  // 2. Médias isolés (Logo <img>, QR code <canvas>, Cachet officiel <svg>)
  const imgNodes = Array.from(sheetEl.querySelectorAll<HTMLImageElement>('img'));
  for (const imgEl of imgNodes) {
    if (isExcludedElement(imgEl) || !isVisiblyRendered(imgEl)) continue;
    const rect = imgEl.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) continue;
    const dataUrl = await renderImgToDataUrl(imgEl);
    if (dataUrl) {
      pdf.addImage(dataUrl, 'PNG', toX(rect.left), toY(rect.top), toW(rect.width), toH(rect.height), undefined, 'FAST');
    }
  }

  const canvasNodes = Array.from(sheetEl.querySelectorAll<HTMLCanvasElement>('canvas'));
  for (const canvasEl of canvasNodes) {
    if (isExcludedElement(canvasEl) || !isVisiblyRendered(canvasEl)) continue;
    const rect = canvasEl.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) continue;
    try {
      const dataUrl = canvasEl.toDataURL('image/png');
      pdf.addImage(dataUrl, 'PNG', toX(rect.left), toY(rect.top), toW(rect.width), toH(rect.height), undefined, 'FAST');
    } catch {
      // ignore tainted canvas
    }
  }

  const svgNodes = Array.from(sheetEl.querySelectorAll<SVGSVGElement>('svg'));
  for (const svgEl of svgNodes) {
    if (isExcludedElement(svgEl) || !isVisiblyRendered(svgEl)) continue;
    // Ignore les sous-SVG imbriqués
    if (svgEl.parentElement && svgEl.parentElement.closest('svg')) continue;
    const rect = svgEl.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) continue;
    const rotation = getRotationRadians(svgEl, sheetEl);
    const opacity = getEffectiveOpacity(svgEl, sheetEl);
    // Calcule les dimensions non tournées si le cachet est légèrement incliné
    const attrW = parseFloat(svgEl.getAttribute('width') || '0');
    const attrH = parseFloat(svgEl.getAttribute('height') || '0');
    const renderW = attrW > 0 && Math.abs(rotation) > 0.002 ? attrW : rect.width;
    const renderH = attrH > 0 && Math.abs(rotation) > 0.002 ? attrH : rect.height;
    const rendered = await renderSvgToDataUrl(svgEl, renderW, renderH, rotation, opacity);
    if (rendered) {
      pdf.addImage(
        rendered.dataUrl,
        'PNG',
        toX(rect.left),
        toY(rect.top),
        toW(rect.width),
        toH(rect.height),
        undefined,
        'FAST'
      );
    }
  }

  // Zone d'impression réelle (respecte strictement les marges CSS / padding 1.27cm de la feuille A4)
  const sheetStyle = window.getComputedStyle(sheetEl);
  const printLeftMm = Math.max(0, (parseFloat(sheetStyle.paddingLeft || '0') || 0) * scaleX);
  const printRightMm = Math.min(
    pageWidthMm,
    pageWidthMm - Math.max(0, (parseFloat(sheetStyle.paddingRight || '0') || 0) * scaleX)
  );
  const printTopMm = Math.max(0, (parseFloat(sheetStyle.paddingTop || '0') || 0) * scaleY);
  const printBottomMm = Math.min(
    pageHeightMm,
    pageHeightMm - Math.max(0, (parseFloat(sheetStyle.paddingBottom || '0') || 0) * scaleY)
  );

  // Calcule la fin horizontale réelle du tableau principal s'il est présent dans la zone d'impression
  const mainTable = sheetEl.querySelector<HTMLTableElement>('table');
  const mainTableRect = mainTable ? mainTable.getBoundingClientRect() : null;
  const tableRightMm =
    mainTableRect && mainTableRect.width > 10
      ? Math.min(printRightMm, toX(mainTableRect.right))
      : printRightMm;

  // 3. Texte natif PDF (100% sélectionnable, vectoriel et modifiable dans Word, Acrobat, LibreOffice, etc.)
  pdf.setFont('helvetica', 'normal');

  const drawTextLine = (
    rawText: string,
    rect: DOMRect,
    style: CSSStyleDeclaration,
    opacity: number,
    explicitAlign?: 'left' | 'center' | 'right',
    maxRightBoundMm: number = printRightMm,
    maxLeftBoundMm: number = printLeftMm,
    clampToCell: boolean = false
  ) => {
    const cleaned = normalizePdfText(rawText).trim();
    if (!cleaned) return;

    const fontSizePx = parseFloat(style.fontSize || '12') || 12;
    const fontSizeMm = fontSizePx * mmPerPx;
    let fontSizePt = Math.max(4.5, fontSizeMm * PT_PER_MM);
    const textColorParsed = parseCssColor(style.color) || { r: 0, g: 0, b: 0, a: 1 };
    const textColor = blendOverWhite(textColorParsed, opacity);

    if (hasArabicScript(cleaned)) {
      const canvasAlign: CanvasTextAlign =
        explicitAlign === 'center' ? 'center' : explicitAlign === 'left' ? 'left' : 'right';
      const dataUrl = renderArabicTextToDataUrl(
        cleaned,
        fontSizePx,
        style.fontWeight,
        textColor,
        rect.width,
        rect.height,
        canvasAlign
      );
      if (dataUrl) {
        pdf.addImage(
          dataUrl,
          'PNG',
          toX(rect.left) - 0.5,
          toY(rect.top) - 0.3,
          toW(rect.width) + 1,
          toH(rect.height) + 0.6,
          undefined,
          'FAST'
        );
      }
      return;
    }

    const pdfSafe = sanitizeForWinAnsi(cleaned);
    if (!pdfSafe) return;

    const fontStyle = getFontStyle(style.fontWeight, style.fontStyle);
    pdf.setFont('helvetica', fontStyle);
    pdf.setFontSize(fontSizePt);
    pdf.setTextColor(textColor.r, textColor.g, textColor.b);

    const align: 'left' | 'center' | 'right' = explicitAlign || 'left';
    let x = toX(rect.left);
    let maxWidthMm = Math.max(1, maxRightBoundMm - maxLeftBoundMm);

    if (align === 'center') {
      x = Math.min(maxRightBoundMm, Math.max(maxLeftBoundMm, toX(rect.left + rect.width / 2)));
      maxWidthMm = Math.max(1, 2 * Math.min(x - maxLeftBoundMm, maxRightBoundMm - x));
    } else if (align === 'right') {
      // Aligne exactement sur le bord droit du texte (ou de la fin horizontale du tableau / zone d'impression)
      x = Math.min(maxRightBoundMm, Math.max(maxLeftBoundMm, toX(rect.right)));
      maxWidthMm = Math.max(1, x - maxLeftBoundMm);
    } else {
      x = Math.max(maxLeftBoundMm, Math.min(maxRightBoundMm, toX(rect.left)));
      maxWidthMm = Math.max(1, maxRightBoundMm - x);
    }

    // Réduit légèrement la taille Helvetica uniquement si le texte dépasse sa cellule ou la zone d'impression
    const renderedWidthMm = pdf.getTextWidth(pdfSafe);
    if ((clampToCell || renderedWidthMm > maxWidthMm) && renderedWidthMm > maxWidthMm) {
      const ratio = Math.max(0.55, maxWidthMm / renderedWidthMm);
      fontSizePt = Math.max(4.5, fontSizePt * ratio);
      pdf.setFontSize(fontSizePt);
    }

    // Centre verticalement la ligne sur sa boîte mesurée (baseline Helvetica ~ +0.33 * fontSize)
    const centerY = Math.min(printBottomMm, Math.max(printTopMm, toY(rect.top + rect.height / 2)));
    const baselineY = centerY + (fontSizePt / PT_PER_MM) * 0.33;

    pdf.text(pdfSafe, x, baselineY, {
      align,
      baseline: 'alphabetic',
    });
  };

  const resolveAlign = (textAlign: string): 'left' | 'center' | 'right' => {
    const normalized = (textAlign || '').trim().toLowerCase();
    if (normalized === 'center') return 'center';
    if (normalized === 'right' || normalized === 'end') return 'right';
    return 'left';
  };

  // Parcours des champs <input> / <textarea> visibles s'il y en a en cours d'édition
  const inputs = Array.from(sheetEl.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea'));
  for (const input of inputs) {
    if (isExcludedElement(input) || !isVisiblyRendered(input)) continue;
    const val = (input.value || '').trim();
    if (!val) continue;
    const rect = input.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) continue;
    const style = window.getComputedStyle(input);
    const opacity = getEffectiveOpacity(input, sheetEl);
    const align = resolveAlign(style.textAlign);
    const cellEl = input.closest('td, th');
    const cellRect = cellEl ? cellEl.getBoundingClientRect() : null;
    const leftBound = cellRect ? Math.max(printLeftMm, toX(cellRect.left) + 0.3) : printLeftMm;
    const rightBound = cellRect
      ? Math.min(printRightMm, toX(cellRect.right) - 0.3)
      : align === 'right'
        ? tableRightMm
        : printRightMm;
    drawTextLine(val, rect, style, opacity, align, rightBound, leftBound, Boolean(cellRect));
  }

  // Parcours de tous les nœuds texte via TreeWalker
  const walker = document.createTreeWalker(sheetEl, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (!parent) return NodeFilter.FILTER_REJECT;
      if (isExcludedElement(parent)) return NodeFilter.FILTER_REJECT;
      if (parent.closest('svg')) return NodeFilter.FILTER_REJECT;
      if (!isVisiblyRendered(parent)) return NodeFilter.FILTER_REJECT;
      if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  let currentNode: Node | null;
  while ((currentNode = walker.nextNode())) {
    const textNode = currentNode as Text;
    const parent = textNode.parentElement;
    if (!parent) continue;

    const style = window.getComputedStyle(parent);
    const opacity = getEffectiveOpacity(parent, sheetEl);
    const align = resolveAlign(style.textAlign);
    const cellEl = parent.closest('td, th');
    const cellRect = cellEl ? cellEl.getBoundingClientRect() : null;
    const leftBound = cellRect ? Math.max(printLeftMm, toX(cellRect.left) + 0.25) : printLeftMm;
    const rightBound = cellRect
      ? Math.min(printRightMm, toX(cellRect.right) - 0.25)
      : align === 'right'
        ? tableRightMm
        : printRightMm;
    const lines = extractTextLines(textNode);

    for (const line of lines) {
      const x = toX(line.rect.left);
      const y = toY(line.rect.top);
      const w = toW(line.rect.width);
      const h = toH(line.rect.height);
      if (x + w < -1 || y + h < -1 || x > pageWidthMm + 1 || y > pageHeightMm + 1) continue;

      drawTextLine(line.text, line.rect, style, opacity, align, rightBound, leftBound, Boolean(cellRect));
    }
  }
}

async function captureSheetFallback(
  el: HTMLElement,
  scale: number
): Promise<HTMLCanvasElement> {
  return html2canvas(el, {
    scale,
    useCORS: true,
    logging: false,
    backgroundColor: '#ffffff',
    windowWidth: el.scrollWidth,
    windowHeight: el.scrollHeight,
    ignoreElements: (element: Element) => isExcludedElement(element),
  });
}

export async function exportDirectPdf({
  orientation,
  filename = 'EH_Ain_El_Turck_Planning.pdf',
  onProgress,
  targetSheetId,
  targetSheetIndices,
  customElements,
}: DirectPdfExportOptions): Promise<void> {
  const isLandscape = orientation === 'landscape';
  let elements: HTMLElement[] = [];

  if (customElements && customElements.length > 0) {
    elements = customElements;
  } else if (targetSheetId) {
    const exact = document.getElementById(targetSheetId);
    if (exact) {
      elements = [exact];
    } else {
      const matched = Array.from(
        document.querySelectorAll<HTMLElement>(`[id^="${targetSheetId}"]`)
      );
      if (matched.length > 0) {
        elements = matched;
      } else {
        const queried = document.querySelector<HTMLElement>(`#${targetSheetId}`);
        if (queried) elements = [queried];
      }
    }
  } else {
    const selector = isLandscape ? '.a4-landscape-sheet' : '.a4-portrait-sheet';
    elements = Array.from(document.querySelectorAll<HTMLElement>(selector));
    if (targetSheetIndices && targetSheetIndices.length > 0) {
      elements = targetSheetIndices
        .map((idx) => elements[idx])
        .filter((el): el is HTMLElement => Boolean(el));
    }
  }

  if (elements.length === 0) {
    throw new Error('Aucune feuille A4 trouvée pour la génération du PDF.');
  }

  const pdf = new jsPDF({
    orientation: isLandscape ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  pdf.setProperties({
    title: filename.replace(/\.pdf$/i, ''),
    subject: 'Planning & Tableau d’Activité — PDF vectoriel modifiable',
    author: "E.H. Aïn El Türck — Service de Rhumatologie",
    creator: "E.H. Aïn El Türck",
  });

  const pageWidth = isLandscape ? 297 : 210;
  const pageHeight = isLandscape ? 210 : 297;

  // Neutralise le zoom d'écran pour obtenir des mesures mm exactes à l'échelle 1:1
  const zoomEls = Array.from(document.querySelectorAll<HTMLElement>('.pdf-print-zoom'));
  const zoomSnapshots = zoomEls.map((el) => ({
    el,
    transform: el.style.transform,
    width: el.style.width,
    minWidth: el.style.minWidth,
    transition: el.style.transition,
  }));
  const stageEl = document.querySelector<HTMLElement>('.pdf-print-stage');
  const stageSnapshot = stageEl
    ? {
        el: stageEl,
        overflowX: stageEl.style.overflowX,
        justifyContent: stageEl.style.justifyContent,
      }
    : null;

  zoomEls.forEach((el) => {
    el.style.transform = 'none';
    el.style.width = 'auto';
    el.style.minWidth = '0';
    el.style.transition = 'none';
  });
  if (stageEl) {
    stageEl.style.overflowX = 'visible';
    stageEl.style.justifyContent = 'center';
  }

  // Active le mode strict d'export PDF (masque immédiatement tous les boutons/barres .no-print avant mesure)
  document.body.classList.add('is-exporting-pdf');
  await new Promise((r) => setTimeout(r, 80));

  try {
    for (let i = 0; i < elements.length; i++) {
      if (onProgress) {
        onProgress(i + 1, elements.length);
      }

      if (i > 0) {
        pdf.addPage('a4', isLandscape ? 'landscape' : 'portrait');
      }

      const el = elements[i];
      try {
        await renderSheetAsEditableVectorPdf(pdf, el, pageWidth, pageHeight);
      } catch (vectorErr) {
        console.warn('Vector PDF export fallback to raster:', vectorErr);
        let canvas: HTMLCanvasElement;
        try {
          canvas = await captureSheetFallback(el, 2);
        } catch {
          canvas = await captureSheetFallback(el, 1);
        }
        const imgData = canvas.toDataURL('image/jpeg', 0.95);
        pdf.addImage(imgData, 'JPEG', 0, 0, pageWidth, pageHeight, undefined, 'FAST');
      }
    }
  } finally {
    document.body.classList.remove('is-exporting-pdf');

    zoomSnapshots.forEach(({ el, transform, width, minWidth, transition }) => {
      el.style.transform = transform;
      el.style.width = width;
      el.style.minWidth = minWidth;
      el.style.transition = transition;
    });
    if (stageSnapshot) {
      stageSnapshot.el.style.overflowX = stageSnapshot.overflowX;
      stageSnapshot.el.style.justifyContent = stageSnapshot.justifyContent;
    }
  }

  pdf.save(filename);
}
