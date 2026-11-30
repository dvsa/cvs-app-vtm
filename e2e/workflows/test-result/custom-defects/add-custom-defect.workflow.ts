import type { SpecialistCustomDefectsSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import { expect } from '@playwright/test';
import { fillFields } from '../../../components/section.component';
import type { PageFactory } from '../../../page-objects/page.factory';

export async function addCustomDefect(pages: PageFactory, defect: SpecialistCustomDefectsSchema): Promise<void> {
	const section = pages.createTestResultPage.customDefects;
	await section.open();
	const index = await section.defectRows.count();
	await section.addCustomDefectButton.click();
	await expect(section.defectRows).toHaveCount(index + 1);
	await fillFields(section.defectFields(index), defect);
}
