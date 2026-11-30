import { expect } from '@playwright/test';
import type { PageFactory } from '../../../page-objects/page.factory';

export async function removeRequiredStandard(pages: PageFactory, reference: string): Promise<void> {
	await pages.amendTestResultPage.requiredStandards.open();
	await pages.amendTestResultPage.requiredStandards.requiredStandardLinks.filter({ hasText: reference }).click();
	await expect(pages.editRequiredStandardPage.heading).toBeVisible();
	await pages.editRequiredStandardPage.removeButton.click();
	await expect(pages.amendTestResultPage.reviewButton.locator).toBeVisible();
	await pages.amendTestResultPage.requiredStandards.open();
	await expect(
		pages.amendTestResultPage.requiredStandards.requiredStandardLinks.filter({ hasText: reference })
	).toHaveCount(0);
}
