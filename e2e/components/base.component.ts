import { Locator, Page } from '@playwright/test';

export abstract class BaseComponent {
	readonly locator: Locator;

	constructor(scope: Page | Locator, id: string | readonly string[], element = '*') {
		const ids = typeof id === 'string' ? [id] : id;
		this.locator = scope.locator(ids.map((value) => `${element}[id=${JSON.stringify(value)}]`).join(', '));
	}
}
