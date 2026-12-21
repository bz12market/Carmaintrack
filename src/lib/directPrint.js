// Impressão direta na impressora de etiquetas, sem a janela de impressão do
// browser. Usa o QZ Tray (https://qz.io), um programa gratuito instalado no
// computador da oficina que recebe os pedidos da app e os envia para a
// impressora escolhida. A configuração é por computador (localStorage).
import { toCanvas } from "html-to-image";
import { api } from "./db.js";
import { t } from "./i18n.js";

const KEY = "carmaintrack-print";
const DEFAULTS = { enabled: false, printer: "", dpi: 203 };

export function readPrintPrefs() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY)) };
  } catch {
    return DEFAULTS;
  }
}

export function savePrintPrefs(prefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    /* ignora */
  }
}

/** A impressão direta está ligada e tem impressora escolhida. */
export const directPrintReady = (prefs = readPrintPrefs()) => prefs.enabled && !!prefs.printer;

let qzLoaded = null;

async function loadQz() {
  // Nos testes automáticos é injetado um QZ simulado.
  if (typeof window !== "undefined" && window.__carmaintrackQz) return window.__carmaintrackQz;
  if (!qzLoaded)
    qzLoaded = import("qz-tray").then(({ default: qz }) => {
      // Certificado e assinatura vêm do servidor (api/qz-cert e api/qz-sign).
      // Sem certificado configurado, o QZ Tray pede autorização ao ligar.
      qz.security.setCertificatePromise((resolve) =>
        fetch("/api/qz-cert")
          .then((r) => (r.ok ? r.text() : ""))
          .then(resolve, () => resolve(""))
      );
      qz.security.setSignatureAlgorithm("SHA512");
      qz.security.setSignaturePromise((toSign) => (resolve) =>
        api("qz-sign", { request: toSign })
          .then((r) => resolve(r.signature || ""))
          .catch(() => resolve(""))
      );
      return qz;
    });
  return qzLoaded;
}

/** Liga ao QZ Tray (se ainda não estiver ligado) e devolve o objeto qz. */
export async function connectQz() {
  const qz = await loadQz();
  if (!qz.websocket.isActive()) {
    try {
      await qz.websocket.connect({ retries: 1, delay: 1 });
    } catch {
      throw new Error(
        t("Não foi possível ligar ao QZ Tray. Confirme que está instalado e aberto neste computador (ícone junto ao relógio).")
      );
    }
  }
  return qz;
}

export async function listPrinters() {
  const qz = await connectQz();
  const found = await qz.printers.find();
  return Array.isArray(found) ? found : [found].filter(Boolean);
}

/** Roda uma imagem PNG (data URL) 90° no sentido dos ponteiros do relógio. */
async function rotate90(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalHeight;
  canvas.height = img.naturalWidth;
  const ctx = canvas.getContext("2d");
  ctx.translate(canvas.width, 0);
  ctx.rotate(Math.PI / 2);
  ctx.drawImage(img, 0, 0);
  return canvas.toDataURL("image/png");
}

const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    if (!src.startsWith("data:")) img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });

/** Cinzento com mais contraste (como o filtro CSS das etiquetas a preto e branco). */
function grayscale(img, w, h) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  const ctx = c.getContext("2d");
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const d = ctx.getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < d.data.length; i += 4) {
    const y = 0.299 * d.data[i] + 0.587 * d.data[i + 1] + 0.114 * d.data[i + 2];
    const v = Math.max(0, Math.min(255, (y - 128) * 1.4 + 128));
    d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
  }
  ctx.putImageData(d, 0, 0);
  return c;
}

/**
 * O Safari (iPhone, iPad, Mac) muitas vezes não desenha as <img> quando a
 * etiqueta é convertida em imagem: o QR saía em branco. Por isso, depois da
 * conversão, cada imagem (QR e logótipo) é desenhada outra vez por cima, no
 * sítio e com o tamanho que tem na etiqueta.
 */
async function redrawImages(canvas, node, scale) {
  const ctx = canvas.getContext("2d");
  const box = node.getBoundingClientRect();
  for (const el of node.querySelectorAll("img")) {
    if (!el.getAttribute("src")) continue;
    let img;
    try {
      img = await loadImage(el.currentSrc || el.src);
    } catch {
      continue; // fica como o html-to-image a desenhou
    }
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    // object-fit: contain (o QR é quadrado, por isso dá o mesmo).
    const k = Math.min(r.width / img.naturalWidth, r.height / img.naturalHeight);
    const dw = img.naturalWidth * k;
    const dh = img.naturalHeight * k;
    const left = cs.objectPosition.startsWith("0%") || cs.objectPosition.startsWith("left");
    const x = (r.left - box.left + (left ? 0 : (r.width - dw) / 2)) * scale;
    const y = (r.top - box.top + (r.height - dh) / 2) * scale;
    const isQr = el.alt === "QR";
    ctx.imageSmoothingEnabled = !isQr;
    let source = img;
    if (!isQr && cs.filter.includes("grayscale")) {
      try {
        source = grayscale(img, dw * scale, dh * scale);
      } catch {
        source = img; // sem CORS não dá para ler os pixéis
      }
    }
    if (isQr) {
      // Fundo branco por baixo do QR, caso o html-to-image o tenha falhado.
      ctx.fillStyle = "#fff";
      ctx.fillRect(x, y, dw * scale, dh * scale);
    }
    ctx.drawImage(source, x, y, dw * scale, dh * scale);
  }
  ctx.imageSmoothingEnabled = true;
}

/**
 * Converte etiquetas já desenhadas na página em imagens PNG (base64) à
 * resolução da impressora. Com `rotate`, cada imagem é rodada 90° (desenho
 * vertical num rolo horizontal, ou o contrário).
 */
export async function labelsToImages(nodes, dpi, rotate = false) {
  const scale = dpi / 96;
  const images = [];
  for (const node of nodes) {
    const canvas = await toCanvas(node, { pixelRatio: scale, backgroundColor: "#ffffff", skipFonts: true, cacheBust: false });
    await redrawImages(canvas, node, canvas.width / node.getBoundingClientRect().width);
    let url = canvas.toDataURL("image/png");
    if (rotate) url = await rotate90(url);
    images.push(url.slice(url.indexOf(",") + 1));
  }
  return images;
}

/** Espera que os QR das etiquetas estejam desenhados (são gerados de forma assíncrona). */
export async function waitForLabels(container, timeout = 4000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const labels = [...container.querySelectorAll(".carmaintrack-label")];
    // Prontas quando o QR e o logótipo (já sem margens) estão carregados.
    const ready =
      labels.length > 0 &&
      labels.every((l) => {
        const img = l.querySelector('img[alt="QR"]');
        const logoBox = l.querySelector(".label-logo-box");
        const logo = logoBox && logoBox.querySelector("img");
        const ok = (i) => i && i.complete && i.naturalWidth > 0;
        return ok(img) && (!logoBox || ok(logo));
      });
    if (ready) return labels;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(t("As etiquetas não ficaram prontas a tempo. Tente de novo."));
}

/**
 * Envia as etiquetas (nós .carmaintrack-label) diretamente para a impressora
 * configurada. Cada etiqueta é uma página do tamanho exato da etiqueta no rolo
 * (`size`); com `rotate`, o desenho é rodado 90° para caber nela.
 */
export async function printLabelsDirect(nodes, { size, mode, copies = 1, rotate = false }) {
  const prefs = readPrintPrefs();
  if (!prefs.printer) throw new Error(t("Escolha a impressora de etiquetas em Personalizar → Impressão direta."));
  const qz = await connectQz();
  const images = await labelsToImages(nodes, prefs.dpi, rotate);
  const config = qz.configs.create(prefs.printer, {
    size: { width: size.w, height: size.h },
    units: "mm",
    margins: 0,
    scaleContent: true,
    rasterize: true,
    colorType: mode === "mono" ? "blackwhite" : "color",
    copies,
    jobName: "Carmaintrack - etiquetas",
  });
  await qz.print(
    config,
    images.map((data) => ({ type: "pixel", format: "image", flavor: "base64", data }))
  );
  return { printer: prefs.printer, count: images.length * copies };
}
