import { defineConfig } from '@docmd/core';
import pkg from '../package.json' with { type: 'json' };

const { version } = pkg;
const repository = pkg.homepage.replace(/#.*$/, '');
const title = 'CVS Vehicle Testing Management';

const builtAt = new Date().toLocaleString('en-GB', {
	dateStyle: 'long',
	timeStyle: 'short',
	timeZone: 'Europe/London',
});

export default defineConfig({
	title,
	url: process.env.DOCMD_SITE_URL || 'http://localhost:3000',
	src: '.',
	out: 'build',
	logo: {
		light: 'assets/logo.svg',
		dark: 'assets/logo-dark.svg',
		alt: 'Driver and Vehicle Standards Agency',
	},
	favicon: 'assets/favicon.ico',
	theme: {
		customCss: ['assets/css/custom.css'],
		customJs: ['assets/js/mermaid-size.js'],
	},
	// Without an explicit list docmd orders the sidebar alphabetically.
	navigation: [
		{ title: 'Overview', path: '/' },
		{
			title: 'Business',
			collapsible: false,
			children: [
				{ title: 'What VTM is for', path: '/business/overview' },
				{ title: 'Users and roles', path: '/business/users-and-roles' },
				{ title: 'User journeys', path: '/business/journeys' },
				{ title: 'Technical records', path: '/business/technical-records' },
				{ title: 'Batch create', path: '/business/batch-create' },
				{ title: 'Test records', path: '/business/test-records' },
				{ title: 'Reference data', path: '/business/reference-data' },
				{ title: 'Glossary', path: '/business/glossary' },
			],
		},
		{
			title: 'Technical',
			collapsible: false,
			children: [
				{ title: 'Architecture', path: '/technical/architecture' },
				{ title: 'Project structure', path: '/technical/project-structure' },
				{ title: 'State management', path: '/technical/state-management' },
				{ title: 'Backend integration', path: '/technical/backend-integration' },
				{ title: 'Authentication', path: '/technical/authentication' },
				{ title: 'Forms', path: '/technical/forms' },
				{ title: 'Media and documents', path: '/technical/media-and-documents' },
				{ title: 'Observability', path: '/technical/observability' },
				{ title: 'Configuration', path: '/technical/configuration' },
				{ title: 'Feature flags', path: '/technical/feature-flags' },
			],
		},
		{
			title: 'Development',
			collapsible: false,
			children: [
				{ title: 'Local setup', path: '/development/local-setup' },
				{ title: 'Testing', path: '/development/testing' },
				{ title: 'Build and release', path: '/development/build-and-release' },
			],
		},
		{
			title: 'Architectural decision records',
			collapsible: true,
			children: [
				{ title: 'ADR-0001: Reference data administration', path: '/adr/0001-reference-data-administration' },
				{ title: 'ADR-0002: Biome replaces ESLint', path: '/adr/0002-biome' },
				{
					title: 'ADR-0003: Technical records off dynamic forms',
					path: '/adr/0003-technical-records-off-dynamic-forms',
				},
				{ title: 'ADR-0004: Betas and wrapper routing', path: '/adr/0004-betas-and-wrapper-routing' },
				{ title: 'ADR-0005: Remote feature flags', path: '/adr/0005-remote-feature-flags' },
				{ title: 'ADR-0006: Bundle size', path: '/adr/0006-bundle-size' },
				{ title: 'ADR-0007: Vitest for unit tests', path: '/adr/0007-vitest' },
				{ title: 'ADR-0008: Signal forms for test results', path: '/adr/0008-signal-forms-for-test-results' },
			],
		},
	],
	layout: {
		focusMode: true,
		copyWidgets: { enabled: false },
		menubar: {
			left: [{ type: 'title', text: title, url: '/' }],
			right: [{ text: 'GitHub', url: repository }],
		},
		optionsMenu: {
			position: 'header',
			components: { themeSwitch: true },
		},
	},
	editLink: {
		baseUrl: `${repository}/edit/develop`,
		text: 'Edit this page',
	},
	footer: {
		content: `VTM ${version}. All content is available under the Open Government Licence v3.0, except where otherwise stated. Built ${builtAt}.`,
		branding: false,
	},
	// Generate the knowledge bundle and LLM indexes locally without an AI service.
	plugins: {
		ai: false,
		analytics: false,
		git: { lastUpdated: true },
		llms: {},
		mdx: false,
		okf: { graph: true },
		playground: false,
	},
});
