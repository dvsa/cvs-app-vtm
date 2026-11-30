import { BasePage } from '../base.page';

export class ChooseTestTypePage extends BasePage {
	async select(path: readonly string[]): Promise<void> {
		for (const name of path) {
			const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
			await this.page.getByRole('button', { name: new RegExp(`^${escaped}(?:\\s*\\u203a)?$`) }).click();
		}
	}
}
