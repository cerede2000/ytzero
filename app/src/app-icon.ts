import { Resvg } from "@resvg/resvg-js";

function normalizeColor(color: string): string {
  return /^#[\da-f]{6}$/i.test(color) ? color : "#0a5fff";
}

export function createAppIconSvg(color: string, installIcon = false): string {
  const bg = normalizeColor(color);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
    <rect width="512" height="512"${installIcon ? "" : ' rx="112"'} fill="${bg}"/>
    <rect x="96" y="146" width="320" height="220" rx="52" fill="#fff"/>
    <rect x="104" y="154" width="304" height="204" rx="44" fill="#f00"/>
    <polygon points="224,196 224,316 320,256" fill="#fff"/>
  </svg>`;
}

export function createAppIconPng(color: string, size: number): Uint8Array<ArrayBuffer> {
  const rendered = new Resvg(createAppIconSvg(color, true), {
    fitTo: { mode: "width", value: size },
  }).render().asPng();
  // resvg's public type permits SharedArrayBuffer, while Hono expects an
  // ArrayBuffer-backed view. Copying also makes the response own its bytes.
  return new Uint8Array(rendered);
}
