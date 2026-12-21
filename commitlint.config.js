// Shared rules with cvs-app-vtm. Keep both files identical until they move to a shared @dvsa package.
// https://github.com/conventional-changelog/commitlint/blob/master/docs/reference-rules.md
module.exports = {
	extends: ['@commitlint/config-conventional'],
	rules: {
		'type-enum': [
			2,
			'always',
			['revert', 'feat', 'test', 'perf', 'fix', 'chore', 'ci', 'docs', 'breaking_change', 'breaking', 'refactor'],
		],
		'subject-case': [1, 'always', 'lower-case'],
		'footer-max-line-length': [0],
		'body-max-line-length': [0],
	},
};
