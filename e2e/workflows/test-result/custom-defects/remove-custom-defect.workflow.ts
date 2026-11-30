import { expect } from '@playwright/test';
import type { PageFactory } from '../../../page-objects/page.factory';

export async function removeCustomDefect(pages: PageFactory, index: number): Promise<void> {
	const section = pages.amendTestResultPage.customDefects;
	await section.open();
	const count = await section.defectRows.count();
	await section.removeDefectButtons.nth(index).click();
	await expect(section.defectRows).toHaveCount(count - 1);
}
