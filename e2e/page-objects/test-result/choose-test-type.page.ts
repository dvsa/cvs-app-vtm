import { BasePage } from '../base.page';

export class ChooseTestTypePage extends BasePage {
	async select(path: readonly string[]): Promise<void> {
		for (const [index, name] of path.entries()) {
			const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
			await this.page
				.locator('.list_container')
				.nth(index)
				.getByRole('button', { name: new RegExp(`^${escaped}(?:\\s*\\u203a)?$`) })
				.click();
		}
	}
}
