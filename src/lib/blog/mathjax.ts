/**
 * Build-time TeX → SVG renderer using MathJax 4 source modules.
 * Runs only inside Velite's Node build; the browser receives pre-rendered SVG.
 */

import { MathJaxNewcmFont } from "@mathjax/mathjax-newcm-font/mjs/svg.js";
import { liteAdaptor } from "@mathjax/src/js/adaptors/liteAdaptor.js";
import { RegisterHTMLHandler } from "@mathjax/src/js/handlers/html.js";
import { TeX } from "@mathjax/src/js/input/tex.js";
import { mathjax } from "@mathjax/src/js/mathjax.js";
import { SVG } from "@mathjax/src/js/output/svg.js";

import "@mathjax/src/js/input/tex/action/ActionConfiguration.js";
import "@mathjax/src/js/input/tex/ams/AmsConfiguration.js";
import "@mathjax/src/js/input/tex/amscd/AmsCdConfiguration.js";
import "@mathjax/src/js/input/tex/autoload/AutoloadConfiguration.js";
import "@mathjax/src/js/input/tex/bbox/BboxConfiguration.js";
import "@mathjax/src/js/input/tex/boldsymbol/BoldsymbolConfiguration.js";
import "@mathjax/src/js/input/tex/braket/BraketConfiguration.js";
import "@mathjax/src/js/input/tex/bussproofs/BussproofsConfiguration.js";
import "@mathjax/src/js/input/tex/cancel/CancelConfiguration.js";
import "@mathjax/src/js/input/tex/cases/CasesConfiguration.js";
import "@mathjax/src/js/input/tex/centernot/CenternotConfiguration.js";
import "@mathjax/src/js/input/tex/color/ColorConfiguration.js";
import "@mathjax/src/js/input/tex/configmacros/ConfigMacrosConfiguration.js";
import "@mathjax/src/js/input/tex/empheq/EmpheqConfiguration.js";
import "@mathjax/src/js/input/tex/enclose/EncloseConfiguration.js";
import "@mathjax/src/js/input/tex/extpfeil/ExtpfeilConfiguration.js";
import "@mathjax/src/js/input/tex/gensymb/GensymbConfiguration.js";
import "@mathjax/src/js/input/tex/html/HtmlConfiguration.js";
import "@mathjax/src/js/input/tex/mathtools/MathtoolsConfiguration.js";
import "@mathjax/src/js/input/tex/mhchem/MhchemConfiguration.js";
import "@mathjax/src/js/input/tex/newcommand/NewcommandConfiguration.js";
import "@mathjax/src/js/input/tex/noundefined/NoUndefinedConfiguration.js";
import "@mathjax/src/js/input/tex/physics/PhysicsConfiguration.js";
import "@mathjax/src/js/input/tex/require/RequireConfiguration.js";
import "@mathjax/src/js/input/tex/setoptions/SetOptionsConfiguration.js";
import "@mathjax/src/js/input/tex/tagformat/TagFormatConfiguration.js";
import "@mathjax/src/js/input/tex/textcomp/TextcompConfiguration.js";
import "@mathjax/src/js/input/tex/textmacros/TextMacrosConfiguration.js";
import "@mathjax/src/js/input/tex/unicode/UnicodeConfiguration.js";
import "@mathjax/src/js/input/tex/units/UnitsConfiguration.js";
import "@mathjax/src/js/input/tex/upgreek/UpgreekConfiguration.js";
import "@mathjax/src/js/input/tex/verb/VerbConfiguration.js";

const PACKAGES = [
	"base",
	"action",
	"ams",
	"amscd",
	"autoload",
	"bbox",
	"boldsymbol",
	"braket",
	"bussproofs",
	"cancel",
	"cases",
	"centernot",
	"color",
	"configmacros",
	"empheq",
	"enclose",
	"extpfeil",
	"gensymb",
	"html",
	"mathtools",
	"mhchem",
	"newcommand",
	"noundefined",
	"physics",
	"require",
	"setoptions",
	"tagformat",
	"textcomp",
	"textmacros",
	"unicode",
	"units",
	"upgreek",
	"verb",
];

Object.assign(globalThis, { MathJaxNewcmFont });
mathjax.asyncLoad = async (name: string) => {
	const module = await import(name);
	return module.default ?? module;
};

// The newcm SVG font has no legacy PUA mhchem glyphs; map mhchem arrows to standard TeX arrows.
const TEX_MACROS = {
	mhchemlongleftarrow: "\\longleftarrow",
	mhchemlongrightarrow: "\\longrightarrow",
	mhchemlongleftrightarrow: "\\longleftrightarrow",
	mhchemlongrightleftharpoons: "\\rightleftharpoons",
	mhchemlongRightleftharpoons: "\\Rightleftharpoons",
	mhchemlongLeftrightharpoons: "\\Leftrightharpoons",
	mhchemlongleftrightarrows: "\\leftrightarrows",
	mhchemrightarrow: "\\rightarrow",
	mhchemleftarrow: "\\leftarrow",
	mhchemleftrightarrow: "\\leftrightarrow",
};

const adaptor = liteAdaptor();
RegisterHTMLHandler(adaptor);
const texInput = new TeX({ packages: PACKAGES, macros: TEX_MACROS });
const svgOutput = new SVG({ fontCache: "local" });
const document = mathjax.document("", { InputJax: texInput, OutputJax: svgOutput });
const cache = new Map<string, string>();

/** MathJax's SVG output is self-contained (glyph paths are cached inline). */
export async function renderLatexToSvg(tex: string, display: boolean): Promise<string> {
	const key = `${display ? "d" : "i"}:${tex}`;
	const cached = cache.get(key);
	if (cached !== undefined) return cached;
	const node = await document.convertPromise(tex, { display });
	const markup = adaptor.outerHTML(node);
	cache.set(key, markup);
	return markup;
}
