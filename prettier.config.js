/** @type {import("prettier").Config} */
const config = {
	useTabs: true,
	singleQuote: true,
	trailingComma: 'none',
	printWidth: 100,
	plugins: [
		"@ianvs/prettier-plugin-sort-imports",
		'prettier-plugin-svelte'
	],
	overrides: [{ files: '*.svelte', options: { parser: 'svelte' } }],
	objectWrap: "collapse",
	importOrder: [
		"<BUILTIN_MODULES>",
		"<THIRD_PARTY_MODULES>",
		"",
		"^\\$(app|lib|env|service-worker)(/|$)",
		"",
		"^.*\\.(css|scss|sass|less)$",
		"",
		"^@(atoms|molecules|organisms|db|server|utils)(/|$)",
		"",
		"^[.]"
	],
	importOrderSafeSideEffects: [
		"^.*\\.(css|scss|sass|less)$"
	]
};

export default config;
