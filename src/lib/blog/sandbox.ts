export interface SandboxTheme {
	dark: boolean;
	page: string;
	panel: string;
	ink: string;
	ink2: string;
	ink3: string;
	ember: string;
	line: string;
}

export const SANDBOX_THEME_LIGHT: SandboxTheme = {
	dark: false,
	page: "#f8faf9",
	panel: "#ffffff",
	ink: "#193347",
	ink2: "#496174",
	ink3: "#607485",
	ember: "#146286",
	line: "#d7dee5",
};

export const SANDBOX_THEME_DARK: SandboxTheme = {
	dark: true,
	page: "#101c2c",
	panel: "#18283a",
	ink: "#edf1f6",
	ink2: "#bdccdc",
	ink3: "#99aec4",
	ember: "#ffd58c",
	line: "#33465b",
};

export const SANDBOX_HEIGHT_MESSAGE = "tinyroom-sandbox-height";

/**
 * Wrap a fragment of HTML/SVG/JS in a self-contained document.
 * It runs inside a sandboxed iframe (scripts allowed, unique opaque origin),
 * so styles and scripts can never touch the reading page.
 */
export function buildSandboxDocument(code: string, theme: SandboxTheme, token: string): string {
	const scheme = theme.dark ? "dark" : "light";
	return `<!doctype html>
<html lang="zh-CN" style="color-scheme:${scheme}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>
:root{--page:${theme.page};--panel:${theme.panel};--ink:${theme.ink};--ink-2:${theme.ink2};--ink-3:${theme.ink3};--ember:${theme.ember};--line:${theme.line};color-scheme:${scheme}}
*{box-sizing:border-box}
html,body{margin:0;padding:0;background:transparent;overflow:hidden}
body{padding:18px 20px;font-family:Inter,"Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif;font-size:14px;line-height:1.65;color:var(--ink);overflow-wrap:break-word}
a{color:var(--ember);text-decoration-thickness:1px;text-underline-offset:3px}
button,input,select,textarea{font:inherit;color:inherit}
button{cursor:pointer}
pre,code{font-family:"JetBrains Mono",ui-monospace,Menlo,monospace;font-size:12.5px}
pre{overflow:auto;line-height:1.6}
svg{display:block;max-width:100%;height:auto}
*{scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--ink-3) 45%,transparent) transparent}
@supports selector(::-webkit-scrollbar){*{scrollbar-width:auto;scrollbar-color:auto}}
*::-webkit-scrollbar{width:8px;height:8px}
*::-webkit-scrollbar-track{background:transparent}
*::-webkit-scrollbar-button{display:none;width:0;height:0}
*::-webkit-scrollbar-thumb{border:2px solid transparent;border-radius:999px;background:color-mix(in srgb,var(--ink-3) 45%,transparent);background-clip:content-box}
*::-webkit-scrollbar-thumb:hover{background:var(--ember);background-clip:content-box}
::selection{background:color-mix(in srgb,var(--ember) 24%,transparent)}
</style>
</head>
<body>
${code}
<script>
(() => {
  const id = ${JSON.stringify(token)};
  const notify = () => {
    const height = Math.ceil(document.body.scrollHeight);
    parent.postMessage({ type: ${JSON.stringify(SANDBOX_HEIGHT_MESSAGE)}, id, height }, "*");
  };
  if ("ResizeObserver" in window) {
    new ResizeObserver(notify).observe(document.body);
  }
  addEventListener("load", notify);
  addEventListener("resize", notify);
  requestAnimationFrame(notify);
})();
</script>
</body>
</html>`;
}
