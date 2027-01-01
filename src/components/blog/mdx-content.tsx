"use client";

import { createElement, useMemo } from "react";
import { Fragment, jsx, jsxs } from "react/jsx-runtime";
import { mdxComponents } from "./mdx-components";

interface MdxModule {
	default: (props: { components: typeof mdxComponents }) => React.ReactNode;
}

type MdxFunction = (runtime: {
	Fragment: typeof Fragment;
	jsx: typeof jsx;
	jsxs: typeof jsxs;
}) => MdxModule;

function evaluateMdx(code: string): MdxModule {
	const run = new Function(code) as MdxFunction;
	return run({ Fragment, jsx, jsxs });
}

/**
 * Execute Velite's compiled function-body MDX once and render it with the
 * shared component registry. No MDX compiler ships to the browser.
 */
export function MdxContent({ code }: { code: string }) {
	const Content = useMemo(() => evaluateMdx(code).default, [code]);
	return createElement(Content, { components: mdxComponents });
}
