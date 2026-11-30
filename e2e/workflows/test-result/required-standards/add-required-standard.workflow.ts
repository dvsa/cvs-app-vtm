import type { SpecialistCustomDefectsSchemaPut } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import { expect } from '@playwright/test';
import type { PageFactory } from '../../../page-objects/page.factory';

export async function addRequiredStandard(
	pages: PageFactory,
	standard: SpecialistCustomDefectsSchemaPut
): Promise<void> {
	if (!standard.refCalculation) throw new Error('Adding a required standard requires a reference.');
	await pages.createTestResultPage.requiredStandards.open();
	await pages.createTestResultPage.requiredStandards.addRequiredStandardButton.click();
	await pages.selectRequiredStandardPage.select(standard);
	await pages.editRequiredStandardPage.fill(standard);
	await pages.editRequiredStandardPage.confirmButton.click();
	await expect(pages.createTestResultPage.reviewButton.locator).toBeVisible();
	await pages.createTestResultPage.requiredStandards.open();
	await expect(
		pages.createTestResultPage.requiredStandards.requiredStandardLinks.filter({ hasText: standard.refCalculation })
	).toBeVisible();
}
