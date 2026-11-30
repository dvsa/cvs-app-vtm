import type { SpecialistCustomDefectsSchemaPut } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import { expect } from '@playwright/test';
import { BasePage } from '../../base.page';

export class SelectRequiredStandardPage extends BasePage {
	readonly heading = this.page.getByRole('heading', { name: 'Select a required standard', exact: true });

	async select(standard: SpecialistCustomDefectsSchemaPut): Promise<void> {
		await expect(this.heading).toBeVisible();
		const inspectionType = this.page.locator('[id^="normal-or-basic-list-item-"]');
		if (await inspectionType.count()) {
			const inspection = standard.inspectionTypes?.[0];
			if (inspection !== 'basic' && inspection !== 'normal') {
				throw new Error('A basic or normal inspection type is required for this required standard.');
			}
			await this.page.getByTestId(inspection).click();
		}
		await this.page.getByTestId(`${standard.sectionNumber}. ${standard.sectionDescription}`).click();
		await this.page.getByTestId(`${standard.refCalculation} ${standard.requiredStandard}`).click();
	}
}
