import obsidianmd from 'eslint-plugin-obsidianmd';
import globals from 'globals';
import { globalIgnores, defineConfig } from 'eslint/config';

export default defineConfig(
	globalIgnores([
		'node_modules',
		'dist',
		'esbuild.config.mjs',
		'version-bump.mjs',
		'scripts/check-versions.mjs',
		'versions.json',
		'main.js',
		// The wiki vault's own copy of the plugin build (git-ignored). The wiki has no other scripts.
		'docs/**/*.js',
		'package.json',
		'package-lock.json',
		'tsconfig.json',
		'vitest.config.ts',
		'dev.local.json',
		'dev.local.example.json',
	]),
	{
		languageOptions: {
			globals: {
				...globals.browser,
			},
			parserOptions: {
				projectService: {
					allowDefaultProject: ['eslint.config.mts', 'manifest.json'],
				},
				tsconfigRootDir: import.meta.dirname,
				extraFileExtensions: ['.json'],
			},
		},
	},
	...obsidianmd.configs.recommended,
	{
		// Core logic stays pure so it can be unit tested without Obsidian.
		files: ['src/core/**/*.ts'],
		rules: {
			'no-restricted-imports': [
				'error',
				{ paths: [{ name: 'obsidian', message: 'src/core must not import from obsidian.' }] },
			],
		},
	},
	{
		// ADO (Azure DevOps) is an acronym, as in the plugin's own name: keep it in capitals in UI text.
		// Azure DevOps is a name, and Prepare is the button and commands the prompts talk about.
		rules: {
			'obsidianmd/ui/sentence-case': [
				'warn',
				{ acronyms: ['ADO'], brands: ['Azure DevOps', 'Obsidian', 'Git', 'Markdown'], ignoreWords: ['Prepare'] },
			],
		},
	},
);
